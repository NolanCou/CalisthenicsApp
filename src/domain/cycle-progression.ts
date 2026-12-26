import { computeTendonTrafficLight, evaluateDeloadStatus } from './autoregulation.js';
import { estimateStrict1RM, roundToIncrement } from './calculators.js';
import { computeSkillProgression, computeWeightedProgression } from './progression.js';
import { isExerciseCompatibleWithEquipment } from './substitution.js';
import type {
  AthleteProfile,
  ClimbingLog,
  CycleBaselineSnapshot,
  CycleExercisePrescription,
  EquipmentProfile,
  Exercise,
  PersonalRecord,
  ProgressionFamily,
  TempoOrPauseTag,
  TendonCheckin,
  TrainingCycle,
  WorkoutSession,
  WorkoutTemplate,
  WorkoutTemplateBlock,
} from './schemas.js';

export const PROGRESSION_LADDERS: Record<ProgressionFamily, readonly string[]> = {
  planche_iso: [
    'floor-frog-tuck-lean',
    'wall-toe-planche-lean',
    'tuck-planche-hold',
    'adv-tuck-planche',
    'band-super-adv-tuck-planche',
  ],
  planche_dynamic: [
    'pike-lean-pushup',
    'pseudo-planche-pushup',
    'tuck-planche-pushup',
    'tuck-planche-press-negative',
    'band-planche-pushup',
  ],
  front_lever: [
    'fl-tuck-hold-bonus',
    'fl-scapular-ice-cream-maker',
    'fl-adv-tuck-raises-bonus',
  ],
  hspu: [
    'floor-pike-pushup',
    'elevated-pike-pushup',
    'partial-rom-floor-hspu',
    'wall-hspu-eccentric',
    'chest-to-wall-hspu',
    'freestanding-hspu-negative',
  ],
  handstand: [
    'hs-floor-elevated-line',
    'hs-back-to-wall',
    'hs-chest-to-wall-line',
    'hs-heel-toe-pulls',
    'hs-wall-shoulder-taps',
    'freestanding-handstand',
    'hs-tuck-hold',
  ],
  muscle_up: [
    'mu-explosive-high-pull',
    'mu-band-strict',
    'mu-slow-negative',
    'strict-muscle-up',
    'weighted-muscle-up',
  ],
  weighted_pullup: ['bw-pullup-volume', 'weighted-pullup'],
  weighted_dip: ['straight-bar-dip', 'weighted-dip'],
};

export const PROGRESSION_FAMILY_LABELS: Record<ProgressionFamily, string> = {
  planche_iso: 'Planche (statique)',
  planche_dynamic: 'Planche (dynamique)',
  front_lever: 'Front Lever',
  hspu: 'HSPU / Pike',
  handstand: 'Handstand',
  muscle_up: 'Muscle-Up',
  weighted_pullup: 'Tractions lestées',
  weighted_dip: 'Dips lestés',
};

const DEFAULT_PULL_1RM_KG = 37.5;
const DEFAULT_DIP_1RM_KG = 47.5;

const WEIGHTED_LIFT_IDS = new Set([
  'weighted-pullup',
  'weighted-chinup',
  'weighted-dip',
  'weighted-muscle-up',
]);

export function inferProgressionFamily(exerciseId: string): ProgressionFamily | undefined {
  for (const [family, ladder] of Object.entries(PROGRESSION_LADDERS) as Array<
    [ProgressionFamily, readonly string[]]
  >) {
    if (ladder.includes(exerciseId)) {
      return family;
    }
  }
  return undefined;
}

export function getPrescriptionKeyForBlock(
  block: Pick<WorkoutTemplateBlock, 'exerciseId' | 'adaptiveVariant' | 'progressionFamily'>,
): string {
  if (block.adaptiveVariant) {
    const family = block.progressionFamily ?? inferProgressionFamily(block.exerciseId);
    if (family) {
      return `family:${family}`;
    }
  }
  return block.exerciseId;
}

export function isPullWeightedExercise(exerciseId: string): boolean {
  return exerciseId === 'weighted-pullup' || exerciseId === 'weighted-chinup';
}

export function isDipWeightedExercise(exerciseId: string): boolean {
  return exerciseId === 'weighted-dip';
}

