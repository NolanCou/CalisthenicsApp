import { createHash } from 'node:crypto';
import { GoogleGenAI, type Part } from '@google/genai';
import { z } from 'zod';
import { EXERCISE_CATALOG } from '../src/data/exercises.js';
import {
  AiCoachResponseSchema,
  AiCycleReviewSchema,
  AiFormComparisonResultSchema,
  AiProposedActionSchema,
  AiVideoAnalysisResultSchema,
  AthleteProfileSchema,
  ClimbingLogSchema,
  EquipmentProfileSchema,
  GoalSchema,
  ParsedWorkoutLogResultSchema,
  PersonalRecordSchema,
  TendonCheckinSchema,
  TrainingCycleSchema,
  WeeklyScheduleSchema,
  WorkoutSessionSchema,
  type AiCoachResponse,
  type AiCycleReview,
  type AiFormComparisonResult,
  type AiVideoAnalysisResult,
  type Exercise,
  type ParsedWorkoutLogResult,
} from '../src/domain/schemas.js';

export type KeyMode = 'ai_studio' | 'vertex_express';

export const GEMINI_MODEL_CANDIDATES = [
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-3.8-flash',
  'gemini-flash-latest',
] as const;

export const GEMINI_VISION_MODEL_CANDIDATES = [
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-3.8-flash',
  'gemini-flash-latest',
] as const;

const CATALOG_BY_ID = new Map<string, Exercise>(
  EXERCISE_CATALOG.map((ex) => [ex.id, ex]),
);

const VALID_EXERCISE_IDS: string[] = EXERCISE_CATALOG.map((ex) => ex.id);

const VALID_ACTION_TYPES_SPEC = `Types d'actions autorisés dans proposedActions (utiliser UNIQUEMENT ceux-ci) :
- set_block -> payload: { block: "planche_hspu" | "streetlifting" | "balanced" | "peak_test" }
- set_equipment_profile -> payload: { equipmentProfileId: string }
- set_bonus_enabled -> payload: { bonusEnabled: boolean }
- set_bonus_module -> payload: { bonusModule: "A_hs_mobility_compression" | "B_dips_volume_clean" | "C_mu_explosive_prehab" }
- trigger_deload -> payload: {}
- exclude_exercise -> payload: { exerciseId: string }
- pin_exercise -> payload: { exerciseId: string }
- swap_exercise_permanent -> payload: { exerciseId: string, replacementExerciseId: string }
- update_goal_current -> payload: { goalCategory: "hspu" | "planche" | "muscle_up" | "weighted_pullup" | "weighted_dip", value: number, valueLabel?: string }
- update_goal_targets -> payload: { goalCategory: ..., target6mRealistic?: number, target1yRealistic?: number }
- add_strict_pr -> payload: { exerciseId: string, value: number, prMetricType: "1rm_kg" | "hold_sec" | "reps", valueLabel?: string }
- reschedule_mode_protection -> payload: {}

IDs d'exercices valides (ne jamais en inventer) :
${VALID_EXERCISE_IDS.join(', ')}

Chaque élément de proposedActions doit avoir la structure exacte :
{ "id": "act-1", "type": "...", "label": "libellé court <=140 car.", "diffSummary": "explication claire du changement <=300 car.", "payload": { ... } }`;

const BASE_COACH_SYSTEM_PROMPT = `Tu es un coach expert en Streetlifting, Calisthenics (Planche, Handstand/HSPU, Muscle-Up) et récupération tendineuse pour un grimpeur de bloc (Nolan, 23 ans, 176 cm, ~67,5 kg, 2 séances de bloc de 2 h par semaine, sensibilité historique aux poulies de doigts).

Principes invariables :
1. Réponds TOUJOURS en français clair, direct, sportif et concret.
2. Zéro mention technique informatique (base de données, cloud, serveur, modèle, API, etc.).
3. Respecte strictement les règles d'entraînement : pas de jambes ni de Front Lever dans les séances principales (le FL reste exclusivement en Bonus #6), priorité à la rep CLEAN bras tendus/full ROM, RPE ≤ 8,5, vigilance tendineuse (épaules antérieures, coudes/biceps distaux, poignets, poulies de doigts).
4. Ne propose des actions structurées que lorsqu'elles sont réellement pertinentes et sûres ; sinon renvoie proposedActions: [].
5. Renvoie EXCLUSIVEMENT du JSON valide correspondant exactement au schéma demandé, sans texte ni balise markdown autour.`;

export const SaveAiKeyRequestSchema = z.object({
  geminiApiKey: z.string().trim().min(10).max(256),
});

export const VideoKeyframeInputSchema = z.object({
  timestampSec: z.number().min(0).max(600),
  mimeType: z.literal('image/jpeg'),
  base64Data: z.string().min(10).max(2_000_000),
});

export const AnalyzeVideoRequestSchema = z.object({
  exerciseId: z.string().min(1).max(120),
  exerciseName: z.string().min(1).max(120),
  cleanRepChecklist: z.array(z.string().max(260)).min(1).max(8),
  athleteNotes: z.string().max(600).optional(),
  bodyweightKg: z.number().min(35).max(180).optional(),
  loadKg: z.number().min(0).max(200).optional(),
  frames: z.array(VideoKeyframeInputSchema).min(1).max(36),
});
export type AnalyzeVideoRequest = z.infer<typeof AnalyzeVideoRequestSchema>;

export const CoachChatRequestSchema = z.object({
  message: z.string().min(1).max(2000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(2000),
      }),
    )
    .max(12)
    .optional(),
  context: z.object({
    profile: AthleteProfileSchema,
    goals: z.array(GoalSchema).max(10),
    equipmentProfiles: z.array(EquipmentProfileSchema).max(15),
    weeklySchedule: WeeklyScheduleSchema.optional(),
    recentClimbingLogs: z.array(ClimbingLogSchema).max(10).optional(),
    recentCheckins: z.array(TendonCheckinSchema).max(10).optional(),
    recentSessionsSummary: z.string().max(2500).optional(),
    personalRecords: z.array(PersonalRecordSchema).max(20).optional(),
    pinnedExerciseIds: z.array(z.string().max(120)).max(30).optional(),
    excludedExerciseIds: z.array(z.string().max(120)).max(30).optional(),
    trainingCycle: TrainingCycleSchema.optional(),
    workoutTemplates: z
      .array(
        z.object({
          id: z.string().max(120),
          name: z.string().max(100),
          category: z.string().max(30),
          durationMin: z.number().int().min(10).max(180),
          blocksSummary: z.string().max(500),
        }),
      )
      .max(30)
      .optional(),
    activeExerciseIds: z.array(z.string().max(120)).max(120).optional(),
  }),
});
export type CoachChatRequest = z.infer<typeof CoachChatRequestSchema>;

export const CycleReviewRequestSchema = z.object({
  cycleLabel: z.string().min(1).max(80).optional(),
  profile: AthleteProfileSchema,
  goals: z.array(GoalSchema).max(10),
  personalRecords: z.array(PersonalRecordSchema).max(30),
  climbingLogs: z.array(ClimbingLogSchema).max(30),
  tendonCheckins: z.array(TendonCheckinSchema).max(30),
  workoutSessions: z.array(WorkoutSessionSchema).max(30),
});
export type CycleReviewRequest = z.infer<typeof CycleReviewRequestSchema>;

export function detectKeyMode(apiKey: string): KeyMode {
  return apiKey.trim().startsWith('AQ.') ? 'vertex_express' : 'ai_studio';
}

function getErrorDetails(error: unknown): { message: string; status?: number } {
  if (typeof error === 'object' && error !== null) {
    const maybeStatus =
      'status' in error && typeof (error as { status: unknown }).status === 'number'
        ? (error as { status: number }).status
        : undefined;
    const message =
      error instanceof Error
        ? error.message
        : 'message' in error
          ? String((error as { message: unknown }).message)
          : String(error);
    return { message, status: maybeStatus };
  }
  return { message: String(error) };
}

function shouldFallbackAuthMode(error: unknown): boolean {
  const { message, status } = getErrorDetails(error);
  const normalized = message.toLowerCase();
  return (
    status === 401 ||
    status === 403 ||
    normalized.includes('api keys are not supported') ||
    normalized.includes('access_token_type_unsupported') ||
    normalized.includes('401') ||
    normalized.includes('unauthenticated') ||
    normalized.includes('permission_denied')
  );
}

