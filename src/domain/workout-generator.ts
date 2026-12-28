import { computeCheckinMode, computeTendonTrafficLight } from './autoregulation.js';
import { generateWarmupSets, roundToIncrement } from './calculators.js';
import {
  PROGRESSION_FAMILY_LABELS,
  computeWeightedTargetFromPercent1RM,
  getPrescriptionKeyForBlock,
  isDipWeightedExercise,
  isPullWeightedExercise,
} from './cycle-progression.js';
import { computeSkillProgression, computeWeightedProgression } from './progression.js';
import { WorkoutSessionSchema } from './schemas.js';
import { resolveExerciseForEquipment } from './substitution.js';
import type {
  AbsFinisherMode,
  AthleteProfile,
  BonusModule,
  ClimbingLog,
  CycleBaselineSnapshot,
  EquipmentProfile,
  Exercise,
  ExercisePreference,
  ParsedWorkoutLogResult,
  PlannedExerciseBlock,
  ProgressionFamily,
  ReadinessMode,
  SessionType,
  TempoOrPauseTag,
  TendonCheckin,
  TendonZone,
  TrainingBlock,
  WorkoutSession,
  WorkoutSet,
  WorkoutTemplate,
} from './schemas.js';

export type TrainableSessionType =
  | 'pull_force_mu'
  | 'push_1_planche_hspu'
  | 'push_2_planche_dips'
  | 'bonus_6';

type BlockSection = PlannedExerciseBlock['section'];

export type ProgrammingPhase = 'base_habit' | 'transition' | 'structured_progression';

export interface ProgrammingPhaseInfo {
  phase: ProgrammingPhase;
  label: string;
  subtitle: string;
  weekRangeLabel: string;
}

export function getProgrammingPhase(completedSessionsCount: number): ProgrammingPhaseInfo {
  if (completedSessionsCount < 9) {
    return {
      phase: 'base_habit',
      label: 'Phase 1 · Base habituelle',
      subtitle: 'Fidèle à tes séances actuelles (circuits & top sets), sans Front Lever hors Bonus #6.',
      weekRangeLabel: 'Sem. 1–3',
    };
  }
  if (completedSessionsCount < 18) {
    return {
      phase: 'transition',
      label: 'Phase 2 · Transition',
      subtitle: 'Évolution progressive : plus d’équilibre actif et premiers blocs de force dédiés.',
      weekRangeLabel: 'Sem. 4–6',
    };
  }
  return {
    phase: 'structured_progression',
    label: 'Phase 3 · Optimisé',
    subtitle: 'Programmation structurée en séries droites avec double progression +2,5 kg.',
    weekRangeLabel: 'Sem. 7+',
  };
}

interface ExerciseBlueprint {
  exerciseId: string;
  section: BlockSection;
  assistanceCue?: string;
  restSecOverride?: number;
  setsOverride?: number;
  repsOrSecOverride?: number;
  targetLoadKgOverride?: number;
  adaptiveVariant?: boolean;
  progressionFamily?: ProgressionFamily;
  loadPercent1RM?: number;
  cuePrefix?: string;
  exactCue?: string;
  circuitGroupId?: string;
  circuitLabel?: string;
  circuitRounds?: number;
  circuitMode?: 'rounds' | 'interval_30_10';
  circuitWorkSec?: number;
  circuitRestSec?: number;
}

const DEFAULT_WEIGHTED_LOAD_KG: Record<string, number> = {
  'weighted-pullup': 22.5,
  'weighted-chinup': 25,
  'pause-top-pullup': 15,
  'weighted-dip': 32.5,
  'pause-bottom-dip': 22.5,
  'weighted-muscle-up': 2.5,
};

function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function truncate(text: string, maxLen: number): string {
  if (text.length <= maxLen) {
    return text;
  }
  return `${text.slice(0, maxLen - 1)}…`;
}

export function getSessionTitle(
  sessionType: TrainableSessionType,
  bonusModule?: BonusModule,
): string {
  switch (sessionType) {
    case 'pull_force_mu':
      return 'Pull Force & Muscle-Up';
    case 'push_1_planche_hspu':
      return 'Push #1 — Planche & HSPU';
    case 'push_2_planche_dips':
      return 'Push #2 — SP & Dips lestés';
    case 'bonus_6':
      if (bonusModule === 'A_hs_mobility_compression') {
        return 'Bonus #6 — Front Lever & HS/Mobilité';
      }
      if (bonusModule === 'B_dips_volume_clean') {
        return 'Bonus #6 — Front Lever & Volume Dips';
      }
      if (bonusModule === 'C_mu_explosive_prehab') {
        return 'Bonus #6 — Front Lever & MU/Préhab';
      }
      return 'Bonus #6 — Front Lever & Complémentaire';
  }
}