export function computeWeightedTargetFromPercent1RM(
  estimated1RMKg: number,
  loadPercent1RM: number,
  incrementKg: number = 2.5,
): { loadKg: number; targetReps: number } {
  const safe1RM = Math.max(0, estimated1RMKg);
  const safePct = Math.max(40, Math.min(100, loadPercent1RM));
  const loadKg = roundToIncrement(safe1RM * (safePct / 100), incrementKg);
  const targetReps =
    safePct >= 90
      ? 2
      : safePct >= 85
        ? 3
        : safePct >= 80
          ? 5
          : safePct >= 72
            ? 6
            : 8;
  return { loadKg, targetReps };
}

function getInitial1RMs(
  profile: AthleteProfile,
  personalRecords: PersonalRecord[] = [],
): { pull: number; dip: number } {
  let pull = DEFAULT_PULL_1RM_KG;
  let dip = DEFAULT_DIP_1RM_KG;

  const strictPulls = personalRecords.filter(
    (pr) =>
      pr.isStrict &&
      pr.metricType === '1rm_kg' &&
      (pr.exerciseId === 'weighted-pullup' || pr.exerciseId === 'weighted-chinup'),
  );
  if (strictPulls.length > 0) {
    pull = Math.max(...strictPulls.map((pr) => pr.value));
  }

  const strictDips = personalRecords.filter(
    (pr) => pr.isStrict && pr.metricType === '1rm_kg' && pr.exerciseId === 'weighted-dip',
  );
  if (strictDips.length > 0) {
    dip = Math.max(...strictDips.map((pr) => pr.value));
  }

  if (profile.currentWeightKg < 30) {
    return { pull: DEFAULT_PULL_1RM_KG, dip: DEFAULT_DIP_1RM_KG };
  }
  return { pull: roundToIncrement(pull, 2.5), dip: roundToIncrement(dip, 2.5) };
}

export function createInitialCycleBaseline(params: {
  profile: AthleteProfile;
  templates: WorkoutTemplate[];
  catalog: Exercise[];
  personalRecords?: PersonalRecord[];
  nowIso?: string;
}): CycleBaselineSnapshot {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const catalogMap = new Map(params.catalog.map((e) => [e.id, e]));
  const oneRms = getInitial1RMs(params.profile, params.personalRecords);
  const prescriptions: Record<string, CycleExercisePrescription> = {};

  for (const tpl of params.templates) {
    for (const block of tpl.blocks) {
      if (block.section === 'warmup') continue;
      const key = getPrescriptionKeyForBlock(block);
      if (prescriptions[key]) continue;

      const ex = catalogMap.get(block.exerciseId);
      if (!ex) continue;

      if (ex.metricType === 'weighted_reps' && WEIGHTED_LIFT_IDS.has(ex.id)) {
        const ref1RM = isDipWeightedExercise(ex.id)
          ? oneRms.dip
          : isPullWeightedExercise(ex.id)
            ? oneRms.pull
            : 0;
        if (block.loadPercent1RM && ref1RM > 0) {
          const target = computeWeightedTargetFromPercent1RM(ref1RM, block.loadPercent1RM, 2.5);
          prescriptions[key] = {
            resolvedExerciseId: ex.id,
            targetRepsOrSec: target.targetReps,
            targetLoadKg: target.loadKg,
            loadPercent1RM: block.loadPercent1RM,
            tempoOrPauseTag: 'standard',
          };
          continue;
        }
        const fallbackLoad =
          block.targetLoadKg !== undefined
            ? roundToIncrement(block.targetLoadKg, 2.5)
            : ref1RM > 0
              ? roundToIncrement(ref1RM * 0.8, 2.5)
              : 0;
        prescriptions[key] = {
          resolvedExerciseId: ex.id,
          targetRepsOrSec: block.repsOrSec || ex.repRangeMin,
          targetLoadKg: fallbackLoad,
          tempoOrPauseTag: 'standard',
        };
        continue;
      }

      prescriptions[key] = {
        resolvedExerciseId: ex.id,
        targetRepsOrSec: Math.max(1, Math.min(300, block.repsOrSec || ex.repRangeMin)),
        tempoOrPauseTag: ex.metricType === 'isometric_sec' ? 'strict_iso' : 'standard',
      };
    }
  }

  return {
    id: `base-${nowIso.slice(0, 10)}-g1`,
    label: 'Base #1',
    createdAt: nowIso,
    isDeload: Boolean(params.profile.deloadActive),
    estimatedPull1RMKg: oneRms.pull,
    estimatedDip1RMKg: oneRms.dip,
    prescriptions,
  };
}

