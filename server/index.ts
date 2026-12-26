import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { UserAiConfigSchema } from '../src/domain/schemas.js';
import {
  AnalyzeVideoRequestSchema,
  CoachChatRequestSchema,
  CompareFormRequestSchema,
  CycleReviewRequestSchema,
  SaveAiKeyRequestSchema,
  analyzeExerciseVideo,
  compareExerciseForm,
  detectKeyMode,
  generateCycleReview,
  runCoachChat,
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
app.use(express.json({ limit: '15mb' }));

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
  if (lower.includes('401') || lower.includes('unauthenticated') || lower.includes('api key not valid') || lower.includes('invalid')) {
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

const ONE_TIME_SESSION_RESET_KEY = 'sessionHistoryResetV1';

async function deleteOwnerCollectionDocs(
  collectionName: string,
  uid: string,
): Promise<number> {
  const snap = await adminDb
    .collection(collectionName)
    .where('ownerId', '==', uid)
    .get();
  if (snap.empty) {
    return 0;
  }
  const CHUNK_SIZE = 400;
  for (let i = 0; i < snap.docs.length; i += CHUNK_SIZE) {
    const batch = adminDb.batch();
    const slice = snap.docs.slice(i, i + CHUNK_SIZE);
    for (const d of slice) {
      batch.delete(d.ref);
    }
    await batch.commit();
  }
  return snap.size;
}

app.post('/api/account/apply-migrations', async (req: Request, res: Response) => {
  const decoded = await requireAuth(req, res);
  if (!decoded) {
    return;
  }

  const uid = decoded.uid;
  const nowIso = new Date().toISOString();
  const migrationRef = adminDb.collection('user_migrations').doc(uid);

  let shouldRun = false;
  try {
    shouldRun = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(migrationRef);
      if (snap.exists && snap.data()?.[ONE_TIME_SESSION_RESET_KEY] === true) {
        return false;
      }
      tx.set(
        migrationRef,
        {
          ownerId: uid,
          [ONE_TIME_SESSION_RESET_KEY]: true,
          appliedAt: nowIso,
        },
        { merge: true },
      );
      return true;
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.warn('Failed to claim one-time migration:', msg);
    res.status(500).json({
      error: 'Impossible d’appliquer la mise à jour du compte pour le moment.',
    });
    return;
  }

  if (!shouldRun) {
    res.json({ ok: true, applied: false });
    return;
  }

  try {
    const [workoutSessions, climbingLogs, tendonCheckins] = await Promise.all([
      deleteOwnerCollectionDocs('workout_sessions', uid),
      deleteOwnerCollectionDocs('climbing_logs', uid),
      deleteOwnerCollectionDocs('tendon_checkins', uid),
    ]);

    const profileRef = adminDb.collection('athlete_profiles').doc(uid);
    const profileSnap = await profileRef.get();
    if (profileSnap.exists) {
      await profileRef.update({
        weeksSinceDeload: 0,
        deloadActive: false,
        deloadSnoozedWeeks: 0,
        updatedAt: nowIso,
      });
    }

    res.json({
      ok: true,
      applied: true,
      deleted: {
        workoutSessions,
        climbingLogs,
        tendonCheckins,
      },
    });
  } catch (error: unknown) {
    await migrationRef
      .set({ [ONE_TIME_SESSION_RESET_KEY]: false }, { merge: true })
      .catch(() => {});
    const msg = error instanceof Error ? error.message : String(error);
    console.warn('One-time session reset migration failed:', msg);
    res.status(500).json({
      error: 'Impossible d’appliquer la mise à jour du compte pour le moment.',
    });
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
