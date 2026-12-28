import { describe, expect, it } from 'vitest';
import {
  GEMINI_VISION_MODEL_CANDIDATES,
  TranscribeAudioRequestSchema,
  buildExerciseJudgingRubric,
  enforceStrictVideoVerdict,
  normalizeParsedWorkoutLogCandidate,
  normalizeVideoAnalysisCandidate,
  resolveExerciseCandidate,
} from '../../server/ai-coach.js';
import {
  AiVideoAnalysisResultSchema,
  ParsedWorkoutLogResultSchema,
  type AiVideoAnalysisResult,
} from '../../src/domain/schemas.js';

function makeBaseResult(overrides: Partial<AiVideoAnalysisResult> = {}): AiVideoAnalysisResult {
  return {
    exerciseId: 'weighted-pullup',
    verdict: 'clean',
    confidence: 0.9,
    checklistFindings: [
      {
        criterion: 'Départ dead-hang bras tendus',
        passed: true,
        observation: 'Frame #2 à 0.4s : bras verrouillés à 180°.',
      },
      {
        criterion: 'Menton nettement au-dessus de la barre',
        passed: true,
        observation: 'Frame #11 à 3.0s : bas de la mâchoire visible au-dessus.',
      },
    ],
    technicalPoints: [
      'Trajectoire verticale maîtrisée.',
      'Gainage propre sur la montée.',
    ],
    correctiveDrills: ['Conserver le dead-hang actif 0,5 s en bas.'],
    summary: 'Répétition évaluée.',
    proposedActions: [
      {
        id: 'act-pr-1',
        type: 'add_strict_pr',
        label: 'Valider PR 40 kg',
        diffSummary: 'Ajoute 40 kg strict au mur des records.',
        payload: {
          exerciseId: 'weighted-pullup',
          value: 40,
          prMetricType: '1rm_kg',
        },
      },
    ],
    ...overrides,
  };
}

