import { z } from 'zod';

export const TrainingBlockSchema = z.enum([
  'planche_hspu',
  'streetlifting',
  'balanced',
  'peak_test',
]);
export type TrainingBlock = z.infer<typeof TrainingBlockSchema>;

export const GoalModeSchema = z.enum(['realistic', 'stretch']);
export type GoalMode = z.infer<typeof GoalModeSchema>;

export const TrafficLightSchema = z.enum(['green', 'yellow', 'red']);
export type TrafficLight = z.infer<typeof TrafficLightSchema>;

export const TendonZoneSchema = z.enum([
  'anterior_shoulders',
  'elbows_biceps',
  'wrists',
  'fingers_forearms',
]);
export type TendonZone = z.infer<typeof TendonZoneSchema>;

export const ReadinessModeSchema = z.enum(['full_send', 'standard', 'protection']);
export type ReadinessMode = z.infer<typeof ReadinessModeSchema>;

export const SessionFeedbackSchema = z.enum(['too_easy', 'calibrated', 'too_hard']);
export type SessionFeedback = z.infer<typeof SessionFeedbackSchema>;

export const SessionTypeSchema = z.enum([
  'pull_force_mu',
  'push_1_planche_hspu',
  'push_2_planche_dips',
  'bonus_6',
  'climbing',
  'rest',
]);
export type SessionType = z.infer<typeof SessionTypeSchema>;

export const BonusModuleSchema = z.enum([
  'A_hs_mobility_compression',
  'B_dips_volume_clean',
  'C_mu_explosive_prehab',
]);
export type BonusModule = z.infer<typeof BonusModuleSchema>;

export const ClimbingDominantStyleSchema = z.enum([
  'overhang_physical',
  'slab_technical',
  'mixed',
]);
export type ClimbingDominantStyle = z.infer<typeof ClimbingDominantStyleSchema>;

export const EquipmentItemSchema = z.enum([
  'pullup_bar',
  'dip_bars',
  'low_parallettes',
  'dip_belt_plates',
  'free_wall',
  'resistance_bands',
  'gym_rings',
  'floor_only',
  'elevated_surface',
  'yoga_block_pads',
]);
export type EquipmentItem = z.infer<typeof EquipmentItemSchema>;

export const EquipmentPresetTypeSchema = z.enum([
  'street_gym',
  'park',
  'home',
  'vacation_none',
  'vacation_bar_only',
  'custom',
]);
export type EquipmentPresetType = z.infer<typeof EquipmentPresetTypeSchema>;

export const ExerciseCategorySchema = z.enum([
  'warmup_mobility',
  'handstand_skill',
  'planche_iso',
  'planche_dynamic',
  'hspu',
  'muscle_up',
  'weighted_pullup',
  'weighted_dip',
  'front_lever_bonus',
  'compression_core',
  'prehab',
]);
export type ExerciseCategory = z.infer<typeof ExerciseCategorySchema>;

export const ExerciseMetricTypeSchema = z.enum(['weighted_reps', 'bw_reps', 'isometric_sec']);
export type ExerciseMetricType = z.infer<typeof ExerciseMetricTypeSchema>;

export const ExerciseDifficultyTierSchema = z.enum(['foundation', 'intermediate', 'advanced', 'elite']);
export type ExerciseDifficultyTier = z.infer<typeof ExerciseDifficultyTierSchema>;

export const TempoOrPauseTagSchema = z.enum([
  'standard',
  'pause_bottom_1s',
  'pause_top_1s',
  'eccentric_3s',
  'controlled_explosive',
  'strict_iso',
]);
export type TempoOrPauseTag = z.infer<typeof TempoOrPauseTagSchema>;

export const ExercisePreferenceStatusSchema = z.enum(['pinned', 'neutral', 'excluded']);
export type ExercisePreferenceStatus = z.infer<typeof ExercisePreferenceStatusSchema>;

export const GoalCategorySchema = z.enum([
  'hspu',
  'planche',
  'muscle_up',
  'weighted_pullup',
  'weighted_dip',
]);
export type GoalCategory = z.infer<typeof GoalCategorySchema>;