function shouldTryNextModel(error: unknown): boolean {
  const { message, status } = getErrorDetails(error);
  const normalized = message.toLowerCase();
  return (
    status === 404 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    normalized.includes('404') ||
    normalized.includes('not found') ||
    normalized.includes('not_found') ||
    normalized.includes('deprecated') ||
    normalized.includes('no longer available') ||
    normalized.includes('resource_exhausted') ||
    normalized.includes('unavailable') ||
    normalized.includes('overloaded') ||
    normalized.includes('fetch failed') ||
    normalized.includes('timeout') ||
    normalized.includes('timed out') ||
    normalized.includes('aborted') ||
    normalized.includes('deadline') ||
    normalized.includes('econnreset') ||
    normalized.includes('socket') ||
    normalized.includes('internal') ||
    normalized.includes('network')
  );
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`timeout after ${timeoutMs}ms (${label})`));
    }, timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err: unknown) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

interface GeminiCallPayload {
  systemInstruction: string;
  parts: Part[];
  temperature?: number;
  models?: readonly string[];
  timeoutMs?: number;
  totalTimeoutMs?: number;
  maxOutputTokens?: number;
}

const AUTH_MODE_CACHE_TTL_MS = 30 * 60_000;
const MODEL_COOLDOWN_TTL_MS = 90_000;
const authModeCache = new Map<string, { viaVertex: boolean; expiresAt: number }>();
const modelCooldownUntil = new Map<string, number>();

function hashApiKeyFingerprint(trimmedKey: string): string {
  return createHash('sha256').update(trimmedKey).digest('hex').slice(0, 16);
}

function getCachedAuthMode(keyHash: string): boolean | null {
  const entry = authModeCache.get(keyHash);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    authModeCache.delete(keyHash);
    return null;
  }
  return entry.viaVertex;
}

function setCachedAuthMode(keyHash: string, viaVertex: boolean): void {
  authModeCache.set(keyHash, { viaVertex, expiresAt: Date.now() + AUTH_MODE_CACHE_TTL_MS });
}

function isModelCoolingDown(model: string, viaVertex: boolean, nowMs: number): boolean {
  const key = `${viaVertex ? 'v' : 'a'}:${model}`;
  const until = modelCooldownUntil.get(key);
  if (!until) return false;
  if (nowMs >= until) {
    modelCooldownUntil.delete(key);
    return false;
  }
  return true;
}

function shouldCooldownModel(error: unknown): boolean {
  const { message, status } = getErrorDetails(error);
  const lower = message.toLowerCase();
  return (
    status === 429 ||
    status === 503 ||
    status === 504 ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('deadline') ||
    lower.includes('overloaded') ||
    lower.includes('resource_exhausted') ||
    lower.includes('high demand') ||
    lower.includes('unavailable')
  );
}

function sortModelsByCooldown(models: readonly string[], viaVertex: boolean): string[] {
  const nowMs = Date.now();
  const ready: string[] = [];
  const cooling: string[] = [];
  for (const model of models) {
    if (isModelCoolingDown(model, viaVertex, nowMs)) {
      cooling.push(model);
    } else {
      ready.push(model);
    }
  }
  return [...ready, ...cooling];
}

