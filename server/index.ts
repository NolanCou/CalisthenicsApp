import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import {
  TrainingManagerConfigSchema,
  UserAiConfigSchema,
} from '../src/domain/schemas.js';
import {
  AnalyzeVideoRequestSchema,
  CoachChatRequestSchema,
  CompareFormRequestSchema,
  CycleReviewRequestSchema,
  ParseWorkoutLogRequestSchema,
  SaveAiKeyRequestSchema,
  TranscribeAudioRequestSchema,
  analyzeExerciseVideo,
  compareExerciseForm,
  detectKeyMode,
  generateCycleReview,
  parseWorkoutLogWithAi,
  runCoachChat,
  transcribeWorkoutAudio,
  type KeyMode,
} from './ai-coach.js';
import { adminDb, verifyBearerToken } from './firebase-admin.js';

const app = express();

app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});
app.use(express.json({ limit: '25mb' }));

interface ResolvedApiKey {
  apiKey: string;
  source: 'user_vault' | 'server_env';
  keyMode: KeyMode;
}

function buildMaskedHint(apiKey: string): string {
  const trimmed = apiKey.trim();
  if (trimmed.length <= 8) {
    return '••••';
  }
  return `${trimmed.slice(0, 3)}…${trimmed.slice(-4)}`;
}

async function requireAuth(
  req: Request,
  res: Response,
): Promise<DecodedIdToken | null> {
  const decoded = await verifyBearerToken(req);
  if (!decoded) {
    res.status(401).json({
      error: 'Connecte-toi avec ton compte Google pour utiliser le coach IA.',
    });
    return null;
  }
  return decoded;
}

async function resolveUserApiKey(uid: string): Promise<ResolvedApiKey | null> {
  try {
    const snap = await adminDb.collection('user_ai_configs').doc(uid).get();
    if (snap.exists) {
      const data = snap.data();
      const rawKey =
        data && typeof data.geminiApiKey === 'string'
          ? data.geminiApiKey.trim()
          : '';
      if (rawKey.length >= 10) {
        return {
          apiKey: rawKey,
          source: 'user_vault',
          keyMode: detectKeyMode(rawKey),
        };
      }
    }
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.warn('Unable to read user_ai_configs record:', msg);
  }

  const envKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (envKey.length >= 10) {
    return {
      apiKey: envKey,
      source: 'server_env',
      keyMode: detectKeyMode(envKey),
    };
  }
  return null;
}

function formatUpstreamError(error: unknown): {
  status: number;
  message: string;
} {
  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();
  if (
    lower.includes('401') ||
    lower.includes('unauthenticated') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key')
  ) {
    return {
      status: 401,
      message:
        'La clé d’analyse IA semble invalide ou expirée. Mets-la à jour dans les réglages Coach.',
    };
  }
  if (lower.includes('429') || lower.includes('quota') || lower.includes('resource_exhausted')) {
    return {
      status: 429,
      message:
        'Limite temporaire du service d’analyse atteinte. Patiente quelques instants avant de relancer.',
    };
  }
  if (
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('deadline') ||
    lower.includes('aborted')
  ) {
    return {
      status: 504,
      message:
        'L’analyse IA a dépassé le délai autorisé. Essaie un clip légèrement plus court ou relance.',
    };
  }
  if (lower.includes('fetch failed') || lower.includes('econnreset') || lower.includes('network')) {
    return {
      status: 502,
      message:
        'Connexion temporairement interrompue avec le service d’analyse. Réessaie dans quelques secondes.',
    };
  }
  return {
    status: 502,
    message:
      'L’analyse IA n’a pas pu aboutir pour le moment. Réessaie dans quelques secondes.',
  };
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, status: 'ready' });
});

app.get('/api/ai/key-status', async (req: Request, res: Response) => {
  const decoded = await requireAuth(req, res);
  if (!decoded) {
    return;
  }
  const resolved = await resolveUserApiKey(decoded.uid);
  if (!resolved) {
    res.json({
      configured: false,
      source: 'none',
      keyMode: null,
      maskedHint: null,
    });
    return;
  }
  res.json({
    configured: true,
    source: resolved.source,
    keyMode: resolved.keyMode,
    maskedHint: buildMaskedHint(resolved.apiKey),
  });
});