function buildBlueprints(
  sessionType: TrainableSessionType,
  activeBlock: AthleteProfile['activeBlock'],
  bonusModule: BonusModule,
  mode: ReadinessMode,
  phase: ProgrammingPhase,
): ExerciseBlueprint[] {
  const muDrill = activeBlock === 'peak_test' ? 'strict-muscle-up' : 'mu-band-strict';

  if (sessionType === 'pull_force_mu') {
    if (phase === 'base_habit') {
      return [
        { exerciseId: 'warmup-wrist-prep', section: 'warmup' },
        { exerciseId: 'warmup-scap-cars-band', section: 'warmup' },
        { exerciseId: 'warmup-elbow-bicep-glide', section: 'warmup' },
        { exerciseId: 'hs-chest-to-wall-line', section: 'handstand_fresh' },
        {
          exerciseId: muDrill,
          section: 'main',
          assistanceCue: muDrill === 'mu-band-strict' ? 'Élastique léger' : undefined,
          cuePrefix: 'MU frais (jamais à l’échec) — ',
        },
        {
          exerciseId: 'weighted-pullup',
          section: 'main',
          cuePrefix: 'Montée progressive → Top Set (2–3 reps ~85–90 %) puis back-off — ',
        },
        {
          exerciseId: 'archer-pullup',
          section: 'main',
          restSecOverride: 90,
          cuePrefix: 'Circuit Force Pull (2–3 tours, 1m30 repos) — ',
        },
        {
          exerciseId: 'mu-explosive-high-pull',
          section: 'main',
          restSecOverride: 90,
          cuePrefix: 'Circuit Force Pull (2–3 tours, 1m30 repos) — ',
        },
        {
          exerciseId: 'band-one-arm-pullup',
          section: 'main',
          restSecOverride: 90,
          cuePrefix: 'Circuit Force Pull (2–3 tours, 1m30 repos) — ',
        },
        {
          exerciseId: 'active-dead-hang',
          section: 'accessory_core_prehab',
          cuePrefix: 'Finisher suspensions (ou swap vers Pyramide Pull-Ups) — ',
        },
        {
          exerciseId: 'hollow-body-hold',
          section: 'accessory_core_prehab',
          cuePrefix: 'Gainage / compression (remplace le FL hors Bonus #6) — ',
        },
        { exerciseId: 'prehab-finger-glide-extensors', section: 'accessory_core_prehab' },
        { exerciseId: 'prehab-elbow-bicep-wall-iso', section: 'accessory_core_prehab' },
      ];
    }

    if (phase === 'transition') {
      return [
        { exerciseId: 'warmup-wrist-prep', section: 'warmup' },
        { exerciseId: 'warmup-scap-cars-band', section: 'warmup' },
        { exerciseId: 'warmup-thoracic-shoulder-opener', section: 'warmup' },
        { exerciseId: 'warmup-elbow-bicep-glide', section: 'warmup' },
        { exerciseId: 'hs-chest-to-wall-line', section: 'handstand_fresh' },
        { exerciseId: 'mu-explosive-high-pull', section: 'main' },
        {
          exerciseId: muDrill,
          section: 'main',
          assistanceCue: muDrill === 'mu-band-strict' ? 'Élastique léger' : undefined,
        },
        { exerciseId: 'weighted-pullup', section: 'main' },
        {
          exerciseId: 'archer-pullup',
          section: 'main',
          restSecOverride: 105,
          cuePrefix: 'Transition vers séries droites — ',
        },
        { exerciseId: 'active-dead-hang', section: 'accessory_core_prehab' },
        { exerciseId: 'hollow-body-hold', section: 'accessory_core_prehab' },
        { exerciseId: 'prehab-finger-glide-extensors', section: 'accessory_core_prehab' },
        { exerciseId: 'prehab-elbow-bicep-wall-iso', section: 'accessory_core_prehab' },
      ];
    }

    return [
      { exerciseId: 'warmup-wrist-prep', section: 'warmup' },
      { exerciseId: 'warmup-scap-cars-band', section: 'warmup' },
      { exerciseId: 'warmup-thoracic-shoulder-opener', section: 'warmup' },
      { exerciseId: 'warmup-elbow-bicep-glide', section: 'warmup' },
      { exerciseId: 'hs-chest-to-wall-line', section: 'handstand_fresh' },
      { exerciseId: 'mu-explosive-high-pull', section: 'main' },
      {
        exerciseId: muDrill,
        section: 'main',
        assistanceCue: muDrill === 'mu-band-strict' ? 'Élastique léger' : undefined,
      },
      { exerciseId: 'weighted-pullup', section: 'main' },
      { exerciseId: 'hollow-body-hold', section: 'accessory_core_prehab' },
      { exerciseId: 'prehab-finger-glide-extensors', section: 'accessory_core_prehab' },
      { exerciseId: 'prehab-elbow-bicep-wall-iso', section: 'accessory_core_prehab' },
    ];
  }

  if (sessionType === 'push_1_planche_hspu') {
    if (phase === 'base_habit') {
      return [
        { exerciseId: 'warmup-wrist-prep', section: 'warmup' },
        { exerciseId: 'warmup-scap-cars-band', section: 'warmup' },
        { exerciseId: 'warmup-thoracic-shoulder-opener', section: 'warmup' },
        { exerciseId: 'warmup-elbow-bicep-glide', section: 'warmup' },
        { exerciseId: 'hs-chest-to-wall-line', section: 'handstand_fresh' },
        { exerciseId: 'hs-back-to-wall', section: 'handstand_fresh' },
        {
          exerciseId: 'adv-tuck-planche',
          section: 'main',
          cuePrefix: 'Circuit Push (2–3 tours) : HS → Adv Tuck → Pike PU → Lean → Wall HSPU — ',
        },
        {
          exerciseId: 'elevated-pike-pushup',
          section: 'main',
          cuePrefix: 'Circuit Push (tour) — ',
        },
        {
          exerciseId: 'wall-toe-planche-lean',
          section: 'main',
          cuePrefix: 'Circuit Push (2e stimulus Planche du tour) — ',
        },
        {
          exerciseId: 'chest-to-wall-hspu',
          section: 'main',
          cuePrefix: 'Circuit Push (fin de tour) — ',
        },
        { exerciseId: 'seated-straddle-leg-lifts', section: 'accessory_core_prehab' },
        { exerciseId: 'warmup-straddle-pancake', section: 'accessory_core_prehab' },
        { exerciseId: 'prehab-banded-facepull-er', section: 'accessory_core_prehab' },
      ];
    }

    if (phase === 'transition') {
      return [
        { exerciseId: 'warmup-wrist-prep', section: 'warmup' },
        { exerciseId: 'warmup-scap-cars-band', section: 'warmup' },
        { exerciseId: 'warmup-thoracic-shoulder-opener', section: 'warmup' },
        { exerciseId: 'warmup-elbow-bicep-glide', section: 'warmup' },
        { exerciseId: 'hs-chest-to-wall-line', section: 'handstand_fresh' },
        { exerciseId: 'hs-heel-toe-pulls', section: 'handstand_fresh' },
        { exerciseId: 'adv-tuck-planche', section: 'main' },
        { exerciseId: 'elevated-pike-pushup', section: 'main' },
        { exerciseId: 'wall-toe-planche-lean', section: 'main' },
        { exerciseId: 'chest-to-wall-hspu', section: 'main' },
        { exerciseId: 'seated-straddle-leg-lifts', section: 'accessory_core_prehab' },
        { exerciseId: 'warmup-straddle-pancake', section: 'accessory_core_prehab' },
        { exerciseId: 'prehab-banded-facepull-er', section: 'accessory_core_prehab' },
      ];
    }

    return [
      { exerciseId: 'warmup-wrist-prep', section: 'warmup' },
      { exerciseId: 'warmup-scap-cars-band', section: 'warmup' },
      { exerciseId: 'warmup-thoracic-shoulder-opener', section: 'warmup' },
      { exerciseId: 'warmup-elbow-bicep-glide', section: 'warmup' },
      { exerciseId: 'hs-chest-to-wall-line', section: 'handstand_fresh' },
      { exerciseId: 'freestanding-handstand', section: 'handstand_fresh' },
      { exerciseId: 'adv-tuck-planche', section: 'main' },
      { exerciseId: 'wall-toe-planche-lean', section: 'main' },
      { exerciseId: 'chest-to-wall-hspu', section: 'main' },
      { exerciseId: 'freestanding-hspu-negative', section: 'main' },
      { exerciseId: 'seated-straddle-leg-lifts', section: 'accessory_core_prehab' },
      { exerciseId: 'warmup-straddle-pancake', section: 'accessory_core_prehab' },
      { exerciseId: 'prehab-banded-facepull-er', section: 'accessory_core_prehab' },
    ];
  }

  if (sessionType === 'push_2_planche_dips') {
    if (phase === 'base_habit') {
      const list: ExerciseBlueprint[] = [
        { exerciseId: 'warmup-wrist-prep', section: 'warmup' },
        { exerciseId: 'warmup-scap-cars-band', section: 'warmup' },
        { exerciseId: 'warmup-thoracic-shoulder-opener', section: 'warmup' },
        { exerciseId: 'warmup-elbow-bicep-glide', section: 'warmup' },
        {
          exerciseId: 'hs-back-to-wall',
          section: 'handstand_fresh',
          cuePrefix: 'Bloc SP : volume HS dos au mur — ',
        },
        {
          exerciseId: 'freestanding-handstand',
          section: 'handstand_fresh',
          cuePrefix: 'Bloc SP : essais HS libre + décollements — ',
        },
        {
          exerciseId: 'hs-tuck-hold',
          section: 'handstand_fresh',
          cuePrefix: 'Bloc SP : hold Tuck Handstand — ',
        },
        {
          exerciseId: 'tuck-planche-pushup',
          section: 'main',
          cuePrefix: 'Fin de bloc SP (ou swap Tuck / Lean) — ',
        },
        { exerciseId: 'pseudo-planche-pushup', section: 'main' },
        {
          exerciseId: 'weighted-dip',
          section: 'main',
          cuePrefix: 'Montée progressive → Top Set (1–3 reps strictes ~85–90 %) + back-off — ',
        },
      ];
      if (activeBlock === 'streetlifting') {
        list.push({
          exerciseId: 'pause-top-pullup',
          section: 'main',
          cuePrefix: 'Rappel lesté alterné Dips/Tractions — ',
        });
      }
      list.push(
        { exerciseId: 'hollow-body-hold', section: 'accessory_core_prehab' },
        { exerciseId: 'prehab-wrist-eccentric-curl', section: 'accessory_core_prehab' },
        { exerciseId: 'prehab-banded-facepull-er', section: 'accessory_core_prehab' },
      );
      return list;
    }

    if (phase === 'transition') {
      return [
        { exerciseId: 'warmup-wrist-prep', section: 'warmup' },
        { exerciseId: 'warmup-scap-cars-band', section: 'warmup' },
        { exerciseId: 'warmup-thoracic-shoulder-opener', section: 'warmup' },
        { exerciseId: 'warmup-elbow-bicep-glide', section: 'warmup' },
        { exerciseId: 'hs-heel-toe-pulls', section: 'handstand_fresh' },
        { exerciseId: 'hs-tuck-hold', section: 'handstand_fresh' },
        { exerciseId: 'tuck-planche-pushup', section: 'main' },
        { exerciseId: 'pseudo-planche-pushup', section: 'main' },
        { exerciseId: 'weighted-dip', section: 'main' },
        { exerciseId: 'hollow-body-hold', section: 'accessory_core_prehab' },
        { exerciseId: 'prehab-wrist-eccentric-curl', section: 'accessory_core_prehab' },
        { exerciseId: 'prehab-banded-facepull-er', section: 'accessory_core_prehab' },
      ];
    }

    return [
      { exerciseId: 'warmup-wrist-prep', section: 'warmup' },
      { exerciseId: 'warmup-scap-cars-band', section: 'warmup' },
      { exerciseId: 'warmup-thoracic-shoulder-opener', section: 'warmup' },
      { exerciseId: 'warmup-elbow-bicep-glide', section: 'warmup' },
      { exerciseId: 'hs-heel-toe-pulls', section: 'handstand_fresh' },
      { exerciseId: 'tuck-planche-pushup', section: 'main' },
      { exerciseId: 'pseudo-planche-pushup', section: 'main' },
      { exerciseId: 'weighted-dip', section: 'main' },
      { exerciseId: 'hollow-body-hold', section: 'accessory_core_prehab' },
      { exerciseId: 'prehab-wrist-eccentric-curl', section: 'accessory_core_prehab' },
      { exerciseId: 'prehab-banded-facepull-er', section: 'accessory_core_prehab' },
    ];
  }

  // Bonus #6: ALWAYS controlled Front Lever + chosen module.
  const flSecondDrill =
    mode === 'full_send' ? 'fl-adv-tuck-raises-bonus' : 'fl-scapular-ice-cream-maker';

  const baseBonus: ExerciseBlueprint[] = [
    { exerciseId: 'warmup-wrist-prep', section: 'warmup' },
    { exerciseId: 'warmup-scap-cars-band', section: 'warmup' },
    { exerciseId: 'fl-tuck-hold-bonus', section: 'bonus_fl' },
    { exerciseId: flSecondDrill, section: 'bonus_fl' },
  ];

  if (bonusModule === 'A_hs_mobility_compression') {
    return [
      ...baseBonus,
      { exerciseId: 'freestanding-handstand', section: 'handstand_fresh' },
      { exerciseId: 'hs-tuck-hold', section: 'handstand_fresh' },
      { exerciseId: 'warmup-straddle-pancake', section: 'accessory_core_prehab' },
      { exerciseId: 'seated-straddle-leg-lifts', section: 'accessory_core_prehab' },
      { exerciseId: 'hanging-toes-to-bar-lsit', section: 'accessory_core_prehab' },
    ];
  }

  if (bonusModule === 'B_dips_volume_clean') {
    return [
      ...baseBonus,
      { exerciseId: 'pause-bottom-dip', section: 'main' },
      { exerciseId: 'pause-top-pullup', section: 'main' },
      { exerciseId: 'prehab-banded-facepull-er', section: 'accessory_core_prehab' },
    ];
  }

  // C_mu_explosive_prehab
  return [
    ...baseBonus,
    { exerciseId: 'mu-explosive-high-pull', section: 'main' },
    { exerciseId: 'prehab-wrist-eccentric-curl', section: 'accessory_core_prehab' },
    { exerciseId: 'prehab-elbow-bicep-wall-iso', section: 'accessory_core_prehab' },
    { exerciseId: 'prehab-finger-glide-extensors', section: 'accessory_core_prehab' },
  ];
}