export const AthleteProfileSchema = z.object({
  id: z.string().min(1).max(120),
  ownerId: z.string().min(1).max(128),
  displayName: z.string().min(1).max(80),
  sex: z.enum(['male', 'female', 'other']),
  age: z.number().int().min(14).max(99),
  heightCm: z.number().min(120).max(230),
  currentWeightKg: z.number().min(35).max(180),
  activeBlock: TrainingBlockSchema,
  activeEquipmentProfileId: z.string().min(1).max(120),
  goalMode: GoalModeSchema,
  bonusSessionEnabled: z.boolean(),
  bonusModule: BonusModuleSchema,
  weeksSinceDeload: z.number().int().min(0).max(20),
  deloadIntervalWeeks: z.number().int().min(4).max(8),
  deloadActive: z.boolean(),
  deloadSnoozedWeeks: z.number().int().min(0).max(4),
  climbingFingerSensitivityNote: z.string().max(400),
  updatedAt: z.string().min(1).max(40),
});
export type AthleteProfile = z.infer<typeof AthleteProfileSchema>;

export const BodyweightLogSchema = z.object({
  id: z.string().min(1).max(120),
  ownerId: z.string().min(1).max(128),
  loggedAt: z.string().min(1).max(40),
  weightKg: z.number().min(35).max(180),
  notes: z.string().max(300).optional(),
});
export type BodyweightLog = z.infer<typeof BodyweightLogSchema>;

export const GoalSchema = z.object({
  id: z.string().min(1).max(120),
  ownerId: z.string().min(1).max(128),
  category: GoalCategorySchema,
  title: z.string().min(1).max(100),
  priority: z.enum(['high', 'medium']),
  unit: z.enum(['kg', 'sec', 'reps', 'level']),
  baselineValue: z.number(),
  baselineLabel: z.string().max(160),
  currentValue: z.number(),
  currentLabel: z.string().max(160),
  target6mRealistic: z.number(),
  target6mRealisticLabel: z.string().max(160),
  target1yRealistic: z.number(),
  target1yRealisticLabel: z.string().max(160),
  target6mStretch: z.number(),
  target6mStretchLabel: z.string().max(160),
  target1yStretch: z.number(),
  target1yStretchLabel: z.string().max(160),
  updatedAt: z.string().min(1).max(40),
});
export type Goal = z.infer<typeof GoalSchema>;

export const EquipmentProfileSchema = z.object({
  id: z.string().min(1).max(120),
  ownerId: z.string().min(1).max(128),
  name: z.string().min(1).max(80),
  presetType: EquipmentPresetTypeSchema,
  availableEquipment: z.array(EquipmentItemSchema).min(1).max(20),
  minPlateIncrementKg: z.number().min(0.5).max(5),
  updatedAt: z.string().min(1).max(40),
});
export type EquipmentProfile = z.infer<typeof EquipmentProfileSchema>;

export const ExerciseSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().min(1).max(120),
  shortName: z.string().min(1).max(40),
  standardName: z.string().min(1).max(120).optional(),
  videoSearchQuery: z.string().min(1).max(160).optional(),
  category: ExerciseCategorySchema,
  metricType: ExerciseMetricTypeSchema,
  tier: ExerciseDifficultyTierSchema,
  progressionOrder: z.number().int().min(1).max(30),
  movementPattern: z.enum([
    'warmup',
    'balance_hs',
    'horizontal_push_iso',
    'horizontal_push_dyn',
    'vertical_push',
    'explosive_pull',
    'vertical_pull',
    'weighted_dip_push',
    'front_lever_pull',
    'core_compression',
    'prehab_joint',
  ]),
  requiredEquipment: z.array(EquipmentItemSchema).max(10),
  fallbackExerciseIds: z.array(z.string().max(120)).max(8),
  noEquipmentAlternativeId: z.string().max(120).optional(),
  barOnlyAlternativeId: z.string().max(120).optional(),
  primaryMuscles: z.array(z.string().max(60)).min(1).max(8),
  stressedTendons: z.array(TendonZoneSchema).max(4),
  tendonRiskLevel: z.enum(['low', 'moderate', 'high']),
  defaultSets: z.number().int().min(1).max(8),
  repRangeMin: z.number().int().min(1).max(60),
  repRangeMax: z.number().int().min(1).max(120),
  defaultRestSec: z.number().int().min(15).max(360),
  cleanRepChecklist: z.array(z.string().max(220)).min(2).max(6),
  coachingTips: z.array(z.string().max(220)).min(1).max(5),
  setupCueNoFloorTape: z.string().max(220).optional(),
  allowedInMainSessions: z.boolean(),
  climbingImpact: z.enum(['none', 'low', 'moderate', 'high']),
  ownerId: z.string().max(128).optional(),
});
export type Exercise = z.infer<typeof ExerciseSchema>;