app.post('/api/ai/save-key', async (req: Request, res: Response) => {
  const decoded = await requireAuth(req, res);
  if (!decoded) {
    return;
  }
  const parsed = SaveAiKeyRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Clé invalide. Colle une clé complète (10 à 256 caractères).',
    });
    return;
  }

  const keyMode = detectKeyMode(parsed.data.geminiApiKey);
  const record = UserAiConfigSchema.parse({
    ownerId: decoded.uid,
    geminiApiKey: parsed.data.geminiApiKey,
    keyMode,
    updatedAt: new Date().toISOString(),
  });

  try {
    await adminDb.collection('user_ai_configs').doc(decoded.uid).set(record);
    res.json({
      ok: true,
      configured: true,
      source: 'user_vault',
      keyMode,
      maskedHint: buildMaskedHint(record.geminiApiKey),
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('Failed to persist user AI key:', msg);
    res.status(500).json({
      error: 'Impossible d’enregistrer ta clé pour le moment. Réessaie plus tard.',
    });
  }
});

// One-time historical reset already executed; strictly non-destructive going forward.
app.post('/api/account/apply-migrations', async (req: Request, res: Response) => {
  const decoded = await requireAuth(req, res);
  if (!decoded) {
    return;
  }
  res.json({ ok: true, applied: false });
});

app.get('/api/account/training-config', async (req: Request, res: Response) => {
  const decoded = await requireAuth(req, res);
  if (!decoded) {
    return;
  }
  try {
    const snap = await adminDb.collection('user_training_configs').doc(decoded.uid).get();
    if (!snap.exists) {
      res.json({ configured: false, config: null });
      return;
    }
    const parsed = TrainingManagerConfigSchema.safeParse(snap.data());
    if (!parsed.success) {
      res.json({ configured: false, config: null });
      return;
    }
    res.json({ configured: true, config: parsed.data });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.warn('Unable to read user_training_configs:', msg);
    res.status(500).json({ error: 'Impossible de charger ta configuration de séances.' });
  }
});

app.put('/api/account/training-config', async (req: Request, res: Response) => {
  const decoded = await requireAuth(req, res);
  if (!decoded) {
    return;
  }
  const parsed = TrainingManagerConfigSchema.safeParse({
    ...(typeof req.body === 'object' && req.body !== null ? req.body : {}),
    ownerId: decoded.uid,
    updatedAt: new Date().toISOString(),
  });
  if (!parsed.success) {
    res.status(400).json({
      error: 'Configuration de séances invalide.',
      details: parsed.error.issues.slice(0, 3),
    });
    return;
  }
  try {
    await adminDb.collection('user_training_configs').doc(decoded.uid).set(parsed.data);
    res.json({ ok: true, config: parsed.data });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('Failed to persist user_training_configs:', msg);
    res.status(500).json({ error: 'Impossible d’enregistrer ta configuration de séances.' });
  }
});