interface PastExposureInfo {
  workingSets: WorkoutSet[];
  postFeedback?: WorkoutSession['postFeedback'];
  lastLoadKg: number;
  lastTargetRepsOrSec: number;
  lastTempoTag: TempoOrPauseTag;
  lastAssistanceCue?: string;
  consecutiveStalls: number;
  summary: string;
}

function getSortedExposures(
  exerciseId: string,
  pastSessions: WorkoutSession[],
): Array<{ session: WorkoutSession; block: PlannedExerciseBlock }> {
  const matches: Array<{ session: WorkoutSession; block: PlannedExerciseBlock; sortKey: string }> =
    [];

  for (const session of pastSessions) {
    const block = session.exercises.find((item) => item.exerciseId === exerciseId);
    if (!block) continue;
    const workingCompleted = block.sets.filter(
      (set) => !set.isWarmup && (set.actualRepsOrSec !== undefined || set.completedAt !== undefined),
    );
    if (workingCompleted.length === 0) continue;
    matches.push({
      session,
      block,
      sortKey: session.completedAt ?? session.updatedAt ?? session.scheduledDate,
    });
  }

  matches.sort((a, b) => b.sortKey.localeCompare(a.sortKey));
  return matches.map(({ session, block }) => ({ session, block }));
}

function analyzePastExposure(
  exercise: Exercise,
  pastSessions: WorkoutSession[],
): PastExposureInfo | undefined {
  const exposures = getSortedExposures(exercise.id, pastSessions);
  if (exposures.length === 0) {
    return undefined;
  }

  const latest = exposures[0];
  const workingSets = latest.block.sets.filter((set) => !set.isWarmup);
  if (workingSets.length === 0) {
    return undefined;
  }

  const firstWorking = workingSets[0];
  const lastLoadKg = firstWorking.actualLoadKg ?? firstWorking.targetLoadKg;
  const lastTargetRepsOrSec = firstWorking.targetRepsOrSec;
  const lastTempoTag = firstWorking.tempoOrPauseTag;
  const lastAssistanceCue = firstWorking.assistanceCue;

  // Count consecutive recent exposures that failed to earn a load jump.
  let consecutiveStalls = 0;
  for (const exposure of exposures) {
    const wSets = exposure.block.sets.filter((set) => !set.isWarmup);
    if (wSets.length === 0) break;
    const allHitMaxClean = wSets.every(
      (set) =>
        (set.actualRepsOrSec ?? 0) >= exercise.repRangeMax &&
        set.isClean &&
        (set.rpe ?? 8) <= 8.5,
    );
    if (allHitMaxClean) {
      break;
    }
    consecutiveStalls += 1;
  }

  const repsList = workingSets.map((set) => set.actualRepsOrSec ?? 0);
  const minRep = Math.min(...repsList);
  const maxRep = Math.max(...repsList);
  const repLabel = minRep === maxRep ? `${minRep}` : `${minRep}–${maxRep}`;
  const cleanLabel = workingSets.every((set) => set.isClean) ? 'propre' : 'à nettoyer';
  const rpeValues = workingSets.map((set) => set.rpe).filter((rpe): rpe is number => rpe !== undefined);
  const rpeLabel =
    rpeValues.length > 0 ? `, RPE ${Math.max(...rpeValues)}` : '';

  const unitSuffix = exercise.metricType === 'isometric_sec' ? ' s' : '';
  const loadLabel =
    exercise.metricType === 'weighted_reps' && lastLoadKg > 0 ? ` @ +${lastLoadKg} kg` : '';
  const summary = truncate(
    `Dernière : ${workingSets.length}×${repLabel}${unitSuffix}${loadLabel} (${cleanLabel}${rpeLabel})`,
    160,
  );

  return {
    workingSets,
    postFeedback: latest.session.postFeedback,
    lastLoadKg,
    lastTargetRepsOrSec,
    lastTempoTag,
    lastAssistanceCue,
    consecutiveStalls,
    summary,
  };
}