export const ExercisePreferenceSchema = z.object({
  id: z.string().min(1).max(120),
  ownerId: z.string().min(1).max(128),
  exerciseId: z.string().min(1).max(120),
  status: ExercisePreferenceStatusSchema,
  permanentSwapExerciseId: z.string().max(120).optional(),
  updatedAt: z.string().min(1).max(40),
});
export type ExercisePreference = z.infer<typeof ExercisePreferenceSchema>;

export const ScheduleDaySlotSchema = z.object({
  dayIndex: z.number().int().min(0).max(6),
  dayLabel: z.enum(['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']),
  sessionType: SessionTypeSchema,
  lockedByUser: z.boolean(),
  unavailable: z.boolean(),
  bonusModule: BonusModuleSchema.optional(),
  rationale: z.string().max(200),
});
export type ScheduleDaySlot = z.infer<typeof ScheduleDaySlotSchema>;

export const WeeklyScheduleSchema = z.object({
  id: z.string().min(1).max(120),
  ownerId: z.string().min(1).max(128),
  weekStartDate: z.string().min(10).max(20),
  days: z.array(ScheduleDaySlotSchema).length(7),
  warnings: z.array(z.string().max(220)).max(10),
  updatedAt: z.string().min(1).max(40),
});
export type WeeklySchedule = z.infer<typeof WeeklyScheduleSchema>;

export const ClimbingLogSchema = z.object({
  id: z.string().min(1).max(120),
  ownerId: z.string().min(1).max(128),
  loggedAt: z.string().min(1).max(40),
  durationMin: z.number().int().min(15).max(360),
  intensityRpe: z.number().int().min(1).max(10),
  dominantStyle: ClimbingDominantStyleSchema,
  fingersState: TrafficLightSchema,
  elbowsState: TrafficLightSchema,
  notes: z.string().max(400).optional(),
});
export type ClimbingLog = z.infer<typeof ClimbingLogSchema>;

export const TendonCheckinSchema = z.object({
  id: z.string().min(1).max(120),
  ownerId: z.string().min(1).max(128),
  sessionId: z.string().max(120).optional(),
  loggedAt: z.string().min(1).max(40),
  energyScore: z.number().int().min(1).max(5),
  anteriorShoulders: TrafficLightSchema,
  elbowsBiceps: TrafficLightSchema,
  wrists: TrafficLightSchema,
  fingersForearms: TrafficLightSchema,
  computedMode: ReadinessModeSchema,
  adjustmentSummary: z.string().max(400),
});
export type TendonCheckin = z.infer<typeof TendonCheckinSchema>;

export const WorkoutSetSchema = z.object({
  id: z.string().min(1).max(120),
  exerciseId: z.string().min(1).max(120),
  originalExerciseId: z.string().max(120).optional(),
  setOrder: z.number().int().min(1).max(20),
  isWarmup: z.boolean(),
  targetLoadKg: z.number().min(0).max(200),
  actualLoadKg: z.number().min(0).max(200).optional(),
  targetRepsOrSec: z.number().int().min(1).max(300),
  actualRepsOrSec: z.number().int().min(0).max(300).optional(),
  tempoOrPauseTag: TempoOrPauseTagSchema,
  assistanceCue: z.string().max(120).optional(),
  isClean: z.boolean(),
  rpe: z.number().min(1).max(10).optional(),
  restSec: z.number().int().min(0).max(360),
  completedAt: z.string().max(40).optional(),
});
export type WorkoutSet = z.infer<typeof WorkoutSetSchema>;