app.post('/api/ai/analyze-video', async (req: Request, res: Response) => {
  const decoded = await requireAuth(req, res);
  if (!decoded) {
    return;
  }
  const resolved = await resolveUserApiKey(decoded.uid);
  if (!resolved) {
    res.status(400).json({
      error:
        'Aucune clé IA configurée. Ajoute ta clé dans l’onglet Coach pour analyser tes vidéos.',
      code: 'MISSING_API_KEY',
    });
    return;
  }

  const parsed = AnalyzeVideoRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Données vidéo invalides. Vérifie l’exercice et les images extraites.',
      details: parsed.error.issues.slice(0, 3),
    });
    return;
  }

  try {
    const result = await analyzeExerciseVideo(resolved.apiKey, parsed.data);
    res.json(result);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('Video analysis error:', msg);
    const formatted = formatUpstreamError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/ai/coach-chat', async (req: Request, res: Response) => {
  const decoded = await requireAuth(req, res);
  if (!decoded) {
    return;
  }
  const resolved = await resolveUserApiKey(decoded.uid);
  if (!resolved) {
    res.status(400).json({
      error:
        'Aucune clé IA configurée. Ajoute ta clé dans l’onglet Coach pour discuter avec le coach.',
      code: 'MISSING_API_KEY',
    });
    return;
  }

  const parsed = CoachChatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Requête coach invalide.',
      details: parsed.error.issues.slice(0, 3),
    });
    return;
  }

  try {
    const result = await runCoachChat(resolved.apiKey, parsed.data);
    res.json(result);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('Coach chat error:', msg);
    const formatted = formatUpstreamError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/ai/cycle-review', async (req: Request, res: Response) => {
  const decoded = await requireAuth(req, res);
  if (!decoded) {
    return;
  }
  const resolved = await resolveUserApiKey(decoded.uid);
  if (!resolved) {
    res.status(400).json({
      error:
        'Aucune clé IA configurée. Ajoute ta clé dans l’onglet Coach pour générer un bilan de cycle.',
      code: 'MISSING_API_KEY',
    });
    return;
  }

  const parsed = CycleReviewRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Données de bilan de cycle invalides.',
      details: parsed.error.issues.slice(0, 3),
    });
    return;
  }

  try {
    const result = await generateCycleReview(resolved.apiKey, parsed.data);
    res.json(result);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('Cycle review error:', msg);
    const formatted = formatUpstreamError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/ai/compare-form', async (req: Request, res: Response) => {
  const decoded = await requireAuth(req, res);
  if (!decoded) {
    return;
  }
  const resolved = await resolveUserApiKey(decoded.uid);
  if (!resolved) {
    res.status(400).json({
      error:
        'Aucune clé IA configurée. Ajoute ta clé dans l’onglet Coach pour comparer deux vidéos.',
      code: 'MISSING_API_KEY',
    });
    return;
  }

  const parsed = CompareFormRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Données de comparaison vidéo invalides.',
      details: parsed.error.issues.slice(0, 3),
    });
    return;
  }

  try {
    const result = await compareExerciseForm(resolved.apiKey, parsed.data);
    res.json(result);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('Form comparison error:', msg);
    const formatted = formatUpstreamError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/ai/parse-workout-log', async (req: Request, res: Response) => {
  const decoded = await requireAuth(req, res);
  if (!decoded) {
    return;
  }
  const resolved = await resolveUserApiKey(decoded.uid);
  if (!resolved) {
    res.status(400).json({
      error:
        'Aucune clé IA configurée. Ajoute ta clé dans l’onglet Coach pour dicter et analyser ta séance.',
      code: 'MISSING_API_KEY',
    });
    return;
  }

  const parsed = ParseWorkoutLogRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Résumé de séance invalide (minimum 5 caractères).',
      details: parsed.error.issues.slice(0, 3),
    });
    return;
  }

  try {
    const result = await parseWorkoutLogWithAi(resolved.apiKey, parsed.data);
    res.json(result);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('Parse workout log error:', msg);
    const formatted = formatUpstreamError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/ai/transcribe-audio', async (req: Request, res: Response) => {
  const decoded = await requireAuth(req, res);
  if (!decoded) {
    return;
  }
  const resolved = await resolveUserApiKey(decoded.uid);
  if (!resolved) {
    res.status(400).json({
      error:
        'Aucune clé IA configurée. Ajoute ta clé dans l’onglet Coach pour activer la dictée vocale.',
      code: 'MISSING_API_KEY',
    });
    return;
  }

  const rawBody =
    typeof req.body === 'object' && req.body !== null
      ? (req.body as Record<string, unknown>)
      : {};
  const rawMime = typeof rawBody.mimeType === 'string' ? rawBody.mimeType : '';
  const cleanMime = rawMime.split(';')[0]?.trim().toLowerCase() ?? '';
  const normalizedMime = cleanMime === 'audio/x-m4a' ? 'audio/m4a' : cleanMime;

  const parsed = TranscribeAudioRequestSchema.safeParse({
    ...rawBody,
    mimeType: normalizedMime,
  });
  if (!parsed.success) {
    res.status(400).json({
      error: 'Enregistrement audio invalide ou trop long (max ~2 min).',
      details: parsed.error.issues.slice(0, 3),
    });
    return;
  }

  try {
    const result = await transcribeWorkoutAudio(resolved.apiKey, parsed.data);
    res.json(result);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('Transcribe audio error:', msg);
    const formatted = formatUpstreamError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Route API introuvable.' });
});

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const candidateDist = path.resolve(currentDir, '../../dist');
const staticDir = existsSync(candidateDist)
  ? candidateDist
  : path.resolve(process.cwd(), 'dist');

if (existsSync(staticDir)) {
  app.use(express.static(staticDir));
  app.get('*', (_req: Request, res: Response) => {
    const indexPath = path.join(staticDir, 'index.html');
    if (existsSync(indexPath)) {
      res.sendFile(indexPath);
      return;
    }
    res.status(404).send('Build client introuvable.');
  });
}

const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

app.listen(port, host, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