function adjustWorkingSetsCount(
  exercise: Exercise,
  section: BlockSection,
  activeBlock: AthleteProfile['activeBlock'],
  mode: ReadinessMode,
  isDeload: boolean,
): number {
  let sets = exercise.defaultSets;

  if (section === 'warmup') {
    return isDeload ? 1 : sets;
  }

  if (section === 'main' || section === 'bonus_fl') {
    if (activeBlock === 'planche_hspu') {
      if (
        exercise.category === 'planche_iso' ||
        exercise.category === 'planche_dynamic' ||
        exercise.category === 'hspu'
      ) {
        sets += 1;
      } else if (
        exercise.category === 'weighted_pullup' ||
        exercise.category === 'weighted_dip'
      ) {
        sets = Math.max(3, sets - 1);
      }
    } else if (activeBlock === 'streetlifting') {
      if (
        exercise.category === 'weighted_pullup' ||
        exercise.category === 'weighted_dip'
      ) {
        sets += 1;
      } else if (
        exercise.category === 'planche_dynamic' ||
        exercise.category === 'hspu'
      ) {
        sets = Math.max(2, sets - 1);
      }
    } else if (activeBlock === 'peak_test') {
      sets = Math.max(2, sets - 1);
    }
  }

  if (section === 'bonus_fl') {
    sets = clampInt(sets, 3, 4);
  }

  if (isDeload) {
    sets = Math.max(2, Math.round(sets * 0.6));
  } else if (mode === 'protection' && section !== 'accessory_core_prehab') {
    sets = Math.max(2, Math.round(sets * 0.75));
  }

  return clampInt(sets, 1, 8);
}

export interface GenerateWorkoutSessionParams {
  id: string;
  ownerId: string;
  scheduledDate: string;
  sessionType: TrainableSessionType;
  profile: AthleteProfile;
  equipmentProfile: EquipmentProfile;
  catalog: Exercise[];
  preferences: ExercisePreference[];
  pastSessions: WorkoutSession[];
  recentCheckins: TendonCheckin[];
  recentClimbingLogs: ClimbingLog[];
  activeCheckin?: TendonCheckin;
  sessionSwaps?: Record<string, string>;
  template?: WorkoutTemplate;
  activeExerciseIds?: string[];
  absFinisherMode?: AbsFinisherMode;
  autoAdapt?: boolean;
  cycleBaseline?: CycleBaselineSnapshot;
}

function makeAbsFinisherBlocks(
  finisherMode: AbsFinisherMode,
  catalog: Exercise[],
  idPrefix: string,
): PlannedExerciseBlock[] {
  if (finisherMode === 'none') {
    return [];
  }
  const byId = new Map(catalog.map((e) => [e.id, e]));
  if (finisherMode === 'feeling') {
    const items = [
      { id: 'abs-lsit-floor', sets: 3, repsOrSec: 20, restSec: 60, cue: 'Complément abdos au feeling — L-Sit.' },
      { id: 'abs-dragon-flag', sets: 3, repsOrSec: 6, restSec: 90, cue: 'Complément abdos au feeling — Dragon Flag strict.' },
      { id: 'abs-bar-lsit', sets: 3, repsOrSec: 20, restSec: 60, cue: 'Complément abdos au feeling — L-Sit barre ou parallèles.' },
    ];
    return items.flatMap((item, idx) => {
      const ex = byId.get(item.id);
      if (!ex) return [];
      return [{
        exerciseId: ex.id,
        section: 'accessory_core_prehab' as const,
        progressionCue: item.cue,
        sets: Array.from({ length: item.sets }, (_, sIdx) => ({
          id: `${idPrefix}-abs-feel-${idx + 1}-${sIdx + 1}`,
          exerciseId: ex.id,
          setOrder: sIdx + 1,
          isWarmup: false,
          targetLoadKg: 0,
          targetRepsOrSec: item.repsOrSec,
          tempoOrPauseTag: ex.metricType === 'isometric_sec' ? ('strict_iso' as const) : ('standard' as const),
          isClean: true,
          restSec: item.restSec,
        })),
      }];
    });
  }

  // circuit_30_10 in Nolan's exact order
  const circuitIds: Array<{ id: string; repsOrSec: number; cue: string }> = [
    { id: 'abs-lsit-floor', repsOrSec: 30, cue: 'Station 1/7 — L-Sit (30s / 10s récup).' },
    { id: 'abs-leg-raises', repsOrSec: 15, cue: 'Station 2/7 — Montées de jambes (30s / 10s).' },
    { id: 'abs-side-plank-left', repsOrSec: 30, cue: 'Station 3/7 — Planche côté gauche (abdos).' },
    { id: 'abs-side-plank-right', repsOrSec: 30, cue: 'Station 4/7 — Planche côté droit (abdos).' },
    { id: 'abs-front-plank', repsOrSec: 30, cue: 'Station 5/7 — Planche de face hollow (abdos).' },
    { id: 'abs-russian-twists', repsOrSec: 20, cue: 'Station 6/7 — Russian Twists contrôlés.' },
    { id: 'abs-boat-hold', repsOrSec: 30, cue: 'Station 7/7 — Bateau (Boat Hold).' },
  ];
  return circuitIds.flatMap((item, idx) => {
    const ex = byId.get(item.id);
    if (!ex) return [];
    return [{
      exerciseId: ex.id,
      section: 'accessory_core_prehab' as const,
      progressionCue: item.cue,
      circuitGroupId: 'circuit-abs-30-10',
      circuitLabel: 'Circuit Abdos 30s/10s',
      circuitRounds: 2,
      circuitMode: 'interval_30_10' as const,
      circuitWorkSec: 30,
      circuitRestSec: 10,
      sets: Array.from({ length: 2 }, (_, sIdx) => ({
        id: `${idPrefix}-abs-3010-${idx + 1}-${sIdx + 1}`,
        exerciseId: ex.id,
        setOrder: sIdx + 1,
        isWarmup: false,
        targetLoadKg: 0,
        targetRepsOrSec: item.repsOrSec,
        tempoOrPauseTag: ex.metricType === 'isometric_sec' ? ('strict_iso' as const) : ('standard' as const),
        isClean: true,
        restSec: 10,
      })),
    }];
  });
}

export function appendAbsFinisherToSession(
  session: WorkoutSession,
  finisherMode: AbsFinisherMode,
  catalog: Exercise[],
): WorkoutSession {
  if (finisherMode === 'none') {
    return session;
  }
  const finisherBlocks = makeAbsFinisherBlocks(finisherMode, catalog, session.id);
  if (finisherBlocks.length === 0) {
    return session;
  }
  const existingIds = new Set(session.exercises.map((b) => b.exerciseId));
  const filteredNew = finisherBlocks.filter((b) => !existingIds.has(b.exerciseId));
  if (filteredNew.length === 0) {
    return session;
  }

  // Keep total exercises <= 16 (Firestore rule invariant) by trimming non-essential warmups first if needed.
  let base = [...session.exercises];
  const overflow = base.length + filteredNew.length - 16;
  if (overflow > 0) {
    let toRemove = overflow;
    base = base.filter((b) => {
      if (toRemove > 0 && b.section === 'warmup') {
        toRemove -= 1;
        return false;
      }
      return true;
    });
    if (toRemove > 0) {
      base = base.filter((b) => {
        if (toRemove > 0 && b.section === 'accessory_core_prehab') {
          toRemove -= 1;
          return false;
        }
        return true;
      });
    }
  }

  const combined = [...base, ...filteredNew].slice(0, 16);
  const addedMinutes = finisherMode === 'circuit_30_10' ? 12 : 10;
  return {
    ...session,
    durationMin: Math.min(360, (session.durationMin ?? 70) + addedMinutes),
    exercises: combined,
    updatedAt: new Date().toISOString(),
  };
}