export const PlannedExerciseBlockSchema = z.object({
  exerciseId: z.string().min(1).max(120),
  originalExerciseId: z.string().max(120).optional(),
  section: z.enum(['warmup', 'handstand_fresh', 'main', 'bonus_fl', 'accessory_core_prehab']),
  substitutedReason: z.string().max(160).optional(),
  lastSessionSummary: z.string().max(160).optional(),
  progressionCue: z.string().max(220),
  circuitGroupId: z.string().max(80).optional(),
  circuitLabel: z.string().max(80).optional(),
  circuitRounds: z.number().int().min(1).max(6).optional(),
  circuitMode: z.enum(['rounds', 'interval_30_10']).optional(),
  circuitWorkSec: z.number().int().min(10).max(180).optional(),
  circuitRestSec: z.number().int().min(5).max(300).optional(),
  sets: z.array(WorkoutSetSchema).min(1).max(12),
});
export type PlannedExerciseBlock = z.infer<typeof PlannedExerciseBlockSchema>;

export const AbsFinisherModeSchema = z.enum(['none', 'feeling', 'circuit_30_10']);
export type AbsFinisherMode = z.infer<typeof AbsFinisherModeSchema>;

export const WorkoutTemplateCategorySchema = z.enum([
  'main',
  'abs',
  'skill',
  'bonus',
  'explore',
  'custom',
]);
export type WorkoutTemplateCategory = z.infer<typeof WorkoutTemplateCategorySchema>;

export const ProgressionFamilySchema = z.enum([
  'planche_iso',
  'planche_dynamic',
  'front_lever',
  'hspu',
  'handstand',
  'muscle_up',
  'weighted_pullup',
  'weighted_dip',
]);
export type ProgressionFamily = z.infer<typeof ProgressionFamilySchema>;

export const WorkoutTemplateBlockSchema = z.object({
  exerciseId: z.string().min(1).max(120),
  section: z.enum(['warmup', 'handstand_fresh', 'main', 'bonus_fl', 'accessory_core_prehab']),
  sets: z.number().int().min(1).max(8),
  repsOrSec: z.number().int().min(1).max(300),
  restSec: z.number().int().min(0).max(360),
  targetLoadKg: z.number().min(0).max(200).optional(),
  adaptiveVariant: z.boolean().optional(),
  progressionFamily: ProgressionFamilySchema.optional(),
  loadPercent1RM: z.number().int().min(40).max(100).optional(),
  circuitGroupId: z.string().max(80).optional(),
  circuitLabel: z.string().max(80).optional(),
  circuitRounds: z.number().int().min(1).max(6).optional(),
  circuitMode: z.enum(['rounds', 'interval_30_10']).optional(),
  circuitWorkSec: z.number().int().min(10).max(180).optional(),
  circuitRestSec: z.number().int().min(5).max(300).optional(),
  cue: z.string().max(180).optional(),
});
export type WorkoutTemplateBlock = z.infer<typeof WorkoutTemplateBlockSchema>;

export const WorkoutTemplateSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().min(1).max(100),
  shortName: z.string().min(1).max(40),
  category: WorkoutTemplateCategorySchema,
  baseSessionType: z.enum([
    'pull_force_mu',
    'push_1_planche_hspu',
    'push_2_planche_dips',
    'bonus_6',
  ]),
  description: z.string().max(240),
  durationMin: z.number().int().min(10).max(180),
  isDefault: z.boolean(),
  blocks: z.array(WorkoutTemplateBlockSchema).min(1).max(16),
  updatedAt: z.string().min(1).max(40),
});
export type WorkoutTemplate = z.infer<typeof WorkoutTemplateSchema>;

export const CycleSlotKindSchema = z.enum(['template', 'climbing', 'rest']);
export type CycleSlotKind = z.infer<typeof CycleSlotKindSchema>;

export const CycleSlotSchema = z.object({
  id: z.string().min(1).max(80),
  kind: CycleSlotKindSchema,
  templateId: z.string().min(1).max(120).optional(),
  unavailable: z.boolean().optional(),
  notes: z.string().max(160).optional(),
});
export type CycleSlot = z.infer<typeof CycleSlotSchema>;

export const CycleAdaptationModeSchema = z.enum(['auto', 'manual']);
export type CycleAdaptationMode = z.infer<typeof CycleAdaptationModeSchema>;