export type CycleDiffKind =
  | 'upgrade_variant'
  | 'load_up'
  | 'reps_up'
  | 'deload'
  | 'protect'
  | 'keep';

export interface CycleRefreshDiffItem {
  key: string;
  title: string;
  beforeText: string;
  afterText: string;
  kind: CycleDiffKind;
  reason: string;
}

export interface CycleRefreshPreview {
  nextBaseline: CycleBaselineSnapshot;
  diffs: CycleRefreshDiffItem[];
  deloadRecommended: boolean;
  deloadReason?: string;
  sessionsAnalyzedCount: number;
}

function formatPrescriptionShort(
  rx: CycleExercisePrescription | undefined,
  catalogMap: Map<string, Exercise>,
): string {
  if (!rx) return '—';
  const ex = catalogMap.get(rx.resolvedExerciseId);
  const name = ex?.shortName ?? rx.resolvedExerciseId;
  if (ex?.metricType === 'weighted_reps') {
    const loadTxt = rx.targetLoadKg !== undefined ? `+${rx.targetLoadKg} kg` : 'PDC';
    const pctTxt = rx.loadPercent1RM ? ` (${rx.loadPercent1RM}%)` : '';
    return `${name} · ${rx.targetRepsOrSec} reps · ${loadTxt}${pctTxt}`;
  }
  const unit = ex?.metricType === 'isometric_sec' ? ' s' : ' reps';
  const volTxt = rx.setsMultiplier && rx.setsMultiplier < 0.9 ? ' · vol -40%' : '';
  return `${name} · ${rx.targetRepsOrSec}${unit}${volTxt}`;
}

interface LatestExposureInfo {
  workingSets: Array<{
    actualRepsOrSec: number;
    actualLoadKg: number;
    isClean: boolean;
    rpe?: number;
  }>;
  feedback?: WorkoutSession['postFeedback'];
  tempoTag: TempoOrPauseTag;
  completedAt: string;
}

function getLatestExposure(
  exerciseId: string,
  sessions: WorkoutSession[],
): LatestExposureInfo | null {
  const ordered = [...sessions]
    .filter((s) => Boolean(s.completedAt))
    .sort((a, b) => (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt));

  for (const session of ordered) {
    const block = session.exercises.find((b) => b.exerciseId === exerciseId);
    if (!block) continue;
    const working = block.sets.filter((s) => !s.isWarmup && Boolean(s.completedAt));
    if (working.length === 0) continue;
    return {
      workingSets: working.map((s) => ({
        actualRepsOrSec: s.actualRepsOrSec ?? s.targetRepsOrSec,
        actualLoadKg: s.actualLoadKg ?? s.targetLoadKg,
        isClean: s.isClean,
        rpe: s.rpe,
      })),
      feedback: session.postFeedback,
      tempoTag: working[0]?.tempoOrPauseTag ?? 'standard',
      completedAt: session.completedAt ?? session.updatedAt,
    };
  }
  return null;
}

function getNextLadderExercise(
  currentId: string,
  family: ProgressionFamily,
  catalogMap: Map<string, Exercise>,
  equipmentProfile: EquipmentProfile,
): Exercise | null {
  const ladder = PROGRESSION_LADDERS[family];
  const idx = ladder.indexOf(currentId);
  if (idx < 0) return null;
  for (let i = idx + 1; i < ladder.length; i += 1) {
    const candidate = catalogMap.get(ladder[i]);
    if (candidate && isExerciseCompatibleWithEquipment(candidate, equipmentProfile)) {
      return candidate;
    }
  }
  return null;
}