export async function callGeminiWithFallback(
  apiKey: string,
  payload: GeminiCallPayload,
): Promise<{ text: string; model: string; viaVertex: boolean }> {
  const trimmedKey = apiKey.trim();
  const keyHash = hashApiKeyFingerprint(trimmedKey);
  const candidates = payload.models ?? GEMINI_MODEL_CANDIDATES;
  const totalTimeoutMs = payload.totalTimeoutMs ?? 45_000;
  const deadlineMs = Date.now() + totalTimeoutMs;
  const cachedVertex = getCachedAuthMode(keyHash);
  const startVertex = cachedVertex ?? detectKeyMode(trimmedKey) === 'vertex_express';

  const attemptModes: Array<{ viaVertex: boolean; client: GoogleGenAI }> = [
    {
      viaVertex: startVertex,
      client: new GoogleGenAI(
        startVertex ? { vertexai: true, apiKey: trimmedKey } : { apiKey: trimmedKey },
      ),
    },
  ];

  let lastError: unknown;
  let alternateModeQueued = false;

  for (let modeIdx = 0; modeIdx < attemptModes.length; modeIdx += 1) {
    const mode = attemptModes[modeIdx];
    const orderedModels = sortModelsByCooldown(candidates, mode.viaVertex);

    for (let mIdx = 0; mIdx < orderedModels.length; mIdx += 1) {
      const model = orderedModels[mIdx];
      const remainingMs = deadlineMs - Date.now();
      if (remainingMs < 4_000) {
        lastError = lastError ?? new Error(`timeout after ${totalTimeoutMs}ms (deadline)`);
        break;
      }

      const defaultPerAttemptMs =
        model === candidates[0] ? (payload.timeoutMs ?? 24_000) : Math.min(payload.timeoutMs ?? 16_000, 16_000);
      const attemptTimeoutMs = Math.max(4_000, Math.min(defaultPerAttemptMs, remainingMs));

      try {
        const response = await withTimeout(
          mode.client.models.generateContent({
            model,
            contents: [{ role: 'user', parts: payload.parts }],
            config: {
              systemInstruction: payload.systemInstruction,
              responseMimeType: 'application/json',
              temperature: payload.temperature ?? 0.2,
              maxOutputTokens: payload.maxOutputTokens ?? 1600,
            },
          }),
          attemptTimeoutMs,
          model,
        );
        const text = response.text?.trim();
        if (!text) {
          throw new Error('Réponse IA vide.');
        }
        setCachedAuthMode(keyHash, mode.viaVertex);
        modelCooldownUntil.delete(`${mode.viaVertex ? 'v' : 'a'}:${model}`);
        return { text, model, viaVertex: mode.viaVertex };
      } catch (error: unknown) {
        lastError = error;
        const details = getErrorDetails(error);
        console.warn(
          `Gemini attempt failed (model=${model}, vertex=${mode.viaVertex}, status=${details.status ?? 'n/a'}): ${details.message.slice(0, 180)}`,
        );
        if (!alternateModeQueued && shouldFallbackAuthMode(error)) {
          alternateModeQueued = true;
          const nextVertex = !mode.viaVertex;
          setCachedAuthMode(keyHash, nextVertex);
          attemptModes.push({
            viaVertex: nextVertex,
            client: new GoogleGenAI(
              nextVertex ? { vertexai: true, apiKey: trimmedKey } : { apiKey: trimmedKey },
            ),
          });
          break;
        }
        if (shouldCooldownModel(error)) {
          modelCooldownUntil.set(`${mode.viaVertex ? 'v' : 'a'}:${model}`, Date.now() + MODEL_COOLDOWN_TTL_MS);
        }
        if (shouldTryNextModel(error)) {
          continue;
        }
        throw error;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Impossible de joindre le service d’analyse IA.');
}

function extractJsonValue(rawText: string): unknown {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('Réponse IA non conforme au format JSON attendu.');
  }
}

function clipText(val: unknown, maxLen: number, fallback: string): string {
  const text = typeof val === 'string' && val.trim().length > 0 ? val.trim() : fallback;
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}

export function normalizeVideoAnalysisCandidate(raw: unknown, fallbackExerciseId: string): unknown {
  if (typeof raw !== 'object' || raw === null) {
    return raw;
  }
  const obj = raw as Record<string, unknown>;
  const rawVerdict = typeof obj.verdict === 'string' ? obj.verdict.toLowerCase() : 'borderline';
  const verdict =
    rawVerdict === 'clean' || rawVerdict === 'no_rep' || rawVerdict === 'borderline'
      ? rawVerdict
      : 'borderline';
  const rawConf = typeof obj.confidence === 'number' ? obj.confidence : 0.65;
  const confidence = Math.max(0, Math.min(1, Number.isFinite(rawConf) ? rawConf : 0.65));

  const rawFindings = Array.isArray(obj.checklistFindings) ? obj.checklistFindings : [];
  const checklistFindings = rawFindings
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .slice(0, 8)
    .map((item) => ({
      criterion: clipText(item.criterion, 180, 'Critère technique'),
      passed: Boolean(item.passed),
      observation: clipText(item.observation, 260, 'Observation non précisée sur les images.'),
    }));
  if (checklistFindings.length === 0) {
    checklistFindings.push({
      criterion: 'Exécution générale',
      passed: verdict === 'clean',
      observation: 'Vérification visuelle partielle sur la séquence extraite.',
    });
  }

  const rawPoints = Array.isArray(obj.technicalPoints)
    ? obj.technicalPoints
        .map((p) => (typeof p === 'string' ? clipText(p, 260, '') : ''))
        .filter(Boolean)
        .slice(0, 4)
    : [];
  while (rawPoints.length < 2) {
    rawPoints.push(
      rawPoints.length === 0
        ? 'Maintiens une trajectoire stricte et filmée de profil net pour faciliter le contrôle.'
        : 'Contrôle la pause en fin d’amplitude pour valider la répétition sans ambiguïté.',
    );
  }

  const rawDrills = Array.isArray(obj.correctiveDrills)
    ? obj.correctiveDrills
        .map((d) => (typeof d === 'string' ? clipText(d, 220, '') : ''))
        .filter(Boolean)
        .slice(0, 4)
    : [];
  if (rawDrills.length === 0) {
    rawDrills.push('Travailler en tempo contrôlé avec une pause de 1 seconde en position clé.');
  }

  const rawActions = Array.isArray(obj.proposedActions) ? obj.proposedActions : [];
  const proposedActions = rawActions
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .slice(0, 4)
    .map((act, idx) => ({
      id: clipText(act.id, 80, `act-${idx + 1}`),
      type: act.type,
      label: clipText(act.label, 140, 'Ajustement proposé'),
      diffSummary: clipText(act.diffSummary, 300, 'Ajustement technique proposé.'),
      payload: typeof act.payload === 'object' && act.payload !== null ? act.payload : {},
    }))
    .flatMap((candidate) => {
      const checked = AiProposedActionSchema.safeParse(candidate);
      return checked.success ? [checked.data] : [];
    });

  return {
    exerciseId: clipText(obj.exerciseId, 120, fallbackExerciseId),
    verdict,
    confidence,
    checklistFindings,
    technicalPoints: rawPoints,
    correctiveDrills: rawDrills,
    summary: clipText(obj.summary, 500, 'Analyse terminée sur la séquence d’images clés.'),
    proposedActions,
  };
}

async function callStructuredGemini<T>(
  apiKey: string,
  payload: GeminiCallPayload,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  normalizer?: (raw: unknown) => unknown,
): Promise<T> {
  const firstCall = await callGeminiWithFallback(apiKey, payload);
  let firstErrorMsg = '';
  try {
    const parsed = extractJsonValue(firstCall.text);
    const normalized = normalizer ? normalizer(parsed) : parsed;
    const validated = schema.safeParse(normalized);
    if (validated.success) {
      return validated.data;
    }
    firstErrorMsg = validated.error.issues
      .slice(0, 4)
      .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
      .join('; ');
  } catch (error: unknown) {
    firstErrorMsg = error instanceof Error ? error.message : String(error);
  }

  // Text-only JSON repair: never re-send heavy base64 images just to fix formatting.
  const repairPrompt = [
    'Corrige uniquement le JSON ci-dessous pour qu’il respecte strictement le schéma attendu.',
    `Erreur détectée : ${firstErrorMsg}`,
    'Conserve exactement le même verdict, les mêmes constats et les mêmes timestamps sans inventer de nouveaux faits.',
    'Réponse brute à réparer :',
    firstCall.text.slice(0, 6000),
    '',
    'Renvoie EXCLUSIVEMENT l’objet JSON corrigé, sans texte ni markdown autour.',
  ].join('\n');

  const repairModels = [
    firstCall.model,
    ...GEMINI_MODEL_CANDIDATES.filter((m) => m !== firstCall.model),
  ];
  const retryCall = await callGeminiWithFallback(apiKey, {
    systemInstruction: BASE_COACH_SYSTEM_PROMPT,
    parts: [{ text: repairPrompt }],
    temperature: 0.05,
    models: repairModels,
    timeoutMs: 14_000,
    totalTimeoutMs: 20_000,
    maxOutputTokens: payload.maxOutputTokens ?? 1600,
  });
  const retryParsed = extractJsonValue(retryCall.text);
  const retryNormalized = normalizer ? normalizer(retryParsed) : retryParsed;
  return schema.parse(retryNormalized);
}

const CORE_CRITERION_RE =
  /menton|barre|profondeur|90|parall|épaule|coude|verrouill|dead.?hang|kip|élan|balanc|symétr|chicken|bras tendu|amplitude|rom/i;

export function buildExerciseJudgingRubric(exerciseId: string): string {
  const id = exerciseId.toLowerCase();
  const globalRules = [
    'RÈGLE ANTI-FAUX-POSITIF & RESPECT EXACT DES STANDARDS OFFICIELS (ISF v6.1 / FinalRep / WSWCF) :',
    '- Tu es un juge officiel de compétition Streetlifting / Calisthenics : strict sur les vraies fautes, mais juste sur les seuils réglementaires (ne durcis PAS artificiellement un standard au-delà du règlement).',
    '- Ne valide JAMAIS "clean" par politesse ou par défaut.',
    '- Si un critère est ambigu, flou, hors cadre, masqué par la barre/un poteau ou non prouvé visuellement sur les images clés → passed: false (ou borderline si le point bas/haut tombe entre deux frames rapides).',
    '- Cite OBLIGATOIREMENT le numéro d’image et le timestamp exact (ex. "Frame #11 à 3.2s") dans chaque observation.',
  ];

  if (id.includes('muscle-up') || id.startsWith('mu-')) {
    globalRules.push(
      'SPÉCIFIQUE MUSCLE-UP (FinalRep / Calisthenics strict) :',
      '- Départ dead-hang immobile coudes verrouillés 180°, prise pronation (semi-false grip toléré, pas de full false grip en streetlifting).',
      '- Zéro kipping / fouetté des jambes / remontée brutale des genoux.',
      '- Passage simultané et symétrique des deux coudes au-dessus de la barre (tout décalage / chicken wing → passed: false et verdict: "no_rep"). Léger contact poitrine/barre autorisé.',
      '- Verrouillage complet des coudes (180°) au-dessus de la barre en contrôle.',
    );
  } else if (id.includes('pullup') || id.includes('chinup')) {
    globalRules.push(
      'SPÉCIFIQUE TRACTION / CHIN-UP (ISF v6.1 / FinalRep) :',
      '- Départ dead-hang immobile coudes verrouillés à 180°, sans rebond élastique ni balancier.',
      '- Repère la ligne horizontale du BORD SUPÉRIEUR de la barre : la pointe inférieure du menton (bas du menton — PAS le front, PAS le nez, PAS l’angle de la mâchoire) doit être NETTEMENT et VISIBLEMENT AU-DESSUS du bord supérieur de la barre. Un léger relèvement de tête est autorisé tant que le bas du menton dépasse clairement ce plan.',
      '- Si le menton reste au ras ou sous la barre, ou est masqué/incertain → passed: false et verdict: "no_rep".',
      '- Zéro kipping / fouetté des jambes / flexion soudaine des genoux.',
    );
  } else if (id.includes('dip')) {
    globalRules.push(
      'SPÉCIFIQUE DIP (STANDARD 90° / PARALLÈLE — Streetlifting & Calisthenics) :',
      '- Verrouillage complet des coudes (180°) au départ ET à l’arrivée.',
      '- Profondeur basse (standard 90° / parallèle) : VALIDE (passed: true) dès que le haut du bras (humérus) atteint l’horizontale / angle du coude ≤ 90° (ligne de l’épaule au niveau du coude ou légèrement en dessous ; bord arrière de l’épaule au niveau/sous le sommet du coude en compétition).',
      '- IMPORTANT : NE JAMAIS exiger une descente excessive plus bas que 90°. Si le bras atteint clairement 90° / parallèle au sol, marque passed: true. Seules les répétitions clairement au-dessus de 90° (bras encore inclinés vers le haut) sont no_rep.',
      '- Zéro kipping / fouetté des genoux, zéro rebond élastique non contrôlé, pas d’inversion descendante pendant la poussée.',
      '- Échantillonnage rapide : si deux frames consécutives encadrent le point bas (juste avant et juste après 90°) sans figer l’instant exact, indique-le explicitement et privilégie "borderline" plutôt que d’inventer un manque de profondeur non prouvé.',
    );
  } else if (id.startsWith('fl-') || id.includes('front-lever')) {
    globalRules.push(
      'SPÉCIFIQUE FRONT LEVER (WSWCF / Statics) :',
      '- Coudes verrouillés à 180° sur toutes les frames tenues (toute flexion visible → passed: false et verdict: "no_rep").',
      '- Épaules dépressées/rétractées, ligne épaules–hanches (et chevilles si tendu) strictement horizontale parallèle au sol.',
      '- Tenue statique contrôlée sans balancier (référence compétition ≥ 3 s).',
    );
  } else if (id.includes('planche') || id.includes('lean')) {
    globalRules.push(
      'SPÉCIFIQUE PLANCHE / LEAN (WSWCF / Statics) :',
      '- Coudes verrouillés à 180° sur TOUTES les frames tenues (la moindre flexion visible → passed: false et verdict: "no_rep").',
      '- Protraction scapulaire haute, épaules avancées devant les poignets, dos/hanches horizontaux à hauteur d’épaules (Adv Tuck : dos plat, angle hanches ≥ 90°).',
      '- Tenue statique contrôlée (référence compétition ≥ 3 s).',
    );
  } else if (id.includes('handstand') || id.startsWith('hs-') || id.includes('hspu') || id.includes('pike-pushup')) {
    globalRules.push(
      'SPÉCIFIQUE HANDSTAND / HSPU :',
      '- Ouverture complète des épaules (oreilles encadrées par les biceps), bassin neutre sans dos banane, coudes verrouillés à 180°.',
      '- Pour HSPU / Pike : trajectoire en J contrôlée, contact doux du sommet du crâne sans rebond, retour complet verrouillé à 180° sans kipping ni poussée des pieds contre le mur.',
    );
  }

  return globalRules.join('\n');
}

export function enforceStrictVideoVerdict(
  result: AiVideoAnalysisResult,
): AiVideoAnalysisResult {
  const failedItems = result.checklistFindings.filter((item) => !item.passed);
  const failedCount = failedItems.length;

  let verdict: AiVideoAnalysisResult['verdict'] = result.verdict;
  if (failedCount >= 2) {
    verdict = 'no_rep';
  } else if (failedCount === 1) {
    const failedText = `${failedItems[0].criterion} ${failedItems[0].observation}`;
    if (CORE_CRITERION_RE.test(failedText)) {
      verdict = 'no_rep';
    } else if (verdict === 'clean') {
      verdict = 'borderline';
    }
  }

  const proposedActions =
    verdict === 'clean'
      ? result.proposedActions
      : result.proposedActions.filter((action) => action.type !== 'add_strict_pr');

  return {
    ...result,
    verdict,
    proposedActions,
  };
}

export async function analyzeExerciseVideo(
  apiKey: string,
  input: AnalyzeVideoRequest,
): Promise<AiVideoAnalysisResult> {
  const checklistText = input.cleanRepChecklist
    .map((item, idx) => `${idx + 1}. ${item}`)
    .join('\n');
  const rubricText = buildExerciseJudgingRubric(input.exerciseId);

  const promptText = `Analyse cette séquence d'images clés extraite d'une vidéo d'entraînement.

Exercice sélectionné : ${input.exerciseName} (ID : ${input.exerciseId})
Poids de corps : ${input.bodyweightKg ?? 67.5} kg | Charge additionnelle : ${input.loadKg ?? 0} kg
Notes athlète : ${input.athleteNotes?.trim() || 'Aucune'}

${rubricText}

Critères Rep CLEAN à vérifier un par un :
${checklistText}

Si ET SEULEMENT SI verdict === "clean" avec haute certitude visuelle sur une perf notable, tu peux proposer add_strict_pr (sinon proposedActions: []).

${VALID_ACTION_TYPES_SPEC}

Format JSON EXACT attendu :
{
  "exerciseId": "${input.exerciseId}",
  "verdict": "clean" | "no_rep" | "borderline",
  "confidence": 0.0 à 1.0,
  "checklistFindings": [
    { "criterion": "string <=180", "passed": true/false, "observation": "Frame #k à X.Xs : constat précis <=260" }
  ],
  "technicalPoints": ["2 à 4 points concrets <=260 car. chacun"],
  "correctiveDrills": ["1 à 4 exercices correctifs courts <=220 car. chacun"],
  "summary": "synthèse claire <=500 car.",
  "proposedActions": []
}`;

  const parts: Part[] = [
    { text: promptText },
    ...input.frames.flatMap((frame, idx) => [
      { text: `Frame #${idx + 1} à ${frame.timestampSec.toFixed(1)} s` },
      {
        inlineData: {
          mimeType: frame.mimeType,
          data: frame.base64Data,
        },
      },
    ]),
  ];

  const rawResult = await callStructuredGemini(
    apiKey,
    {
      systemInstruction: BASE_COACH_SYSTEM_PROMPT,
      parts,
      temperature: 0.05,
      models: GEMINI_VISION_MODEL_CANDIDATES,
      timeoutMs: 24_000,
      totalTimeoutMs: 62_000,
      maxOutputTokens: 1600,
    },
    AiVideoAnalysisResultSchema,
    (raw) => normalizeVideoAnalysisCandidate(raw, input.exerciseId),
  );
  return enforceStrictVideoVerdict(rawResult);
}

export async function runCoachChat(
  apiKey: string,
  input: CoachChatRequest,
): Promise<AiCoachResponse> {
  const { context } = input;
  const equipmentList = context.equipmentProfiles
    .map((p) => `- ${p.id} : ${p.name} (${p.presetType})`)
    .join('\n');
  const goalsList = context.goals
    .map(
      (g) =>
        `- ${g.category} (${g.title}) : actuel ${g.currentValue} ${g.unit} (${g.currentLabel}) | 6m ${g.target6mRealistic} | 1an ${g.target1yRealistic}`,
    )
    .join('\n');
  const prList = (context.personalRecords ?? [])
    .slice(0, 12)
    .map(
      (pr) =>
        `- ${pr.exerciseName} (${pr.exerciseId}): ${pr.value} ${pr.unit} ${pr.isStrict ? 'STRICT' : 'non strict'}`,
    )
    .join('\n');
  const scheduleSummary = context.weeklySchedule
    ? context.weeklySchedule.days
        .map((d) => `${d.dayLabel}: ${d.sessionType}${d.unavailable ? ' (indispo)' : ''}`)
        .join(' | ')
    : 'Non renseigné';
  const climbingSummary = (context.recentClimbingLogs ?? [])
    .slice(0, 5)
    .map(
      (c) =>
        `${c.loggedAt.slice(0, 10)}: ${c.dominantStyle}, RPE ${c.intensityRpe}, doigts=${c.fingersState}, coudes=${c.elbowsState}`,
    )
    .join('\n');
  const checkinSummary = (context.recentCheckins ?? [])
    .slice(0, 5)
    .map(
      (c) =>
        `${c.loggedAt.slice(0, 10)}: énergie ${c.energyScore}/5, mode=${c.computedMode}, ép=${c.anteriorShoulders}, cou=${c.elbowsBiceps}, poi=${c.wrists}, doi=${c.fingersForearms}`,
    )
    .join('\n');
  const historyText = (input.history ?? [])
    .slice(-8)
    .map((h) => `${h.role === 'user' ? 'Athlète' : 'Coach'}: ${h.content}`)
    .join('\n');

  const cycleSummary = context.trainingCycle
    ? `${context.trainingCycle.name} (${context.trainingCycle.lengthDays} j, mode=${context.trainingCycle.adaptationMode}, début=${context.trainingCycle.startDate}) : ` +
      context.trainingCycle.slots
        .map(
          (s, i) =>
            `J${i + 1}=${s.unavailable ? 'indispo' : s.kind === 'template' ? (s.templateId ?? 'template') : s.kind}`,
        )
        .join(' | ')
    : scheduleSummary;
  const templatesSummary = (context.workoutTemplates ?? [])
    .map((t) => `- ${t.id} (${t.category}, ${t.durationMin}m) : ${t.name} [${t.blocksSummary}]`)
    .join('\n');
  const activePoolText = (context.activeExerciseIds ?? []).length
    ? (context.activeExerciseIds ?? []).join(', ')
    : 'Non renseigné';

  const promptText = `Contexte actuel de l'athlète :
- Profil : ${context.profile.displayName}, ${context.profile.currentWeightKg} kg, bloc actif=${context.profile.activeBlock}, matériel actif=${context.profile.activeEquipmentProfileId}, Bonus #6=${context.profile.bonusSessionEnabled ? `ON (${context.profile.bonusModule})` : 'OFF'}, semaines depuis deload=${context.profile.weeksSinceDeload}/${context.profile.deloadIntervalWeeks}, deload actif=${context.profile.deloadActive}
- Note sensibilité doigts : ${context.profile.climbingFingerSensitivityNote}
- Cycle actif : ${cycleSummary}
- Séances types disponibles :
${templatesSummary || 'Aucune'}
- Pool d’exercices actifs (focus) : ${activePoolText}
- Profils matériel disponibles :
${equipmentList}
- Objectifs :
${goalsList}
- Records récents :
${prList || 'Aucun'}
- Bloc escalade récent :
${climbingSummary || 'Aucun'}
- Check-ins tendineux récents :
${checkinSummary || 'Aucun'}
- Résumé séances récentes : ${context.recentSessionsSummary || 'Aucun'}

Historique récent de la conversation :
${historyText || 'Premier message'}

Message de l'athlète :
"${input.message}"

${VALID_ACTION_TYPES_SPEC}

Format JSON EXACT attendu :
{
  "reply": "réponse coach claire, précise et actionnable (max 2000 car.)",
  "reasoningTag": "recovery" | "progression" | "equipment" | "skill_technique" | "general",
  "proposedActions": []
}`;

  return callStructuredGemini(
    apiKey,
    {
      systemInstruction: BASE_COACH_SYSTEM_PROMPT,
      parts: [{ text: promptText }],
      temperature: 0.25,
    },
    AiCoachResponseSchema,
  );
}

export async function generateCycleReview(
  apiKey: string,
  input: CycleReviewRequest,
): Promise<AiCycleReview> {
  const label =
    input.cycleLabel ??
    `Cycle (sem. ${input.profile.weeksSinceDeload}/${input.profile.deloadIntervalWeeks})`;

  const sessionsDigest = input.workoutSessions
    .slice(0, 20)
    .map((s) => {
      const cleanSets = s.exercises.reduce(
        (acc, block) => acc + block.sets.filter((st) => !st.isWarmup && st.isClean).length,
        0,
      );
      const totalWorkSets = s.exercises.reduce(
        (acc, block) => acc + block.sets.filter((st) => !st.isWarmup).length,
        0,
      );
      return `- ${s.scheduledDate} ${s.sessionType} (mode=${s.mode}, deload=${s.isDeload}, feedback=${s.postFeedback ?? 'n/a'}, clean=${cleanSets}/${totalWorkSets})`;
    })
    .join('\n');

  const climbingDigest = input.climbingLogs
    .slice(0, 16)
    .map(
      (c) =>
        `- ${c.loggedAt.slice(0, 10)}: ${c.dominantStyle}, ${c.durationMin}min, RPE ${c.intensityRpe}, doigts=${c.fingersState}, coudes=${c.elbowsState}`,
    )
    .join('\n');

  const checkinsDigest = input.tendonCheckins
    .slice(0, 16)
    .map(
      (c) =>
        `- ${c.loggedAt.slice(0, 10)}: énergie ${c.energyScore}/5, mode=${c.computedMode}, ép=${c.anteriorShoulders}, cou=${c.elbowsBiceps}, poi=${c.wrists}, doi=${c.fingersForearms}`,
    )
    .join('\n');

  const goalsDigest = input.goals
    .map(
      (g) =>
        `- ${g.category}: actuel ${g.currentValue} ${g.unit} vs 6m ${g.target6mRealistic} / 1an ${g.target1yRealistic}`,
    )
    .join('\n');

  const prsDigest = input.personalRecords
    .slice(0, 20)
    .map(
      (pr) =>
        `- ${pr.exerciseName}: ${pr.value} ${pr.unit} (${pr.isStrict ? 'strict' : 'non strict'}${pr.aiVideoVerified ? ', vérifié vidéo' : ''})`,
    )
    .join('\n');

  const promptText = `Réalise un bilan complet et actionnable de ce cycle d'entraînement (${label}).

Profil : ${input.profile.displayName}, ${input.profile.currentWeightKg} kg, bloc actif=${input.profile.activeBlock}, semaines depuis deload=${input.profile.weeksSinceDeload}/${input.profile.deloadIntervalWeeks}.

Objectifs :
${goalsDigest}

Séances réalisées :
${sessionsDigest || 'Peu de séances enregistrées pour ce cycle.'}

Séances d'escalade (bloc) :
${climbingDigest || 'Aucune'}

Check-ins tendineux :
${checkinsDigest || 'Aucun'}

Records enregistrés :
${prsDigest || 'Aucun'}

Analyse l'équilibre Push/Pull, les signaux tendineux (épaules, coudes, poignets, doigts/bloc), les points forts, les plateaux ou risques de surcharge, puis recommande le prochain bloc optimal. Propose 0 à 4 actions concrètes (ex: set_block, trigger_deload, update_goal_current, set_bonus_module).

${VALID_ACTION_TYPES_SPEC}

Format JSON EXACT attendu :
{
  "cycleLabel": "${label.slice(0, 80)}",
  "highlights": ["1 à 6 points positifs <=240 car."],
  "plateausOrRisks": ["0 à 6 plateaux ou risques <=240 car."],
  "pushPullBalance": "bilan équilibre push/pull <=360 car.",
  "tendonSummary": "bilan tendineux + escalade <=360 car.",
  "recommendedBlock": "planche_hspu" | "streetlifting" | "balanced" | "peak_test",
  "summary": "résumé exécutif <=1200 car.",
  "proposedActions": []
}`;

  return callStructuredGemini(
    apiKey,
    {
      systemInstruction: BASE_COACH_SYSTEM_PROMPT,
      parts: [{ text: promptText }],
      temperature: 0.2,
    },
    AiCycleReviewSchema,
  );
}

export const CompareFormRequestSchema = z.object({
  exerciseId: z.string().min(1).max(120),
  exerciseName: z.string().min(1).max(120),
  cleanRepChecklist: z.array(z.string().max(220)).min(1).max(8),
  beforeLabel: z.string().min(1).max(80),
  afterLabel: z.string().min(1).max(80),
  beforeFrames: z.array(VideoKeyframeInputSchema).min(2).max(8),
  afterFrames: z.array(VideoKeyframeInputSchema).min(2).max(8),
});
export type CompareFormRequest = z.infer<typeof CompareFormRequestSchema>;

export async function compareExerciseForm(
  apiKey: string,
  input: CompareFormRequest,
): Promise<AiFormComparisonResult> {
  const checklistText = input.cleanRepChecklist.map((c, i) => `${i + 1}. ${c}`).join('\n');

  const parts: Part[] = [
    {
      text: `Compare l'évolution technique sur "${input.exerciseName}" (id: "${input.exerciseId}") entre la vidéo AVANT (${input.beforeLabel}) et la vidéo APRÈS (${input.afterLabel}).

Critères Rep Clean de référence :
${checklistText}

Les images sont fournies dans l'ordre chronologique : d'abord le lot AVANT, puis le lot APRÈS.

Renvoie EXCLUSIVEMENT du JSON valide correspondant à ce format EXACT :
{
  "exerciseId": "${input.exerciseId}",
  "overallTrend": "improved" | "stable" | "regressed",
  "scoreBefore": 0..100,
  "scoreAfter": 0..100,
  "improvements": ["0 à 5 progrès techniques observés <=260 car."],
  "remainingFixes": ["0 à 5 points encore perfectibles <=260 car."],
  "nextCue": "consigne prioritaire courte <=240 car.",
  "summary": "synthèse motivante et précise de l'évolution <=600 car."
}`,
    },
    { text: `--- LOT AVANT (${input.beforeLabel}) ---` },
  ];

  for (const frame of input.beforeFrames) {
    parts.push({ text: `AVANT t=${frame.timestampSec.toFixed(1)}s` });
    parts.push({
      inlineData: {
        mimeType: frame.mimeType,
        data: frame.base64Data,
      },
    });
  }

  parts.push({ text: `--- LOT APRÈS (${input.afterLabel}) ---` });
  for (const frame of input.afterFrames) {
    parts.push({ text: `APRÈS t=${frame.timestampSec.toFixed(1)}s` });
    parts.push({
      inlineData: {
        mimeType: frame.mimeType,
        data: frame.base64Data,
      },
    });
  }

  return callStructuredGemini(
    apiKey,
    {
      systemInstruction: BASE_COACH_SYSTEM_PROMPT,
      parts,
      temperature: 0.15,
      models: GEMINI_VISION_MODEL_CANDIDATES,
      timeoutMs: 22_000,
      totalTimeoutMs: 55_000,
      maxOutputTokens: 1600,
    },
    AiFormComparisonResultSchema,
  );
}

export const SUPPORTED_AUDIO_MIME_TYPES = [
  'audio/mp4',
  'audio/m4a',
  'audio/webm',
  'audio/ogg',
  'audio/wav',
  'audio/aac',
  'audio/mpeg',
  'audio/mp3',
  'audio/flac',
] as const;

export const TranscribeAudioRequestSchema = z.object({
  audioBase64: z.string().min(100).max(8_000_000),
  mimeType: z.enum(SUPPORTED_AUDIO_MIME_TYPES),
  languageHint: z.string().max(16).optional(),
});
export type TranscribeAudioRequest = z.infer<typeof TranscribeAudioRequestSchema>;

export const TranscribeAudioResponseSchema = z.object({
  transcript: z.string().max(4000),
});
export type TranscribeAudioResponse = z.infer<typeof TranscribeAudioResponseSchema>;

export async function transcribeWorkoutAudio(
  apiKey: string,
  input: TranscribeAudioRequest,
): Promise<TranscribeAudioResponse> {
  const langLabel = input.languageHint?.trim() || 'fr-FR';
  const prompt = `Transcris fidèlement cette dictée vocale sportive (${langLabel}) en français.

Contexte : Streetlifting, Calisthenics et Escalade (bloc).
Consignes strictes :
- Conserve EXACTEMENT les chiffres, répétitions, durées et charges (ex. "4×4 à 32,5 kg", "3×10s", "5-4-4", "1h15", "RPE 8,5", "PDC").
- Orthographie proprement les termes techniques : Muscle-Up, tractions lestées, dips lestés, Adv Tuck Planche, Tuck Planche, Planche Lean, PPPU, Pike Push-Ups, Chest-to-Wall HSPU, Handstand, Front Lever, L-Sit, Dragon Flag, Dead Hang, suspensions, montée progressive, top set, dévers, dalle, bloc, poulies, no-rep, kipping, clean.
- N'invente rien et n'ajoute aucun commentaire. Si l'audio est vide ou inaudible, renvoie { "transcript": "" }.
- Renvoie EXCLUSIVEMENT du JSON valide : { "transcript": "texte transcrit <= 4000 car." }`;

  return callStructuredGemini(
    apiKey,
    {
      systemInstruction: BASE_COACH_SYSTEM_PROMPT,
      parts: [
        { text: prompt },
        {
          inlineData: {
            mimeType: input.mimeType,
            data: input.audioBase64,
          },
        },
      ],
      temperature: 0.05,
      models: GEMINI_VISION_MODEL_CANDIDATES,
      timeoutMs: 18_000,
      totalTimeoutMs: 42_000,
      maxOutputTokens: 1024,
    },
    TranscribeAudioResponseSchema,
    (raw) => {
      if (typeof raw !== 'object' || raw === null) return raw;
      const obj = raw as Record<string, unknown>;
      const text = typeof obj.transcript === 'string' ? obj.transcript.trim().slice(0, 4000) : '';
      return { transcript: text };
    },
  );
}

export const ParseWorkoutLogRequestSchema = z.object({
  transcript: z.string().trim().min(5).max(4000),
  durationMinHint: z.number().int().min(1).max(240).optional(),
  launchedTemplateId: z.string().max(120).optional(),
  launchedSessionTitle: z.string().max(140).optional(),
  activeExerciseIds: z.array(z.string().max(120)).max(120).optional(),
  templates: z
    .array(
      z.object({
        id: z.string().max(120),
        name: z.string().max(100),
        shortName: z.string().max(40),
        baseSessionType: z.string().max(40),
        exerciseIds: z.array(z.string().max(120)).max(20),
      }),
    )
    .max(30)
    .optional(),
});
export type ParseWorkoutLogRequest = z.infer<typeof ParseWorkoutLogRequestSchema>;

const EXERCISE_ALIAS_TO_ID: Record<string, string> = {
  'weighted-pullups': 'weighted-pullup',
  'weighted-pull-up': 'weighted-pullup',
  'pullup-weighted': 'weighted-pullup',
  'tractions-lestees': 'weighted-pullup',
  'traction-lestee': 'weighted-pullup',
  'traction-lest': 'weighted-pullup',
  'tractions-pdc': 'bw-pullup-volume',
  'traction-pdc': 'bw-pullup-volume',
  'pullups-bw': 'bw-pullup-volume',
  'pullup-bw': 'bw-pullup-volume',
  'tractions': 'bw-pullup-volume',
  'traction': 'bw-pullup-volume',
  'weighted-chinups': 'weighted-chinup',
  'chin-up': 'weighted-chinup',
  'chinup': 'weighted-chinup',
  'tractions-supination': 'weighted-chinup',
  'archer-pullups': 'archer-pullup',
  'traction-archee': 'archer-pullup',
  'tractions-archees': 'archer-pullup',
  'one-arm-pullup': 'band-one-arm-pullup',
  'assisted-one-arm-pullup': 'band-one-arm-pullup',
  'traction-1-bras': 'band-one-arm-pullup',
  'traction-un-bras': 'band-one-arm-pullup',
  'oap': 'band-one-arm-pullup',
  'weighted-dips': 'weighted-dip',
  'dips-lestes': 'weighted-dip',
  'dip-leste': 'weighted-dip',
  'dips': 'weighted-dip',
  'dip': 'weighted-dip',
  'ring-dip': 'ring-dip-strict',
  'ring-dips': 'ring-dip-strict',
  'muscle-up': 'strict-muscle-up',
  'muscle-ups': 'strict-muscle-up',
  'strict-mu': 'strict-muscle-up',
  'mu': 'strict-muscle-up',
  'mu-strict': 'strict-muscle-up',
  'weighted-mu': 'weighted-muscle-up',
  'muscle-up-leste': 'weighted-muscle-up',
  'muscle-ups-lestes': 'weighted-muscle-up',
  'high-pull': 'mu-explosive-high-pull',
  'high-pulls': 'mu-explosive-high-pull',
  'tirage-haut': 'mu-explosive-high-pull',
  'planche-lean': 'wall-toe-planche-lean',
  'wall-planche-lean': 'wall-toe-planche-lean',
  'lean-planche': 'wall-toe-planche-lean',
  'tuck-planche': 'tuck-planche-hold',
  'adv-tuck': 'adv-tuck-planche',
  'advanced-tuck': 'adv-tuck-planche',
  'advanced-tuck-planche': 'adv-tuck-planche',
  'adv-tuck-planche-hold': 'adv-tuck-planche',
  'tuck-planche-pu': 'tuck-planche-pushup',
  'tuck-planche-pushups': 'tuck-planche-pushup',
  'tuck-pu': 'tuck-planche-pushup',
  'pppu': 'pseudo-planche-pushup',
  'pseudo-planche-pushups': 'pseudo-planche-pushup',
  'pike-pushup': 'elevated-pike-pushup',
  'pike-pushups': 'elevated-pike-pushup',
  'pike-pu': 'elevated-pike-pushup',
  'hspu': 'chest-to-wall-hspu',
  'wall-hspu': 'chest-to-wall-hspu',
  'ctw-hspu': 'chest-to-wall-hspu',
  'handstand': 'freestanding-handstand',
  'handstand-libre': 'freestanding-handstand',
  'hs': 'freestanding-handstand',
  'hs-libre': 'freestanding-handstand',
  'hs-dos-mur': 'hs-back-to-wall',
  'hs-ventre-mur': 'hs-chest-to-wall-line',
  'tuck-hs': 'hs-tuck-hold',
  'tuck-handstand': 'hs-tuck-hold',
  'front-lever': 'fl-tuck-hold-bonus',
  'tuck-front-lever': 'fl-tuck-hold-bonus',
  'fl': 'fl-tuck-hold-bonus',
  'fl-tuck': 'fl-tuck-hold-bonus',
  'dead-hang': 'active-dead-hang',
  'active-hang': 'active-dead-hang',
  'suspension': 'active-dead-hang',
  'suspensions': 'active-dead-hang',
  'l-sit': 'abs-lsit-floor',
  'lsit': 'abs-lsit-floor',
  'l-sit-sol': 'abs-lsit-floor',
  'l-sit-barre': 'abs-bar-lsit',
  'lsit-barre': 'abs-bar-lsit',
  'dragon-flag': 'abs-dragon-flag',
  'hollow': 'hollow-body-hold',
  'hollow-body': 'hollow-body-hold',
  'montees-jambes': 'abs-leg-raises',
  'montees-de-jambes': 'abs-leg-raises',
  'leg-raise': 'abs-leg-raises',
  'leg-raises': 'abs-leg-raises',
  'planche-gauche': 'abs-side-plank-left',
  'planche-cote-gauche': 'abs-side-plank-left',
  'planche-droite': 'abs-side-plank-right',
  'planche-cote-droite': 'abs-side-plank-right',
  'planche-face': 'abs-front-plank',
  'planche-abdos': 'abs-front-plank',
  'gainage': 'abs-front-plank',
  'russian-twist': 'abs-russian-twists',
  'russian-twists': 'abs-russian-twists',
  'boat-hold': 'abs-boat-hold',
  'bateau': 'abs-boat-hold',
};

const MATCH_STOPWORDS = new Set([
  'de',
  'du',
  'des',
  'la',
  'le',
  'les',
  'en',
  'au',
  'aux',
  'et',
  'ou',
  'sur',
  'a',
  'pour',
  'par',
  'avec',
  'sans',
]);

function normalizeTokenText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function tokenizeNormalized(raw: string): string[] {
  return normalizeTokenText(raw)
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !MATCH_STOPWORDS.has(tok));
}

function buildExerciseMatchTokens(ex: Exercise): Set<string> {
  const combined = [
    ex.id.replace(/-/g, ' '),
    ex.shortName,
    ex.name,
    ex.standardName ?? '',
  ].join(' ');
  return new Set(tokenizeNormalized(combined));
}

const EXERCISE_TOKEN_INDEX = EXERCISE_CATALOG.map((exercise) => ({
  exercise,
  tokens: buildExerciseMatchTokens(exercise),
  shortNorm: normalizeTokenText(exercise.shortName),
  standardNorm: normalizeTokenText(exercise.standardName ?? ''),
}));

export function resolveExerciseCandidate(rawId: string, rawName?: string): Exercise | null {
  const trimmedId = rawId.trim();
  if (trimmedId) {
    const exact = CATALOG_BY_ID.get(trimmedId);
    if (exact) return exact;
  }

  for (const candidate of [trimmedId, rawName?.trim() ?? '']) {
    if (!candidate) continue;
    const norm = normalizeTokenText(candidate);
    if (!norm) continue;
    const slug = norm.replace(/\s+/g, '-');
    const aliasId = EXERCISE_ALIAS_TO_ID[slug];
    if (aliasId) {
      const aliased = CATALOG_BY_ID.get(aliasId);
      if (aliased) return aliased;
    }
    const directSlugMatch = CATALOG_BY_ID.get(slug);
    if (directSlugMatch) return directSlugMatch;
  }

  const queryNorm = normalizeTokenText(`${trimmedId.replace(/-/g, ' ')} ${rawName ?? ''}`);
  const queryTokens = Array.from(new Set(tokenizeNormalized(queryNorm)));
  if (queryTokens.length === 0) return null;

  let best: { exercise: Exercise; score: number } | null = null;
  for (const entry of EXERCISE_TOKEN_INDEX) {
    let matched = 0;
    for (const tok of queryTokens) {
      if (entry.tokens.has(tok)) {
        matched += 1;
      } else if (tok.length >= 4) {
        const singular = tok.endsWith('s') ? tok.slice(0, -1) : tok;
        for (const exTok of entry.tokens) {
          const exSing = exTok.length >= 4 && exTok.endsWith('s') ? exTok.slice(0, -1) : exTok;
          if (singular === exSing) {
            matched += 1;
            break;
          }
        }
      }
    }
    if (matched === 0) continue;

    const queryCoverage = matched / queryTokens.length;
    const dice = (2 * matched) / (queryTokens.length + entry.tokens.size);
    const nameContainsBonus =
      (entry.shortNorm && queryNorm.includes(entry.shortNorm)) ||
      (entry.standardNorm && queryNorm.includes(entry.standardNorm))
        ? 0.25
        : 0;
    const score = Math.max(queryCoverage * 0.85, dice) + nameContainsBonus;

    if (score >= 0.6 && (!best || score > best.score)) {
      best = { exercise: entry.exercise, score };
    }
  }

  return best?.exercise ?? null;
}

function coerceInt(val: unknown, fallback: number, min: number, max: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function coerceFloat(val: unknown, min: number, max: number): number | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return undefined;
  return Math.min(max, Math.max(min, Math.round(n * 10) / 10));
}

export function normalizeParsedWorkoutLogCandidate(
  raw: unknown,
  durationMinHint?: number,
): unknown {
  if (typeof raw !== 'object' || raw === null) return raw;
  const obj = raw as Record<string, unknown>;

  const kind = obj.kind === 'climbing' ? 'climbing' : 'workout';
  const validSessionTypes = new Set([
    'pull_force_mu',
    'push_1_planche_hspu',
    'push_2_planche_dips',
    'bonus_6',
    'climbing',
    'rest',
  ]);
  const inferredSessionType =
    typeof obj.inferredSessionType === 'string' && validSessionTypes.has(obj.inferredSessionType)
      ? obj.inferredSessionType
      : kind === 'climbing'
        ? 'climbing'
        : 'bonus_6';

  const validFeedback = new Set(['too_easy', 'calibrated', 'too_hard']);
  const postFeedback =
    typeof obj.postFeedback === 'string' && validFeedback.has(obj.postFeedback)
      ? obj.postFeedback
      : 'calibrated';

  const rawExercises = Array.isArray(obj.exercises) ? obj.exercises : [];
  const exercises = rawExercises
    .map((entry) => {
      if (typeof entry !== 'object' || entry === null) return null;
      const exObj = entry as Record<string, unknown>;
      const rawExId = typeof exObj.exerciseId === 'string' ? exObj.exerciseId.trim() : '';
      const rawExName = typeof exObj.exerciseName === 'string' ? exObj.exerciseName.trim() : '';
      const resolved = resolveExerciseCandidate(rawExId, rawExName);
      if (!resolved) return null;

      const rawSets = Array.isArray(exObj.sets) ? exObj.sets : [];
      const sets = rawSets
        .map((s) => {
          if (typeof s !== 'object' || s === null) return null;
          const setObj = s as Record<string, unknown>;
          const loadKg = coerceFloat(setObj.loadKg, 0, 200);
          const rawRpe = coerceFloat(setObj.rpe, 1, 10);
          const rpe = rawRpe !== undefined ? Math.round(rawRpe * 2) / 2 : undefined;
          const notes =
            typeof setObj.notes === 'string' && setObj.notes.trim()
              ? setObj.notes.trim().slice(0, 180)
              : undefined;
          return {
            ...(loadKg !== undefined ? { loadKg } : {}),
            repsOrSec: coerceInt(setObj.repsOrSec, 1, 1, 300),
            isClean: typeof setObj.isClean === 'boolean' ? setObj.isClean : true,
            ...(rpe !== undefined ? { rpe } : {}),
            ...(notes ? { notes } : {}),
          };
        })
        .filter((s): s is NonNullable<typeof s> => s !== null)
        .slice(0, 12);

      if (sets.length === 0) return null;

      // Auto-promote bodyweight variants to their weighted counterpart when a load > 0 is reported.
      const hasAddedLoad = sets.some((s) => (s.loadKg ?? 0) > 0);
      let finalExercise = resolved;
      if (hasAddedLoad) {
        if (resolved.id === 'strict-muscle-up' || resolved.id === 'mu-band-strict') {
          finalExercise = CATALOG_BY_ID.get('weighted-muscle-up') ?? resolved;
        } else if (resolved.id === 'bw-pullup-volume' || resolved.id === 'explosive-pullup-bw') {
          finalExercise = CATALOG_BY_ID.get('weighted-pullup') ?? resolved;
        }
      }

      const circuitLabel =
        typeof exObj.circuitLabel === 'string' && exObj.circuitLabel.trim()
          ? exObj.circuitLabel.trim().slice(0, 60)
          : undefined;

      return {
        exerciseId: finalExercise.id,
        exerciseName: finalExercise.shortName.slice(0, 120),
        ...(circuitLabel ? { circuitLabel } : {}),
        sets,
      };
    })
    .filter((ex): ex is NonNullable<typeof ex> => ex !== null)
    .slice(0, 16);

  let climbingLog: Record<string, unknown> | undefined;
  if (kind === 'climbing' && typeof obj.climbingLog === 'object' && obj.climbingLog !== null) {
    const cl = obj.climbingLog as Record<string, unknown>;
    const validStyles = new Set(['overhang_physical', 'mixed', 'slab_technical']);
    const validLights = new Set(['green', 'yellow', 'red']);
    climbingLog = {
      durationMin: coerceInt(cl.durationMin ?? obj.durationMin ?? durationMinHint, 90, 15, 300),
      intensityRpe: coerceInt(cl.intensityRpe, 7, 1, 10),
      dominantStyle:
        typeof cl.dominantStyle === 'string' && validStyles.has(cl.dominantStyle)
          ? cl.dominantStyle
          : 'mixed',
      fingersState:
        typeof cl.fingersState === 'string' && validLights.has(cl.fingersState)
          ? cl.fingersState
          : 'green',
      elbowsState:
        typeof cl.elbowsState === 'string' && validLights.has(cl.elbowsState)
          ? cl.elbowsState
          : 'green',
      ...(typeof cl.notes === 'string' && cl.notes.trim()
        ? { notes: cl.notes.trim().slice(0, 400) }
        : {}),
    };
  }

  return {
    kind,
    ...(typeof obj.inferredTemplateId === 'string' && obj.inferredTemplateId.trim()
      ? { inferredTemplateId: obj.inferredTemplateId.trim().slice(0, 120) }
      : {}),
    inferredSessionType,
    inferredTitle:
      typeof obj.inferredTitle === 'string' && obj.inferredTitle.trim()
        ? obj.inferredTitle.trim().slice(0, 120)
        : kind === 'climbing'
          ? 'Escalade (bloc)'
          : 'Séance libre',
    differsFromLaunched: Boolean(obj.differsFromLaunched),
    detectionNote:
      typeof obj.detectionNote === 'string' && obj.detectionNote.trim()
        ? obj.detectionNote.trim().slice(0, 320)
        : 'Séance déduite depuis ton résumé.',
    durationMin: coerceInt(
      climbingLog ? climbingLog.durationMin : (obj.durationMin ?? durationMinHint),
      kind === 'climbing' ? 90 : 60,
      kind === 'climbing' ? 15 : 5,
      240,
    ),
    postFeedback,
    ...(typeof obj.summaryNotes === 'string' && obj.summaryNotes.trim()
      ? { summaryNotes: obj.summaryNotes.trim().slice(0, 1000) }
      : {}),
    exercises,
    ...(climbingLog ? { climbingLog } : {}),
  };
}

function buildCompactCatalogIndex(activeExerciseIds?: string[]): string {
  const activeSet = new Set(activeExerciseIds ?? []);
  const ordered = [...EXERCISE_CATALOG].sort(
    (a, b) => Number(activeSet.has(b.id)) - Number(activeSet.has(a.id)),
  );
  return ordered
    .map((ex) => {
      const tag =
        ex.metricType === 'weighted_reps'
          ? 'lesté'
          : ex.metricType === 'isometric_sec'
            ? 'iso'
            : 'pdc';
      const star = activeSet.has(ex.id) ? '★ ' : '';
      const std = ex.standardName && ex.standardName !== ex.shortName ? ` | ${ex.standardName}` : '';
      return `- ${star}${ex.id} | ${ex.shortName}${std} [${tag}]`;
    })
    .join('\n');
}

export async function parseWorkoutLogWithAi(
  apiKey: string,
  input: ParseWorkoutLogRequest,
): Promise<ParsedWorkoutLogResult> {
  const templatesList = (input.templates ?? [])
    .map(
      (t) =>
        `- ${t.id} : "${t.name}" (${t.baseSessionType}) [exos: ${t.exerciseIds.join(', ')}]`,
    )
    .join('\n');
  const catalogIndex = buildCompactCatalogIndex(input.activeExerciseIds);

  const prompt = `Transforme ce compte-rendu d'entraînement dicté ou écrit en journal structuré complet.

Séance initialement lancée (peut être DIFFÉRENTE de ce que l'athlète a vraiment fait !) :
- ID template lancé : ${input.launchedTemplateId || 'aucun'}
- Titre lancé : ${input.launchedSessionTitle || 'aucun'}
- Durée indicative chrono : ${input.durationMinHint ? `${input.durationMinHint} min` : 'non renseignée'}

Séances types connues :
${templatesList || 'Non fournies'}

Compte-rendu de l'athlète :
"""
${input.transcript}
"""

Catalogue complet d'exercices (utilise UNIQUEMENT ces IDs exacts ; ★ = exercices du pool focus actif à privilégier en cas d'ambiguïté) :
${catalogIndex}

Règles strictes d'interprétation du français oral :
1. Déduis la séance RÉELLEMENT effectuée (même si différente de celle lancée). Si c'est une séance d'escalade / bloc sans musculation principale, renvoie kind: "climbing" et remplis climbingLog (durationMin 15..300, intensityRpe entier 1..10).
2. Ne mentionne et n'invente JAMAIS un exercice absent du compte-rendu. Si l'athlète référence une séance type par son nom (ex. "j'ai fait ma Pull Force"), sers-toi des exercices de cette séance uniquement s'il dit l'avoir faite en entier.
3. Développe les notations orales françaises en vraies séries :
   - "4×5 à 35 kg", "4 fois 5 à 35" → 4 objets dans sets avec loadKg: 35, repsOrSec: 5.
   - "4 séries de 10 secondes", "3×10s" → 4/3 objets avec repsOrSec: 10.
   - "5-4-4" ou "5, 4, 4 reps" → 3 objets avec repsOrSec: 5, 4, 4.
   - "PDC" / "poids de corps" → loadKg: 0.
   - "1h15" → durationMin: 75, "1h45" → durationMin: 105.
   - "top set / montée progressive" → conserve la charge et les reps mentionnées (en distinguant éventuellement échauffement/back-off).
4. Si une charge > 0 kg est indiquée sur un Muscle-Up ou une traction, choisis l'ID lesté (weighted-muscle-up, weighted-pullup, weighted-dip).
5. Si plusieurs exercices s'enchaînent en circuit ("circuit 3 tours : X, Y, Z"), renseigne le même champ "circuitLabel" (ex. "Circuit Push") sur chacun de ces exercices contigus.
6. Distingue clairement "planche" calisthénie (tuck-planche-hold, adv-tuck-planche, wall-toe-planche-lean) de "planche abdos / gainage" (abs-front-plank, abs-side-plank-left, abs-side-plank-right).
7. Si l'athlète signale kipping, échec, amplitude courte ou "no rep", mets isClean: false sur les séries concernées.
8. Mets differsFromLaunched: true si la séance déduite ne correspond pas à celle initialement lancée, et explique pourquoi dans detectionNote.
9. Réponds EXCLUSIVEMENT en JSON valide respectant exactement :
{
  "kind": "workout" | "climbing",
  "inferredTemplateId": "string optionnel",
  "inferredSessionType": "pull_force_mu" | "push_1_planche_hspu" | "push_2_planche_dips" | "bonus_6" | "climbing" | "rest",
  "inferredTitle": "titre court clair <=120 car.",
  "differsFromLaunched": true/false,
  "detectionNote": "explication <=320 car.",
  "durationMin": 5..240,
  "postFeedback": "too_easy" | "calibrated" | "too_hard",
  "summaryNotes": "résumé des sensations <=1000 car.",
  "exercises": [
    {
      "exerciseId": "id valide",
      "exerciseName": "nom français clair",
      "circuitLabel": "string optionnel si en circuit",
      "sets": [
        { "loadKg": 0..200, "repsOrSec": 1..300, "isClean": true/false, "rpe": 1..10, "notes": "optionnel" }
      ]
    }
  ],
  "climbingLog": {
    "durationMin": 15..300,
    "intensityRpe": 1..10,
    "dominantStyle": "overhang_physical" | "mixed" | "slab_technical",
    "fingersState": "green" | "yellow" | "red",
    "elbowsState": "green" | "yellow" | "red",
    "notes": "optionnel"
  }
}`;

  return callStructuredGemini(
    apiKey,
    {
      systemInstruction: BASE_COACH_SYSTEM_PROMPT,
      parts: [{ text: prompt }],
      temperature: 0.1,
      models: GEMINI_MODEL_CANDIDATES,
      timeoutMs: 22_000,
      totalTimeoutMs: 55_000,
      maxOutputTokens: 3200,
    },
    ParsedWorkoutLogResultSchema,
    (raw) => normalizeParsedWorkoutLogCandidate(raw, input.durationMinHint),
  );
}