export const CycleExercisePrescriptionSchema = z.object({
  resolvedExerciseId: z.string().min(1).max(120),
  targetRepsOrSec: z.number().int().min(1).max(300),
  targetLoadKg: z.number().min(0).max(200).optional(),
  loadPercent1RM: z.number().int().min(40).max(100).optional(),
  setsMultiplier: z.number().min(0.4).max(1.25).optional(),
  tempoOrPauseTag: TempoOrPauseTagSchema.optional(),
  changeSummary: z.string().max(180).optional(),
});
export type CycleExercisePrescription = z.infer<typeof CycleExercisePrescriptionSchema>;

export const CycleBaselineSnapshotSchema = z.object({
  id: z.string().min(1).max(80),
  label: z.string().min(1).max(80),
  createdAt: z.string().min(1).max(40),
  isDeload: z.boolean(),
  estimatedPull1RMKg: z.number().min(0).max(200),
  estimatedDip1RMKg: z.number().min(0).max(200),
  prescriptions: z.record(z.string(), CycleExercisePrescriptionSchema),
});
export type CycleBaselineSnapshot = z.infer<typeof CycleBaselineSnapshotSchema>;

export const TrainingCycleSchema = z.object({
  name: z.string().min(1).max(80),
  lengthDays: z.number().int().min(3).max(28),
  startDate: z.string().min(10).max(20),
  adaptationMode: CycleAdaptationModeSchema,
  slots: z.array(CycleSlotSchema).min(3).max(28),
  currentBaseline: CycleBaselineSnapshotSchema.optional(),
  previousBaseline: CycleBaselineSnapshotSchema.optional(),
  cycleGeneration: z.number().int().min(1).max(999).optional(),
  updatedAt: z.string().min(1).max(40),
});
export type TrainingCycle = z.infer<typeof TrainingCycleSchema>;

export const TrainingManagerConfigSchema = z.object({
  ownerId: z.string().min(1).max(128),
  activeExerciseIds: z.array(z.string().min(1).max(120)).min(1).max(120),
  templates: z.array(WorkoutTemplateSchema).min(1).max(30),
  cycle: TrainingCycleSchema.optional(),
  updatedAt: z.string().min(1).max(40),
});
export type TrainingManagerConfig = z.infer<typeof TrainingManagerConfigSchema>;

export const WorkoutSessionSchema = z.object({
  id: z.string().min(1).max(120),
  ownerId: z.string().min(1).max(128),
  scheduledDate: z.string().min(10).max(20),
  sessionType: z.enum(['pull_force_mu', 'push_1_planche_hspu', 'push_2_planche_dips', 'bonus_6']),
  title: z.string().min(1).max(120),
  blockSnapshot: TrainingBlockSchema,
  equipmentProfileIdSnapshot: z.string().min(1).max(120),
  mode: ReadinessModeSchema,
  bonusModule: BonusModuleSchema.optional(),
  isDeload: z.boolean(),
  durationMin: z.number().int().min(5).max(360).optional(),
  exercises: z.array(PlannedExerciseBlockSchema).min(1).max(16),
  postFeedback: SessionFeedbackSchema.optional(),
  notes: z.string().max(1000).optional(),
  startedAt: z.string().max(40).optional(),
  completedAt: z.string().max(40).optional(),
  updatedAt: z.string().min(1).max(40),
});
export type WorkoutSession = z.infer<typeof WorkoutSessionSchema>;

export const PersonalRecordSchema = z.object({
  id: z.string().min(1).max(120),
  ownerId: z.string().min(1).max(128),
  exerciseId: z.string().min(1).max(120),
  exerciseName: z.string().min(1).max(120),
  metricType: z.enum(['1rm_kg', 'hold_sec', 'reps']),
  value: z.number().min(0).max(600),
  unit: z.enum(['kg', 'sec', 'reps']),
  bodyweightAtPr: z.number().min(35).max(180),
  isStrict: z.boolean(),
  aiVideoVerified: z.boolean(),
  aiAnalysisId: z.string().max(120).optional(),
  achievedAt: z.string().min(1).max(40),
  notes: z.string().max(240).optional(),
});
export type PersonalRecord = z.infer<typeof PersonalRecordSchema>;

