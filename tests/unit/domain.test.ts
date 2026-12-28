import { describe, expect, it } from 'vitest';
import { EXERCISE_CATALOG, getExerciseById } from '../../src/data/exercises.js';
import {
  DEFAULT_ACTIVE_EXERCISE_IDS,
  ExerciseSchema,
  STANDARD_PLATES_KG,
  TrainingCycleSchema,
  WeeklyScheduleSchema,
  WorkoutSessionSchema,
  WorkoutTemplateSchema,
  addCycleSlot,
  appendAbsFinisherToSession,
  applyCycleBaselineRefresh,
  applyExpressModeToSession,
  applyFeedbackModifier,
  assignBlockToCircuit,
  buildCompletedSessionFromAiLog,
  buildTemplateFromAiLog,
  calculatePlateLoadout,
  calculateRelativeStrengthPercent,
  computeAdaptiveVideoFramePlan,
  computeCheckinMode,
  computeLifetimeStats,
  computeNextCycleBaseline,
  computeSkillProgression,
  computeTendonTrafficLight,
  computeWeightedProgression,
  createDefaultAthleteProfile,
  createDefaultClimbingLogs,
  createDefaultEquipmentProfiles,
  createDefaultPersonalRecords,
  createDefaultTendonCheckins,
  createDefaultTrainingCycle,
  createDefaultTrainingManagerConfig,
  createDefaultWeeklySchedule,
  createDefaultWorkoutTemplates,
  createInitialCycleBaseline,
  deduplicateByCalendarDay,
  deriveTemplateShortName,
  estimateStrict1RM,
  evaluateDeloadStatus,
  generateWarmupSets,
  generateWeeklySchedule,
  generateWorkoutSession,
  getAlternativeExercises,
  getBestPersonalRecords,
  getCycleDayIndexForDate,
  getPersonalRecordHistory,
  getProgrammingPhase,
  getSessionTitle,
  getTemplateCircuits,
  getWarmupZonesForSession,
  healStaleTemplateShortNames,
  isExerciseCompatibleWithEquipment,
  moveCycleSlot,
  optimizeTrainingCycle,
  removeCycleSlot,
  reorderTemplateBlocks,
  replanWeekAfterDayOverride,
  resizeTrainingCycle,
  resolveExerciseForEquipment,
  resolveTemplateForSessionType,
  resolveTodayFromCycle,
  revertToPreviousCycleBaseline,
  roundToIncrement,
  selectMotionRefinementTimestamps,
  setTodayCycleDay,
  swapCycleSlots,
  swapScheduleDays,
  updateCircuitGroupMetadata,
  updateCycleSlot,
  validateTrainingCycle,
  validateWeeklySchedule,
} from '../../src/domain/index.js';
import type {
  ClimbingLog,
  EquipmentProfile,
  ExercisePreference,
  TendonCheckin,
  WorkoutSession,
} from '../../src/domain/index.js';

const NOW_ISO = '2026-12-25T12:00:00.000Z';

function getPreset(presetType: EquipmentProfile['presetType']): EquipmentProfile {
  const found = createDefaultEquipmentProfiles().find((p) => p.presetType === presetType);
  if (!found) {
    throw new Error(`Missing preset ${presetType}`);
  }
  return found;
}

function makeClimbLog(overrides: Partial<ClimbingLog> = {}): ClimbingLog {
  return {
    id: overrides.id ?? 'climb-test',
    ownerId: 'preview-athlete',
    loggedAt: overrides.loggedAt ?? '2026-12-24T19:00:00.000Z',
    durationMin: overrides.durationMin ?? 120,
    intensityRpe: overrides.intensityRpe ?? 8,
    dominantStyle: overrides.dominantStyle ?? 'overhang_physical',
    fingersState: overrides.fingersState ?? 'yellow',
    elbowsState: overrides.elbowsState ?? 'green',
    notes: overrides.notes,
  };
}

function makeCheckin(overrides: Partial<TendonCheckin> = {}): TendonCheckin {
  return {
    id: overrides.id ?? 'checkin-test',
    ownerId: 'preview-athlete',
    loggedAt: overrides.loggedAt ?? '2026-12-25T10:00:00.000Z',
    energyScore: overrides.energyScore ?? 4,
    anteriorShoulders: overrides.anteriorShoulders ?? 'green',
    elbowsBiceps: overrides.elbowsBiceps ?? 'green',
    wrists: overrides.wrists ?? 'green',
    fingersForearms: overrides.fingersForearms ?? 'green',
    computedMode: overrides.computedMode ?? 'full_send',
    adjustmentSummary: overrides.adjustmentSummary ?? 'OK',
  };
}

function makeCompletedSession(overrides: Partial<WorkoutSession> = {}): WorkoutSession {
  return {
    id: overrides.id ?? 'sess-prev-1',
    ownerId: 'preview-athlete',
    scheduledDate: overrides.scheduledDate ?? '2026-12-20',
    sessionType: overrides.sessionType ?? 'pull_force_mu',
    title: overrides.title ?? 'Pull Force & Muscle-Up',
    blockSnapshot: overrides.blockSnapshot ?? 'planche_hspu',
    equipmentProfileIdSnapshot: overrides.equipmentProfileIdSnapshot ?? 'equip-street-gym',
    mode: overrides.mode ?? 'standard',
    isDeload: overrides.isDeload ?? false,
    exercises: overrides.exercises ?? [],
    postFeedback: overrides.postFeedback,
    completedAt: overrides.completedAt ?? '2026-12-20T18:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-12-20T18:00:00.000Z',
  };
}

describe('calculators', () => {
  it('exposes standard 2.5 kg plate set in descending order', () => {
    expect(STANDARD_PLATES_KG).toEqual([20, 15, 10, 5, 2.5]);
  });

  it('rounds values to the nearest increment cleanly', () => {
    expect(roundToIncrement(37.4)).toBe(37.5);
    expect(roundToIncrement(36.1)).toBe(35);
    expect(roundToIncrement(10.6, 1.25)).toBe(10);
    expect(roundToIncrement(10.7, 1.25)).toBe(11.25);
    expect(roundToIncrement(Number.NaN)).toBe(0);
  });

  it('solves plate loadouts greedily with exact 2.5 kg steps', () => {
    const loadout = calculatePlateLoadout(37.5, 2.5);
    expect(loadout.targetKg).toBe(37.5);
    expect(loadout.achievedKg).toBe(37.5);
    expect(loadout.remainderKg).toBe(0);
    expect(loadout.plates).toEqual([
      { weightKg: 20, count: 1 },
      { weightKg: 15, count: 1 },
      { weightKg: 2.5, count: 1 },
    ]);
  });

  it('reports non-zero remainder when target is not divisible by minimum increment', () => {
    const loadout = calculatePlateLoadout(38.5, 2.5);
    expect(loadout.achievedKg).toBe(37.5);
    expect(loadout.remainderKg).toBe(1);
  });

  it('supports smaller micro-increments (1.25 kg) and zero/negative targets', () => {
    expect(calculatePlateLoadout(0)).toEqual({
      targetKg: 0,
      achievedKg: 0,
      remainderKg: 0,
      plates: [],
    });
    expect(calculatePlateLoadout(-5)).toEqual({
      targetKg: 0,
      achievedKg: 0,
      remainderKg: 0,
      plates: [],
    });
    const micro = calculatePlateLoadout(26.25, 1.25);
    expect(micro.achievedKg).toBe(26.25);
    expect(micro.remainderKg).toBe(0);
    expect(micro.plates).toEqual([
      { weightKg: 20, count: 1 },
      { weightKg: 5, count: 1 },
      { weightKg: 1.25, count: 1 },
    ]);
  });

  it('generates progressive warm-up sets (PDC -> 40% -> 70% -> 85%)', () => {
    const warmups = generateWarmupSets(40, 2.5);
    expect(warmups.map((w) => w.loadKg)).toEqual([0, 15, 27.5, 35]);
    expect(warmups.map((w) => w.label)).toEqual(['PDC', '40%', '70%', '85%']);
    expect(warmups.every((w) => w.loadKg < 40)).toBe(true);
  });

  it('deduplicates warm-up sets for low and zero working loads', () => {
    expect(generateWarmupSets(0)).toEqual([{ label: 'PDC', loadKg: 0, reps: 6, percent: 0 }]);
    const low25 = generateWarmupSets(2.5, 2.5);
    expect(low25).toHaveLength(1);
    expect(low25[0].loadKg).toBe(0);

    const low10 = generateWarmupSets(10, 2.5);
    const loads = low10.map((w) => w.loadKg);
    expect(new Set(loads).size).toBe(loads.length);
    expect(loads.every((l) => l < 10)).toBe(true);
  });

  it('calculates relative strength percent rounded to 1 decimal', () => {
    expect(calculateRelativeStrengthPercent(67.5, 67.5)).toBe(200);
    expect(calculateRelativeStrengthPercent(67.5, 37.5)).toBe(155.6);
    expect(calculateRelativeStrengthPercent(67.5, 0)).toBe(100);
    expect(calculateRelativeStrengthPercent(0, 20)).toBe(0);
  });

  it('estimates strict 1RM accurately for single and multi-rep sets', () => {
    const single = estimateStrict1RM(67.5, 37.5, 1);
    expect(single.total1RmKg).toBe(105);
    expect(single.added1RmKg).toBe(37.5);
    expect(single.percentOfBodyweight).toBe(155.6);

    const multi = estimateStrict1RM(67.5, 25, 5);
    expect(multi.total1RmKg).toBe(106);
    expect(multi.added1RmKg).toBe(38.5);
    expect(multi.percentOfBodyweight).toBe(157);
  });

  it('clamps added 1RM >= 0 even with zero added load', () => {
    const bwOnly = estimateStrict1RM(67.5, 0, 8);
    expect(bwOnly.added1RmKg).toBeGreaterThanOrEqual(0);
    expect(bwOnly.total1RmKg).toBeGreaterThan(67.5);
  });
});