export function generateWorkoutSession(params: GenerateWorkoutSessionParams): WorkoutSession {
  const {
    id,
    ownerId,
    scheduledDate,
    sessionType,
    profile,
    equipmentProfile,
    catalog,
    preferences,
    pastSessions,
    recentCheckins,
    recentClimbingLogs,
    activeCheckin,
    sessionSwaps,
    template,
    activeExerciseIds,
    absFinisherMode,
    autoAdapt = true,
    cycleBaseline,
  } = params;

  const referenceIso = activeCheckin?.loggedAt ?? `${scheduledDate}T12:00:00.000Z`;
  const traffic = computeTendonTrafficLight(recentCheckins, recentClimbingLogs, referenceIso);

  const checkinResult = activeCheckin
    ? computeCheckinMode(
        {
          energyScore: activeCheckin.energyScore,
          anteriorShoulders: activeCheckin.anteriorShoulders,
          elbowsBiceps: activeCheckin.elbowsBiceps,
          wrists: activeCheckin.wrists,
          fingersForearms: activeCheckin.fingersForearms,
        },
        recentClimbingLogs,
        referenceIso,
      )
    : computeCheckinMode(
        {
          energyScore: 3,
          anteriorShoulders: traffic.zones.anterior_shoulders.current,
          elbowsBiceps: traffic.zones.elbows_biceps.current,
          wrists: traffic.zones.wrists.current,
          fingersForearms: traffic.zones.fingers_forearms.current,
        },
        recentClimbingLogs,
        referenceIso,
      );

  const mode: ReadinessMode = activeCheckin
    ? activeCheckin.computedMode
    : checkinResult.computedMode;

  const avoidTendonsSet = new Set<TendonZone>(checkinResult.suggestedAvoidTendons);
  for (const alert of traffic.activeAlerts) {
    avoidTendonsSet.add(alert.zone);
  }
  const avoidTendons = autoAdapt ? Array.from(avoidTendonsSet) : [];

  const completedCount = pastSessions.filter((s) => Boolean(s.completedAt)).length;
  const phaseInfo = getProgrammingPhase(completedCount);

  const blueprints: ExerciseBlueprint[] = template
    ? template.blocks.map((block) => ({
        exerciseId: block.exerciseId,
        section: block.section,
        setsOverride: block.sets,
        repsOrSecOverride: block.repsOrSec,
        restSecOverride: block.restSec,
        targetLoadKgOverride: block.targetLoadKg,
        adaptiveVariant: block.adaptiveVariant,
        progressionFamily: block.progressionFamily,
        loadPercent1RM: block.loadPercent1RM,
        exactCue: block.cue,
        circuitGroupId: block.circuitGroupId,
        circuitLabel: block.circuitLabel,
        circuitRounds: block.circuitRounds,
        circuitMode: block.circuitMode,
        circuitWorkSec: block.circuitWorkSec,
        circuitRestSec: block.circuitRestSec,
      }))
    : buildBlueprints(
        sessionType,
        profile.activeBlock,
        profile.bonusModule,
        mode,
        phaseInfo.phase,
      );

  const exercises: PlannedExerciseBlock[] = [];
  const usedIdsInSection = new Set<string>();
  const minInc = equipmentProfile.minPlateIncrementKg;
  const isDeload = cycleBaseline ? cycleBaseline.isDeload || profile.deloadActive : profile.deloadActive;

  blueprints.forEach((blueprint, bpIdx) => {
    const prescriptionKey = getPrescriptionKeyForBlock(blueprint);
    const baselineRx =
      template && cycleBaseline
        ? cycleBaseline.prescriptions[prescriptionKey] ??
          cycleBaseline.prescriptions[blueprint.exerciseId]
        : undefined;

    const requestedExerciseId =
      blueprint.adaptiveVariant &&
      baselineRx?.resolvedExerciseId &&
      catalog.some((entry) => entry.id === baselineRx.resolvedExerciseId)
        ? baselineRx.resolvedExerciseId
        : blueprint.exerciseId;

    // Never silently substitute explicit user template exercises due to tendons — only for equipment unavailability or explicit session swaps.
    const resolved = resolveExerciseForEquipment(
      requestedExerciseId,
      catalog,
      equipmentProfile,
      preferences,
      sessionSwaps,
      blueprint.section === 'warmup' || Boolean(template) ? [] : avoidTendons,
      activeExerciseIds,
    );

    const ex = resolved.exercise;

    // Invariant: NEVER allow any front_lever_bonus exercise inside main sessions (unless explicit custom/template bonus).
    if (
      !template &&
      sessionType !== 'bonus_6' &&
      (ex.category === 'front_lever_bonus' || !ex.allowedInMainSessions)
    ) {
      return;
    }

    // Prevent identical duplicates within auto-generated sections, but preserve every explicit block in user templates.
    const dedupKey = `${blueprint.section}:${blueprint.circuitGroupId ?? ''}:${ex.id}`;
    if (!template && usedIdsInSection.has(dedupKey)) {
      return;
    }
    usedIdsInSection.add(dedupKey);

    const past = analyzePastExposure(ex, pastSessions);
    let targetLoadKg = 0;
    let targetRepsOrSec = blueprint.repsOrSecOverride ?? ex.repRangeMin;
    let tempoTag: TempoOrPauseTag =
      ex.metricType === 'isometric_sec'
        ? 'strict_iso'
        : ex.category === 'muscle_up' && ex.id === 'mu-explosive-high-pull'
          ? 'controlled_explosive'
          : 'standard';
    let assistanceCue = blueprint.assistanceCue ?? past?.lastAssistanceCue;
    let progressionCue =
      blueprint.exactCue ??
      (!autoAdapt
        ? 'Mode manuel — paramètres exacts de ta séance type.'
        : ex.metricType === 'weighted_reps'
          ? `Valider ${ex.repRangeMax} reps strictes (RPE ≤ 8,5) avant +${minInc} kg.`
          : `Viser ${ex.repRangeMin}–${ex.repRangeMax}${ex.metricType === 'isometric_sec' ? ' s' : ' reps'} propres sans échec.`);

    const hasBeltPlates = equipmentProfile.availableEquipment.includes('dip_belt_plates');
    let usedBaselineSetsMultiplier: number | undefined;

    if (template && cycleBaseline) {
      usedBaselineSetsMultiplier = baselineRx?.setsMultiplier;
      const cueParts: string[] = [];
      if (blueprint.exactCue) cueParts.push(blueprint.exactCue);
      if (isDeload) {
        cueParts.push('Cycle Deload (-15 % / -40 % vol.)');
      } else if (blueprint.adaptiveVariant && blueprint.progressionFamily) {
        cueParts.push(`Variante auto · ${PROGRESSION_FAMILY_LABELS[blueprint.progressionFamily]}`);
      }

      if (ex.metricType === 'weighted_reps') {
        if (!hasBeltPlates) {
          targetLoadKg = 0;
          targetRepsOrSec = baselineRx?.targetRepsOrSec ?? blueprint.repsOrSecOverride ?? ex.repRangeMin;
          tempoTag = ex.category === 'weighted_dip' ? 'pause_bottom_1s' : 'pause_top_1s';
          cueParts.push('Sans ceinture de lest : exécution stricte poids de corps.');
        } else if (blueprint.loadPercent1RM) {
          const ref1RM = isDipWeightedExercise(ex.id)
            ? cycleBaseline.estimatedDip1RMKg
            : isPullWeightedExercise(ex.id)
              ? cycleBaseline.estimatedPull1RMKg
              : 0;
          const pctCalc =
            ref1RM > 0
              ? computeWeightedTargetFromPercent1RM(ref1RM, blueprint.loadPercent1RM, minInc)
              : null;
          const rawLoad =
            baselineRx?.targetLoadKg !== undefined
              ? baselineRx.targetLoadKg
              : pctCalc?.loadKg ?? blueprint.targetLoadKgOverride ?? DEFAULT_WEIGHTED_LOAD_KG[ex.id] ?? 0;
          targetLoadKg =
            isDeload && !cycleBaseline.isDeload && rawLoad > 0
              ? Math.max(0, roundToIncrement(rawLoad * 0.85, minInc))
              : roundToIncrement(rawLoad, minInc);
          targetRepsOrSec =
            baselineRx?.targetRepsOrSec ?? pctCalc?.targetReps ?? blueprint.repsOrSecOverride ?? ex.repRangeMin;
          tempoTag = baselineRx?.tempoOrPauseTag ?? 'standard';
          if (!isDeload) {
            cueParts.push(`${blueprint.loadPercent1RM} % 1RM · Base stable`);
          }
        } else {
          const rawLoad =
            baselineRx?.targetLoadKg ?? blueprint.targetLoadKgOverride ?? DEFAULT_WEIGHTED_LOAD_KG[ex.id] ?? 0;
          targetLoadKg =
            isDeload && !cycleBaseline.isDeload && rawLoad > 0
              ? Math.max(0, roundToIncrement(rawLoad * 0.85, minInc))
              : roundToIncrement(rawLoad, minInc);
          targetRepsOrSec = baselineRx?.targetRepsOrSec ?? blueprint.repsOrSecOverride ?? ex.repRangeMin;
          tempoTag = baselineRx?.tempoOrPauseTag ?? 'standard';
          if (!isDeload && cueParts.length === 0) cueParts.push('Base de cycle stable.');
        }
      } else {
        const rawReps =
          blueprint.circuitMode === 'interval_30_10'
            ? blueprint.circuitWorkSec ?? blueprint.repsOrSecOverride ?? 30
            : baselineRx?.targetRepsOrSec ??
              blueprint.repsOrSecOverride ??
              (ex.metricType === 'isometric_sec'
                ? Math.round((ex.repRangeMin + ex.repRangeMax) / 2)
                : ex.repRangeMin);
        targetRepsOrSec =
          isDeload && !cycleBaseline.isDeload && blueprint.section !== 'warmup'
            ? Math.max(1, Math.round(rawReps * 0.85))
            : rawReps;
        tempoTag =
          baselineRx?.tempoOrPauseTag ??
          (ex.metricType === 'isometric_sec' ? 'strict_iso' : 'standard');
        if (!isDeload && cueParts.length === 0) cueParts.push('Base de cycle stable.');
      }

      if (cueParts.length > 0) {
        progressionCue = cueParts.join(' · ');
      }
    } else if (ex.metricType === 'weighted_reps') {
      if (!hasBeltPlates) {
        targetLoadKg = 0;
        targetRepsOrSec = blueprint.repsOrSecOverride ?? ex.repRangeMin;
        tempoTag = ex.category === 'weighted_dip' ? 'pause_bottom_1s' : 'pause_top_1s';
        progressionCue = `Sans ceinture de lest : exécution poids de corps en tempo/pause strict (${ex.repRangeMin}–${ex.repRangeMax} reps).`;
      } else if (!autoAdapt) {
        targetLoadKg = roundToIncrement(
          blueprint.targetLoadKgOverride ??
            past?.lastLoadKg ??
            DEFAULT_WEIGHTED_LOAD_KG[ex.id] ??
            0,
          minInc,
        );
        targetRepsOrSec = blueprint.repsOrSecOverride ?? ex.repRangeMin;
      } else {
        const baseLoad = past
          ? past.lastLoadKg
          : blueprint.targetLoadKgOverride !== undefined
            ? roundToIncrement(blueprint.targetLoadKgOverride, minInc)
            : DEFAULT_WEIGHTED_LOAD_KG[ex.id] ?? 0;

        if (past) {
          const prog = computeWeightedProgression({
            currentLoadKg: baseLoad,
            repRangeMin: ex.repRangeMin,
            repRangeMax: ex.repRangeMax,
            sets: past.workingSets.map((set) => ({
              actualReps: set.actualRepsOrSec ?? 0,
              isClean: set.isClean,
              rpe: set.rpe,
            })),
            consecutiveStalls: past.consecutiveStalls,
            currentTempoTag: past.lastTempoTag,
            isDip: ex.category === 'weighted_dip',
            incrementKg: minInc,
            feedback: past.postFeedback,
          });
          targetLoadKg = prog.nextLoadKg;
          targetRepsOrSec = prog.nextTargetReps;
          tempoTag = prog.nextTempoTag;
          progressionCue = blueprint.exactCue ? `${blueprint.exactCue} · ${prog.rationale}` : prog.rationale;
        } else {
          targetLoadKg = roundToIncrement(baseLoad, minInc);
          targetRepsOrSec = blueprint.repsOrSecOverride ?? ex.repRangeMin;
        }

        if (isDeload && targetLoadKg > 0) {
          targetLoadKg = Math.max(0, roundToIncrement(targetLoadKg * 0.85, minInc));
          progressionCue = `Décharge active : -15 % charge et -40 % volume pour régénérer les tendons.`;
        } else if (mode === 'protection' && targetLoadKg > 0) {
          targetLoadKg = Math.max(0, roundToIncrement(targetLoadKg * 0.88, minInc));
          progressionCue = `Mode protection : charge allégée (-12 %), exécution stricte RPE ≤ 8.`;
        } else if (
          checkinResult.shouldProtectPull &&
          sessionType === 'pull_force_mu' &&
          ex.category === 'weighted_pullup' &&
          targetLoadKg > 0
        ) {
          targetLoadKg = Math.max(0, roundToIncrement(targetLoadKg * 0.9, minInc));
          progressionCue = `Bloc dévers récent (< 36 h) : tirage lesté protégé (-10 %).`;
        }
      }
    } else if (!autoAdapt) {
      targetRepsOrSec =
        blueprint.repsOrSecOverride ??
        (ex.metricType === 'isometric_sec'
          ? Math.round((ex.repRangeMin + ex.repRangeMax) / 2)
          : ex.repRangeMin);
    } else if (past) {
      const skillProg = computeSkillProgression({
        currentTargetSecOrReps: past.lastTargetRepsOrSec,
        repRangeMax: ex.repRangeMax,
        sets: past.workingSets.map((set) => ({
          actualValue: set.actualRepsOrSec ?? 0,
          isClean: set.isClean,
          rpe: set.rpe,
        })),
        feedback: past.postFeedback,
        currentAssistanceCue: assistanceCue,
      });
      targetRepsOrSec =
        blueprint.circuitMode === 'interval_30_10'
          ? blueprint.repsOrSecOverride ?? skillProg.nextTarget
          : skillProg.nextTarget;
      assistanceCue = skillProg.nextAssistanceCue;
      progressionCue = blueprint.exactCue
        ? `${blueprint.exactCue} · ${skillProg.rationale}`
        : skillProg.rationale;

      if (isDeload) {
        targetRepsOrSec = Math.max(1, Math.round(targetRepsOrSec * 0.85));
        progressionCue = `Décharge active : volume -40 %, technique facile et fluide.`;
      }
    } else {
      targetRepsOrSec =
        blueprint.repsOrSecOverride ??
        (ex.metricType === 'isometric_sec'
          ? Math.round((ex.repRangeMin + ex.repRangeMax) / 2)
          : ex.repRangeMin);
      if (isDeload) {
        targetRepsOrSec = Math.max(1, Math.round(targetRepsOrSec * 0.85));
        progressionCue = `Décharge active : volume réduit (-40 %) et qualité technique.`;
      } else if (mode === 'protection' && blueprint.section !== 'warmup') {
        targetRepsOrSec = Math.max(1, Math.round(targetRepsOrSec * 0.88));
      }
    }

    targetLoadKg = Math.max(0, Math.min(200, targetLoadKg));
    targetRepsOrSec = clampInt(targetRepsOrSec, 1, 300);

    const baseWorkingCount =
      template && cycleBaseline
        ? blueprint.circuitMode === 'interval_30_10'
          ? blueprint.circuitRounds ?? blueprint.setsOverride ?? ex.defaultSets
          : isDeload && blueprint.section !== 'warmup'
            ? Math.max(
                1,
                Math.round(
                  (blueprint.setsOverride ?? ex.defaultSets) *
                    (usedBaselineSetsMultiplier ?? 0.6),
                ),
              )
            : blueprint.setsOverride ?? ex.defaultSets
        : !autoAdapt
          ? blueprint.setsOverride ?? ex.defaultSets
          : blueprint.setsOverride
            ? blueprint.circuitMode === 'interval_30_10'
              ? blueprint.circuitRounds ?? blueprint.setsOverride
              : isDeload
                ? Math.max(1, Math.round(blueprint.setsOverride * 0.6))
                : mode === 'protection' && blueprint.section !== 'accessory_core_prehab'
                  ? Math.max(1, Math.round(blueprint.setsOverride * 0.75))
                  : blueprint.setsOverride
            : adjustWorkingSetsCount(
                ex,
                blueprint.section,
                profile.activeBlock,
                mode,
                isDeload,
              );
    const workingCount = clampInt(baseWorkingCount, 1, 8);

    const sets: WorkoutSet[] = [];
    let setOrder = 1;

    if (
      ex.metricType === 'weighted_reps' &&
      blueprint.section === 'main' &&
      targetLoadKg > 0
    ) {
      const warmups = generateWarmupSets(targetLoadKg, minInc);
      for (const warmup of warmups) {
        if (sets.length >= 12) break;
        sets.push({
          id: `${id}-${bpIdx + 1}-w${setOrder}`,
          exerciseId: ex.id,
          ...(resolved.substituted && resolved.originalExerciseId
            ? { originalExerciseId: resolved.originalExerciseId }
            : {}),
          setOrder,
          isWarmup: true,
          targetLoadKg: Math.max(0, Math.min(200, warmup.loadKg)),
          targetRepsOrSec: clampInt(warmup.reps, 1, 300),
          tempoOrPauseTag: 'standard',
          isClean: true,
          restSec: clampInt(Math.round(ex.defaultRestSec * 0.35), 30, 60),
        });
        setOrder += 1;
      }
    }

    for (let i = 0; i < workingCount; i += 1) {
      if (sets.length >= 12) break;
      sets.push({
        id: `${id}-${bpIdx + 1}-${setOrder}`,
        exerciseId: ex.id,
        ...(resolved.substituted && resolved.originalExerciseId
          ? { originalExerciseId: resolved.originalExerciseId }
          : {}),
        setOrder,
        isWarmup: false,
        targetLoadKg,
        targetRepsOrSec,
        tempoOrPauseTag: tempoTag,
        ...(assistanceCue ? { assistanceCue: truncate(assistanceCue, 120) } : {}),
        isClean: true,
        restSec: clampInt(blueprint.restSecOverride ?? ex.defaultRestSec, 0, 360),
      });
      setOrder += 1;
    }

    const finalProgressionCue = blueprint.cuePrefix
      ? `${blueprint.cuePrefix}${progressionCue}`
      : progressionCue;

    exercises.push({
      exerciseId: ex.id,
      ...(resolved.substituted && resolved.originalExerciseId
        ? { originalExerciseId: resolved.originalExerciseId }
        : {}),
      section: blueprint.section,
      ...(resolved.substituted && resolved.reason
        ? { substitutedReason: truncate(resolved.reason, 160) }
        : {}),
      ...(past?.summary ? { lastSessionSummary: past.summary } : {}),
      progressionCue: truncate(finalProgressionCue, 220),
      ...(blueprint.circuitGroupId ? { circuitGroupId: blueprint.circuitGroupId } : {}),
      ...(blueprint.circuitLabel ? { circuitLabel: blueprint.circuitLabel } : {}),
      ...(blueprint.circuitRounds ? { circuitRounds: blueprint.circuitRounds } : {}),
      ...(blueprint.circuitMode ? { circuitMode: blueprint.circuitMode } : {}),
      ...(blueprint.circuitWorkSec ? { circuitWorkSec: blueprint.circuitWorkSec } : {}),
      ...(blueprint.circuitRestSec ? { circuitRestSec: blueprint.circuitRestSec } : {}),
      sets,
    });
  });

  const finalExercises = exercises.slice(0, 16);

  const baseSession: WorkoutSession = {
    id,
    ownerId,
    scheduledDate,
    sessionType,
    title: truncate(
      template
        ? template.name
        : getSessionTitle(sessionType, sessionType === 'bonus_6' ? profile.bonusModule : undefined),
      120,
    ),
    blockSnapshot: profile.activeBlock,
    equipmentProfileIdSnapshot: equipmentProfile.id,
    mode,
    ...(sessionType === 'bonus_6' ? { bonusModule: profile.bonusModule } : {}),
    isDeload,
    ...(template ? { durationMin: template.durationMin } : {}),
    exercises: finalExercises,
    updatedAt: new Date().toISOString(),
  };

  if (absFinisherMode && absFinisherMode !== 'none' && template?.category !== 'abs') {
    return appendAbsFinisherToSession(baseSession, absFinisherMode, catalog);
  }
  return baseSession;
}

