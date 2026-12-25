import { roundToIncrement } from './calculators.js';
import type { SessionFeedback, TempoOrPauseTag } from './schemas.js';

export interface WeightedSetOutcome {
  actualReps: number;
  isClean: boolean;
  rpe?: number;
}

export interface WeightedProgressionInput {
  currentLoadKg: number;
  repRangeMin: number;
  repRangeMax: number;
  sets: WeightedSetOutcome[];
  consecutiveStalls: number;
  currentTempoTag: TempoOrPauseTag;
  isDip: boolean;
  incrementKg?: number;
  feedback?: SessionFeedback;
}

export interface WeightedProgressionResult {
  nextLoadKg: number;
  nextTargetReps: number;
  nextTempoTag: TempoOrPauseTag;
  nextConsecutiveStalls: number;
  progressedLoad: boolean;
  insertedTempoStep: boolean;
  rationale: string;
}

export interface SkillSetOutcome {
  actualValue: number;
  isClean: boolean;
  rpe?: number;
}

export interface SkillProgressionInput {
  currentTargetSecOrReps: number;
  repRangeMax: number;
  sets: SkillSetOutcome[];
  feedback?: SessionFeedback;
  currentAssistanceCue?: string;
}

export interface SkillProgressionResult {
  nextTarget: number;
  readyToAdvanceTier: boolean;
  nextAssistanceCue?: string;
  rationale: string;
}

export function applyFeedbackModifier(
  loadOrTarget: number,
  feedback: SessionFeedback,
  isLoad: boolean,
  incrementKg: number = 2.5,
): number {
  const safeValue = Number.isFinite(loadOrTarget) ? Math.max(0, loadOrTarget) : 0;

  if (isLoad) {
    if (feedback === 'too_easy') {
      return roundToIncrement(safeValue + incrementKg, incrementKg);
    }
    if (feedback === 'too_hard') {
      return Math.max(0, roundToIncrement(safeValue - incrementKg, incrementKg));
    }
    return roundToIncrement(safeValue, incrementKg);
  }

  const baseTarget = Math.max(1, Math.round(safeValue));
  const step = Math.max(1, Math.round(baseTarget * 0.1));
  if (feedback === 'too_easy') {
    return baseTarget + step;
  }
  if (feedback === 'too_hard') {
    return Math.max(1, baseTarget - step);
  }
  return baseTarget;
}

export function computeWeightedProgression(
  params: WeightedProgressionInput,
): WeightedProgressionResult {
  const {
    currentLoadKg,
    repRangeMin,
    repRangeMax,
    sets,
    consecutiveStalls,
    currentTempoTag,
    isDip,
    incrementKg = 2.5,
    feedback,
  } = params;

  const safeLoad = Math.max(0, roundToIncrement(currentLoadKg, incrementKg));
  const pauseTagForLift: TempoOrPauseTag = isDip ? 'pause_bottom_1s' : 'pause_top_1s';

  if (sets.length === 0) {
    return {
      nextLoadKg: safeLoad,
      nextTargetReps: repRangeMin,
      nextTempoTag: currentTempoTag,
      nextConsecutiveStalls: consecutiveStalls,
      progressedLoad: false,
      insertedTempoStep: false,
      rationale: 'Aucune série enregistrée — charge maintenue pour la prochaine exposition.',
    };
  }

  const allHitMax = sets.every((set) => set.actualReps >= repRangeMax);
  const allClean = sets.every((set) => set.isClean);
  const allRpeControlled = sets.every((set) => (set.rpe ?? 8) <= 8.5);
  const anyExtremeRpe = sets.some((set) => (set.rpe ?? 8) >= 9.5);
  const avgReps = sets.reduce((sum, set) => sum + set.actualReps, 0) / sets.length;

  // Progression strictly requires hitting repRangeMax across all sets, clean technique, and RPE <= 8.5.
  if (allHitMax && allClean && allRpeControlled && feedback !== 'too_hard') {
    const nextLoadKg = roundToIncrement(safeLoad + incrementKg, incrementKg);
    const masteredPause = currentTempoTag !== 'standard';
    return {
      nextLoadKg,
      nextTargetReps: repRangeMin,
      nextTempoTag: 'standard',
      nextConsecutiveStalls: 0,
      progressedLoad: true,
      insertedTempoStep: false,
      rationale: masteredPause
        ? `Palier tempo/pause validé proprement à RPE ≤ 8,5 : +${incrementKg} kg et retour au tempo standard.`
        : `Toutes les séries validées propres à ${repRangeMax} reps (RPE ≤ 8,5) : +${incrementKg} kg à ${repRangeMin} reps.`,
    };
  }

  // Protect quality when session felt too hard, reps were dirty, or RPE spiked near failure.
  if (feedback === 'too_hard' || !allClean || anyExtremeRpe) {
    const shouldDropLoad =
      feedback === 'too_hard' || (!allClean && anyExtremeRpe);
    const nextLoadKg =
      shouldDropLoad && safeLoad > 0
        ? Math.max(0, roundToIncrement(safeLoad - incrementKg, incrementKg))
        : safeLoad;
    const targetFromAvg = Math.max(
      repRangeMin,
      Math.min(repRangeMax, allHitMax ? repRangeMax : Math.floor(avgReps)),
    );

    const reasons: string[] = [];
    if (feedback === 'too_hard') reasons.push('ressenti trop dur');
    if (!allClean) reasons.push('répétitions non strictes');
    if (anyExtremeRpe) reasons.push('RPE ≥ 9,5');

    return {
      nextLoadKg,
      nextTargetReps: shouldDropLoad && feedback === 'too_hard' ? repRangeMin : targetFromAvg,
      nextTempoTag: currentTempoTag,
      nextConsecutiveStalls: consecutiveStalls + 1,
      progressedLoad: false,
      insertedTempoStep: false,
      rationale:
        nextLoadKg < safeLoad
          ? `Ajustement conservateur (${reasons.join(', ')}) : -${incrementKg} kg pour restaurer une exécution stricte.`
          : `Charge maintenue (${reasons.join(', ')}) : consolider des répétitions strictes à RPE ≤ 8,5.`,
    };
  }

  // Clean, sub-9.5 RPE exposure that did not yet earn a load jump.
  const updatedStalls = consecutiveStalls + 1;
  if (consecutiveStalls >= 1 && currentTempoTag === 'standard') {
    const pauseLabel = isDip ? 'pause basse 1 s' : 'pause haute 1 s';
    return {
      nextLoadKg: safeLoad,
      nextTargetReps: repRangeMin,
      nextTempoTag: pauseTagForLift,
      nextConsecutiveStalls: updatedStalls,
      progressedLoad: false,
      insertedTempoStep: true,
      rationale: `Plateau détecté (${updatedStalls} séances consécutives) : insertion d’un palier ${pauseLabel} avant le prochain +${incrementKg} kg.`,
    };
  }

  if (allHitMax) {
    return {
      nextLoadKg: safeLoad,
      nextTargetReps: repRangeMax,
      nextTempoTag: currentTempoTag,
      nextConsecutiveStalls: updatedStalls,
      progressedLoad: false,
      insertedTempoStep: false,
      rationale: `${repRangeMax} reps atteintes mais RPE > 8,5 : charge maintenue pour valider plus de réserve technique.`,
    };
  }

  const nextTargetReps = Math.min(repRangeMax, Math.max(repRangeMin, Math.floor(avgReps) + 1));
  return {
    nextLoadKg: safeLoad,
    nextTargetReps,
    nextTempoTag: currentTempoTag,
    nextConsecutiveStalls: updatedStalls,
    progressedLoad: false,
    insertedTempoStep: false,
    rationale: `Progression en volume propre : viser ${nextTargetReps} reps à ${safeLoad} kg avant de monter la charge.`,
  };
}