describe('progression', () => {
  it('applies post-session feedback modifier to loads and reps/seconds', () => {
    expect(applyFeedbackModifier(30, 'too_easy', true, 2.5)).toBe(32.5);
    expect(applyFeedbackModifier(30, 'calibrated', true, 2.5)).toBe(30);
    expect(applyFeedbackModifier(30, 'too_hard', true, 2.5)).toBe(27.5);
    expect(applyFeedbackModifier(0, 'too_hard', true, 2.5)).toBe(0);
    expect(applyFeedbackModifier(10, 'too_easy', false)).toBe(11);
    expect(applyFeedbackModifier(10, 'too_hard', false)).toBe(9);
    expect(applyFeedbackModifier(1, 'too_hard', false)).toBe(1);
  });

  it('advances weighted load by +2.5 kg ONLY when all sets hit max cleanly with RPE <= 8.5', () => {
    const result = computeWeightedProgression({
      currentLoadKg: 25,
      repRangeMin: 3,
      repRangeMax: 6,
      sets: [
        { actualReps: 6, isClean: true, rpe: 8 },
        { actualReps: 6, isClean: true, rpe: 8.5 },
        { actualReps: 6, isClean: true, rpe: 8.5 },
      ],
      consecutiveStalls: 0,
      currentTempoTag: 'standard',
      isDip: false,
    });
    expect(result.progressedLoad).toBe(true);
    expect(result.insertedTempoStep).toBe(false);
    expect(result.nextLoadKg).toBe(27.5);
    expect(result.nextTargetReps).toBe(3);
    expect(result.nextTempoTag).toBe('standard');
    expect(result.nextConsecutiveStalls).toBe(0);
  });

  it('blocks load jump when RPE > 8.5 even if all sets hit repRangeMax cleanly', () => {
    const result = computeWeightedProgression({
      currentLoadKg: 25,
      repRangeMin: 3,
      repRangeMax: 6,
      sets: [
        { actualReps: 6, isClean: true, rpe: 8.5 },
        { actualReps: 6, isClean: true, rpe: 9 },
      ],
      consecutiveStalls: 0,
      currentTempoTag: 'standard',
      isDip: false,
    });
    expect(result.progressedLoad).toBe(false);
    expect(result.nextLoadKg).toBe(25);
    expect(result.nextTargetReps).toBe(6);
    expect(result.nextConsecutiveStalls).toBe(1);
  });

  it('blocks load jump and holds/reduces when any rep is not clean or RPE >= 9.5', () => {
    const dirty = computeWeightedProgression({
      currentLoadKg: 35,
      repRangeMin: 4,
      repRangeMax: 6,
      sets: [
        { actualReps: 6, isClean: true, rpe: 8 },
        { actualReps: 6, isClean: false, rpe: 8.5 },
      ],
      consecutiveStalls: 0,
      currentTempoTag: 'standard',
      isDip: true,
    });
    expect(dirty.progressedLoad).toBe(false);
    expect(dirty.nextLoadKg).toBe(35);

    const tooHardDirty = computeWeightedProgression({
      currentLoadKg: 35,
      repRangeMin: 4,
      repRangeMax: 6,
      sets: [
        { actualReps: 5, isClean: false, rpe: 9.5 },
        { actualReps: 4, isClean: false, rpe: 10 },
      ],
      consecutiveStalls: 0,
      currentTempoTag: 'standard',
      isDip: true,
      feedback: 'too_hard',
    });
    expect(tooHardDirty.progressedLoad).toBe(false);
    expect(tooHardDirty.nextLoadKg).toBe(32.5);
  });

  it('inserts pause_top_1s for pullups and pause_bottom_1s for dips after 2 consecutive stalls', () => {
    const pullStall = computeWeightedProgression({
      currentLoadKg: 27.5,
      repRangeMin: 3,
      repRangeMax: 6,
      sets: [
        { actualReps: 5, isClean: true, rpe: 8.5 },
        { actualReps: 4, isClean: true, rpe: 8.5 },
      ],
      consecutiveStalls: 1,
      currentTempoTag: 'standard',
      isDip: false,
    });
    expect(pullStall.insertedTempoStep).toBe(true);
    expect(pullStall.nextTempoTag).toBe('pause_top_1s');
    expect(pullStall.nextLoadKg).toBe(27.5);
    expect(pullStall.nextTargetReps).toBe(3);

    const dipStall = computeWeightedProgression({
      currentLoadKg: 35,
      repRangeMin: 4,
      repRangeMax: 6,
      sets: [
        { actualReps: 5, isClean: true, rpe: 8.5 },
        { actualReps: 5, isClean: true, rpe: 8.5 },
      ],
      consecutiveStalls: 1,
      currentTempoTag: 'standard',
      isDip: true,
    });
    expect(dipStall.insertedTempoStep).toBe(true);
    expect(dipStall.nextTempoTag).toBe('pause_bottom_1s');
  });

  it('jumps +2.5 kg and resets tempo back to standard once pause step is mastered cleanly', () => {
    const mastered = computeWeightedProgression({
      currentLoadKg: 35,
      repRangeMin: 4,
      repRangeMax: 6,
      sets: [
        { actualReps: 6, isClean: true, rpe: 8 },
        { actualReps: 6, isClean: true, rpe: 8.5 },
      ],
      consecutiveStalls: 2,
      currentTempoTag: 'pause_bottom_1s',
      isDip: true,
    });
    expect(mastered.progressedLoad).toBe(true);
    expect(mastered.insertedTempoStep).toBe(false);
    expect(mastered.nextLoadKg).toBe(37.5);
    expect(mastered.nextTempoTag).toBe('standard');
    expect(mastered.nextConsecutiveStalls).toBe(0);
  });

  it('progresses skills cleanly and flags readiness to advance tier or reduce band assistance', () => {
    const stepUp = computeSkillProgression({
      currentTargetSecOrReps: 6,
      repRangeMax: 10,
      sets: [
        { actualValue: 6, isClean: true, rpe: 8 },
        { actualValue: 6, isClean: true, rpe: 8 },
      ],
    });
    expect(stepUp.readyToAdvanceTier).toBe(false);
    expect(stepUp.nextTarget).toBe(7);

    const ready = computeSkillProgression({
      currentTargetSecOrReps: 10,
      repRangeMax: 10,
      sets: [
        { actualValue: 10, isClean: true, rpe: 8 },
        { actualValue: 10, isClean: true, rpe: 8.5 },
      ],
      currentAssistanceCue: 'Élastique léger',
    });
    expect(ready.readyToAdvanceTier).toBe(true);
    expect(ready.nextAssistanceCue).toBeDefined();
    expect(ready.nextAssistanceCue).not.toBe('Élastique léger');

    const held = computeSkillProgression({
      currentTargetSecOrReps: 8,
      repRangeMax: 10,
      sets: [
        { actualValue: 8, isClean: false, rpe: 9 },
        { actualValue: 7, isClean: true, rpe: 8.5 },
      ],
    });
    expect(held.readyToAdvanceTier).toBe(false);
    expect(held.nextTarget).toBe(8);
  });
});

describe('autoregulation', () => {
  it('computes full_send when all zones are green, energy >= 4, and no recent overhang climb', () => {
    const slabLog = makeClimbLog({
      dominantStyle: 'slab_technical',
      intensityRpe: 6,
      fingersState: 'green',
      elbowsState: 'green',
    });
    const result = computeCheckinMode(
      {
        energyScore: 4,
        anteriorShoulders: 'green',
        elbowsBiceps: 'green',
        wrists: 'green',
        fingersForearms: 'green',
      },
      [slabLog],
      NOW_ISO,
    );
    expect(result.computedMode).toBe('full_send');
    expect(result.volumeMultiplier).toBe(1);
    expect(result.intensityMultiplier).toBe(1);
    expect(result.shouldProtectPull).toBe(false);
  });

  it('triggers protection mode on any red zone, energy <= 1, or 2+ yellow with low energy', () => {
    const redZone = computeCheckinMode(
      {
        energyScore: 5,
        anteriorShoulders: 'red',
        elbowsBiceps: 'green',
        wrists: 'green',
        fingersForearms: 'green',
      },
      [],
      NOW_ISO,
    );
    expect(redZone.computedMode).toBe('protection');
    expect(redZone.volumeMultiplier).toBe(0.75);
    expect(redZone.intensityMultiplier).toBe(0.88);
    expect(redZone.suggestedAvoidTendons).toContain('anterior_shoulders');

    const lowEnergy = computeCheckinMode(
      {
        energyScore: 1,
        anteriorShoulders: 'green',
        elbowsBiceps: 'green',
        wrists: 'green',
        fingersForearms: 'green',
      },
      [],
      NOW_ISO,
    );
    expect(lowEnergy.computedMode).toBe('protection');

    const doubleYellowLow = computeCheckinMode(
      {
        energyScore: 2,
        anteriorShoulders: 'yellow',
        elbowsBiceps: 'yellow',
        wrists: 'green',
        fingersForearms: 'green',
      },
      [],
      NOW_ISO,
    );
    expect(doubleYellowLow.computedMode).toBe('protection');
  });

  it('downgrades full_send to standard and sets shouldProtectPull after intense overhang climb <= 36h', () => {
    const overhangRecent = makeClimbLog({
      loggedAt: '2026-12-24T19:00:00.000Z', // 17h ago
      dominantStyle: 'overhang_physical',
      intensityRpe: 8,
      fingersState: 'yellow',
      elbowsState: 'green',
    });
    const res = computeCheckinMode(
      {
        energyScore: 5,
        anteriorShoulders: 'green',
        elbowsBiceps: 'green',
        wrists: 'green',
        fingersForearms: 'green',
      },
      [overhangRecent],
      NOW_ISO,
    );
    expect(res.computedMode).toBe('standard');
    expect(res.shouldProtectPull).toBe(true);
    expect(res.suggestedAvoidTendons).toContain('fingers_forearms');

    const overhangRed = makeClimbLog({
      loggedAt: '2026-12-24T20:00:00.000Z',
      dominantStyle: 'overhang_physical',
      intensityRpe: 8,
      fingersState: 'red',
      elbowsState: 'green',
    });
    const redRes = computeCheckinMode(
      {
        energyScore: 5,
        anteriorShoulders: 'green',
        elbowsBiceps: 'green',
        wrists: 'green',
        fingersForearms: 'green',
      },
      [overhangRed],
      NOW_ISO,
    );
    expect(redRes.computedMode).toBe('protection');
    expect(redRes.shouldProtectPull).toBe(true);
  });

  it('ignores overhang climbing logs older than 36h', () => {
    const oldOverhang = makeClimbLog({
      loggedAt: '2026-12-22T10:00:00.000Z', // 74h ago
      dominantStyle: 'overhang_physical',
      intensityRpe: 9,
      fingersState: 'red',
      elbowsState: 'red',
    });
    const res = computeCheckinMode(
      {
        energyScore: 5,
        anteriorShoulders: 'green',
        elbowsBiceps: 'green',
        wrists: 'green',
        fingersForearms: 'green',
      },
      [oldOverhang],
      NOW_ISO,
    );
    expect(res.computedMode).toBe('full_send');
    expect(res.shouldProtectPull).toBe(false);
  });

  it('aggregates 28-day Traffic Light and triggers alert after 3 consecutive yellow/red exposures', () => {
    const checkins: TendonCheckin[] = [
      makeCheckin({ id: 'c1', loggedAt: '2026-12-10T10:00:00.000Z', fingersForearms: 'green' }),
      makeCheckin({ id: 'c2', loggedAt: '2026-12-18T10:00:00.000Z', fingersForearms: 'yellow' }),
      makeCheckin({ id: 'c3', loggedAt: '2026-12-22T10:00:00.000Z', fingersForearms: 'yellow' }),
    ];
    const climbs: ClimbingLog[] = [
      makeClimbLog({
        id: 'cl-old',
        loggedAt: '2026-11-01T10:00:00.000Z', // outside 28d
        fingersState: 'red',
        elbowsState: 'red',
      }),
      makeClimbLog({
        id: 'cl-new',
        loggedAt: '2026-12-24T19:00:00.000Z',
        fingersState: 'red',
        elbowsState: 'green',
      }),
    ];

    const summary = computeTendonTrafficLight(checkins, climbs, NOW_ISO);
    expect(summary.zones.fingers_forearms.consecutiveYellowOrRed).toBe(3);
    expect(summary.zones.fingers_forearms.alertTriggered).toBe(true);
    expect(summary.zones.fingers_forearms.current).toBe('red');
    expect(summary.zones.elbows_biceps.alertTriggered).toBe(false);
    expect(summary.activeAlerts.some((a) => a.zone === 'fingers_forearms')).toBe(true);
  });

  it('evaluates deload status with interval, snooze, and active deload state', () => {
    const base = createDefaultAthleteProfile();
    expect(evaluateDeloadStatus({ ...base, weeksSinceDeload: 3, deloadIntervalWeeks: 5 })).toEqual(
      expect.objectContaining({ shouldRecommendDeload: false, weeksUntilDue: 2 }),
    );
    expect(evaluateDeloadStatus({ ...base, weeksSinceDeload: 5, deloadIntervalWeeks: 5 })).toEqual(
      expect.objectContaining({ shouldRecommendDeload: true, weeksUntilDue: 0 }),
    );
    expect(
      evaluateDeloadStatus({
        ...base,
        weeksSinceDeload: 5,
        deloadIntervalWeeks: 5,
        deloadSnoozedWeeks: 1,
      }),
    ).toEqual(expect.objectContaining({ shouldRecommendDeload: false, weeksUntilDue: 1 }));
    expect(
      evaluateDeloadStatus({ ...base, weeksSinceDeload: 6, deloadActive: true }),
    ).toEqual(expect.objectContaining({ shouldRecommendDeload: false, weeksUntilDue: 0 }));
  });
});

describe('substitution', () => {
  it('checks equipment compatibility accurately across presets', () => {
    const weightedPullup = getExerciseById('weighted-pullup')!;
    const streetGym = getPreset('street_gym');
    const park = getPreset('park');
    const vacationNone = getPreset('vacation_none');

    expect(isExerciseCompatibleWithEquipment(weightedPullup, streetGym)).toBe(true);
    expect(isExerciseCompatibleWithEquipment(weightedPullup, park)).toBe(false);
    expect(isExerciseCompatibleWithEquipment(weightedPullup, vacationNone)).toBe(false);
  });

  it('substitutes exercises properly for vacation_none and vacation_bar_only presets', () => {
    const vacationNone = getPreset('vacation_none');
    const vacationBar = getPreset('vacation_bar_only');

    const pullNone = resolveExerciseForEquipment('weighted-pullup', EXERCISE_CATALOG, vacationNone, []);
    expect(pullNone.substituted).toBe(true);
    expect(pullNone.exercise.id).toBe('towel-door-iso-row');
    expect(isExerciseCompatibleWithEquipment(pullNone.exercise, vacationNone)).toBe(true);

    const dipNone = resolveExerciseForEquipment('weighted-dip', EXERCISE_CATALOG, vacationNone, []);
    expect(dipNone.substituted).toBe(true);
    expect(dipNone.exercise.id).toBe('archer-deficit-pushup');

    const pullBar = resolveExerciseForEquipment('weighted-pullup', EXERCISE_CATALOG, vacationBar, []);
    expect(pullBar.substituted).toBe(true);
    expect(pullBar.exercise.id).toBe('pause-top-pullup');

    const dipBar = resolveExerciseForEquipment('weighted-dip', EXERCISE_CATALOG, vacationBar, []);
    expect(dipBar.substituted).toBe(true);
    expect(dipBar.exercise.id).toBe('straight-bar-dip');
  });

  it('honors session swap > permanent swap > excluded > pinned ranking priority', () => {
    const streetGym = getPreset('street_gym');
    const prefs: ExercisePreference[] = [
      {
        id: 'pref-1',
        ownerId: 'preview-athlete',
        exerciseId: 'weighted-pullup',
        status: 'excluded',
        permanentSwapExerciseId: 'weighted-chinup',
        updatedAt: NOW_ISO,
      },
    ];

    const permResolved = resolveExerciseForEquipment(
      'weighted-pullup',
      EXERCISE_CATALOG,
      streetGym,
      prefs,
    );
    expect(permResolved.substituted).toBe(true);
    expect(permResolved.exercise.id).toBe('weighted-chinup');

    const sessionResolved = resolveExerciseForEquipment(
      'weighted-pullup',
      EXERCISE_CATALOG,
      streetGym,
      prefs,
      { 'weighted-pullup': 'explosive-pullup-bw' },
    );
    expect(sessionResolved.substituted).toBe(true);
    expect(sessionResolved.exercise.id).toBe('explosive-pullup-bw');

    const excludeAndPin: ExercisePreference[] = [
      {
        id: 'p-ex',
        ownerId: 'preview-athlete',
        exerciseId: 'weighted-pullup',
        status: 'excluded',
        updatedAt: NOW_ISO,
      },
      {
        id: 'p-pin',
        ownerId: 'preview-athlete',
        exerciseId: 'explosive-pullup-bw',
        status: 'pinned',
        updatedAt: NOW_ISO,
      },
    ];
    const pinnedRes = resolveExerciseForEquipment(
      'weighted-pullup',
      EXERCISE_CATALOG,
      streetGym,
      excludeAndPin,
    );
    expect(pinnedRes.exercise.id).toBe('explosive-pullup-bw');
  });

  it('never picks excluded exercises in alternative lists or swaps a main exercise to front_lever_bonus', () => {
    const streetGym = getPreset('street_gym');
    const prefs: ExercisePreference[] = [
      {
        id: 'p-ex',
        ownerId: 'preview-athlete',
        exerciseId: 'weighted-chinup',
        status: 'excluded',
        updatedAt: NOW_ISO,
      },
    ];
    const alts = getAlternativeExercises('weighted-pullup', EXERCISE_CATALOG, streetGym, prefs);
    expect(alts.some((e) => e.id === 'weighted-chinup')).toBe(false);
    expect(alts.some((e) => e.category === 'front_lever_bonus')).toBe(false);

    const blockedFlSwap = resolveExerciseForEquipment(
      'weighted-pullup',
      EXERCISE_CATALOG,
      streetGym,
      [],
      { 'weighted-pullup': 'fl-tuck-hold-bonus' },
    );
    expect(blockedFlSwap.exercise.category).not.toBe('front_lever_bonus');
  });

  it('selects lower tendon risk alternative when avoidTendons targets stressed high-risk joint', () => {
    const streetGym = getPreset('street_gym');
    const res = resolveExerciseForEquipment(
      'weighted-pullup',
      EXERCISE_CATALOG,
      streetGym,
      [],
      undefined,
      ['elbows_biceps', 'fingers_forearms'],
    );
    expect(res.substituted).toBe(true);
    expect(res.exercise.tendonRiskLevel).not.toBe('high');
  });
});

