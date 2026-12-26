import { describe, expect, it } from 'vitest';
import {
  GEMINI_VISION_MODEL_CANDIDATES,
  enforceStrictVideoVerdict,
  normalizeVideoAnalysisCandidate,
} from '../../server/ai-coach.js';
import {
  AiVideoAnalysisResultSchema,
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

  it('prioritizes fast vision models (gemini-3.5-flash) ahead of slower alternatives', () => {
    expect(GEMINI_VISION_MODEL_CANDIDATES[0]).toBe('gemini-3.5-flash');
    expect(GEMINI_VISION_MODEL_CANDIDATES).not.toContain('gemini-3.5-pro');
  });

  it('normalizes oversized fields and missing technical points/drills to satisfy schema', () => {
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
    }
  });
});