export function computeNextCycleBaseline(params: {
  currentBaseline: CycleBaselineSnapshot;
  templates: WorkoutTemplate[];
  catalog: Exercise[];
  profile: AthleteProfile;
  completedSessions: WorkoutSession[];
  climbingLogs: ClimbingLog[];
  tendonCheckins: TendonCheckin[];
  equipmentProfile: EquipmentProfile;
  forceDeload?: boolean;
  nextGeneration?: number;
  nowIso?: string;
}): CycleRefreshPreview {
  const {
    currentBaseline,
    templates,
    catalog,
    profile,
    completedSessions,
    climbingLogs,
    tendonCheckins,
    equipmentProfile,
    forceDeload = false,
  } = params;
  const nowIso = params.nowIso ?? new Date().toISOString();
  const minInc = equipmentProfile.minPlateIncrementKg || 2.5;
  const catalogMap = new Map(catalog.map((e) => [e.id, e]));

  const sinceBaseline = completedSessions.filter(
    (s) => Boolean(s.completedAt) && (s.completedAt ?? s.updatedAt) > currentBaseline.createdAt,
  );
  const analysisSessions =
    sinceBaseline.length > 0
      ? sinceBaseline
      : [...completedSessions]
          .filter((s) => Boolean(s.completedAt))
          .sort((a, b) => (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt))
          .slice(0, 8);

  const deloadEval = evaluateDeloadStatus(profile);
  const tendonLight = computeTendonTrafficLight(tendonCheckins, climbingLogs, nowIso);
  const strainedZones = new Set(tendonLight.activeAlerts.map((a) => a.zone));
  const deloadRecommended =
    deloadEval.shouldRecommendDeload || tendonLight.activeAlerts.length >= 2;
  const deloadReason = deloadEval.shouldRecommendDeload
    ? deloadEval.message
    : tendonLight.activeAlerts.length >= 2
      ? `Vigilance tendineuse active sur ${tendonLight.activeAlerts.length} zones.`
      : undefined;

  let nextPull1RM = currentBaseline.estimatedPull1RMKg;
  let nextDip1RM = currentBaseline.estimatedDip1RMKg;

  if (!forceDeload) {
    // Update strict 1RMs from clean controlled weighted sets (RPE <= 8.5).
    for (const session of analysisSessions) {
      for (const blk of session.exercises) {
        if (!isPullWeightedExercise(blk.exerciseId) && !isDipWeightedExercise(blk.exerciseId)) {
          continue;
        }
        const cleanWorking = blk.sets.filter(
          (s) => !s.isWarmup && Boolean(s.completedAt) && s.isClean && (s.rpe ?? 8) <= 8.5,
        );
        for (const s of cleanWorking) {
          const load = s.actualLoadKg ?? s.targetLoadKg;
          const reps = s.actualRepsOrSec ?? s.targetRepsOrSec;
          if (load <= 0 || reps <= 0) continue;
          const est = estimateStrict1RM(profile.currentWeightKg, load, reps);
          if (isPullWeightedExercise(blk.exerciseId) && est.added1RmKg > nextPull1RM) {
            nextPull1RM = roundToIncrement(est.added1RmKg, minInc);
          }
          if (isDipWeightedExercise(blk.exerciseId) && est.added1RmKg > nextDip1RM) {
            nextDip1RM = roundToIncrement(est.added1RmKg, minInc);
          }
        }
      }
    }
  }

  const nextPrescriptions: Record<string, CycleExercisePrescription> = {};
  const diffs: CycleRefreshDiffItem[] = [];
  const seenKeys = new Set<string>();

  for (const tpl of templates) {
    for (const block of tpl.blocks) {
      if (block.section === 'warmup') continue;
      const key = getPrescriptionKeyForBlock(block);
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      const prevRx = currentBaseline.prescriptions[key] ?? currentBaseline.prescriptions[block.exerciseId];
      const activeExId = prevRx?.resolvedExerciseId ?? block.exerciseId;
      const ex = catalogMap.get(activeExId) ?? catalogMap.get(block.exerciseId);
      if (!ex) continue;

      const family = block.adaptiveVariant
        ? block.progressionFamily ?? inferProgressionFamily(ex.id)
        : undefined;
      const title = family ? PROGRESSION_FAMILY_LABELS[family] : ex.shortName;

      // Forced Deload mode: preserve variants, reduce intensity -15% and volume -40%.
      if (forceDeload) {
        const isWeighted = ex.metricType === 'weighted_reps';
        const baseLoad = prevRx?.targetLoadKg ?? block.targetLoadKg ?? 0;
        const deloadLoad = isWeighted
          ? Math.max(0, roundToIncrement(baseLoad * 0.85, minInc))
          : undefined;
        const baseReps = prevRx?.targetRepsOrSec ?? block.repsOrSec ?? ex.repRangeMin;
        const deloadReps = isWeighted
          ? baseReps
          : Math.max(1, Math.round(baseReps * 0.85));

        const nextRx: CycleExercisePrescription = {
          resolvedExerciseId: ex.id,
          targetRepsOrSec: deloadReps,
          ...(deloadLoad !== undefined ? { targetLoadKg: deloadLoad } : {}),
          ...(block.loadPercent1RM ? { loadPercent1RM: block.loadPercent1RM } : {}),
          setsMultiplier: 0.6,
          tempoOrPauseTag: prevRx?.tempoOrPauseTag ?? (ex.metricType === 'isometric_sec' ? 'strict_iso' : 'standard'),
          changeSummary: isWeighted
            ? 'Deload : -15 % charge et -40 % volume'
            : 'Deload : -15 % durée/reps et -40 % volume',
        };
        nextPrescriptions[key] = nextRx;
        diffs.push({
          key,
          title,
          beforeText: formatPrescriptionShort(prevRx, catalogMap),
          afterText: formatPrescriptionShort(nextRx, catalogMap),
          kind: 'deload',
          reason: 'Semaine de décharge tendineuse (-40 % de volume).',
        });
        continue;
      }

      const exposure = getLatestExposure(ex.id, analysisSessions);
      const hasTendonStrain = ex.stressedTendons.some((zone) => strainedZones.has(zone));

      // Weighted lifts: %1RM or double progression.
      if (ex.metricType === 'weighted_reps' && WEIGHTED_LIFT_IDS.has(ex.id)) {
        const ref1RM = isDipWeightedExercise(ex.id)
          ? nextDip1RM
          : isPullWeightedExercise(ex.id)
            ? nextPull1RM
            : 0;
        const prevLoad = prevRx?.targetLoadKg ?? block.targetLoadKg ?? 0;
        const prevReps = prevRx?.targetRepsOrSec ?? block.repsOrSec ?? ex.repRangeMin;

        if (block.loadPercent1RM && ref1RM > 0) {
          const calc = computeWeightedTargetFromPercent1RM(ref1RM, block.loadPercent1RM, minInc);
          let nextLoad = calc.loadKg;
          const nextReps = calc.targetReps;
          let kind: CycleDiffKind = 'keep';
          let reason = `Base ${block.loadPercent1RM} % du 1RM (${ref1RM} kg).`;

          if (exposure && exposure.feedback === 'too_hard') {
            nextLoad = Math.max(0, roundToIncrement(prevLoad - minInc, minInc));
            kind = 'protect';
            reason = 'Ressenti trop dur sur la dernière séance — légère baisse.';
          } else if (hasTendonStrain) {
            nextLoad = Math.max(0, roundToIncrement(nextLoad * 0.92, minInc));
            kind = 'protect';
            reason = 'Vigilance tendineuse active — charge modérée.';
          } else if (nextLoad > prevLoad) {
            kind = 'load_up';
            reason = `1RM estimé monté à ${ref1RM} kg → recalibrage à ${block.loadPercent1RM} %.`;
          } else if (
            exposure &&
            exposure.workingSets.every((s) => s.isClean && (s.rpe ?? 8) <= 8.5) &&
            exposure.workingSets.every((s) => s.actualRepsOrSec >= prevReps)
          ) {
            nextLoad = roundToIncrement(prevLoad + minInc, minInc);
            kind = 'load_up';
            reason = `Séries validées propres à RPE ≤ 8,5 (+${minInc} kg).`;
          }

          const nextRx: CycleExercisePrescription = {
            resolvedExerciseId: ex.id,
            targetRepsOrSec: nextReps,
            targetLoadKg: nextLoad,
            loadPercent1RM: block.loadPercent1RM,
            tempoOrPauseTag: 'standard',
            changeSummary: reason,
          };
          nextPrescriptions[key] = nextRx;
          if (kind !== 'keep' || prevRx?.targetLoadKg !== nextRx.targetLoadKg) {
            diffs.push({
              key,
              title,
              beforeText: formatPrescriptionShort(prevRx, catalogMap),
              afterText: formatPrescriptionShort(nextRx, catalogMap),
              kind,
              reason,
            });
          }
          continue;
        }

        if (exposure) {
          const prog = computeWeightedProgression({
            currentLoadKg: prevLoad,
            repRangeMin: ex.repRangeMin,
            repRangeMax: ex.repRangeMax,
            sets: exposure.workingSets.map((s) => ({
              actualReps: s.actualRepsOrSec,
              isClean: s.isClean,
              rpe: s.rpe,
            })),
            consecutiveStalls: 0,
            currentTempoTag: prevRx?.tempoOrPauseTag ?? 'standard',
            isDip: isDipWeightedExercise(ex.id),
            incrementKg: minInc,
            feedback: exposure.feedback,
          });
          const kind: CycleDiffKind =
            prog.nextLoadKg > prevLoad
              ? 'load_up'
              : prog.nextLoadKg < prevLoad
                ? 'protect'
                : prog.nextTargetReps > prevReps
                  ? 'reps_up'
                  : 'keep';
          const nextRx: CycleExercisePrescription = {
            resolvedExerciseId: ex.id,
            targetRepsOrSec: prog.nextTargetReps,
            targetLoadKg: prog.nextLoadKg,
            tempoOrPauseTag: prog.nextTempoTag,
            changeSummary: prog.rationale,
          };
          nextPrescriptions[key] = nextRx;
          if (kind !== 'keep' || nextRx.tempoOrPauseTag !== prevRx?.tempoOrPauseTag) {
            diffs.push({
              key,
              title,
              beforeText: formatPrescriptionShort(prevRx, catalogMap),
              afterText: formatPrescriptionShort(nextRx, catalogMap),
              kind,
              reason: prog.rationale,
            });
          }
          continue;
        }

        nextPrescriptions[key] = prevRx ?? {
          resolvedExerciseId: ex.id,
          targetRepsOrSec: prevReps,
          targetLoadKg: prevLoad,
          tempoOrPauseTag: 'standard',
        };
        continue;
      }

      // Skill / bodyweight / isometric / adaptive variant progression.
      const prevTarget = prevRx?.targetRepsOrSec ?? block.repsOrSec ?? ex.repRangeMin;
      if (exposure) {
        const allClean = exposure.workingSets.every((s) => s.isClean);
        const allControlled = exposure.workingSets.every((s) => (s.rpe ?? 8) <= 8.5);
        const avgValue =
          exposure.workingSets.reduce((sum, s) => sum + s.actualRepsOrSec, 0) /
          exposure.workingSets.length;

        if (hasTendonStrain || exposure.feedback === 'too_hard') {
          const reduced = Math.max(1, Math.round(prevTarget * 0.9));
          const nextRx: CycleExercisePrescription = {
            resolvedExerciseId: ex.id,
            targetRepsOrSec: reduced,
            tempoOrPauseTag: prevRx?.tempoOrPauseTag ?? (ex.metricType === 'isometric_sec' ? 'strict_iso' : 'standard'),
            changeSummary: hasTendonStrain
              ? 'Consolidation -10 % (vigilance tendineuse).'
              : 'Allègement -10 % après séance difficile.',
          };
          nextPrescriptions[key] = nextRx;
          diffs.push({
            key,
            title,
            beforeText: formatPrescriptionShort(prevRx, catalogMap),
            afterText: formatPrescriptionShort(nextRx, catalogMap),
            kind: 'protect',
            reason: nextRx.changeSummary ?? 'Protection articulaire.',
          });
          continue;
        }

        // Upgrade variant to next tier if adaptive slot & mastered at repRangeMax!
        if (
          family &&
          allClean &&
          allControlled &&
          avgValue >= ex.repRangeMax
        ) {
          const nextVariant = getNextLadderExercise(ex.id, family, catalogMap, equipmentProfile);
          if (nextVariant) {
            const nextRx: CycleExercisePrescription = {
              resolvedExerciseId: nextVariant.id,
              targetRepsOrSec: nextVariant.repRangeMin,
              tempoOrPauseTag:
                nextVariant.metricType === 'isometric_sec' ? 'strict_iso' : 'standard',
              changeSummary: `Passage à la variante supérieure : ${nextVariant.shortName}`,
            };
            nextPrescriptions[key] = nextRx;
            diffs.push({
              key,
              title,
              beforeText: formatPrescriptionShort(prevRx, catalogMap),
              afterText: formatPrescriptionShort(nextRx, catalogMap),
              kind: 'upgrade_variant',
              reason: `Maîtrise propre atteinte à ${ex.repRangeMax}${ex.metricType === 'isometric_sec' ? ' s' : ' reps'} (RPE ≤ 8,5).`,
            });
            continue;
          }
        }

        const skillProg = computeSkillProgression({
          currentTargetSecOrReps: prevTarget,
          repRangeMax: ex.repRangeMax,
          sets: exposure.workingSets.map((s) => ({
            actualValue: s.actualRepsOrSec,
            isClean: s.isClean,
            rpe: s.rpe,
          })),
          feedback: exposure.feedback,
        });

        const nextRx: CycleExercisePrescription = {
          resolvedExerciseId: ex.id,
          targetRepsOrSec: Math.max(1, Math.min(300, skillProg.nextTarget)),
          tempoOrPauseTag: prevRx?.tempoOrPauseTag ?? (ex.metricType === 'isometric_sec' ? 'strict_iso' : 'standard'),
          changeSummary: skillProg.rationale,
        };
        nextPrescriptions[key] = nextRx;
        if (nextRx.targetRepsOrSec !== prevTarget) {
          diffs.push({
            key,
            title,
            beforeText: formatPrescriptionShort(prevRx, catalogMap),
            afterText: formatPrescriptionShort(nextRx, catalogMap),
            kind: nextRx.targetRepsOrSec > prevTarget ? 'reps_up' : 'protect',
            reason: skillProg.rationale,
          });
        }
        continue;
      }

      nextPrescriptions[key] = prevRx ?? {
        resolvedExerciseId: ex.id,
        targetRepsOrSec: prevTarget,
        tempoOrPauseTag: ex.metricType === 'isometric_sec' ? 'strict_iso' : 'standard',
      };
    }
  }

  const nextGen = params.nextGeneration ?? 2;
  const label = forceDeload
    ? `Deload #${nextGen} · ${nowIso.slice(5, 10)}`
    : `Base #${nextGen} · ${nowIso.slice(5, 10)}`;

  return {
    nextBaseline: {
      id: `base-${nowIso.slice(0, 10)}-g${nextGen}${forceDeload ? '-deload' : ''}`,
      label,
      createdAt: nowIso,
      isDeload: forceDeload,
      estimatedPull1RMKg: nextPull1RM,
      estimatedDip1RMKg: nextDip1RM,
      prescriptions: nextPrescriptions,
    },
    diffs,
    deloadRecommended,
    deloadReason,
    sessionsAnalyzedCount: analysisSessions.length,
  };
}