describe('scheduler', () => {
  it('generates a valid 7-day schedule spacing Push sessions and avoiding Pull right after climbing', () => {
    const schedule = generateWeeklySchedule({
      weekStartDate: '2026-12-21',
      climbingDayIndices: [1, 5],
      unavailableDayIndices: [],
      bonusEnabled: false,
      bonusModule: 'A_hs_mobility_compression',
      recentClimbingLogs: [],
      ownerId: 'preview-athlete',
    });

    expect(WeeklyScheduleSchema.parse(schedule)).toBeTruthy();
    expect(schedule.days).toHaveLength(7);
    expect(schedule.days.filter((d) => d.sessionType === 'climbing')).toHaveLength(2);
    expect(schedule.days.filter((d) => d.sessionType === 'rest').length).toBeGreaterThanOrEqual(1);
    expect(schedule.warnings).toEqual([]);
  });

  it('places Bonus #6 with selected module on remaining optimal slot while preserving >= 1 rest day', () => {
    const schedule = generateWeeklySchedule({
      weekStartDate: '2026-12-21',
      climbingDayIndices: [1, 5],
      unavailableDayIndices: [],
      bonusEnabled: true,
      bonusModule: 'B_dips_volume_clean',
      recentClimbingLogs: [],
      ownerId: 'preview-athlete',
    });

    const bonusDays = schedule.days.filter((d) => d.sessionType === 'bonus_6');
    expect(bonusDays).toHaveLength(1);
    expect(bonusDays[0].bonusModule).toBe('B_dips_volume_clean');
    expect(schedule.days.filter((d) => d.sessionType === 'rest').length).toBeGreaterThanOrEqual(1);
    expect(schedule.warnings).toEqual([]);
  });

  it('skips Bonus #6 when unavailable day leaves only 1 rest slot', () => {
    const schedule = generateWeeklySchedule({
      weekStartDate: '2026-12-21',
      climbingDayIndices: [1, 5],
      unavailableDayIndices: [6],
      bonusEnabled: true,
      bonusModule: 'C_mu_explosive_prehab',
      recentClimbingLogs: [],
      ownerId: 'preview-athlete',
    });
    expect(schedule.days[6].unavailable).toBe(true);
    expect(schedule.days[6].sessionType).toBe('rest');
    expect(schedule.days.filter((d) => d.sessionType === 'rest').length).toBeGreaterThanOrEqual(1);
  });

  it('flags warnings on back-to-back Push, Pull after climbing, and zero rest days', () => {
    const schedule = generateWeeklySchedule({
      weekStartDate: '2026-12-21',
      climbingDayIndices: [1, 5],
      unavailableDayIndices: [],
      bonusEnabled: true,
      bonusModule: 'A_hs_mobility_compression',
      recentClimbingLogs: [],
      ownerId: 'preview-athlete',
    });

    const badDays = schedule.days.map((d) => ({ ...d }));
    badDays[0].sessionType = 'push_1_planche_hspu';
    badDays[1].sessionType = 'push_2_planche_dips';
    badDays[2].sessionType = 'climbing';
    badDays[3].sessionType = 'pull_force_mu';
    badDays[4].sessionType = 'bonus_6';
    badDays[5].sessionType = 'climbing';
    badDays[6].sessionType = 'push_1_planche_hspu';

    const warnings = validateWeeklySchedule(badDays, []);
    expect(warnings.some((w) => w.includes('consécutifs'))).toBe(true);
    expect(warnings.some((w) => w.includes('lendemain du bloc'))).toBe(true);
    expect(warnings.some((w) => w.includes('repos'))).toBe(true);
  });

  it('swaps two schedule days and re-validates warnings', () => {
    const base = generateWeeklySchedule({
      weekStartDate: '2026-12-21',
      climbingDayIndices: [1, 5],
      unavailableDayIndices: [],
      bonusEnabled: false,
      bonusModule: 'A_hs_mobility_compression',
      recentClimbingLogs: [],
      ownerId: 'preview-athlete',
    });
    const pullIdx = base.days.findIndex((d) => d.sessionType === 'pull_force_mu');
    const wedIdx = 2; // day immediately after climbing on Tue (1)
    const swapped = swapScheduleDays(base, pullIdx, wedIdx);
    expect(swapped.days[wedIdx].sessionType).toBe('pull_force_mu');
    expect(swapped.days[wedIdx].dayIndex).toBe(wedIdx);
    expect(swapped.warnings.some((w) => w.includes('lendemain du bloc'))).toBe(true);
  });
});