export const AiProposedActionTypeSchema = z.enum([
  'set_block',
  'set_equipment_profile',
  'set_bonus_enabled',
  'set_bonus_module',
  'trigger_deload',
  'exclude_exercise',
  'pin_exercise',
  'swap_exercise_permanent',
  'update_goal_current',
  'update_goal_targets',
  'add_strict_pr',
  'reschedule_mode_protection',
  'set_cycle_adaptation_mode',
  'update_cycle',
  'update_template_block',
  'set_exercise_active',
]);
export type AiProposedActionType = z.infer<typeof AiProposedActionTypeSchema>;

export const AiProposedActionSchema = z.object({
  id: z.string().min(1).max(80),
  type: AiProposedActionTypeSchema,
  label: z.string().min(1).max(140),
  diffSummary: z.string().min(1).max(300),
  payload: z.object({
    block: TrainingBlockSchema.optional(),
    equipmentProfileId: z.string().max(120).optional(),
    bonusEnabled: z.boolean().optional(),
    bonusModule: BonusModuleSchema.optional(),
    exerciseId: z.string().max(120).optional(),
    replacementExerciseId: z.string().max(120).optional(),
    goalCategory: GoalCategorySchema.optional(),
    value: z.number().optional(),
    valueLabel: z.string().max(160).optional(),
    target6mRealistic: z.number().optional(),
    target1yRealistic: z.number().optional(),
    prMetricType: z.enum(['1rm_kg', 'hold_sec', 'reps']).optional(),
    adaptationMode: CycleAdaptationModeSchema.optional(),
    cycleName: z.string().max(80).optional(),
    cycleLengthDays: z.number().int().min(3).max(28).optional(),
    cycleSlots: z
      .array(
        z.object({
          kind: CycleSlotKindSchema,
          templateId: z.string().max(120).optional(),
        }),
      )
      .min(3)
      .max(28)
      .optional(),
    templateId: z.string().max(120).optional(),
    sets: z.number().int().min(1).max(8).optional(),
    repsOrSec: z.number().int().min(1).max(300).optional(),
    restSec: z.number().int().min(0).max(360).optional(),
    targetLoadKg: z.number().min(0).max(200).optional(),
    active: z.boolean().optional(),
  }),
});
export type AiProposedAction = z.infer<typeof AiProposedActionSchema>;

export const AiVideoAnalysisResultSchema = z.object({
  exerciseId: z.string().min(1).max(120),
  verdict: z.enum(['clean', 'no_rep', 'borderline']),
  confidence: z.number().min(0).max(1),
  checklistFindings: z.array(
    z.object({
      criterion: z.string().max(180),
      passed: z.boolean(),
      observation: z.string().max(260),
    }),
  ).min(1).max(8),
  technicalPoints: z.array(z.string().max(260)).min(2).max(4),
  correctiveDrills: z.array(z.string().max(220)).min(1).max(4),
  summary: z.string().max(500),
  proposedActions: z.array(AiProposedActionSchema).max(4),
});
export type AiVideoAnalysisResult = z.infer<typeof AiVideoAnalysisResultSchema>;

export const AiFormComparisonResultSchema = z.object({
  exerciseId: z.string().min(1).max(120),
  overallTrend: z.enum(['improved', 'stable', 'regressed']),
  scoreBefore: z.number().int().min(0).max(100),
  scoreAfter: z.number().int().min(0).max(100),
  improvements: z.array(z.string().max(260)).max(5),
  remainingFixes: z.array(z.string().max(260)).max(5),
  nextCue: z.string().max(240),
  summary: z.string().max(600),
});
export type AiFormComparisonResult = z.infer<typeof AiFormComparisonResultSchema>;

export const AiCoachResponseSchema = z.object({
  reply: z.string().min(1).max(2000),
  reasoningTag: z.enum(['recovery', 'progression', 'equipment', 'skill_technique', 'general']),
  proposedActions: z.array(AiProposedActionSchema).max(5),
});
export type AiCoachResponse = z.infer<typeof AiCoachResponseSchema>;

export const AiCycleReviewSchema = z.object({
  cycleLabel: z.string().max(80),
  highlights: z.array(z.string().max(240)).min(1).max(6),
  plateausOrRisks: z.array(z.string().max(240)).max(6),
  pushPullBalance: z.string().max(360),
  tendonSummary: z.string().max(360),
  recommendedBlock: TrainingBlockSchema,
  summary: z.string().max(1200),
  proposedActions: z.array(AiProposedActionSchema).max(4),
});
export type AiCycleReview = z.infer<typeof AiCycleReviewSchema>;