export function applyCycleBaselineRefresh(
  cycle: TrainingCycle,
  currentBaseline: CycleBaselineSnapshot,
  nextBaseline: CycleBaselineSnapshot,
  selectedKeys?: Set<string>,
  nowIso: string = new Date().toISOString(),
): TrainingCycle {
  const mergedPrescriptions: Record<string, CycleExercisePrescription> = {
    ...currentBaseline.prescriptions,
  };

  for (const [key, rx] of Object.entries(nextBaseline.prescriptions)) {
    if (!selectedKeys || selectedKeys.has(key)) {
      mergedPrescriptions[key] = rx;
    }
  }

  const nextGen = (cycle.cycleGeneration ?? 1) + 1;
  const committedNext: CycleBaselineSnapshot = {
    ...nextBaseline,
    id: `base-${nowIso.slice(0, 10)}-g${nextGen}${nextBaseline.isDeload ? '-deload' : ''}`,
    label: nextBaseline.isDeload
      ? `Deload #${nextGen} · ${nowIso.slice(5, 10)}`
      : `Base #${nextGen} · ${nowIso.slice(5, 10)}`,
    createdAt: nowIso,
    prescriptions: mergedPrescriptions,
  };

  return {
    ...cycle,
    previousBaseline: currentBaseline,
    currentBaseline: committedNext,
    cycleGeneration: nextGen,
    updatedAt: nowIso,
  };
}

export function revertToPreviousCycleBaseline(
  cycle: TrainingCycle,
  nowIso: string = new Date().toISOString(),
): TrainingCycle {
  if (!cycle.previousBaseline) {
    return cycle;
  }
  return {
    ...cycle,
    currentBaseline: cycle.previousBaseline,
    previousBaseline: undefined,
    updatedAt: nowIso,
  };
}