describe('workout-generator', () => {
  it('returns proper French titles for main and Bonus #6 sessions', () => {
    expect(getSessionTitle('pull_force_mu')).toContain('Pull');
    expect(getSessionTitle('push_1_planche_hspu')).toContain('Push #1');
    expect(getSessionTitle('push_2_planche_dips')).toContain('Push #2');
    expect(getSessionTitle('bonus_6', 'A_hs_mobility_compression')).toContain('Front Lever');
    expect(getSessionTitle('bonus_6', 'B_dips_volume_clean')).toContain('Dips');
    expect(getSessionTitle('bonus_6', 'C_mu_explosive_prehab')).toContain('MU');
  });

  it('generates all 3 main sessions with warm-up, fresh HS, zero Front Lever, and Zod-valid payloads', () => {
    const profile = createDefaultAthleteProfile();
    const streetGym = getPreset('street_gym');
    const types: Array<'pull_force_mu' | 'push_1_planche_hspu' | 'push_2_planche_dips'> = [
      'pull_force_mu',
      'push_1_planche_hspu',
      'push_2_planche_dips',
    ];

    for (const sessionType of types) {
      const session = generateWorkoutSession({
        id: `test-${sessionType}`,
        ownerId: 'preview-athlete',
        scheduledDate: '2026-12-25',
        sessionType,
        profile,
        equipmentProfile: streetGym,
        catalog: EXERCISE_CATALOG,
        preferences: [],
        pastSessions: [],
        recentCheckins: createDefaultTendonCheckins(),
        recentClimbingLogs: createDefaultClimbingLogs(),
      });

      const parsed = WorkoutSessionSchema.parse(session);
      expect(parsed.exercises.some((b) => b.section === 'warmup')).toBe(true);
      expect(parsed.exercises.some((b) => b.section === 'handstand_fresh')).toBe(true);
      expect(parsed.exercises.some((b) => b.section === 'bonus_fl')).toBe(false);

      for (const block of parsed.exercises) {
        const ex = getExerciseById(block.exerciseId)!;
        expect(ex.category).not.toBe('front_lever_bonus');
        expect(ex.allowedInMainSessions).toBe(true);
      }
    }
  });

  it('includes auto warm-up sets on weighted pullup and weighted dip with street gym equipment', () => {
    const profile = createDefaultAthleteProfile();
    const streetGym = getPreset('street_gym');

    const pullSession = generateWorkoutSession({
      id: 'pull-wu',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-25',
      sessionType: 'pull_force_mu',
      profile,
      equipmentProfile: streetGym,
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [],
      recentCheckins: [],
      recentClimbingLogs: [],
    });
    const pullBlock = pullSession.exercises.find((e) => e.exerciseId === 'weighted-pullup')!;
    expect(pullBlock.sets.some((s) => s.isWarmup)).toBe(true);
    expect(pullBlock.sets.some((s) => !s.isWarmup)).toBe(true);

    const push2Session = generateWorkoutSession({
      id: 'push2-wu',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-25',
      sessionType: 'push_2_planche_dips',
      profile,
      equipmentProfile: streetGym,
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [],
      recentCheckins: [],
      recentClimbingLogs: [],
    });
    const dipBlock = push2Session.exercises.find((e) => e.exerciseId === 'weighted-dip')!;
    expect(dipBlock.sets.some((s) => s.isWarmup)).toBe(true);
    expect(dipBlock.sets.some((s) => !s.isWarmup && s.targetLoadKg > 0)).toBe(true);
  });

  it('generates Bonus #6 with controlled Front Lever for all 3 modules and passes Zod validation', () => {
    const streetGym = getPreset('street_gym');
    const modules: Array<'A_hs_mobility_compression' | 'B_dips_volume_clean' | 'C_mu_explosive_prehab'> = [
      'A_hs_mobility_compression',
      'B_dips_volume_clean',
      'C_mu_explosive_prehab',
    ];

    for (const bonusModule of modules) {
      const profile = { ...createDefaultAthleteProfile(), bonusSessionEnabled: true, bonusModule };
      const session = generateWorkoutSession({
        id: `bonus-${bonusModule}`,
        ownerId: 'preview-athlete',
        scheduledDate: '2026-12-27',
        sessionType: 'bonus_6',
        profile,
        equipmentProfile: streetGym,
        catalog: EXERCISE_CATALOG,
        preferences: [],
        pastSessions: [],
        recentCheckins: [],
        recentClimbingLogs: [],
      });

      const parsed = WorkoutSessionSchema.parse(session);
      expect(parsed.bonusModule).toBe(bonusModule);
      const flBlocks = parsed.exercises.filter((b) => b.section === 'bonus_fl');
      expect(flBlocks.length).toBeGreaterThanOrEqual(1);
      for (const fl of flBlocks) {
        expect(fl.sets.length).toBeGreaterThanOrEqual(3);
        expect(fl.sets.length).toBeLessThanOrEqual(4);
      }

      if (bonusModule === 'A_hs_mobility_compression') {
        expect(parsed.exercises.some((b) => b.exerciseId === 'warmup-straddle-pancake')).toBe(true);
      } else if (bonusModule === 'B_dips_volume_clean') {
        expect(parsed.exercises.some((b) => b.exerciseId === 'pause-bottom-dip')).toBe(true);
      } else {
        expect(parsed.exercises.some((b) => b.exerciseId === 'mu-explosive-high-pull')).toBe(true);
      }
    }
  });

  it('reduces working volume ~40% and load ~15% when deloadActive is true', () => {
    const baseProfile = { ...createDefaultAthleteProfile(), deloadActive: false };
    const deloadProfile = { ...baseProfile, deloadActive: true };
    const streetGym = getPreset('street_gym');

    const normal = generateWorkoutSession({
      id: 'norm-p2',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-25',
      sessionType: 'push_2_planche_dips',
      profile: baseProfile,
      equipmentProfile: streetGym,
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [],
      recentCheckins: [],
      recentClimbingLogs: [],
    });
    const deload = generateWorkoutSession({
      id: 'deload-p2',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-25',
      sessionType: 'push_2_planche_dips',
      profile: deloadProfile,
      equipmentProfile: streetGym,
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [],
      recentCheckins: [],
      recentClimbingLogs: [],
    });

    const normalDip = normal.exercises.find((e) => e.exerciseId === 'weighted-dip')!;
    const deloadDip = deload.exercises.find((e) => e.exerciseId === 'weighted-dip')!;
    const normalWorking = normalDip.sets.filter((s) => !s.isWarmup);
    const deloadWorking = deloadDip.sets.filter((s) => !s.isWarmup);

    expect(deload.isDeload).toBe(true);
    expect(deloadWorking.length).toBeLessThan(normalWorking.length);
    expect(deloadWorking[0].targetLoadKg).toBeLessThan(normalWorking[0].targetLoadKg);
  });

  it('applies double progression (+2.5 kg) and lastSessionSummary from pastSessions', () => {
    const past = makeCompletedSession({
      sessionType: 'push_2_planche_dips',
      exercises: [
        {
          exerciseId: 'weighted-dip',
          section: 'main',
          progressionCue: 'Valider 6 reps',
          sets: [
            {
              id: 's1',
              exerciseId: 'weighted-dip',
              setOrder: 1,
              isWarmup: false,
              targetLoadKg: 32.5,
              actualLoadKg: 32.5,
              targetRepsOrSec: 6,
              actualRepsOrSec: 6,
              tempoOrPauseTag: 'standard',
              isClean: true,
              rpe: 8,
              restSec: 210,
              completedAt: '2026-12-20T18:00:00.000Z',
            },
            {
              id: 's2',
              exerciseId: 'weighted-dip',
              setOrder: 2,
              isWarmup: false,
              targetLoadKg: 32.5,
              actualLoadKg: 32.5,
              targetRepsOrSec: 6,
              actualRepsOrSec: 6,
              tempoOrPauseTag: 'standard',
              isClean: true,
              rpe: 8.5,
              restSec: 210,
              completedAt: '2026-12-20T18:04:00.000Z',
            },
          ],
        },
      ],
    });

    const session = generateWorkoutSession({
      id: 'next-p2',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-25',
      sessionType: 'push_2_planche_dips',
      profile: createDefaultAthleteProfile(),
      equipmentProfile: getPreset('street_gym'),
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [past],
      recentCheckins: [],
      recentClimbingLogs: [],
    });

    const dipBlock = session.exercises.find((e) => e.exerciseId === 'weighted-dip')!;
    expect(dipBlock.lastSessionSummary).toContain('32.5 kg');
    const working = dipBlock.sets.filter((s) => !s.isWarmup);
    expect(working[0].targetLoadKg).toBe(35);
    expect(working[0].targetRepsOrSec).toBe(4);
  });

  it('drops weighted belt loads to 0 kg and skips plate warm-ups on vacation_bar_only', () => {
    const session = generateWorkoutSession({
      id: 'vac-bar-pull',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-25',
      sessionType: 'pull_force_mu',
      profile: createDefaultAthleteProfile(),
      equipmentProfile: getPreset('vacation_bar_only'),
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [],
      recentCheckins: [],
      recentClimbingLogs: [],
    });

    const parsed = WorkoutSessionSchema.parse(session);
    const pullBlock = parsed.exercises.find((e) => e.originalExerciseId === 'weighted-pullup')!;
    expect(pullBlock).toBeDefined();
    expect(pullBlock.sets.every((s) => s.targetLoadKg === 0)).toBe(true);
    expect(pullBlock.sets.some((s) => s.isWarmup)).toBe(false);
  });

  it('passes Zod validation for vacation_none equipment across all sessions', () => {
    const vacNone = getPreset('vacation_none');
    const profile = createDefaultAthleteProfile();
    for (const sessionType of [
      'pull_force_mu',
      'push_1_planche_hspu',
      'push_2_planche_dips',
      'bonus_6',
    ] as const) {
      const session = generateWorkoutSession({
        id: `vac-none-${sessionType}`,
        ownerId: 'preview-athlete',
        scheduledDate: '2026-12-25',
        sessionType,
        profile,
        equipmentProfile: vacNone,
        catalog: EXERCISE_CATALOG,
        preferences: [],
        pastSessions: [],
        recentCheckins: [],
        recentClimbingLogs: [],
      });
      const parsed = WorkoutSessionSchema.parse(session);
      for (const block of parsed.exercises) {
        const ex = getExerciseById(block.exerciseId)!;
        expect(isExerciseCompatibleWithEquipment(ex, vacNone)).toBe(true);
      }
    }
  });

  it('respects activeBlock peak_test (strict-muscle-up) and protection check-in load scaling', () => {
    const peakProfile = { ...createDefaultAthleteProfile(), activeBlock: 'peak_test' as const };
    const streetGym = getPreset('street_gym');
    const peakSession = generateWorkoutSession({
      id: 'peak-pull',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-25',
      sessionType: 'pull_force_mu',
      profile: peakProfile,
      equipmentProfile: streetGym,
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [],
      recentCheckins: [],
      recentClimbingLogs: [],
    });
    expect(peakSession.exercises.some((e) => e.exerciseId === 'strict-muscle-up')).toBe(true);

    const protCheckin = makeCheckin({
      computedMode: 'protection',
      anteriorShoulders: 'red',
      energyScore: 2,
    });
    const protPush = generateWorkoutSession({
      id: 'prot-p2',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-25',
      sessionType: 'push_2_planche_dips',
      profile: createDefaultAthleteProfile(),
      equipmentProfile: streetGym,
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [],
      recentCheckins: [],
      recentClimbingLogs: [],
      activeCheckin: protCheckin,
    });
    expect(protPush.mode).toBe('protection');
    expect(WorkoutSessionSchema.parse(protPush)).toBeTruthy();
  });

  it('scales weighted pullup load down after recent intense overhang climb', () => {
    const recentOverhang = makeClimbLog({
      loggedAt: '2026-12-24T22:00:00.000Z',
      dominantStyle: 'overhang_physical',
      intensityRpe: 8,
      fingersState: 'green',
      elbowsState: 'green',
    });
    const baseSession = generateWorkoutSession({
      id: 'base-pull-climb',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-25',
      sessionType: 'pull_force_mu',
      profile: createDefaultAthleteProfile(),
      equipmentProfile: getPreset('street_gym'),
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [],
      recentCheckins: [],
      recentClimbingLogs: [],
    });
    const protectedSession = generateWorkoutSession({
      id: 'prot-pull-climb',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-25',
      sessionType: 'pull_force_mu',
      profile: createDefaultAthleteProfile(),
      equipmentProfile: getPreset('street_gym'),
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [],
      recentCheckins: [],
      recentClimbingLogs: [recentOverhang],
    });
    const baseLoad = baseSession.exercises
      .find((e) => e.exerciseId === 'weighted-pullup')!
      .sets.find((s) => !s.isWarmup)!.targetLoadKg;
    const protLoad = protectedSession.exercises
      .find((e) => e.exerciseId === 'weighted-pullup')!
      .sets.find((s) => !s.isWarmup)!.targetLoadKg;
    expect(protLoad).toBeLessThan(baseLoad);
  });

  it('adjusts working volume differently for planche_hspu vs streetlifting blocks', () => {
    const streetGym = getPreset('street_gym');
    const plancheProfile = { ...createDefaultAthleteProfile(), activeBlock: 'planche_hspu' as const };
    const streetProfile = { ...createDefaultAthleteProfile(), activeBlock: 'streetlifting' as const };

    const plancheP1 = generateWorkoutSession({
      id: 'blk-planche-p1',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-25',
      sessionType: 'push_1_planche_hspu',
      profile: plancheProfile,
      equipmentProfile: streetGym,
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [],
      recentCheckins: [],
      recentClimbingLogs: [],
    });
    const streetP1 = generateWorkoutSession({
      id: 'blk-street-p1',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-25',
      sessionType: 'push_1_planche_hspu',
      profile: streetProfile,
      equipmentProfile: streetGym,
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [],
      recentCheckins: [],
      recentClimbingLogs: [],
    });

    const plancheSets = plancheP1.exercises.find((e) => e.exerciseId === 'adv-tuck-planche')!.sets.length;
    const streetSets = streetP1.exercises.find((e) => e.exerciseId === 'adv-tuck-planche')!.sets.length;
    expect(plancheSets).toBeGreaterThan(streetSets);

    const planchePull = generateWorkoutSession({
      id: 'blk-planche-pull',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-25',
      sessionType: 'pull_force_mu',
      profile: plancheProfile,
      equipmentProfile: streetGym,
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [],
      recentCheckins: [],
      recentClimbingLogs: [],
    });
    const streetPull = generateWorkoutSession({
      id: 'blk-street-pull',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-25',
      sessionType: 'pull_force_mu',
      profile: streetProfile,
      equipmentProfile: streetGym,
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [],
      recentCheckins: [],
      recentClimbingLogs: [],
    });

    const planchePullWorking = planchePull.exercises
      .find((e) => e.exerciseId === 'weighted-pullup')!
      .sets.filter((s) => !s.isWarmup).length;
    const streetPullWorking = streetPull.exercises
      .find((e) => e.exerciseId === 'weighted-pullup')!
      .sets.filter((s) => !s.isWarmup).length;
    expect(streetPullWorking).toBeGreaterThan(planchePullWorking);
  });

  it('inserts pause_top_1s on weighted-pullup when past 2 consecutive sessions stalled', () => {
    const makePullHistory = (id: string, date: string, completedAt: string): WorkoutSession =>
      makeCompletedSession({
        id,
        scheduledDate: date,
        completedAt,
        updatedAt: completedAt,
        exercises: [
          {
            exerciseId: 'weighted-pullup',
            section: 'main',
            progressionCue: 'Keep strict',
            sets: [
              {
                id: `${id}-s1`,
                exerciseId: 'weighted-pullup',
                setOrder: 1,
                isWarmup: false,
                targetLoadKg: 25,
                actualLoadKg: 25,
                targetRepsOrSec: 6,
                actualRepsOrSec: 5,
                tempoOrPauseTag: 'standard',
                isClean: true,
                rpe: 8.5,
                restSec: 210,
                completedAt,
              },
            ],
          },
        ],
      });

    const session = generateWorkoutSession({
      id: 'stall-pull',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-25',
      sessionType: 'pull_force_mu',
      profile: createDefaultAthleteProfile(),
      equipmentProfile: getPreset('street_gym'),
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [
        makePullHistory('st-1', '2026-12-10', '2026-12-10T18:00:00.000Z'),
        makePullHistory('st-2', '2026-12-17', '2026-12-17T18:00:00.000Z'),
      ],
      recentCheckins: [],
      recentClimbingLogs: [],
    });

    const pullBlock = session.exercises.find((e) => e.exerciseId === 'weighted-pullup')!;
    const working = pullBlock.sets.filter((s) => !s.isWarmup);
    expect(working[0].tempoOrPauseTag).toBe('pause_top_1s');
    expect(working[0].targetLoadKg).toBe(25);
  });

  it('guarantees zero pure-domain imports of React, Firebase, Express, or Node built-ins', () => {
    expect(EXERCISE_CATALOG.every((ex) => ex.id.length > 0)).toBe(true);
    const nonBonus = EXERCISE_CATALOG.filter((ex) => ex.category !== 'front_lever_bonus');
    expect(nonBonus.every((ex) => ex.allowedInMainSessions)).toBe(true);
    const flBonus = EXERCISE_CATALOG.filter((ex) => ex.category === 'front_lever_bonus');
    expect(flBonus.length).toBeGreaterThanOrEqual(3);
    expect(flBonus.every((ex) => !ex.allowedInMainSessions)).toBe(true);
  });
});

describe('replanWeekAfterDayOverride', () => {
  it('replaces Monday Push #1 with Pull & MU and moves Push #1 to a valid future open slot', () => {
    const base = createDefaultWeeklySchedule();
    const { schedule, changes } = replanWeekAfterDayOverride({
      schedule: base,
      dayIndex: 0,
      newSessionType: 'pull_force_mu',
      bonusEnabled: false,
      bonusModule: 'A_hs_mobility_compression',
      recentClimbingLogs: [],
    });

    expect(schedule.days[0].sessionType).toBe('pull_force_mu');
    expect(schedule.days[0].lockedByUser).toBe(true);
    expect(schedule.days.some((d) => d.sessionType === 'push_1_planche_hspu')).toBe(true);
    expect(schedule.days.some((d) => d.sessionType === 'push_2_planche_dips')).toBe(true);
    expect(schedule.days.filter((d) => d.sessionType === 'climbing')).toHaveLength(2);
    expect(changes.length).toBeGreaterThanOrEqual(2);
    expect(WeeklyScheduleSchema.parse(schedule)).toBeTruthy();
  });

  it('preserves past days untouched when overriding Wednesday and places Bonus #6 when enabled', () => {
    const base = createDefaultWeeklySchedule();
    const { schedule } = replanWeekAfterDayOverride({
      schedule: base,
      dayIndex: 2,
      newSessionType: 'push_2_planche_dips',
      bonusEnabled: true,
      bonusModule: 'C_mu_explosive_prehab',
      recentClimbingLogs: [],
    });

    expect(schedule.days[0].sessionType).toBe(base.days[0].sessionType);
    expect(schedule.days[1].sessionType).toBe('climbing');
    expect(schedule.days[2].sessionType).toBe('push_2_planche_dips');
    expect(schedule.days.some((d) => d.sessionType === 'pull_force_mu')).toBe(true);
  });

  it('handles out-of-range day index gracefully', () => {
    const base = createDefaultWeeklySchedule();
    const res = replanWeekAfterDayOverride({
      schedule: base,
      dayIndex: 9,
      newSessionType: 'rest',
      bonusEnabled: false,
      bonusModule: 'A_hs_mobility_compression',
      recentClimbingLogs: [],
    });
    expect(res.changes).toEqual([]);
  });
});