describe('enforceStrictVideoVerdict', () => {
  it('forces no_rep and strips add_strict_pr when chin-over-bar fails even if model says clean', () => {
    const result = enforceStrictVideoVerdict(
      makeBaseResult({
        verdict: 'clean',
        checklistFindings: [
          {
            criterion: 'Départ dead-hang bras tendus',
            passed: true,
            observation: 'Frame #2 à 0.4s : bras tendus.',
          },
          {
            criterion: 'Menton nettement au-dessus du bord supérieur de la barre',
            passed: false,
            observation: 'Frame #11 à 3.0s : menton reste au ras/sous la barre.',
          },
        ],
      }),
    );

    expect(result.verdict).toBe('no_rep');
    expect(result.proposedActions).toEqual([]);
  });

  it('forces no_rep when 2 or more checklist criteria fail', () => {
    const result = enforceStrictVideoVerdict(
      makeBaseResult({
        verdict: 'borderline',
        checklistFindings: [
          { criterion: 'Regard calme', passed: false, observation: 'Frame #10 : regarde vers le haut.' },
          { criterion: 'Tempo descente', passed: false, observation: 'Frame #16 : descente rapide.' },
        ],
      }),
    );

    expect(result.verdict).toBe('no_rep');
    expect(result.proposedActions).toEqual([]);
  });

  it('downgrades clean to borderline on a single non-core failure and strips add_strict_pr', () => {
    const result = enforceStrictVideoVerdict(
      makeBaseResult({
        verdict: 'clean',
        checklistFindings: [
          { criterion: 'Départ immobile', passed: true, observation: 'Frame #2 : ok.' },
          { criterion: 'Vitesse de descente', passed: false, observation: 'Frame #15 : un peu rapide.' },
        ],
      }),
    );

    expect(result.verdict).toBe('borderline');
    expect(result.proposedActions).toEqual([]);
  });

  it('preserves clean verdict and add_strict_pr only when every criterion passes', () => {
    const result = enforceStrictVideoVerdict(makeBaseResult());
    expect(result.verdict).toBe('clean');
    expect(result.proposedActions).toHaveLength(1);
  });

  it('prioritizes gemini-3.5-flash first and fast gemini-3.5-flash-lite second ahead of slower/congested models', () => {
    expect(GEMINI_VISION_MODEL_CANDIDATES[0]).toBe('gemini-3.5-flash');
    expect(GEMINI_VISION_MODEL_CANDIDATES[1]).toBe('gemini-3.5-flash-lite');
    expect(GEMINI_VISION_MODEL_CANDIDATES).not.toContain('gemini-3.5-pro');
  });

  it('normalizes oversized fields, drops invalid proposedActions, and keeps valid outputs schema-compliant', () => {
    const normalized = normalizeVideoAnalysisCandidate(
      {
        verdict: 'CLEAN',
        confidence: 1.4,
        checklistFindings: [
          {
            criterion: 'A'.repeat(240),
            passed: true,
            observation: 'B'.repeat(320),
          },
        ],
        technicalPoints: ['Un seul point'],
        correctiveDrills: [],
        summary: 'C'.repeat(600),
        proposedActions: [
          {
            id: 'bad-action',
            type: 'invented_invalid_type',
            label: 'Bad',
            diffSummary: 'Should be dropped cleanly',
            payload: {},
          },
        ],
      },
      'weighted-pullup',
    );
    const parsed = AiVideoAnalysisResultSchema.safeParse(normalized);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.confidence).toBe(1);
      expect(parsed.data.technicalPoints.length).toBeGreaterThanOrEqual(2);
      expect(parsed.data.correctiveDrills.length).toBeGreaterThanOrEqual(1);
      expect(parsed.data.summary.length).toBeLessThanOrEqual(500);
      expect(parsed.data.exerciseId).toBe('weighted-pullup');
      expect(parsed.data.proposedActions).toEqual([]);
    }
  });

  it('enforces exact official Streetlifting 90° dip standard and Front Lever static rubric', () => {
    const dipRubric = buildExerciseJudgingRubric('weighted-dip');
    expect(dipRubric).toMatch(/90°/);
    expect(dipRubric).toMatch(/humérus|parallèle/i);
    expect(dipRubric).toMatch(/NE JAMAIS exiger/i);

    const flRubric = buildExerciseJudgingRubric('fl-tuck-hold-bonus');
    expect(flRubric).toMatch(/FRONT LEVER/i);
    expect(flRubric).toMatch(/180°/);
    expect(flRubric).toMatch(/horizontale/i);
  });

  it('resolves aliases and French names cleanly via resolveExerciseCandidate', () => {
    expect(resolveExerciseCandidate('planche-lean')?.id).toBe('wall-toe-planche-lean');
    expect(resolveExerciseCandidate('weighted-pullups')?.id).toBe('weighted-pullup');
    expect(resolveExerciseCandidate('weighted-dips')?.id).toBe('weighted-dip');
    expect(resolveExerciseCandidate('', 'tractions lestées')?.id).toBe('weighted-pullup');
    expect(resolveExerciseCandidate('', 'dips lestés')?.id).toBe('weighted-dip');
    expect(resolveExerciseCandidate('dragon-flag')?.id).toBe('abs-dragon-flag');
    expect(resolveExerciseCandidate('unknown-xyz-999', 'exercice totalement fictif')).toBeNull();
  });

  it('auto-promotes weighted variants, preserves circuitLabel, and clamps climbing log fields', () => {
    const workoutNormalized = normalizeParsedWorkoutLogCandidate({
      kind: 'workout',
      inferredSessionType: 'pull_force_mu',
      inferredTitle: 'Pull lesté',
      detectionNote: 'Détectée.',
      durationMin: 70,
      postFeedback: 'calibrated',
      exercises: [
        {
          exerciseId: 'strict-muscle-up',
          exerciseName: 'MU',
          sets: [{ loadKg: 5, repsOrSec: 2, isClean: true, rpe: 8.3 }],
        },
        {
          exerciseId: 'bw-pullup-volume',
          exerciseName: 'Tractions',
          circuitLabel: 'Circuit Force',
          sets: [{ loadKg: 25, repsOrSec: 5, isClean: true, rpe: 3.2 }],
        },
      ],
    });
    const parsedWorkout = ParsedWorkoutLogResultSchema.parse(workoutNormalized);
    expect(parsedWorkout.exercises[0].exerciseId).toBe('weighted-muscle-up');
    expect(parsedWorkout.exercises[1].exerciseId).toBe('weighted-pullup');
    expect(parsedWorkout.exercises[1].circuitLabel).toBe('Circuit Force');
    expect(parsedWorkout.exercises[0].sets[0].rpe).toBe(8.5);
    expect(parsedWorkout.exercises[1].sets[0].rpe).toBe(3);

    const climbNormalized = normalizeParsedWorkoutLogCandidate({
      kind: 'climbing',
      inferredSessionType: 'climbing',
      inferredTitle: 'Bloc court',
      detectionNote: 'Escalade.',
      durationMin: 10,
      climbingLog: {
        durationMin: 10,
        intensityRpe: 7.6,
        dominantStyle: 'overhang_physical',
        fingersState: 'yellow',
        elbowsState: 'green',
        notes: 'X'.repeat(500),
      },
    });
    const parsedClimb = ParsedWorkoutLogResultSchema.parse(climbNormalized);
    expect(parsedClimb.climbingLog?.durationMin).toBe(15);
    expect(parsedClimb.climbingLog?.intensityRpe).toBe(8);
    expect(parsedClimb.climbingLog?.notes?.length).toBe(400);
    expect(parsedClimb.durationMin).toBe(15);
  });

  it('validates supported and rejects unsupported MIME types in TranscribeAudioRequestSchema', () => {
    expect(
      TranscribeAudioRequestSchema.safeParse({
        audioBase64: 'A'.repeat(200),
        mimeType: 'audio/mp4',
        languageHint: 'fr-FR',
      }).success,
    ).toBe(true);
    expect(
      TranscribeAudioRequestSchema.safeParse({
        audioBase64: 'A'.repeat(200),
        mimeType: 'audio/webm',
      }).success,
    ).toBe(true);
    expect(
      TranscribeAudioRequestSchema.safeParse({
        audioBase64: 'A'.repeat(200),
        mimeType: 'audio/webm;codecs=opus',
      }).success,
    ).toBe(false);
    expect(
      TranscribeAudioRequestSchema.safeParse({
        audioBase64: 'short',
        mimeType: 'audio/mp4',
      }).success,
    ).toBe(false);
  });
});