export const AiHistoryEntrySchema = z.object({
  id: z.string().min(1).max(120),
  ownerId: z.string().min(1).max(128),
  kind: z.enum(['video', 'coach_diff', 'cycle_review']),
  title: z.string().min(1).max(160),
  promptOrMeta: z.string().max(600),
  structuredResultJson: z.string().max(12000),
  proposedActions: z.array(AiProposedActionSchema).max(6),
  appliedAt: z.string().max(40).optional(),
  undoneAt: z.string().max(40).optional(),
  previousStateSnapshotJson: z.string().max(12000).optional(),
  createdAt: z.string().min(1).max(40),
});
export type AiHistoryEntry = z.infer<typeof AiHistoryEntrySchema>;

export const UserAiConfigSchema = z.object({
  ownerId: z.string().min(1).max(128),
  geminiApiKey: z.string().min(10).max(256),
  keyMode: z.enum(['ai_studio', 'vertex_express']),
  updatedAt: z.string().min(1).max(40),
});
export type UserAiConfig = z.infer<typeof UserAiConfigSchema>;

export const FullExportBackupSchema = z.object({
  schemaVersion: z.literal(1),
  exportedAt: z.string(),
  profile: AthleteProfileSchema,
  bodyweightLogs: z.array(BodyweightLogSchema),
  goals: z.array(GoalSchema),
  equipmentProfiles: z.array(EquipmentProfileSchema),
  exercisePreferences: z.array(ExercisePreferenceSchema),
  weeklySchedule: WeeklyScheduleSchema,
  climbingLogs: z.array(ClimbingLogSchema),
  tendonCheckins: z.array(TendonCheckinSchema),
  workoutSessions: z.array(WorkoutSessionSchema),
  personalRecords: z.array(PersonalRecordSchema),
  aiHistory: z.array(AiHistoryEntrySchema),
});
export type FullExportBackup = z.infer<typeof FullExportBackupSchema>;

export const ParsedWorkoutSetSchema = z.object({
  loadKg: z.number().min(0).max(200).optional(),
  repsOrSec: z.number().int().min(1).max(300),
  isClean: z.boolean().default(true),
  rpe: z.number().min(1).max(10).optional(),
  notes: z.string().max(180).optional(),
});
export type ParsedWorkoutSet = z.infer<typeof ParsedWorkoutSetSchema>;

export const ParsedWorkoutExerciseSchema = z.object({
  exerciseId: z.string().min(1).max(120),
  exerciseName: z.string().min(1).max(120),
  circuitLabel: z.string().max(60).optional(),
  sets: z.array(ParsedWorkoutSetSchema).min(1).max(12),
});
export type ParsedWorkoutExercise = z.infer<typeof ParsedWorkoutExerciseSchema>;

export const ParsedClimbingLogSchema = z.object({
  durationMin: z.number().int().min(15).max(300),
  intensityRpe: z.number().min(1).max(10),
  dominantStyle: ClimbingDominantStyleSchema,
  fingersState: TrafficLightSchema,
  elbowsState: TrafficLightSchema,
  notes: z.string().max(400).optional(),
});
export type ParsedClimbingLog = z.infer<typeof ParsedClimbingLogSchema>;

export const ParsedWorkoutLogResultSchema = z.object({
  kind: z.enum(['workout', 'climbing']),
  inferredTemplateId: z.string().max(120).optional(),
  inferredSessionType: SessionTypeSchema.optional(),
  inferredTitle: z.string().min(1).max(120),
  differsFromLaunched: z.boolean().default(false),
  detectionNote: z.string().max(320),
  durationMin: z.number().int().min(5).max(240),
  postFeedback: SessionFeedbackSchema.default('calibrated'),
  summaryNotes: z.string().max(1000).optional(),
  exercises: z.array(ParsedWorkoutExerciseSchema).max(16).default([]),
  climbingLog: ParsedClimbingLogSchema.optional(),
});
export type ParsedWorkoutLogResult = z.infer<typeof ParsedWorkoutLogResultSchema>;