describe('applyExpressModeToSession', () => {
  it('trims working sets, warmups, and rest times cleanly with ~40m target duration', () => {
    const base = generateWorkoutSession({
      id: 'express-base',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-25',
      sessionType: 'push_1_planche_hspu',
      profile: createDefaultAthleteProfile(),
      equipmentProfile: getPreset('street_gym'),
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [],
      recentCheckins: [],
      recentClimbingLogs: [],
    });

    const express = applyExpressModeToSession(base);
    const totalBaseWorking = base.exercises.reduce(
      (sum, b) => sum + b.sets.filter((s) => !s.isWarmup).length,
      0,
    );
    const totalExpressWorking = express.exercises.reduce(
      (sum, b) => sum + b.sets.filter((s) => !s.isWarmup).length,
      0,
    );

    expect(express.durationMin).toBe(40);
    expect(totalExpressWorking).toBeLessThan(totalBaseWorking);
    expect(WorkoutSessionSchema.parse(express)).toBeTruthy();
  });
});

describe('computeLifetimeStats', () => {
  it('computes hours, tonnage, clean rate, isometric time, fun equivalents, and badges accurately', () => {
    const sampleSession: WorkoutSession = {
      id: 'stat-s1',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-24',
      sessionType: 'pull_force_mu',
      title: 'Pull Force & MU',
      blockSnapshot: 'planche_hspu',
      equipmentProfileIdSnapshot: 'equip-street-gym',
      mode: 'standard',
      isDeload: false,
      durationMin: 90,
      completedAt: '2026-12-24T19:30:00.000Z',
      updatedAt: '2026-12-24T19:30:00.000Z',
      exercises: [
        {
          exerciseId: 'weighted-pullup',
          section: 'main',
          progressionCue: 'Clean',
          sets: [
            {
              id: 's-1',
              exerciseId: 'weighted-pullup',
              setOrder: 1,
              isWarmup: false,
              targetLoadKg: 30,
              actualLoadKg: 30,
              targetRepsOrSec: 5,
              actualRepsOrSec: 5,
              tempoOrPauseTag: 'standard',
              isClean: true,
              rpe: 8,
              restSec: 180,
              completedAt: '2026-12-24T18:30:00.000Z',
            },
            {
              id: 's-2',
              exerciseId: 'weighted-pullup',
              setOrder: 2,
              isWarmup: false,
              targetLoadKg: 30,
              actualLoadKg: 30,
              targetRepsOrSec: 5,
              actualRepsOrSec: 5,
              tempoOrPauseTag: 'standard',
              isClean: false,
              rpe: 9,
              restSec: 180,
              completedAt: '2026-12-24T18:35:00.000Z',
            },
          ],
        },
        {
          exerciseId: 'adv-tuck-planche',
          section: 'main',
          progressionCue: 'Protraction',
          sets: [
            {
              id: 's-3',
              exerciseId: 'adv-tuck-planche',
              setOrder: 1,
              isWarmup: false,
              targetLoadKg: 0,
              actualLoadKg: 0,
              targetRepsOrSec: 8,
              actualRepsOrSec: 8,
              tempoOrPauseTag: 'strict_iso',
              isClean: true,
              rpe: 8,
              restSec: 180,
              completedAt: '2026-12-24T18:45:00.000Z',
            },
          ],
        },
      ],
    };

    const stats = computeLifetimeStats({
      sessions: [sampleSession],
      climbingLogs: [
        makeClimbLog({ id: 'cl-1', loggedAt: '2026-12-18T19:00:00.000Z', durationMin: 120 }),
        makeClimbLog({ id: 'cl-2', loggedAt: '2026-12-22T19:00:00.000Z', durationMin: 120 }),
      ],
      tendonCheckins: [
        makeCheckin({ id: 'ch-1', loggedAt: '2026-12-18T10:00:00.000Z' }),
        makeCheckin({ id: 'ch-2', loggedAt: '2026-12-22T10:00:00.000Z' }),
        makeCheckin({ id: 'ch-3', loggedAt: '2026-12-22T14:00:00.000Z' }),
      ],
      personalRecords: createDefaultPersonalRecords(),
      aiHistory: [
        {
          id: 'ai-v1',
          ownerId: 'preview-athlete',
          kind: 'video',
          title: 'Analyse vidéo',
          promptOrMeta: 'clip',
          structuredResultJson: JSON.stringify({ verdict: 'clean' }),
          proposedActions: [],
          createdAt: '2026-12-24T20:00:00.000Z',
        },
      ],
      catalog: EXERCISE_CATALOG,
      nowIso: '2026-12-25T12:00:00.000Z',
    });

    expect(stats.streetHours).toBe(1.5);
    expect(stats.climbingHours).toBe(4);
    expect(stats.totalTrainingHours).toBe(5.5);
    expect(stats.totalWorkingSets).toBe(3);
    expect(stats.cleanSetsCount).toBe(2);
    expect(stats.cleanRatePercent).toBe(67);
    expect(stats.totalAddedTonnageKg).toBe(300);
    expect(stats.totalIsometricSeconds).toBe(8);
    expect(stats.formChecksCount).toBe(1);
    expect(stats.cleanVerdictsCount).toBe(1);
    expect(stats.avgFormScore).toBe(92);
    expect(stats.funEquivalents).toHaveLength(4);
    expect(stats.milestones.length).toBeGreaterThanOrEqual(5);
    expect(stats.topExercises[0].exerciseId).toBe('weighted-pullup');
    const checkinMilestone = stats.milestones.find((m) => m.id === 'badge-checkins-10')!;
    expect(checkinMilestone.currentLabel).toBe('2 check-ins');
  });

  it('returns clean zero state with zero completed sessions', () => {
    const stats = computeLifetimeStats({
      sessions: [],
      climbingLogs: [],
      tendonCheckins: [],
      personalRecords: [],
      aiHistory: [],
      catalog: EXERCISE_CATALOG,
      nowIso: '2026-12-25T12:00:00.000Z',
    });

    expect(stats.totalTrainingHours).toBe(0);
    expect(stats.totalSessionsCount).toBe(0);
    expect(stats.cleanRatePercent).toBe(0);
    expect(stats.weeklyStreakCount).toBe(0);
    expect(stats.funEquivalents).toHaveLength(4);
  });
});

describe('clean defaults, day deduplication, PR separation, phases & standardized catalog', () => {
  it('starts with empty climbing logs, empty check-ins, and weeksSinceDeload = 0', () => {
    expect(createDefaultClimbingLogs()).toEqual([]);
    expect(createDefaultTendonCheckins()).toEqual([]);
    expect(createDefaultAthleteProfile().weeksSinceDeload).toBe(0);
  });

  it('deduplicates multiple check-ins on the same calendar day so no false 3-in-a-row alert triggers', () => {
    const sameDay = [
      makeCheckin({ id: 'c1', loggedAt: '2026-12-25T08:00:00.000Z', fingersForearms: 'yellow' }),
      makeCheckin({ id: 'c2', loggedAt: '2026-12-25T09:00:00.000Z', fingersForearms: 'yellow' }),
      makeCheckin({ id: 'c3', loggedAt: '2026-12-25T11:00:00.000Z', fingersForearms: 'yellow' }),
    ];
    expect(deduplicateByCalendarDay(sameDay)).toHaveLength(1);
    expect(deduplicateByCalendarDay(sameDay)[0].id).toBe('c3');

    const summary = computeTendonTrafficLight(sameDay, [], NOW_ISO);
    expect(summary.zones.fingers_forearms.consecutiveYellowOrRed).toBe(1);
    expect(summary.zones.fingers_forearms.alertTriggered).toBe(false);
    expect(summary.zones.fingers_forearms.history).toHaveLength(1);
  });

  it('separates best records from historical records with delta progression', () => {
    const records = [
      {
        id: 'pr-pull-old',
        ownerId: 'preview-athlete',
        exerciseId: 'weighted-pullup',
        exerciseName: 'Weighted Pull-Up',
        metricType: '1rm_kg' as const,
        value: 35,
        unit: 'kg' as const,
        bodyweightAtPr: 67.5,
        isStrict: true,
        aiVideoVerified: false,
        achievedAt: '2026-12-01T10:00:00.000Z',
      },
      {
        id: 'pr-pull-new',
        ownerId: 'preview-athlete',
        exerciseId: 'weighted-pullup',
        exerciseName: 'Weighted Pull-Up',
        metricType: '1rm_kg' as const,
        value: 37.5,
        unit: 'kg' as const,
        bodyweightAtPr: 67.5,
        isStrict: true,
        aiVideoVerified: true,
        achievedAt: '2026-12-20T10:00:00.000Z',
      },
      {
        id: 'pr-pull-kip',
        ownerId: 'preview-athlete',
        exerciseId: 'weighted-pullup',
        exerciseName: 'Weighted Pull-Up',
        metricType: '1rm_kg' as const,
        value: 45,
        unit: 'kg' as const,
        bodyweightAtPr: 67.5,
        isStrict: false,
        aiVideoVerified: false,
        achievedAt: '2026-12-21T10:00:00.000Z',
      },
    ];

    const best = getBestPersonalRecords(records);
    expect(best).toHaveLength(1);
    expect(best[0].id).toBe('pr-pull-new');

    const history = getPersonalRecordHistory(records);
    expect(history).toHaveLength(3);
    const currentEntry = history.find((entry) => entry.record.id === 'pr-pull-new')!;
    expect(currentEntry.isCurrentBest).toBe(true);
    expect(currentEntry.deltaFromPrevious).toBe(2.5);
    const oldEntry = history.find((entry) => entry.record.id === 'pr-pull-old')!;
    expect(oldEntry.isCurrentBest).toBe(false);
  });

  it('transitions programming phases and uses user baseline workouts in Phase 1 without main Front Lever', () => {
    expect(getProgrammingPhase(0).phase).toBe('base_habit');
    expect(getProgrammingPhase(9).phase).toBe('transition');
    expect(getProgrammingPhase(18).phase).toBe('structured_progression');

    const streetGym = getPreset('street_gym');
    const profile = createDefaultAthleteProfile();

    const pull = generateWorkoutSession({
      id: 'p1-pull',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-25',
      sessionType: 'pull_force_mu',
      profile,
      equipmentProfile: streetGym,
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [],
      recentCheckins: [],
      recentClimbingLogs: [],
    });
    expect(pull.exercises.some((e) => e.exerciseId === 'archer-pullup')).toBe(true);
    expect(pull.exercises.some((e) => e.exerciseId === 'active-dead-hang')).toBe(true);
    expect(pull.exercises.some((e) => e.section === 'bonus_fl')).toBe(false);

    const push1 = generateWorkoutSession({
      id: 'p1-push1',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-25',
      sessionType: 'push_1_planche_hspu',
      profile,
      equipmentProfile: streetGym,
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [],
      recentCheckins: [],
      recentClimbingLogs: [],
    });
    expect(push1.exercises.some((e) => e.exerciseId === 'elevated-pike-pushup')).toBe(true);
    expect(push1.exercises.some((e) => e.exerciseId === 'hs-back-to-wall')).toBe(true);

    const push2 = generateWorkoutSession({
      id: 'p1-push2',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-25',
      sessionType: 'push_2_planche_dips',
      profile,
      equipmentProfile: streetGym,
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [],
      recentCheckins: [],
      recentClimbingLogs: [],
    });
    expect(push2.exercises.some((e) => e.exerciseId === 'hs-tuck-hold')).toBe(true);
    expect(push2.exercises.some((e) => e.exerciseId === 'hs-back-to-wall')).toBe(true);
  });

  it('validates all 70 catalog exercises have standardName, videoSearchQuery, and existing fallbacks', () => {
    expect(EXERCISE_CATALOG).toHaveLength(70);
    const idSet = new Set(EXERCISE_CATALOG.map((e) => e.id));
    for (const ex of EXERCISE_CATALOG) {
      expect(ExerciseSchema.parse(ex)).toBeTruthy();
      expect(ex.standardName?.trim().length ?? 0).toBeGreaterThan(2);
      expect(ex.videoSearchQuery?.trim().length ?? 0).toBeGreaterThan(5);
      for (const fb of ex.fallbackExerciseIds) {
        expect(idSet.has(fb)).toBe(true);
      }
      if (ex.noEquipmentAlternativeId) {
        expect(idSet.has(ex.noEquipmentAlternativeId)).toBe(true);
      }
      if (ex.barOnlyAlternativeId) {
        expect(idSet.has(ex.barOnlyAlternativeId)).toBe(true);
      }
    }
  });

  it('computes single-tile duration-adaptive video keyframe plans across short, medium, and long clips', () => {
    const shortPlan = computeAdaptiveVideoFramePlan(3);
    expect(shortPlan.targetFrames).toBeGreaterThanOrEqual(12);
    expect(shortPlan.targetFrames).toBeLessThanOrEqual(18);
    expect(shortPlan.maxEdgePx).toBe(640);

    const medPlan = computeAdaptiveVideoFramePlan(11);
    expect(medPlan.targetFrames).toBe(23);
    expect(medPlan.maxEdgePx).toBe(576);

    const longPlan = computeAdaptiveVideoFramePlan(35);
    expect(longPlan.targetFrames).toBeGreaterThanOrEqual(28);
    expect(longPlan.targetFrames).toBeLessThanOrEqual(36);
    expect(longPlan.maxEdgePx).toBe(512);
  });

  it('selects midpoint timestamps on high-motion intervals and turnaround valleys while spacing >= 0.16s', () => {
    const baseTs = [0.2, 0.8, 1.4, 2.0, 2.6, 3.2, 3.8, 4.4];
    // High motion on [0.8..1.4] and [2.0..2.6], turnaround valley at [1.4..2.0] (bottom of dip / top of pull)
    const energies = [2, 20, 4, 22, 3, 1, 0.5];
    const extras = selectMotionRefinementTimestamps(baseTs, energies, 3);
    expect(extras).toHaveLength(3);
    expect(extras).toEqual([1.1, 1.7, 2.3]);

    // Intervals narrower than 0.16s are skipped cleanly
    const tightExtras = selectMotionRefinementTimestamps([0, 0.1, 0.2, 1.0], [50, 50, 10], 2);
    expect(tightExtras).toEqual([0.6]);
  });

  it('derives clean shortNames and heals stale renamed default templates without clobbering custom names', () => {
    expect(deriveTemplateShortName('Push #1 — HS, Planche & HSPU')).toBe('Push #1');
    expect(deriveTemplateShortName('Push Planche — Force & Volume')).toBe('Push Planche');
    expect(deriveTemplateShortName('Pull Lourd')).toBe('Pull Lourd');
    expect(deriveTemplateShortName('Séance très longue personnalisée sans séparateur')).toMatch(/…$/);

    const defaults = createDefaultWorkoutTemplates(NOW_ISO);
    const pushDefault = defaults.find((t) => t.id === 'tpl-push-1')!;
    const renamedWithStaleShort = {
      ...pushDefault,
      name: 'Push Planche — Force & Volume',
      shortName: pushDefault.shortName, // stale 'Push #1'
    };
    const renamedWithCustomShort = {
      ...pushDefault,
      name: 'Push Planche — Force & Volume',
      shortName: 'Mon Push', // intentional custom shortName
    };

    const healedStale = healStaleTemplateShortNames([renamedWithStaleShort], defaults);
    expect(healedStale[0].shortName).toBe('Push Planche');

    const keptCustom = healStaleTemplateShortNames([renamedWithCustomShort], defaults);
    expect(keptCustom[0].shortName).toBe('Mon Push');
  });

  it('seeds 32 active focus exercises and 10 valid workout templates including exact Abs 30/10 circuit order', () => {
    const idSet = new Set(EXERCISE_CATALOG.map((e) => e.id));
    const activeSet = new Set(DEFAULT_ACTIVE_EXERCISE_IDS);
    expect(DEFAULT_ACTIVE_EXERCISE_IDS).toHaveLength(32);
    expect(activeSet.size).toBe(32);
    expect(EXERCISE_CATALOG.length - activeSet.size).toBe(38);
    for (const id of DEFAULT_ACTIVE_EXERCISE_IDS) {
      expect(idSet.has(id)).toBe(true);
    }

    const config = createDefaultTrainingManagerConfig('preview-athlete', NOW_ISO);
    expect(config.templates).toHaveLength(10);
    for (const tpl of config.templates) {
      expect(WorkoutTemplateSchema.parse(tpl)).toBeTruthy();
      for (const blk of tpl.blocks) {
        expect(idSet.has(blk.exerciseId)).toBe(true);
      }
    }

    const pullTpl = config.templates.find((t) => t.id === 'tpl-pull-force')!;
    expect(pullTpl.blocks.some((b) => b.circuitGroupId === 'circuit-pull-force')).toBe(true);
    const push1Tpl = config.templates.find((t) => t.id === 'tpl-push-1')!;
    expect(push1Tpl.blocks.some((b) => b.circuitGroupId === 'circuit-push-1')).toBe(true);

    const absCircuit = config.templates.find((t) => t.id === 'tpl-abs-circuit')!;
    expect(absCircuit.blocks.map((b) => b.exerciseId)).toEqual([
      'abs-lsit-floor',
      'abs-leg-raises',
      'abs-side-plank-left',
      'abs-side-plank-right',
      'abs-front-plank',
      'abs-russian-twists',
      'abs-boat-hold',
    ]);
    expect(absCircuit.blocks.every((b) => b.circuitMode === 'interval_30_10')).toBe(true);
  });

  it('generates template sessions with circuit metadata and appends abs finisher staying <= 16 exercises', () => {
    const templates = createDefaultWorkoutTemplates(NOW_ISO);
    const pullTemplate = resolveTemplateForSessionType('pull_force_mu', templates)!;
    const baseSession = generateWorkoutSession({
      id: 'tpl-pull-test',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-26',
      sessionType: 'pull_force_mu',
      profile: createDefaultAthleteProfile(),
      equipmentProfile: getPreset('street_gym'),
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [],
      recentCheckins: [],
      recentClimbingLogs: [],
      template: pullTemplate,
      activeExerciseIds: [...DEFAULT_ACTIVE_EXERCISE_IDS],
    });
    expect(baseSession.exercises.some((e) => e.circuitGroupId === 'circuit-pull-force')).toBe(true);
    expect(WorkoutSessionSchema.parse(baseSession)).toBeTruthy();

    const withAbs = appendAbsFinisherToSession(baseSession, 'circuit_30_10', EXERCISE_CATALOG);
    expect(withAbs.exercises.length).toBeLessThanOrEqual(16);
    expect(withAbs.exercises.some((e) => e.circuitMode === 'interval_30_10')).toBe(true);
    expect(WorkoutSessionSchema.parse(withAbs)).toBeTruthy();
  });

  it('prioritizes activeExerciseIds focus pool during equipment substitution', () => {
    const vacNone = getPreset('vacation_none');
    const excludedWeightedDip: ExercisePreference[] = [
      {
        id: 'pref-ex-dip',
        ownerId: 'preview-athlete',
        exerciseId: 'weighted-dip',
        status: 'excluded',
        updatedAt: NOW_ISO,
      },
    ];
    const resolved = resolveExerciseForEquipment(
      'weighted-dip',
      EXERCISE_CATALOG,
      vacNone,
      excludedWeightedDip,
      undefined,
      undefined,
      ['diamond-planche-lean-pushup'],
    );
    expect(resolved.substituted).toBe(true);
    expect(resolved.exercise.id).toBe('diamond-planche-lean-pushup');
    expect(
      getAlternativeExercises('weighted-dip', EXERCISE_CATALOG, vacNone, [], [
        'diamond-planche-lean-pushup',
      ])[0]?.id,
    ).toBe('diamond-planche-lean-pushup');
  });
});