export function applyExpressModeToSession(session: WorkoutSession): WorkoutSession {
  const nextExercises = session.exercises.map((block) => {
    const warmups = block.sets.filter((set) => set.isWarmup);
    const working = block.sets.filter((set) => !set.isWarmup);

    const maxWorking =
      block.section === 'main' || block.section === 'bonus_fl'
        ? Math.min(working.length, 3)
        : block.section === 'handstand_fresh'
          ? Math.min(working.length, 2)
          : Math.min(working.length, 2);

    const trimmedWarmups =
      block.section === 'main' ? warmups.slice(-2) : warmups.slice(0, 1);

    const trimmedWorking = working.slice(0, maxWorking).map((set) => ({
      ...set,
      restSec: set.restSec > 0 ? Math.max(60, Math.round(set.restSec * 0.75)) : 0,
    }));

    const combined = [...trimmedWarmups, ...trimmedWorking].map((set, idx) => ({
      ...set,
      setOrder: idx + 1,
    }));

    return {
      ...block,
      progressionCue: truncate(`Express ~35–45 min · ${block.progressionCue}`, 220),
      sets: combined.length > 0 ? combined : block.sets,
    };
  });

  return {
    ...session,
    durationMin: 40,
    exercises: nextExercises,
    updatedAt: new Date().toISOString(),
  };
}