export function computeSkillProgression(
  params: SkillProgressionInput,
): SkillProgressionResult {
  const {
    currentTargetSecOrReps,
    repRangeMax,
    sets,
    feedback,
    currentAssistanceCue,
  } = params;

  const safeTarget = Math.max(1, Math.round(currentTargetSecOrReps));
  const safeMax = Math.max(safeTarget, Math.round(repRangeMax));

  if (sets.length === 0) {
    return {
      nextTarget: safeTarget,
      readyToAdvanceTier: false,
      nextAssistanceCue: currentAssistanceCue,
      rationale: 'Aucune série réalisée — cible technique maintenue.',
    };
  }

  const allHitTarget = sets.every((set) => set.actualValue >= safeTarget);
  const allHitMax = sets.every((set) => set.actualValue >= safeMax);
  const allClean = sets.every((set) => set.isClean);
  const allRpeControlled = sets.every((set) => (set.rpe ?? 8) <= 8.5);
  const anyExtremeRpe = sets.some((set) => (set.rpe ?? 8) >= 9.5);

  if (allHitMax && allClean && allRpeControlled && feedback !== 'too_hard') {
    const nextAssistanceCue = currentAssistanceCue
      ? 'Tension élastique allégée (palier inférieur)'
      : undefined;
    return {
      nextTarget: safeMax,
      readyToAdvanceTier: true,
      nextAssistanceCue,
      rationale: currentAssistanceCue
        ? 'Plafond technique maîtrisé proprement : prêt à alléger l’assistance élastique.'
        : 'Plafond technique validé proprement à RPE ≤ 8,5 : prêt à passer au palier supérieur.',
    };
  }

  if (feedback === 'too_hard' || !allClean || anyExtremeRpe) {
    const reduced = feedback === 'too_hard' ? Math.max(1, safeTarget - 1) : safeTarget;
    return {
      nextTarget: reduced,
      readyToAdvanceTier: false,
      nextAssistanceCue: currentAssistanceCue,
      rationale:
        feedback === 'too_hard'
          ? `Ressenti exigeant : cible abaissée à ${reduced} pour préserver la ligne stricte.`
          : 'Exécution à consolider : cible maintenue sans forcer vers l’échec.',
    };
  }

  if (allHitTarget && allClean && allRpeControlled) {
    const step = safeMax >= 20 ? 2 : 1;
    const nextTarget = Math.min(safeMax, safeTarget + step);
    return {
      nextTarget,
      readyToAdvanceTier: false,
      nextAssistanceCue: currentAssistanceCue,
      rationale: `Séries propres validées : incrément progressif vers ${nextTarget}.`,
    };
  }

  return {
    nextTarget: safeTarget,
    readyToAdvanceTier: false,
    nextAssistanceCue: currentAssistanceCue,
    rationale: `Cible maintenue à ${safeTarget} pour consolider la propreté à RPE ≤ 8,5.`,
  };
}