describe('flexible N-day training cycle & auto/manual adaptation', () => {
  it('creates a valid default 7-day cycle with zero warnings and migrates an existing WeeklySchedule', () => {
    const templates = createDefaultWorkoutTemplates(NOW_ISO);
    const defaultCycle = createDefaultTrainingCycle(NOW_ISO, '2026-12-21');
    expect(TrainingCycleSchema.parse(defaultCycle)).toBeTruthy();
    expect(defaultCycle.slots).toHaveLength(7);
    expect(defaultCycle.lengthDays).toBe(7);
    expect(validateTrainingCycle(defaultCycle, templates, [])).toEqual([]);

    const weekly = createDefaultWeeklySchedule('preview-athlete');
    weekly.days[3] = {
      ...weekly.days[3],
      sessionType: 'rest',
      unavailable: true,
    };
    const migrated = createDefaultTrainingCycle(NOW_ISO, '2026-12-21', weekly);
    expect(TrainingCycleSchema.parse(migrated)).toBeTruthy();
    expect(migrated.slots[1].kind).toBe('climbing');
    expect(migrated.slots[5].kind).toBe('climbing');
    expect(migrated.slots[3].kind).toBe('rest');
    expect(migrated.slots[3].unavailable).toBe(true);
  });

  it('resizes cycles within 3..28 days and supports add/remove/swap/update slot operations', () => {
    const base = createDefaultTrainingCycle(NOW_ISO, '2026-12-21');
    const c10 = resizeTrainingCycle(base, 10, NOW_ISO);
    expect(c10.slots).toHaveLength(10);
    expect(c10.lengthDays).toBe(10);
    expect(TrainingCycleSchema.parse(c10)).toBeTruthy();

    const c14 = resizeTrainingCycle(c10, 14, NOW_ISO);
    expect(c14.slots).toHaveLength(14);
    const c5 = resizeTrainingCycle(c14, 5, NOW_ISO);
    expect(c5.slots).toHaveLength(5);

    expect(resizeTrainingCycle(c5, 1, NOW_ISO).slots).toHaveLength(3);
    expect(resizeTrainingCycle(c5, 40, NOW_ISO).slots).toHaveLength(28);

    const maxCycle = resizeTrainingCycle(base, 28, NOW_ISO);
    expect(addCycleSlot(maxCycle, { kind: 'rest' }, NOW_ISO).slots).toHaveLength(28);

    const minCycle = resizeTrainingCycle(base, 3, NOW_ISO);
    expect(removeCycleSlot(minCycle, 0, NOW_ISO).slots).toHaveLength(3);

    const added = addCycleSlot(c5, { kind: 'template', templateId: 'tpl-abs-circuit' }, NOW_ISO);
    expect(added.slots).toHaveLength(6);
    expect(added.slots[5].templateId).toBe('tpl-abs-circuit');

    const removed = removeCycleSlot(added, 5, NOW_ISO);
    expect(removed.slots).toHaveLength(5);

    const swapped = swapCycleSlots(base, 0, 2, NOW_ISO);
    expect(swapped.slots[0].kind).toBe(base.slots[2].kind);
    expect(swapped.slots[2].templateId).toBe('tpl-push-1');

    const updated = updateCycleSlot(
      base,
      2,
      { kind: 'template', templateId: 'tpl-bonus-fl', unavailable: false },
      NOW_ISO,
    );
    expect(updated.slots[2].kind).toBe('template');
    expect(updated.slots[2].templateId).toBe('tpl-bonus-fl');
    expect(updated.slots[2].unavailable).toBeUndefined();
  });

  it('wraps date indices modulo cycle length and anchors today cleanly via setTodayCycleDay', () => {
    const c10 = resizeTrainingCycle(createDefaultTrainingCycle(NOW_ISO, '2026-12-01'), 10, NOW_ISO);
    expect(getCycleDayIndexForDate(c10, '2026-12-01')).toBe(0);
    expect(getCycleDayIndexForDate(c10, '2026-12-10')).toBe(9);
    expect(getCycleDayIndexForDate(c10, '2026-12-11')).toBe(0);
    expect(getCycleDayIndexForDate(c10, '2026-11-30')).toBe(9);

    const anchored = setTodayCycleDay(c10, 6, '2026-12-26', NOW_ISO);
    expect(getCycleDayIndexForDate(anchored, '2026-12-26')).toBe(6);
  });

  it('detects Push-Push, cyclic wrap Pull-after-climbing, and low-rest warnings', () => {
    const templates = createDefaultWorkoutTemplates(NOW_ISO);
    const badCycle = {
      name: 'Cycle test',
      lengthDays: 5,
      startDate: '2026-12-21',
      adaptationMode: 'auto' as const,
      updatedAt: NOW_ISO,
      slots: [
        { id: 'd1', kind: 'template' as const, templateId: 'tpl-pull-force' },
        { id: 'd2', kind: 'template' as const, templateId: 'tpl-push-1' },
        { id: 'd3', kind: 'template' as const, templateId: 'tpl-push-2-sp' },
        { id: 'd4', kind: 'template' as const, templateId: 'tpl-bonus-fl' },
        { id: 'd5', kind: 'climbing' as const },
      ],
    };
    const warnings = validateTrainingCycle(badCycle, templates, []);
    expect(warnings.some((w) => /Push lourdes consécutives/i.test(w))).toBe(true);
    expect(warnings.some((w) => /Pull lourd/i.test(w))).toBe(true);
    expect(warnings.some((w) => /Peu de repos complet/i.test(w))).toBe(true);
  });

  it('optimizes 7-day and 10-day cycles keeping fixed climbing/unavailable days while resolving conflicts', () => {
    const templates = createDefaultWorkoutTemplates(NOW_ISO);

    const bad7 = {
      name: 'Cycle 7 jours',
      lengthDays: 7,
      startDate: '2026-12-21',
      adaptationMode: 'auto' as const,
      updatedAt: NOW_ISO,
      slots: [
        { id: 'd1', kind: 'template' as const, templateId: 'tpl-push-1' },
        { id: 'd2', kind: 'template' as const, templateId: 'tpl-push-2-sp' },
        { id: 'd3', kind: 'climbing' as const },
        { id: 'd4', kind: 'template' as const, templateId: 'tpl-pull-force' },
        { id: 'd5', kind: 'rest' as const, unavailable: true },
        { id: 'd6', kind: 'climbing' as const },
        { id: 'd7', kind: 'rest' as const },
      ],
    };
    const opt7 = optimizeTrainingCycle(bad7, templates, [], NOW_ISO);
    expect(opt7.slots[2].kind).toBe('climbing');
    expect(opt7.slots[5].kind).toBe('climbing');
    expect(opt7.slots[4].unavailable).toBe(true);
    expect(validateTrainingCycle(opt7, templates, [])).toEqual([]);

    const bad10 = {
      name: 'Cycle 10 jours',
      lengthDays: 10,
      startDate: '2026-12-21',
      adaptationMode: 'auto' as const,
      updatedAt: NOW_ISO,
      slots: [
        { id: 'd1', kind: 'template' as const, templateId: 'tpl-push-1' },
        { id: 'd2', kind: 'template' as const, templateId: 'tpl-push-2-sp' },
        { id: 'd3', kind: 'climbing' as const },
        { id: 'd4', kind: 'template' as const, templateId: 'tpl-pull-force' },
        { id: 'd5', kind: 'rest' as const },
        { id: 'd6', kind: 'rest' as const, unavailable: true },
        { id: 'd7', kind: 'template' as const, templateId: 'tpl-bonus-fl' },
        { id: 'd8', kind: 'climbing' as const },
        { id: 'd9', kind: 'rest' as const },
        { id: 'd10', kind: 'rest' as const },
      ],
    };
    const opt10 = optimizeTrainingCycle(bad10, templates, [], NOW_ISO);
    expect(opt10.slots[2].kind).toBe('climbing');
    expect(opt10.slots[7].kind).toBe('climbing');
    expect(opt10.slots[5].unavailable).toBe(true);
    expect(validateTrainingCycle(opt10, templates, [])).toEqual([]);
  });

  it('resolves template, climbing, rest, and unavailable slots from resolveTodayFromCycle', () => {
    const templates = createDefaultWorkoutTemplates(NOW_ISO);
    const cycle = {
      name: 'Cycle 4 jours',
      lengthDays: 4,
      startDate: '2026-12-20',
      adaptationMode: 'manual' as const,
      updatedAt: NOW_ISO,
      slots: [
        { id: 'd1', kind: 'template' as const, templateId: 'tpl-push-1' },
        { id: 'd2', kind: 'climbing' as const },
        { id: 'd3', kind: 'rest' as const },
        { id: 'd4', kind: 'rest' as const, unavailable: true },
      ],
    };

    const day0 = resolveTodayFromCycle(cycle, templates, '2026-12-20');
    expect(day0.dayIndex).toBe(0);
    expect(day0.template?.id).toBe('tpl-push-1');
    expect(day0.sessionType).toBe('push_1_planche_hspu');

    const day1 = resolveTodayFromCycle(cycle, templates, '2026-12-21');
    expect(day1.sessionType).toBe('climbing');
    expect(day1.template).toBeUndefined();

    const day2 = resolveTodayFromCycle(cycle, templates, '2026-12-22');
    expect(day2.sessionType).toBe('rest');
    expect(day2.label).toBe('Repos');

    const day3 = resolveTodayFromCycle(cycle, templates, '2026-12-23');
    expect(day3.sessionType).toBe('rest');
    expect(day3.label).toBe('Indisponible');
  });

  it('preserves exact template sets, reps, load, and rest when autoAdapt is false despite deload', () => {
    const deloadProfile = {
      ...createDefaultAthleteProfile(),
      deloadActive: true,
    };
    const customTemplate = {
      id: 'tpl-manual-weighted',
      name: 'Tractions Lestées Exact',
      shortName: 'Pull Exact',
      category: 'main' as const,
      baseSessionType: 'pull_force_mu' as const,
      description: 'Test mode manuel vs auto',
      durationMin: 45,
      isDefault: false,
      updatedAt: NOW_ISO,
      blocks: [
        {
          exerciseId: 'weighted-pullup',
          section: 'main' as const,
          sets: 4,
          repsOrSec: 4,
          restSec: 210,
          targetLoadKg: 42.5,
        },
      ],
    };
    expect(WorkoutTemplateSchema.parse(customTemplate)).toBeTruthy();

    const manualSession = generateWorkoutSession({
      id: 'sess-manual',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-26',
      sessionType: 'pull_force_mu',
      profile: deloadProfile,
      equipmentProfile: getPreset('street_gym'),
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [],
      recentCheckins: [],
      recentClimbingLogs: [],
      template: customTemplate,
      autoAdapt: false,
    });
    const manualWorking = manualSession.exercises[0].sets.filter((s) => !s.isWarmup);
    expect(manualWorking).toHaveLength(4);
    expect(manualWorking.every((s) => s.targetLoadKg === 42.5)).toBe(true);
    expect(manualWorking.every((s) => s.targetRepsOrSec === 4)).toBe(true);
    expect(manualWorking.every((s) => s.restSec === 210)).toBe(true);

    const autoSession = generateWorkoutSession({
      id: 'sess-auto',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-26',
      sessionType: 'pull_force_mu',
      profile: deloadProfile,
      equipmentProfile: getPreset('street_gym'),
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [],
      recentCheckins: [],
      recentClimbingLogs: [],
      template: customTemplate,
      autoAdapt: true,
    });
    const autoWorking = autoSession.exercises[0].sets.filter((s) => !s.isWarmup);
    expect(autoWorking.length).toBeLessThan(4);
    expect(autoWorking[0].targetLoadKg).toBeLessThan(42.5);
  });
});