const WARMUP_ZONE_BY_EXERCISE_ID: Record<string, string> = {
  'warmup-wrist-prep': 'Poignets',
  'warmup-scap-cars-band': 'Épaules & scapulas',
  'warmup-scap-cars-floor': 'Épaules & scapulas',
  'warmup-thoracic-shoulder-opener': 'Ouverture épaules / thoracique',
  'warmup-elbow-bicep-glide': 'Coudes & biceps',
  'warmup-straddle-pancake': 'Hanches / straddle',
};

const DEFAULT_WARMUP_ZONES_BY_SESSION: Record<SessionType, string[]> = {
  pull_force_mu: ['Poignets', 'Épaules & scapulas', 'Coudes & biceps'],
  push_1_planche_hspu: ['Poignets', 'Épaules & scapulas', 'Ouverture épaules'],
  push_2_planche_dips: ['Poignets', 'Épaules & scapulas', 'Ouverture épaules'],
  bonus_6: ['Poignets', 'Épaules & scapulas'],
  climbing: ['Doigts & avant-bras', 'Épaules & scapulas', 'Poignets'],
  rest: [],
};

function mapWarmupExerciseToZone(
  exerciseId: string,
  catalogMap: Map<string, Exercise>,
): string {
  const mapped = WARMUP_ZONE_BY_EXERCISE_ID[exerciseId];
  if (mapped) return mapped;
  const ex = catalogMap.get(exerciseId);
  if (ex) {
    return ex.primaryMuscles[0] ?? ex.shortName;
  }
  return 'Mobilité générale';
}

