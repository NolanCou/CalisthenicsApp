import { computeCheckinMode, computeTendonTrafficLight } from './autoregulation.js';
import { generateWarmupSets, roundToIncrement } from './calculators.js';
import { computeSkillProgression, computeWeightedProgression } from './progression.js';
import { resolveExerciseForEquipment } from './substitution.js';
import type {
  AthleteProfile,
  BonusModule,
  ClimbingLog,
  EquipmentProfile,
  Exercise,
  ExercisePreference,
  PlannedExerciseBlock,
  ReadinessMode,
  TempoOrPauseTag,
  TendonCheckin,
  TendonZone,
  WorkoutSession,
  WorkoutSet,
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
  cuePrefix?: string;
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
  const avoidTendons = Array.from(avoidTendonsSet);

  const completedCount = pastSessions.filter((s) => Boolean(s.completedAt)).length;
  const phaseInfo = getProgrammingPhase(completedCount);

  const blueprints = buildBlueprints(
    sessionType,
    profile.activeBlock,
    profile.bonusModule,
    mode,
    phaseInfo.phase,
  );

  const exercises: PlannedExerciseBlock[] = [];
  const usedIdsInSection = new Set<string>();
  const minInc = equipmentProfile.minPlateIncrementKg;
  const isDeload = profile.deloadActive;

  blueprints.forEach((blueprint, bpIdx) => {
    const resolved = resolveExerciseForEquipment(
      blueprint.exerciseId,
      catalog,
      equipmentProfile,
      preferences,
      sessionSwaps,
      blueprint.section === 'warmup' ? [] : avoidTendons,
    );

    const ex = resolved.exercise;

    // Invariant: NEVER allow any front_lever_bonus exercise inside main sessions.
    if (
      sessionType !== 'bonus_6' &&
      (ex.category === 'front_lever_bonus' || !ex.allowedInMainSessions)
    ) {
      return;
    }

    // Prevent identical duplicates within the same section after fallback substitution.
    const dedupKey = `${blueprint.section}:${ex.id}`;
    if (usedIdsInSection.has(dedupKey)) {
      return;
    }
    usedIdsInSection.add(dedupKey);

    const past = analyzePastExposure(ex, pastSessions);
    let targetLoadKg = 0;
    let targetRepsOrSec = ex.repRangeMin;
    let tempoTag: TempoOrPauseTag =
      ex.metricType === 'isometric_sec'
        ? 'strict_iso'
        : ex.category === 'muscle_up' && ex.id === 'mu-explosive-high-pull'
          ? 'controlled_explosive'
          : 'standard';
    let assistanceCue = blueprint.assistanceCue ?? past?.lastAssistanceCue;
    let progressionCue =
      ex.metricType === 'weighted_reps'
        ? `Valider ${ex.repRangeMax} reps strictes (RPE ≤ 8,5) avant +${minInc} kg.`
        : `Viser ${ex.repRangeMin}–${ex.repRangeMax}${ex.metricType === 'isometric_sec' ? ' s' : ' reps'} propres sans échec.`;

    const hasBeltPlates = equipmentProfile.availableEquipment.includes('dip_belt_plates');

    if (ex.metricType === 'weighted_reps') {
      if (!hasBeltPlates) {
        targetLoadKg = 0;
        targetRepsOrSec = ex.repRangeMin;
        tempoTag = ex.category === 'weighted_dip' ? 'pause_bottom_1s' : 'pause_top_1s';
        progressionCue = `Sans ceinture de lest : exécution poids de corps en tempo/pause strict (${ex.repRangeMin}–${ex.repRangeMax} reps).`;
      } else {
        const baseLoad = past
          ? past.lastLoadKg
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
          progressionCue = prog.rationale;
        } else {
          targetLoadKg = roundToIncrement(baseLoad, minInc);
          targetRepsOrSec = ex.repRangeMin;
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
      targetRepsOrSec = skillProg.nextTarget;
      assistanceCue = skillProg.nextAssistanceCue;
      progressionCue = skillProg.rationale;

      if (isDeload) {
        targetRepsOrSec = Math.max(1, Math.round(targetRepsOrSec * 0.85));
        progressionCue = `Décharge active : volume -40 %, technique facile et fluide.`;
      }
    } else {
      targetRepsOrSec =
        ex.metricType === 'isometric_sec'
          ? Math.round((ex.repRangeMin + ex.repRangeMax) / 2)
          : ex.repRangeMin;
      if (isDeload) {
        targetRepsOrSec = Math.max(1, Math.round(targetRepsOrSec * 0.85));
        progressionCue = `Décharge active : volume réduit (-40 %) et qualité technique.`;
      } else if (mode === 'protection' && blueprint.section !== 'warmup') {
        targetRepsOrSec = Math.max(1, Math.round(targetRepsOrSec * 0.88));
      }
    }

    targetLoadKg = Math.max(0, Math.min(200, targetLoadKg));
    targetRepsOrSec = clampInt(targetRepsOrSec, 1, 300);

    const workingCount = adjustWorkingSetsCount(
      ex,
      blueprint.section,
      profile.activeBlock,
      mode,
      isDeload,
    );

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
      sets,
    });
  });

  const finalExercises = exercises.slice(0, 16);

  return {
    id,
    ownerId,
    scheduledDate,
    sessionType,
    title: truncate(
      getSessionTitle(sessionType, sessionType === 'bonus_6' ? profile.bonusModule : undefined),
      120,
    ),
    blockSnapshot: profile.activeBlock,
    equipmentProfileIdSnapshot: equipmentProfile.id,
    mode,
    ...(sessionType === 'bonus_6' ? { bonusModule: profile.bonusModule } : {}),
    isDeload,
    exercises: finalExercises,
    updatedAt: new Date().toISOString(),
  };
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