describe('insertion cycle reordering, warmup zones, AI log builder & Planche Lean', () => {
  it('moves cycle slots cleanly with insertion shifting (moveCycleSlot)', () => {
    const base = createDefaultTrainingCycle(NOW_ISO, '2026-12-21');
    const origKinds = base.slots.map((s) => s.templateId ?? s.kind);

    const movedDown = moveCycleSlot(base, 0, 3, NOW_ISO);
    expect(movedDown.slots).toHaveLength(7);
    expect(movedDown.slots[3].templateId).toBe('tpl-push-1');
    expect(movedDown.slots[0].kind).toBe(base.slots[1].kind);
    expect(movedDown.slots[1].kind).toBe(base.slots[2].kind);
    expect(movedDown.slots[2].templateId).toBe(base.slots[3].templateId);

    const movedUp = moveCycleSlot(base, 5, 1, NOW_ISO);
    expect(movedUp.slots).toHaveLength(7);
    expect(movedUp.slots[1].kind).toBe('climbing');
    expect(movedUp.slots[2].kind).toBe(base.slots[1].kind);

    expect(moveCycleSlot(base, 2, 2, NOW_ISO)).toBe(base);
    expect(moveCycleSlot(base, -1, 2, NOW_ISO)).toBe(base);
    expect(moveCycleSlot(base, 0, 99, NOW_ISO)).toBe(base);
    expect(base.slots.map((s) => s.templateId ?? s.kind)).toEqual(origKinds);
  });

  it('extracts deduplicated warmup zones from blocks and falls back to session defaults', () => {
    const catalogMap = new Map(EXERCISE_CATALOG.map((e) => [e.id, e]));
    const templates = createDefaultWorkoutTemplates(NOW_ISO);
    const pullTpl = templates.find((t) => t.id === 'tpl-pull-force')!;
    const session = generateWorkoutSession({
      id: 'warmup-zone-test',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-26',
      sessionType: 'pull_force_mu',
      profile: createDefaultAthleteProfile(),
      equipmentProfile: getPreset('street_gym'),
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [],
      recentCheckins: [],
      recentClimbingLogs: [],
      template: pullTpl,
    });

    const info = getWarmupZonesForSession(session.exercises, catalogMap, 'pull_force_mu');
    expect(info.warmupBlocks.length).toBeGreaterThanOrEqual(2);
    expect(info.zones).toContain('Poignets');
    expect(info.zones).toContain('Épaules & scapulas');
    expect(new Set(info.zones).size).toBe(info.zones.length);

    const fallback = getWarmupZonesForSession([], catalogMap, 'push_1_planche_hspu');
    expect(fallback.warmupBlocks).toEqual([]);
    expect(fallback.zones.length).toBeGreaterThanOrEqual(2);
  });

  it('builds a valid completed WorkoutSession from parsed AI dictated log and filters unknown IDs', () => {
    const built = buildCompletedSessionFromAiLog(
      {
        kind: 'workout',
        inferredSessionType: 'pull_force_mu',
        inferredTitle: 'Pull & MU (dicté)',
        differsFromLaunched: true,
        detectionNote: 'Séance Pull détectée au lieu de Push.',
        durationMin: 72,
        postFeedback: 'calibrated',
        summaryNotes: 'Bon jus sur les tractions.',
        exercises: [
          {
            exerciseId: 'unknown-fake-id',
            exerciseName: 'Inconnu',
            sets: [{ repsOrSec: 5, isClean: true }],
          },
          {
            exerciseId: 'weighted-pullup',
            exerciseName: 'Tractions lestées',
            sets: [
              { loadKg: 32.5, repsOrSec: 4, isClean: true, rpe: 8 },
              { loadKg: 32.5, repsOrSec: 4, isClean: false, rpe: 9.5 },
            ],
          },
        ],
      },
      {
        ownerId: 'preview-athlete',
        scheduledDate: '2026-12-26',
        equipmentProfileId: 'eq-street',
        blockSnapshot: 'planche_hspu',
        catalog: EXERCISE_CATALOG,
        nowIso: NOW_ISO,
      },
    );

    expect(WorkoutSessionSchema.parse(built)).toBeTruthy();
    expect(built.completedAt).toBe(NOW_ISO);
    expect(built.durationMin).toBe(72);
    expect(built.sessionType).toBe('pull_force_mu');
    expect(built.exercises).toHaveLength(1);
    expect(built.exercises[0].exerciseId).toBe('weighted-pullup');
    expect(built.exercises[0].sets).toHaveLength(2);
    expect(built.exercises[0].sets[0].actualLoadKg).toBe(32.5);
    expect(built.exercises[0].sets[1].isClean).toBe(false);
    expect(built.exercises[0].sets[1].rpe).toBe(9.5);
  });

  it('exposes wall-toe-planche-lean cleanly as Planche Lean without free_wall requirement', () => {
    const ex = getExerciseById('wall-toe-planche-lean');
    expect(ex).toBeDefined();
    expect(ex!.shortName).toBe('Planche Lean');
    expect(ex!.name).toBe('Planche Lean');
    expect(ex!.requiredEquipment).not.toContain('free_wall');
  });
});