export function getWarmupZonesForSession(
  blocks: PlannedExerciseBlock[],
  catalogMap: Map<string, Exercise>,
  sessionType?: SessionType,
): { zones: string[]; warmupBlocks: PlannedExerciseBlock[] } {
  const warmupBlocks = blocks.filter((b) => b.section === 'warmup');
  const seen = new Set<string>();
  const zones: string[] = [];

  for (const block of warmupBlocks) {
    const label = mapWarmupExerciseToZone(block.exerciseId, catalogMap);
    if (!seen.has(label)) {
      seen.add(label);
      zones.push(label);
    }
  }

  if (zones.length === 0 && sessionType) {
    const defaults = DEFAULT_WARMUP_ZONES_BY_SESSION[sessionType];
    for (const label of defaults) {
      if (!seen.has(label)) {
        seen.add(label);
        zones.push(label);
      }
    }
  }

  return { zones, warmupBlocks };
}

export function getWarmupZonesForTemplate(
  template: WorkoutTemplate,
  catalogMap: Map<string, Exercise>,
): string[] {
  const seen = new Set<string>();
  const zones: string[] = [];

  for (const block of template.blocks) {
    if (block.section !== 'warmup') continue;
    const label = mapWarmupExerciseToZone(block.exerciseId, catalogMap);
    if (!seen.has(label)) {
      seen.add(label);
      zones.push(label);
    }
  }

  if (zones.length === 0 && template.category !== 'abs') {
    return [...DEFAULT_WARMUP_ZONES_BY_SESSION[template.baseSessionType]];
  }
  return zones;
}

export function buildCompletedSessionFromAiLog(
  parsed: ParsedWorkoutLogResult,
  params: {
    ownerId: string;
    scheduledDate: string;
    equipmentProfileId: string;
    blockSnapshot?: TrainingBlock;
    catalog: Exercise[];
    nowIso?: string;
    markCompleted?: boolean;
  },
): WorkoutSession {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const markCompleted = params.markCompleted ?? true;
  const catalogMap = new Map(params.catalog.map((e) => [e.id, e]));
  const sessionId = `ai-log-${Date.now().toString(36)}`;

  const resolvedSessionType: TrainableSessionType =
    parsed.inferredSessionType === 'pull_force_mu' ||
    parsed.inferredSessionType === 'push_1_planche_hspu' ||
    parsed.inferredSessionType === 'push_2_planche_dips' ||
    parsed.inferredSessionType === 'bonus_6'
      ? parsed.inferredSessionType
      : 'bonus_6';

  const blocks: PlannedExerciseBlock[] = [];
  let prevCircuitKey: string | null = null;
  let currentCircuitGroupId: string | undefined;
  let circuitCounter = 0;

  for (const entry of parsed.exercises) {
    if (blocks.length >= 16) break;
    const ex = catalogMap.get(entry.exerciseId);
    if (!ex) continue;

    const section: PlannedExerciseBlock['section'] =
      ex.movementPattern === 'warmup'
        ? 'warmup'
        : ex.category === 'handstand_skill'
          ? 'handstand_fresh'
          : ex.category === 'front_lever_bonus'
            ? 'bonus_fl'
            : ex.category === 'compression_core' || ex.category === 'prehab'
              ? 'accessory_core_prehab'
              : 'main';

    const rawCircuitLabel = entry.circuitLabel?.trim();
    const normCircuitKey = rawCircuitLabel ? rawCircuitLabel.toLowerCase().replace(/\s+/g, ' ') : null;
    let circuitMeta: Pick<
      PlannedExerciseBlock,
      'circuitGroupId' | 'circuitLabel' | 'circuitRounds' | 'circuitMode'
    > = {};

    if (rawCircuitLabel && normCircuitKey) {
      if (normCircuitKey !== prevCircuitKey) {
        circuitCounter += 1;
        currentCircuitGroupId = `ai-circuit-${circuitCounter}`;
        prevCircuitKey = normCircuitKey;
      }
      circuitMeta = {
        circuitGroupId: currentCircuitGroupId,
        circuitLabel: truncate(rawCircuitLabel, 80),
        circuitRounds: clampInt(entry.sets.length, 1, 6),
        circuitMode: 'rounds',
      };
    } else {
      prevCircuitKey = null;
      currentCircuitGroupId = undefined;
    }

    const sets: WorkoutSet[] = entry.sets.slice(0, 12).map((s, sIdx) => {
      const loadKg =
        ex.metricType === 'weighted_reps'
          ? Math.max(0, Math.min(200, Math.round((s.loadKg ?? 0) * 10) / 10))
          : 0;
      const repsOrSec = clampInt(s.repsOrSec, 1, 300);
      const roundedRpe =
        s.rpe !== undefined && Number.isFinite(s.rpe)
          ? Math.max(1, Math.min(10, Math.round(s.rpe * 2) / 2))
          : undefined;
      return {
        id: `${sessionId}-${blocks.length + 1}-${sIdx + 1}`,
        exerciseId: ex.id,
        setOrder: sIdx + 1,
        isWarmup: section === 'warmup',
        targetLoadKg: loadKg,
        targetRepsOrSec: repsOrSec,
        actualLoadKg: loadKg,
        actualRepsOrSec: repsOrSec,
        tempoOrPauseTag: ex.metricType === 'isometric_sec' ? 'strict_iso' : 'standard',
        isClean: s.isClean,
        ...(roundedRpe !== undefined ? { rpe: roundedRpe } : {}),
        restSec: ex.defaultRestSec,
        completedAt: nowIso,
      };
    });

    if (sets.length === 0) continue;
    blocks.push({
      exerciseId: ex.id,
      section,
      progressionCue: 'Enregistré depuis ton compte-rendu dicté / écrit.',
      ...circuitMeta,
      sets,
    });
  }

  if (blocks.length === 0) {
    throw new Error('Aucun exercice reconnu dans le catalogue.');
  }

  const trimmedNotes = parsed.summaryNotes?.trim();

  return WorkoutSessionSchema.parse({
    id: sessionId,
    ownerId: params.ownerId,
    scheduledDate: params.scheduledDate.slice(0, 10),
    sessionType: resolvedSessionType,
    title: truncate(parsed.inferredTitle.trim() || 'Séance dictée', 120),
    blockSnapshot: params.blockSnapshot ?? 'planche_hspu',
    equipmentProfileIdSnapshot: params.equipmentProfileId,
    mode: 'standard',
    isDeload: false,
    durationMin: clampInt(parsed.durationMin, 5, 360),
    exercises: blocks,
    postFeedback: parsed.postFeedback,
    ...(trimmedNotes ? { notes: truncate(trimmedNotes, 1000) } : {}),
    startedAt: nowIso,
    ...(markCompleted ? { completedAt: nowIso } : {}),
    updatedAt: nowIso,
  });
}