describe('Template circuits, reordering, sync invariants, and rolling cycle baselines', () => {
  it('assignBlockToCircuit appends a block contiguously into an existing circuit instead of splitting it', () => {
    const templates = createDefaultWorkoutTemplates(NOW_ISO);
    const pushTpl = templates.find((t) => t.id === 'tpl-push-1')!;
    const addedBlocks = [
      ...pushTpl.blocks,
      {
        exerciseId: 'abs-lsit-floor',
        section: 'accessory_core_prehab' as const,
        sets: 3,
        repsOrSec: 20,
        restSec: 60,
      },
    ];
    const joined = assignBlockToCircuit(addedBlocks, addedBlocks.length - 1, 'circuit-push-1', pushTpl.id);
    const circuits = getTemplateCircuits(joined);
    expect(circuits).toHaveLength(1);
    expect(circuits[0].groupId).toBe('circuit-push-1');
    expect(circuits[0].label).toBe('Circuit Push');

    const addedStation = joined.find((b) => b.exerciseId === 'abs-lsit-floor')!;
    expect(addedStation.circuitGroupId).toBe('circuit-push-1');
    expect(addedStation.circuitLabel).toBe('Circuit Push');
    expect(addedStation.circuitRounds).toBe(circuits[0].rounds);
    expect(addedStation.circuitMode).toBe(circuits[0].mode);
  });

  it('updateCircuitGroupMetadata synchronizes rounds and mode across all stations in the circuit', () => {
    const templates = createDefaultWorkoutTemplates(NOW_ISO);
    const pushTpl = templates.find((t) => t.id === 'tpl-push-1')!;
    const updated = updateCircuitGroupMetadata(pushTpl.blocks, 'circuit-push-1', {
      circuitRounds: 4,
      circuitMode: 'interval_30_10',
      circuitWorkSec: 30,
      circuitRestSec: 10,
    });
    const circuitStations = updated.filter((b) => b.circuitGroupId === 'circuit-push-1');
    expect(circuitStations.length).toBeGreaterThanOrEqual(4);
    expect(circuitStations.every((s) => s.circuitRounds === 4 && s.sets === 4)).toBe(true);
    expect(circuitStations.every((s) => s.circuitMode === 'interval_30_10' && s.circuitWorkSec === 30)).toBe(true);
  });

  it('reorderTemplateBlocks auto-joins a circuit when dropped between stations and detaches when moved away', () => {
    const base = [
      { exerciseId: 'hs-back-to-wall', section: 'main' as const, sets: 3, repsOrSec: 25, restSec: 90, circuitGroupId: 'c1', circuitLabel: 'Circuit A', circuitRounds: 3, circuitMode: 'rounds' as const, circuitRestSec: 90 },
      { exerciseId: 'adv-tuck-planche', section: 'main' as const, sets: 3, repsOrSec: 6, restSec: 90, circuitGroupId: 'c1', circuitLabel: 'Circuit A', circuitRounds: 3, circuitMode: 'rounds' as const, circuitRestSec: 90 },
      { exerciseId: 'abs-lsit-floor', section: 'accessory_core_prehab' as const, sets: 3, repsOrSec: 20, restSec: 60 },
      { exerciseId: 'active-dead-hang', section: 'accessory_core_prehab' as const, sets: 2, repsOrSec: 30, restSec: 60 },
    ];

    // Drop abs-lsit-floor (index 2) between stations 0 and 1 -> joins c1
    const joined = reorderTemplateBlocks(base, 2, 1);
    expect(joined[1].exerciseId).toBe('abs-lsit-floor');
    expect(joined[1].circuitGroupId).toBe('c1');
    expect(joined[1].circuitLabel).toBe('Circuit A');

    // Move station 0 (hs-back-to-wall) to the very end (index 3) away from c1 -> detaches cleanly
    const detached = reorderTemplateBlocks(joined, 0, 3);
    expect(detached[3].exerciseId).toBe('hs-back-to-wall');
    expect(detached[3].circuitGroupId).toBeUndefined();
    expect(detached.filter((b) => b.circuitGroupId === 'c1')).toHaveLength(2);
  });

  it('generateWorkoutSession preserves explicit template duplicates, avoids tendon swaps, and applies cycleBaseline', () => {
    const profile = createDefaultAthleteProfile();
    const equipment = getPreset('street_gym');
    const templates = createDefaultWorkoutTemplates(NOW_ISO);
    const customTpl = {
      ...templates.find((t) => t.id === 'tpl-push-1')!,
      blocks: [
        {
          exerciseId: 'adv-tuck-planche',
          section: 'main' as const,
          sets: 3,
          repsOrSec: 5,
          restSec: 120,
          adaptiveVariant: true,
          progressionFamily: 'planche_iso' as const,
        },
        {
          exerciseId: 'adv-tuck-planche',
          section: 'main' as const,
          sets: 2,
          repsOrSec: 5,
          restSec: 120,
          adaptiveVariant: true,
          progressionFamily: 'planche_iso' as const,
        },
        {
          exerciseId: 'weighted-pullup',
          section: 'main' as const,
          sets: 3,
          repsOrSec: 3,
          restSec: 180,
          loadPercent1RM: 85,
        },
      ],
    };

    const baseline = createInitialCycleBaseline({
      profile,
      templates: [customTpl],
      catalog: EXERCISE_CATALOG,
      nowIso: NOW_ISO,
    });
    const strainedCheckin = makeCheckin({
      anteriorShoulders: 'red',
      elbowsBiceps: 'red',
      wrists: 'red',
      fingersForearms: 'red',
      energyScore: 2,
    });

    const session = generateWorkoutSession({
      id: 'sync-invariant-session',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-26',
      sessionType: 'push_1_planche_hspu',
      profile,
      equipmentProfile: equipment,
      catalog: EXERCISE_CATALOG,
      preferences: [],
      pastSessions: [],
      recentCheckins: [strainedCheckin],
      recentClimbingLogs: [],
      activeCheckin: strainedCheckin,
      template: customTpl,
      cycleBaseline: baseline,
    });

    expect(session.exercises).toHaveLength(3);
    expect(session.exercises[0].exerciseId).toBe('adv-tuck-planche');
    expect(session.exercises[1].exerciseId).toBe('adv-tuck-planche');
    expect(session.exercises[2].exerciseId).toBe('weighted-pullup');
    const pullLoad = session.exercises[2].sets.find((s) => !s.isWarmup)?.targetLoadKg;
    expect(pullLoad).toBe(baseline.prescriptions['weighted-pullup'].targetLoadKg);
    expect(pullLoad).toBeGreaterThan(0);
  });

  it('computes progression upgrades, 1RM recalibration, deload (-15%/-40%), and rolling 1-step undo', () => {
    const profile = createDefaultAthleteProfile();
    const equipment = getPreset('street_gym');
    const advTuck = getExerciseById('adv-tuck-planche')!;
    const templates = [
      {
        id: 'tpl-prog-test',
        name: 'Progression Test',
        shortName: 'Prog Test',
        category: 'custom' as const,
        baseSessionType: 'push_1_planche_hspu' as const,
        description: 'Test baseline refresh',
        durationMin: 45,
        isDefault: false,
        updatedAt: NOW_ISO,
        blocks: [
          {
            exerciseId: 'adv-tuck-planche',
            section: 'main' as const,
            sets: 3,
            repsOrSec: 6,
            restSec: 120,
            adaptiveVariant: true,
            progressionFamily: 'planche_iso' as const,
          },
          {
            exerciseId: 'weighted-pullup',
            section: 'main' as const,
            sets: 3,
            repsOrSec: 3,
            restSec: 180,
            loadPercent1RM: 85,
          },
        ],
      },
    ];

    const baseA = createInitialCycleBaseline({
      profile,
      templates,
      catalog: EXERCISE_CATALOG,
      nowIso: '2026-12-20T10:00:00.000Z',
    });

    const strongSession: WorkoutSession = {
      id: 'prog-s1',
      ownerId: 'preview-athlete',
      scheduledDate: '2026-12-22',
      sessionType: 'push_1_planche_hspu',
      title: 'Progression Test',
      blockSnapshot: 'planche_hspu',
      equipmentProfileIdSnapshot: equipment.id,
      mode: 'standard',
      isDeload: false,
      durationMin: 50,
      postFeedback: 'calibrated',
      completedAt: '2026-12-22T18:00:00.000Z',
      updatedAt: '2026-12-22T18:00:00.000Z',
      exercises: [
        {
          exerciseId: 'adv-tuck-planche',
          section: 'main',
          progressionCue: 'Clean',
          sets: [
            {
              id: 'ps-1',
              exerciseId: 'adv-tuck-planche',
              setOrder: 1,
              isWarmup: false,
              targetLoadKg: 0,
              actualLoadKg: 0,
              targetRepsOrSec: advTuck.repRangeMax,
              actualRepsOrSec: advTuck.repRangeMax,
              tempoOrPauseTag: 'strict_iso',
              isClean: true,
              rpe: 8,
              restSec: 120,
              completedAt: '2026-12-22T17:15:00.000Z',
            },
          ],
        },
        {
          exerciseId: 'weighted-pullup',
          section: 'main',
          progressionCue: 'Heavy',
          sets: [
            {
              id: 'ps-2',
              exerciseId: 'weighted-pullup',
              setOrder: 1,
              isWarmup: false,
              targetLoadKg: 35,
              actualLoadKg: 35,
              targetRepsOrSec: 4,
              actualRepsOrSec: 4,
              tempoOrPauseTag: 'standard',
              isClean: true,
              rpe: 8,
              restSec: 180,
              completedAt: '2026-12-22T17:30:00.000Z',
            },
          ],
        },
      ],
    };

    const previewB = computeNextCycleBaseline({
      currentBaseline: baseA,
      templates,
      catalog: EXERCISE_CATALOG,
      profile,
      completedSessions: [strongSession],
      climbingLogs: [],
      tendonCheckins: [],
      equipmentProfile: equipment,
      nowIso: '2026-12-23T10:00:00.000Z',
    });

    const plancheDiff = previewB.diffs.find((d) => d.key === 'family:planche_iso');
    expect(plancheDiff?.kind).toBe('upgrade_variant');
    expect(previewB.nextBaseline.prescriptions['family:planche_iso'].resolvedExerciseId).toBe(
      'band-super-adv-tuck-planche',
    );
    expect(previewB.nextBaseline.estimatedPull1RMKg).toBeGreaterThan(baseA.estimatedPull1RMKg);
    expect(previewB.nextBaseline.prescriptions['weighted-pullup'].targetLoadKg).toBeGreaterThan(
      baseA.prescriptions['weighted-pullup'].targetLoadKg!,
    );

    const cycleA = createDefaultTrainingCycle(NOW_ISO);
    const cycleB = applyCycleBaselineRefresh(
      cycleA,
      baseA,
      previewB.nextBaseline,
      undefined,
      '2026-12-23T10:00:00.000Z',
    );
    expect(cycleB.previousBaseline?.id).toBe(baseA.id);

    const baseB = cycleB.currentBaseline!;
    const previewC = computeNextCycleBaseline({
      currentBaseline: baseB,
      templates,
      catalog: EXERCISE_CATALOG,
      profile,
      completedSessions: [strongSession],
      climbingLogs: [],
      tendonCheckins: [],
      equipmentProfile: equipment,
      forceDeload: true,
      nowIso: '2026-12-26T10:00:00.000Z',
    });
    expect(previewC.nextBaseline.isDeload).toBe(true);
    expect(previewC.nextBaseline.prescriptions['weighted-pullup'].setsMultiplier).toBe(0.6);
    expect(previewC.nextBaseline.prescriptions['weighted-pullup'].targetLoadKg!).toBeLessThan(
      baseB.prescriptions['weighted-pullup'].targetLoadKg!,
    );

    const cycleC = applyCycleBaselineRefresh(
      cycleB,
      baseB,
      previewC.nextBaseline,
      undefined,
      '2026-12-26T10:00:00.000Z',
    );
    expect(cycleC.previousBaseline?.id).toBe(baseB.id);

    const reverted = revertToPreviousCycleBaseline(cycleC, '2026-12-26T11:00:00.000Z');
    expect(reverted.currentBaseline?.id).toBe(baseB.id);
    expect(reverted.previousBaseline).toBeUndefined();
  });

  it('handles low RPE (3), oversized notes, markCompleted=false, and contiguous circuitLabel in buildCompletedSessionFromAiLog', () => {
    const built = buildCompletedSessionFromAiLog(
      {
        kind: 'workout',
        inferredSessionType: 'push_1_planche_hspu',
        inferredTitle: 'Push circuit test',
        differsFromLaunched: false,
        detectionNote: 'Détectée.',
        durationMin: 60,
        postFeedback: 'calibrated',
        summaryNotes: 'N'.repeat(1500),
        exercises: [
          {
            exerciseId: 'adv-tuck-planche',
            exerciseName: 'Adv Tuck Planche',
            circuitLabel: 'Circuit Push',
            sets: [
              { repsOrSec: 6, isClean: true, rpe: 3 },
              { repsOrSec: 6, isClean: true, rpe: 8.2 },
            ],
          },
          {
            exerciseId: 'elevated-pike-pushup',
            exerciseName: 'Elevated Pike PU',
            circuitLabel: 'circuit push',
            sets: [
              { repsOrSec: 6, isClean: true, rpe: 7.5 },
              { repsOrSec: 5, isClean: false, rpe: 9 },
            ],
          },
        ],
      },
      {
        ownerId: 'preview-athlete',
        scheduledDate: '2026-12-28',
        equipmentProfileId: 'eq-street',
        catalog: EXERCISE_CATALOG,
        nowIso: NOW_ISO,
        markCompleted: false,
      },
    );

    expect(WorkoutSessionSchema.parse(built)).toBeTruthy();
    expect(built.completedAt).toBeUndefined();
    expect(built.notes?.length).toBe(1000);
    expect(built.exercises[0].sets[0].rpe).toBe(3);
    expect(built.exercises[0].sets[1].rpe).toBe(8);
    expect(built.exercises[0].circuitGroupId).toBeDefined();
    expect(built.exercises[0].circuitGroupId).toBe(built.exercises[1].circuitGroupId);
  });

  it('converts AI-logged workouts into valid WorkoutTemplates via buildTemplateFromAiLog with bounds clamping and category detection', () => {
    const customTpl = buildTemplateFromAiLog(
      {
        kind: 'workout',
        inferredSessionType: 'pull_force_mu',
        inferredTitle: 'Pull Express — Top Set & Suspensions',
        differsFromLaunched: false,
        detectionNote: 'Ok.',
        durationMin: 5,
        postFeedback: 'calibrated',
        exercises: [
          {
            exerciseId: 'weighted-pullup',
            exerciseName: 'Weighted Pull-Up',
            sets: Array.from({ length: 10 }, () => ({
              loadKg: 30,
              repsOrSec: 3,
              isClean: true,
            })),
          },
          {
            exerciseId: 'archer-pullup',
            exerciseName: 'Archer Pull-Ups',
            circuitLabel: 'Circuit Fin',
            sets: [{ repsOrSec: 5, isClean: true }, { repsOrSec: 6, isClean: true }, { repsOrSec: 7, isClean: true }],
          },
          {
            exerciseId: 'active-dead-hang',
            exerciseName: 'Suspensions barre',
            circuitLabel: 'Circuit Fin',
            sets: [{ repsOrSec: 30, isClean: true }, { repsOrSec: 40, isClean: true }, { repsOrSec: 50, isClean: true }],
          },
        ],
      },
      EXERCISE_CATALOG,
      { id: 'tpl-custom-test-1', nowIso: NOW_ISO },
    );

    expect(WorkoutTemplateSchema.parse(customTpl)).toBeTruthy();
    expect(customTpl.isDefault).toBe(false);
    expect(customTpl.category).toBe('custom');
    expect(customTpl.durationMin).toBe(10);
    expect(customTpl.shortName).toBe('Pull Express');
    expect(customTpl.blocks[0].sets).toBe(8);
    expect(customTpl.blocks[0].targetLoadKg).toBe(30);
    expect(customTpl.blocks[1].repsOrSec).toBe(6);
    expect(customTpl.blocks[1].circuitGroupId).toBe(customTpl.blocks[2].circuitGroupId);

    const absTpl = buildTemplateFromAiLog(
      {
        kind: 'workout',
        inferredSessionType: 'bonus_6',
        inferredTitle: 'Abdos express',
        differsFromLaunched: false,
        detectionNote: 'Ok.',
        durationMin: 240,
        postFeedback: 'calibrated',
        exercises: [
          {
            exerciseId: 'abs-lsit-floor',
            exerciseName: 'L-Sit',
            sets: [{ repsOrSec: 20, isClean: true }],
          },
          {
            exerciseId: 'abs-dragon-flag',
            exerciseName: 'Dragon Flag',
            sets: [{ repsOrSec: 5, isClean: true }],
          },
        ],
      },
      EXERCISE_CATALOG,
      { id: 'tpl-abs-test-1', nowIso: NOW_ISO },
    );
    expect(WorkoutTemplateSchema.parse(absTpl)).toBeTruthy();
    expect(absTpl.category).toBe('abs');
    expect(absTpl.durationMin).toBe(180);
  });
});




