import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { EXERCISE_CATALOG } from '../data/exercises.js';
import {
  computeCheckinMode,
  computeTendonTrafficLight,
  evaluateDeloadStatus,
  type CheckinModeInput,
  type DeloadEvaluation,
  type TendonTrafficLightResult,
} from '../domain/autoregulation.js';
import {
  generateWeeklySchedule,
  replanWeekAfterDayOverride,
  swapScheduleDays,
  type ScheduleReplanChange,
} from '../domain/scheduler.js';
import { computeLifetimeStats, type LifetimeStatsResult } from '../domain/stats.js';
import {
  DEFAULT_OWNER_ID,
  createDefaultAthleteProfile,
  createDefaultBodyweightLogs,
  createDefaultClimbingLogs,
  createDefaultEquipmentProfiles,
  createDefaultGoals,
  createDefaultPersonalRecords,
  createDefaultTendonCheckins,
  createDefaultWeeklySchedule,
  getMondayIsoDate,
} from '../domain/seed-defaults.js';
import {
  addCycleSlot,
  createDefaultTrainingCycle,
  moveCycleSlot,
  optimizeTrainingCycle,
  removeCycleSlot,
  resizeTrainingCycle,
  resolveTodayFromCycle,
  setTodayCycleDay,
  swapCycleSlots,
  updateCycleSlot,
  type TodayCycleInfo,
} from '../domain/cycle.js';
import {
  applyCycleBaselineRefresh,
  computeNextCycleBaseline,
  createInitialCycleBaseline,
  revertToPreviousCycleBaseline,
  type CycleRefreshPreview,
} from '../domain/cycle-progression.js';
import type {
  AiHistoryEntry,
  AiProposedAction,
  AthleteProfile,
  BodyweightLog,
  BonusModule,
  ClimbingLog,
  CycleAdaptationMode,
  CycleBaselineSnapshot,
  CycleSlot,
  EquipmentItem,
  EquipmentProfile,
  Exercise,
  ExercisePreference,
  ExercisePreferenceStatus,
  Goal,
  PersonalRecord,
  SessionFeedback,
  SessionType,
  TendonCheckin,
  TrainingBlock,
  TrainingCycle,
  TrainingManagerConfig,
  WeeklySchedule,
  WorkoutSession,
  WorkoutTemplate,
} from '../domain/schemas.js';
import {
  createDefaultTrainingManagerConfig,
  createDefaultWorkoutTemplates,
  deriveTemplateShortName,
  healStaleTemplateShortNames,
} from '../domain/templates.js';
import {
  generateWorkoutSession,
  type TrainableSessionType,
} from '../domain/workout-generator.js';
import { buildExportBackup, parseImportBackup } from './export-import.js';
import {
  auth,
  db,
  isEmbeddedIframe,
  signInWithGooglePopup,
  signOutFromAuth,
} from './firebase.js';
import { OperationType, handleFirestoreError } from './firestore-errors.js';

export type ThemeMode = 'dark' | 'light';

export interface AiKeyStatus {
  configured: boolean;
  source: 'user_vault' | 'server_env' | 'none';
  keyMode: 'ai_studio' | 'vertex_express' | null;
  maskedHint: string | null;
  loading: boolean;
}

export interface CustomEquipmentProfileInput {
  id?: string;
  name: string;
  availableEquipment: EquipmentItem[];
  minPlateIncrementKg?: number;
}

export interface RegenerateScheduleOptions {
  climbingDayIndices?: number[];
  unavailableDayIndices?: number[];
  bonusEnabled?: boolean;
  bonusModule?: BonusModule;
}

export interface LogClimbingInput {
  id?: string;
  loggedAt?: string;
  durationMin: number;
  intensityRpe: number;
  dominantStyle: ClimbingLog['dominantStyle'];
  fingersState: ClimbingLog['fingersState'];
  elbowsState: ClimbingLog['elbowsState'];
  notes?: string;
}

export interface AddPersonalRecordInput {
  exerciseId: string;
  exerciseName: string;
  metricType: PersonalRecord['metricType'];
  value: number;
  unit: PersonalRecord['unit'];
  bodyweightAtPr?: number;
  isStrict: boolean;
  aiVideoVerified: boolean;
  aiAnalysisId?: string;
  achievedAt?: string;
  notes?: string;
}

export interface RecordAiEntryInput {
  id?: string;
  kind: AiHistoryEntry['kind'];
  title: string;
  promptOrMeta: string;
  structuredResultJson: string;
  proposedActions: AiProposedAction[];
  createdAt?: string;
}

interface ActionUndoSnapshot {
  profile: AthleteProfile;
  goals: Goal[];
  preferences: ExercisePreference[];
  weeklySchedule: WeeklySchedule;
  addedPersonalRecordIds: string[];
  previousCycle?: TrainingCycle;
  previousActiveExerciseIds?: string[];
  previousModifiedTemplates?: WorkoutTemplate[];
}

export interface TrainingContextValue {
  user: User | null;
  authLoading: boolean;
  authError: string | null;
  isEmbeddedIframe: boolean;
  isAuthenticated: boolean;
  needsSyncBanner: boolean;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;

  theme: ThemeMode;
  toggleTheme: () => void;

  profile: AthleteProfile;
  bodyweightLogs: BodyweightLog[];
  goals: Goal[];
  equipmentProfiles: EquipmentProfile[];
  activeEquipmentProfile: EquipmentProfile;
  catalog: Exercise[];
  preferences: ExercisePreference[];
  weeklySchedule: WeeklySchedule;
  climbingLogs: ClimbingLog[];
  tendonCheckins: TendonCheckin[];
  workoutSessions: WorkoutSession[];
  personalRecords: PersonalRecord[];
  aiHistory: AiHistoryEntry[];

  todaySession: WorkoutSession | null;
  todayPlannedType: SessionType;
  trainingCycle: TrainingCycle;
  todayCycleInfo: TodayCycleInfo;
  activeCheckin: TendonCheckin | undefined;
  deloadStatus: DeloadEvaluation;
  tendonSummary: TendonTrafficLightResult;
  lifetimeStats: LifetimeStatsResult;

  aiKeyStatus: AiKeyStatus;
  refreshAiKeyStatus: () => Promise<void>;
  saveAiApiKey: (apiKey: string) => Promise<{ ok: boolean; error?: string }>;

  trainingConfig: TrainingManagerConfig;
  activeExerciseIds: string[];
  workoutTemplates: WorkoutTemplate[];
  toggleActiveExercise: (exerciseId: string) => Promise<boolean>;
  saveWorkoutTemplate: (template: WorkoutTemplate) => Promise<boolean>;
  deleteWorkoutTemplate: (templateId: string) => Promise<boolean>;
  resetTrainingManagerDefaults: () => Promise<boolean>;

  updateTrainingCycle: (nextCycle: TrainingCycle, notice?: string) => Promise<boolean>;
  setCycleAdaptationMode: (mode: CycleAdaptationMode) => Promise<boolean>;
  assignTemplateToCycleDay: (dayIndex: number, slotPatch: Partial<CycleSlot>) => Promise<boolean>;
  appendTemplateToCycle: (templateId: string) => Promise<boolean>;
  swapCycleDays: (idxA: number, idxB: number) => Promise<boolean>;
  moveCycleDay: (fromIdx: number, toIdx: number) => Promise<boolean>;
  resizeCycle: (newLengthDays: number) => Promise<boolean>;
  removeCycleDay: (dayIndex: number) => Promise<boolean>;
  setCycleTodayIndex: (dayIndex: number) => Promise<boolean>;
  optimizeCycle: () => Promise<boolean>;

  todayCompletedSessionsCount: number;
  activeCycleBaseline: CycleBaselineSnapshot;
  hasPreviousCycleBaseline: boolean;
  previousCycleBaselineLabel?: string;
  previewCycleRefresh: (options?: { forceDeload?: boolean }) => CycleRefreshPreview;
  applyCycleRefresh: (
    preview: CycleRefreshPreview,
    selectedKeys?: string[],
  ) => Promise<boolean>;
  revertCycleToPreviousBaseline: () => Promise<boolean>;

  updateProfile: (patch: Partial<AthleteProfile>) => Promise<boolean>;
  switchBlock: (block: TrainingBlock) => Promise<boolean>;
  switchEquipmentProfile: (profileId: string) => Promise<boolean>;
  saveCustomEquipmentProfile: (input: CustomEquipmentProfileInput) => Promise<boolean>;
  toggleBonusSession: (enabled: boolean, bonusModule?: BonusModule) => Promise<boolean>;
  regenerateSchedule: (options?: RegenerateScheduleOptions) => Promise<boolean>;
  swapDays: (dayIndexA: number, dayIndexB: number) => Promise<boolean>;
  overrideDayAndReplan: (
    dayIndex: number,
    newSessionType: SessionType,
  ) => Promise<ScheduleReplanChange[]>;
  triggerDeload: () => Promise<boolean>;
  snoozeDeload: () => Promise<boolean>;
  skipDeloadReset: () => Promise<boolean>;
  logClimbing: (input: LogClimbingInput) => Promise<boolean>;
  logBodyweight: (weightKg: number, notes?: string) => Promise<boolean>;
  updateGoal: (goalIdOrCategory: string, patch: Partial<Goal>) => Promise<boolean>;
  submitCheckin: (input: CheckinModeInput) => Promise<TendonCheckin | null>;
  setExercisePreference: (
    exerciseId: string,
    status: ExercisePreferenceStatus,
    permanentSwapExerciseId?: string,
  ) => Promise<boolean>;
  swapExerciseForToday: (originalExerciseId: string, replacementExerciseId: string) => void;
  saveWorkoutSession: (session: WorkoutSession) => Promise<boolean>;
  completeWorkoutSession: (
    session: WorkoutSession,
    feedback: SessionFeedback,
    notes?: string,
  ) => Promise<boolean>;
  addPersonalRecord: (input: AddPersonalRecordInput) => Promise<boolean>;
  resetTrainingHistory: () => Promise<boolean>;
  exportBackupJson: () => string;
  importBackupJson: (rawJson: string) => Promise<boolean>;
  getIdToken: () => Promise<string | null>;
  recordAiEntry: (entry: RecordAiEntryInput) => Promise<AiHistoryEntry | null>;
  applyAiActions: (historyEntryId: string, actions: AiProposedAction[]) => Promise<boolean>;
  undoAiActions: (historyEntryId: string) => Promise<boolean>;
  lastNotice: string | null;
  clearNotice: () => void;
}

const TrainingContext = createContext<TrainingContextValue | null>(null);

const TRAINABLE_SESSION_TYPES = new Set<TrainableSessionType>([
  'pull_force_mu',
  'push_1_planche_hspu',
  'push_2_planche_dips',
  'bonus_6',
]);

function isTrainableSessionType(value: string): value is TrainableSessionType {
  return TRAINABLE_SESSION_TYPES.has(value as TrainableSessionType);
}

function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toRecordDateKey(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso.slice(0, 10);
  }
  return getLocalDateKey(parsed);
}

function getTodayIsoDate(): string {
  return getLocalDateKey();
}

function scopedDocId(uid: string, entityId: string): string {
  const prefix = `${uid}__`;
  return entityId.startsWith(prefix) ? entityId : `${prefix}${entityId}`;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (entry !== undefined) {
        out[key] = stripUndefined(entry);
      }
    }
    return out as T;
  }
  return value;
}

function makeEntityId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

function createSeedState(ownerId: string = DEFAULT_OWNER_ID) {
  return {
    profile: createDefaultAthleteProfile(ownerId),
    bodyweightLogs: createDefaultBodyweightLogs(ownerId),
    goals: createDefaultGoals(ownerId),
    equipmentProfiles: createDefaultEquipmentProfiles(ownerId),
    preferences: [] as ExercisePreference[],
    weeklySchedule: createDefaultWeeklySchedule(ownerId),
    climbingLogs: createDefaultClimbingLogs(ownerId),
    tendonCheckins: createDefaultTendonCheckins(ownerId),
    workoutSessions: [] as WorkoutSession[],
    personalRecords: createDefaultPersonalRecords(ownerId),
    aiHistory: [] as AiHistoryEntry[],
  };
}

function sortDescByIso<T>(items: T[], selector: (item: T) => string): T[] {
  return [...items].sort((a, b) => Date.parse(selector(b)) - Date.parse(selector(a)));
}

async function commitInChunks(
  operations: Array<(batch: ReturnType<typeof writeBatch>) => void>,
): Promise<void> {
  const CHUNK_SIZE = 400;
  for (let i = 0; i < operations.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = operations.slice(i, i + CHUNK_SIZE);
    for (const op of slice) {
      op(batch);
    }
    await batch.commit();
  }
}

async function seedFirstSignInData(uid: string): Promise<void> {
  const profileRef = doc(db, 'athlete_profiles', uid);
  let exists = false;
  try {
    const existing = await getDoc(profileRef);
    exists = existing.exists();
  } catch (error: unknown) {
    handleFirestoreError(error, OperationType.GET, `athlete_profiles/${uid}`);
  }

  if (exists) {
    return;
  }

  const seed = createSeedState(uid);
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  ops.push((batch) => {
    batch.set(profileRef, stripUndefined(seed.profile));
  });

  for (const bw of seed.bodyweightLogs) {
    ops.push((batch) => {
      batch.set(doc(db, 'bodyweight_logs', scopedDocId(uid, bw.id)), stripUndefined(bw));
    });
  }

  for (const goal of seed.goals) {
    ops.push((batch) => {
      batch.set(doc(db, 'goals', scopedDocId(uid, goal.id)), stripUndefined(goal));
    });
  }

  for (const equip of seed.equipmentProfiles) {
    ops.push((batch) => {
      batch.set(
        doc(db, 'equipment_profiles', scopedDocId(uid, equip.id)),
        stripUndefined(equip),
      );
    });
  }

  for (const ex of EXERCISE_CATALOG) {
    const entry = {
      id: ex.id,
      ownerId: uid,
      name: ex.name,
      category: ex.category,
    };
    ops.push((batch) => {
      batch.set(doc(db, 'exercise_catalog', scopedDocId(uid, ex.id)), entry);
    });
  }

  ops.push((batch) => {
    batch.set(
      doc(db, 'weekly_schedules', scopedDocId(uid, seed.weeklySchedule.id)),
      stripUndefined(seed.weeklySchedule),
    );
  });

  for (const log of seed.climbingLogs) {
    ops.push((batch) => {
      batch.set(doc(db, 'climbing_logs', scopedDocId(uid, log.id)), stripUndefined(log));
    });
  }

  for (const checkin of seed.tendonCheckins) {
    ops.push((batch) => {
      batch.set(
        doc(db, 'tendon_checkins', scopedDocId(uid, checkin.id)),
        stripUndefined(checkin),
      );
    });
  }

  for (const pr of seed.personalRecords) {
    ops.push((batch) => {
      batch.set(
        doc(db, 'personal_records', scopedDocId(uid, pr.id)),
        stripUndefined(pr),
      );
    });
  }

  try {
    await commitInChunks(ops);
  } catch (error: unknown) {
    handleFirestoreError(error, OperationType.WRITE, 'initial_seed_batch');
  }
}

export function TrainingProvider({ children }: { children: ReactNode }) {
  const initialSeed = useMemo(() => createSeedState(DEFAULT_OWNER_ID), []);

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [lastNotice, setLastNotice] = useState<string | null>(null);

  const [profile, setProfile] = useState<AthleteProfile>(initialSeed.profile);
  const [bodyweightLogs, setBodyweightLogs] = useState<BodyweightLog[]>(
    initialSeed.bodyweightLogs,
  );
  const [goals, setGoals] = useState<Goal[]>(initialSeed.goals);
  const [equipmentProfiles, setEquipmentProfiles] = useState<EquipmentProfile[]>(
    initialSeed.equipmentProfiles,
  );
  const [preferences, setPreferences] = useState<ExercisePreference[]>(
    initialSeed.preferences,
  );
  const [weeklySchedule, setWeeklySchedule] = useState<WeeklySchedule>(
    initialSeed.weeklySchedule,
  );
  const [climbingLogs, setClimbingLogs] = useState<ClimbingLog[]>(
    initialSeed.climbingLogs,
  );
  const [tendonCheckins, setTendonCheckins] = useState<TendonCheckin[]>(
    initialSeed.tendonCheckins,
  );
  const [workoutSessions, setWorkoutSessions] = useState<WorkoutSession[]>(
    initialSeed.workoutSessions,
  );
  const [personalRecords, setPersonalRecords] = useState<PersonalRecord[]>(
    initialSeed.personalRecords,
  );
  const [aiHistory, setAiHistory] = useState<AiHistoryEntry[]>(initialSeed.aiHistory);

  const [sessionSwaps, setSessionSwaps] = useState<Record<string, string>>({});
  const [trainingConfig, setTrainingConfig] = useState<TrainingManagerConfig>(() =>
    createDefaultTrainingManagerConfig(DEFAULT_OWNER_ID),
  );
  const [aiKeyStatus, setAiKeyStatus] = useState<AiKeyStatus>({
    configured: false,
    source: 'none',
    keyMode: null,
    maskedHint: null,
    loading: false,
  });

  const userRef = useRef<User | null>(null);
  userRef.current = user;

  const clearNotice = useCallback(() => {
    setLastNotice(null);
  }, []);

  const showNotice = useCallback((message: string) => {
    setLastNotice(message);
  }, []);

  const resetToSeed = useCallback(() => {
    const seed = createSeedState(DEFAULT_OWNER_ID);
    setProfile(seed.profile);
    setBodyweightLogs(seed.bodyweightLogs);
    setGoals(seed.goals);
    setEquipmentProfiles(seed.equipmentProfiles);
    setPreferences(seed.preferences);
    setWeeklySchedule(seed.weeklySchedule);
    setClimbingLogs(seed.climbingLogs);
    setTendonCheckins(seed.tendonCheckins);
    setWorkoutSessions(seed.workoutSessions);
    setPersonalRecords(seed.personalRecords);
    setAiHistory(seed.aiHistory);
    setSessionSwaps({});
    setTrainingConfig(createDefaultTrainingManagerConfig(DEFAULT_OWNER_ID));
    setAiKeyStatus({
      configured: false,
      source: 'none',
      keyMode: null,
      maskedHint: null,
      loading: false,
    });
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = theme;
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute('content', theme === 'dark' ? '#0b0d10' : '#f3f5f8');
      }
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setAuthError(null);
    const outcome = await signInWithGooglePopup();
    if (outcome.redirectingToLocalhost) {
      return null;
    }
    if (outcome.error) {
      setAuthError(outcome.error);
      return null;
    }
    if (outcome.user) {
      showNotice('Connexion Google réussie — tes données sont synchronisées.');
    }
    return outcome.user;
  }, [showNotice]);

  const signOutUser = useCallback(async (): Promise<void> => {
    await signOutFromAuth();
    setAuthError(null);
    resetToSeed();
    showNotice('Déconnecté — aperçu de démonstration chargé.');
  }, [resetToSeed, showNotice]);

  const ensureSignedIn = useCallback(async (): Promise<User | null> => {
    const current = auth.currentUser ?? userRef.current;
    if (current) {
      return current;
    }
    const signedIn = await signInWithGoogle();
    if (!signedIn) {
      showNotice('Connecte-toi avec Google pour enregistrer tes modifications.');
      return null;
    }
    return signedIn;
  }, [signInWithGoogle, showNotice]);

  const getIdToken = useCallback(async (): Promise<string | null> => {
    const current = auth.currentUser ?? userRef.current;
    if (!current) {
      return null;
    }
    try {
      return await current.getIdToken();
    } catch {
      return null;
    }
  }, []);

  const refreshAiKeyStatus = useCallback(async (): Promise<void> => {
    const current = auth.currentUser ?? userRef.current;
    if (!current) {
      setAiKeyStatus({
        configured: false,
        source: 'none',
        keyMode: null,
        maskedHint: null,
        loading: false,
      });
      return;
    }
    setAiKeyStatus((prev) => ({ ...prev, loading: true }));
    try {
      const token = await current.getIdToken();
      const response = await fetch('/api/ai/key-status', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (!response.ok) {
        setAiKeyStatus({
          configured: false,
          source: 'none',
          keyMode: null,
          maskedHint: null,
          loading: false,
        });
        return;
      }
      const data = (await response.json()) as Omit<AiKeyStatus, 'loading'>;
      setAiKeyStatus({
        configured: Boolean(data.configured),
        source: data.source ?? 'none',
        keyMode: data.keyMode ?? null,
        maskedHint: data.maskedHint ?? null,
        loading: false,
      });
    } catch {
      setAiKeyStatus({
        configured: false,
        source: 'none',
        keyMode: null,
        maskedHint: null,
        loading: false,
      });
    }
  }, []);

  const saveAiApiKey = useCallback(
    async (apiKey: string): Promise<{ ok: boolean; error?: string }> => {
      const activeUser = await ensureSignedIn();
      if (!activeUser) {
        return { ok: false, error: 'Connexion Google requise pour enregistrer ta clé.' };
      }
      try {
        const token = await activeUser.getIdToken();
        const response = await fetch('/api/ai/save-key', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ geminiApiKey: apiKey.trim() }),
        });
        const payload = (await response.json()) as {
          ok?: boolean;
          configured?: boolean;
          source?: 'user_vault' | 'server_env' | 'none';
          keyMode?: 'ai_studio' | 'vertex_express' | null;
          maskedHint?: string | null;
          error?: string;
        };
        if (!response.ok) {
          return {
            ok: false,
            error: payload.error ?? 'Impossible d’enregistrer cette clé.',
          };
        }
        setAiKeyStatus({
          configured: Boolean(payload.configured),
          source: payload.source ?? 'user_vault',
          keyMode: payload.keyMode ?? null,
          maskedHint: payload.maskedHint ?? null,
          loading: false,
        });
        showNotice('Clé du coach enregistrée en lieu sûr.');
        return { ok: true };
      } catch {
        return {
          ok: false,
          error: 'Erreur réseau lors de l’enregistrement de la clé.',
        };
      }
    },
    [ensureSignedIn, showNotice],
  );

  // Strict auth-gated subscriptions: ZERO unauthenticated Firestore reads!
  useEffect(() => {
    let activeUnsubs: Unsubscribe[] = [];
    let cancelled = false;

    const cleanupListeners = () => {
      for (const unsub of activeUnsubs) {
        unsub();
      }
      activeUnsubs = [];
    };

    const unsubAuth = onAuthStateChanged(auth, (nextUser) => {
      cleanupListeners();
      setUser(nextUser);

      if (!nextUser) {
        setAuthLoading(false);
        resetToSeed();
        return;
      }

      setAuthLoading(true);
      setAuthError(null);

      void (async () => {
        try {
          await seedFirstSignInData(nextUser.uid);
        } catch {
          if (!cancelled) {
            setAuthLoading(false);
            showNotice(
              'Impossible de préparer ton espace personnel pour le moment. Réessaie dans un instant.',
            );
          }
          return;
        }

        if (cancelled || auth.currentUser?.uid !== nextUser.uid) {
          return;
        }

        // Hydrate training manager config non-blockingly; never wipe existing user history.
        void (async () => {
          try {
            const token = await nextUser.getIdToken();
            const response = await fetch('/api/account/training-config', {
              method: 'GET',
              headers: {
                Authorization: `Bearer ${token}`,
              },
            });
            if (!response.ok || cancelled) {
              return;
            }
            const payload = (await response.json()) as {
              configured?: boolean;
              config?: TrainingManagerConfig | null;
            };
            if (payload.configured && payload.config && !cancelled) {
              const defaults = createDefaultWorkoutTemplates();
              const existingIds = new Set(payload.config.templates.map((t) => t.id));
              const mergedTemplates = [
                ...payload.config.templates,
                ...defaults.filter((d) => !existingIds.has(d.id)),
              ];
              setTrainingConfig({
                ...payload.config,
                ownerId: nextUser.uid,
                templates: healStaleTemplateShortNames(mergedTemplates, defaults).slice(0, 30),
              });
            }
          } catch {
            // Offline or transient error: keep current config cleanly.
          }
        })();

        const uid = nextUser.uid;
        const onSnapError = (op: OperationType, pathLabel: string) => (err: unknown) => {
          console.error(`Sync error on ${pathLabel}:`, err);
          try {
            handleFirestoreError(err, op, pathLabel);
          } catch {
            // Keep UI responsive while logging full structured error details.
          }
        };

        const unsubs: Unsubscribe[] = [
          onSnapshot(
            doc(db, 'athlete_profiles', uid),
            (snap) => {
              if (snap.exists()) {
                setProfile(snap.data() as AthleteProfile);
              }
              setAuthLoading(false);
            },
            onSnapError(OperationType.GET, `athlete_profiles/${uid}`),
          ),
          onSnapshot(
            query(collection(db, 'bodyweight_logs'), where('ownerId', '==', uid)),
            (snap) => {
              const rows = snap.docs.map((d) => d.data() as BodyweightLog);
              setBodyweightLogs(sortDescByIso(rows, (item) => item.loggedAt));
            },
            onSnapError(OperationType.LIST, 'bodyweight_logs'),
          ),
          onSnapshot(
            query(collection(db, 'goals'), where('ownerId', '==', uid)),
            (snap) => {
              const rows = snap.docs.map((d) => d.data() as Goal);
              if (rows.length > 0) {
                setGoals(rows);
              }
            },
            onSnapError(OperationType.LIST, 'goals'),
          ),
          onSnapshot(
            query(collection(db, 'equipment_profiles'), where('ownerId', '==', uid)),
            (snap) => {
              const rows = snap.docs.map((d) => d.data() as EquipmentProfile);
              if (rows.length > 0) {
                setEquipmentProfiles(rows);
              }
            },
            onSnapError(OperationType.LIST, 'equipment_profiles'),
          ),
          onSnapshot(
            query(collection(db, 'exercise_catalog'), where('ownerId', '==', uid)),
            () => {
              // Keeps catalog collection actively read; runtime catalog remains rich local catalog.
            },
            onSnapError(OperationType.LIST, 'exercise_catalog'),
          ),
          onSnapshot(
            query(collection(db, 'exercise_preferences'), where('ownerId', '==', uid)),
            (snap) => {
              setPreferences(snap.docs.map((d) => d.data() as ExercisePreference));
            },
            onSnapError(OperationType.LIST, 'exercise_preferences'),
          ),
          onSnapshot(
            query(collection(db, 'weekly_schedules'), where('ownerId', '==', uid)),
            (snap) => {
              const rows = sortDescByIso(
                snap.docs.map((d) => d.data() as WeeklySchedule),
                (item) => item.updatedAt,
              );
              if (rows.length > 0) {
                setWeeklySchedule(rows[0]);
              }
            },
            onSnapError(OperationType.LIST, 'weekly_schedules'),
          ),
          onSnapshot(
            query(collection(db, 'climbing_logs'), where('ownerId', '==', uid)),
            (snap) => {
              const rows = snap.docs.map((d) => d.data() as ClimbingLog);
              setClimbingLogs(sortDescByIso(rows, (item) => item.loggedAt));
            },
            onSnapError(OperationType.LIST, 'climbing_logs'),
          ),
          onSnapshot(
            query(collection(db, 'tendon_checkins'), where('ownerId', '==', uid)),
            (snap) => {
              const rows = snap.docs.map((d) => d.data() as TendonCheckin);
              setTendonCheckins(sortDescByIso(rows, (item) => item.loggedAt));
            },
            onSnapError(OperationType.LIST, 'tendon_checkins'),
          ),
          onSnapshot(
            query(collection(db, 'workout_sessions'), where('ownerId', '==', uid)),
            (snap) => {
              const rows = snap.docs.map((d) => d.data() as WorkoutSession);
              setWorkoutSessions(sortDescByIso(rows, (item) => item.updatedAt));
            },
            onSnapError(OperationType.LIST, 'workout_sessions'),
          ),
          onSnapshot(
            query(collection(db, 'personal_records'), where('ownerId', '==', uid)),
            (snap) => {
              const rows = snap.docs.map((d) => d.data() as PersonalRecord);
              setPersonalRecords(sortDescByIso(rows, (item) => item.achievedAt));
            },
            onSnapError(OperationType.LIST, 'personal_records'),
          ),
          onSnapshot(
            query(collection(db, 'ai_history'), where('ownerId', '==', uid)),
            (snap) => {
              const rows = snap.docs.map((d) => d.data() as AiHistoryEntry);
              setAiHistory(sortDescByIso(rows, (item) => item.createdAt));
            },
            onSnapError(OperationType.LIST, 'ai_history'),
          ),
        ];

        activeUnsubs = unsubs;
        void refreshAiKeyStatus();
      })();
    });

    return () => {
      cancelled = true;
      cleanupListeners();
      unsubAuth();
    };
  }, [refreshAiKeyStatus, resetToSeed, showNotice]);

  const activeEquipmentProfile = useMemo<EquipmentProfile>(() => {
    return (
      equipmentProfiles.find((item) => item.id === profile.activeEquipmentProfileId) ??
      equipmentProfiles[0] ??
      createDefaultEquipmentProfiles(profile.ownerId)[0]
    );
  }, [equipmentProfiles, profile.activeEquipmentProfileId, profile.ownerId]);

  const deloadStatus = useMemo<DeloadEvaluation>(
    () => evaluateDeloadStatus(profile),
    [profile],
  );

  const tendonSummary = useMemo<TendonTrafficLightResult>(
    () => computeTendonTrafficLight(tendonCheckins, climbingLogs),
    [tendonCheckins, climbingLogs],
  );

  const lifetimeStats = useMemo<LifetimeStatsResult>(
    () =>
      computeLifetimeStats({
        sessions: workoutSessions,
        climbingLogs,
        tendonCheckins,
        personalRecords,
        aiHistory,
        catalog: EXERCISE_CATALOG,
      }),
    [workoutSessions, climbingLogs, tendonCheckins, personalRecords, aiHistory],
  );

  const trainingCycle = useMemo<TrainingCycle>(() => {
    return (
      trainingConfig.cycle ??
      createDefaultTrainingCycle(
        trainingConfig.updatedAt,
        weeklySchedule.weekStartDate,
        weeklySchedule,
      )
    );
  }, [trainingConfig.cycle, trainingConfig.updatedAt, weeklySchedule]);

  const todayCycleInfo = useMemo<TodayCycleInfo>(() => {
    return resolveTodayFromCycle(trainingCycle, trainingConfig.templates, getTodayIsoDate());
  }, [trainingCycle, trainingConfig.templates]);

  const todayPlannedType = useMemo<SessionType>(
    () => todayCycleInfo.sessionType,
    [todayCycleInfo],
  );

  const activeCheckin = useMemo<TendonCheckin | undefined>(() => {
    const todayIso = getTodayIsoDate();
    return tendonCheckins.find((entry) => toRecordDateKey(entry.loggedAt) === todayIso);
  }, [tendonCheckins]);

  const activeCycleBaseline = useMemo<CycleBaselineSnapshot>(() => {
    return (
      trainingCycle.currentBaseline ??
      createInitialCycleBaseline({
        profile,
        templates: trainingConfig.templates,
        catalog: EXERCISE_CATALOG,
        personalRecords,
        nowIso: trainingCycle.updatedAt,
      })
    );
  }, [
    personalRecords,
    profile,
    trainingConfig.templates,
    trainingCycle.currentBaseline,
    trainingCycle.updatedAt,
  ]);

  const todayCompletedSessionsCount = useMemo<number>(() => {
    const todayIso = getTodayIsoDate();
    return workoutSessions.filter(
      (session) => session.scheduledDate === todayIso && Boolean(session.completedAt),
    ).length;
  }, [workoutSessions]);

  const todaySession = useMemo<WorkoutSession | null>(() => {
    const todayIso = getTodayIsoDate();

    if (todayCycleInfo.slot.kind !== 'template' || todayCycleInfo.slot.unavailable) {
      return null;
    }

    const sessionType = isTrainableSessionType(todayCycleInfo.sessionType)
      ? todayCycleInfo.sessionType
      : 'bonus_6';

    return generateWorkoutSession({
      id: `session-${todayIso}-${todayCycleInfo.template?.id ?? sessionType}`,
      ownerId: user?.uid ?? profile.ownerId,
      scheduledDate: todayIso,
      sessionType,
      profile,
      equipmentProfile: activeEquipmentProfile,
      catalog: EXERCISE_CATALOG,
      preferences,
      pastSessions: workoutSessions.filter((s) => Boolean(s.completedAt)),
      recentCheckins: tendonCheckins,
      recentClimbingLogs: climbingLogs,
      activeCheckin,
      sessionSwaps,
      template: todayCycleInfo.template,
      activeExerciseIds: trainingConfig.activeExerciseIds,
      autoAdapt: trainingCycle.adaptationMode === 'auto',
      cycleBaseline: activeCycleBaseline,
    });
  }, [
    activeCheckin,
    activeCycleBaseline,
    activeEquipmentProfile,
    climbingLogs,
    preferences,
    profile,
    sessionSwaps,
    tendonCheckins,
    todayCycleInfo,
    trainingConfig.activeExerciseIds,
    trainingCycle.adaptationMode,
    user?.uid,
    workoutSessions,
  ]);

  const persistTrainingConfig = useCallback(
    async (nextConfig: TrainingManagerConfig, noticeMessage?: string): Promise<boolean> => {
      setTrainingConfig(nextConfig);
      const activeUser = userRef.current;
      if (!activeUser) {
        if (noticeMessage) {
          showNotice(`${noticeMessage} (local — connecte-toi pour synchroniser).`);
        }
        return true;
      }
      try {
        const token = await activeUser.getIdToken();
        const response = await fetch('/api/account/training-config', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            ...nextConfig,
            ownerId: activeUser.uid,
            updatedAt: new Date().toISOString(),
          }),
        });
        if (!response.ok) {
          let errMsg = 'Impossible de sauvegarder cette configuration pour le moment.';
          try {
            const errJson = (await response.json()) as { error?: string };
            if (errJson.error) errMsg = errJson.error;
          } catch {
            // Keep default message.
          }
          showNotice(errMsg);
          return false;
        }
        const payload = (await response.json()) as { config?: TrainingManagerConfig };
        if (payload.config) {
          setTrainingConfig(payload.config);
        }
        if (noticeMessage) {
          showNotice(noticeMessage);
        }
        return true;
      } catch {
        if (noticeMessage) {
          showNotice('Modification appliquée localement (synchronisation au retour réseau).');
        }
        return true;
      }
    },
    [showNotice],
  );

  const writeProfileInternal = useCallback(
    async (uid: string, nextProfile: AthleteProfile): Promise<void> => {
      try {
        await setDoc(doc(db, 'athlete_profiles', uid), stripUndefined(nextProfile));
      } catch (error: unknown) {
        handleFirestoreError(error, OperationType.WRITE, `athlete_profiles/${uid}`);
      }
    },
    [],
  );

  const updateProfile = useCallback(
    async (patch: Partial<AthleteProfile>): Promise<boolean> => {
      const activeUser = await ensureSignedIn();
      if (!activeUser) return false;
      const next: AthleteProfile = {
        ...profile,
        ...patch,
        id: activeUser.uid,
        ownerId: activeUser.uid,
        updatedAt: new Date().toISOString(),
      };
      await writeProfileInternal(activeUser.uid, next);
      setProfile(next);
      showNotice('Profil mis à jour.');
      return true;
    },
    [ensureSignedIn, profile, showNotice, writeProfileInternal],
  );

  const switchBlock = useCallback(
    async (block: TrainingBlock): Promise<boolean> => {
      const ok = await updateProfile({ activeBlock: block });
      if (ok) showNotice('Bloc d’entraînement mis à jour.');
      return ok;
    },
    [showNotice, updateProfile],
  );

  const switchEquipmentProfile = useCallback(
    async (profileId: string): Promise<boolean> => {
      const exists = equipmentProfiles.some((item) => item.id === profileId);
      if (!exists) return false;
      const ok = await updateProfile({ activeEquipmentProfileId: profileId });
      if (ok) showNotice('Profil matériel activé — séance adaptée.');
      return ok;
    },
    [equipmentProfiles, showNotice, updateProfile],
  );

  const saveCustomEquipmentProfile = useCallback(
    async (input: CustomEquipmentProfileInput): Promise<boolean> => {
      const activeUser = await ensureSignedIn();
      if (!activeUser) return false;
      const now = new Date().toISOString();
      const id = input.id ?? makeEntityId('equip-custom');
      const nextRecord: EquipmentProfile = {
        id,
        ownerId: activeUser.uid,
        name: input.name.trim() || 'Profil personnalisé',
        presetType: 'custom',
        availableEquipment:
          input.availableEquipment.length > 0 ? input.availableEquipment : ['floor_only'],
        minPlateIncrementKg: input.minPlateIncrementKg ?? 2.5,
        updatedAt: now,
      };
      try {
        await setDoc(
          doc(db, 'equipment_profiles', scopedDocId(activeUser.uid, id)),
          stripUndefined(nextRecord),
        );
      } catch (error: unknown) {
        handleFirestoreError(
          error,
          OperationType.WRITE,
          `equipment_profiles/${scopedDocId(activeUser.uid, id)}`,
        );
      }
      setEquipmentProfiles((prev) => {
        const rest = prev.filter((item) => item.id !== id);
        return [...rest, nextRecord];
      });
      await writeProfileInternal(activeUser.uid, {
        ...profile,
        id: activeUser.uid,
        ownerId: activeUser.uid,
        activeEquipmentProfileId: id,
        updatedAt: now,
      });
      showNotice('Profil matériel personnalisé enregistré.');
      return true;
    },
    [ensureSignedIn, profile, showNotice, writeProfileInternal],
  );

  const regenerateSchedule = useCallback(
    async (options: RegenerateScheduleOptions = {}): Promise<boolean> => {
      const activeUser = await ensureSignedIn();
      if (!activeUser) return false;

      const climbingDayIndices =
        options.climbingDayIndices ??
        weeklySchedule.days
          .filter((day) => day.sessionType === 'climbing')
          .map((day) => day.dayIndex);
      const unavailableDayIndices =
        options.unavailableDayIndices ??
        weeklySchedule.days
          .filter((day) => day.unavailable)
          .map((day) => day.dayIndex);
      const bonusEnabled = options.bonusEnabled ?? profile.bonusSessionEnabled;
      const bonusModule = options.bonusModule ?? profile.bonusModule;

      const nextSchedule = generateWeeklySchedule({
        weekStartDate: weeklySchedule.weekStartDate || getMondayIsoDate(),
        climbingDayIndices,
        unavailableDayIndices,
        bonusEnabled,
        bonusModule,
        recentClimbingLogs: climbingLogs,
        existingDays: weeklySchedule.days,
        ownerId: activeUser.uid,
      });

      try {
        await setDoc(
          doc(db, 'weekly_schedules', scopedDocId(activeUser.uid, nextSchedule.id)),
          stripUndefined(nextSchedule),
        );
      } catch (error: unknown) {
        handleFirestoreError(
          error,
          OperationType.WRITE,
          `weekly_schedules/${scopedDocId(activeUser.uid, nextSchedule.id)}`,
        );
      }
      setWeeklySchedule(nextSchedule);
      showNotice('Planning de la semaine recalculé.');
      return true;
    },
    [
      climbingLogs,
      ensureSignedIn,
      profile.bonusModule,
      profile.bonusSessionEnabled,
      showNotice,
      weeklySchedule,
    ],
  );

  const toggleBonusSession = useCallback(
    async (enabled: boolean, bonusModule?: BonusModule): Promise<boolean> => {
      const activeUser = await ensureSignedIn();
      if (!activeUser) return false;
      const nextModule = bonusModule ?? profile.bonusModule;
      const now = new Date().toISOString();
      const nextProfile: AthleteProfile = {
        ...profile,
        id: activeUser.uid,
        ownerId: activeUser.uid,
        bonusSessionEnabled: enabled,
        bonusModule: nextModule,
        updatedAt: now,
      };
      await writeProfileInternal(activeUser.uid, nextProfile);
      setProfile(nextProfile);
      await regenerateSchedule({
        bonusEnabled: enabled,
        bonusModule: nextModule,
      });
      showNotice(
        enabled ? 'Séance Bonus #6 activée dans ta semaine.' : 'Séance Bonus #6 désactivée.',
      );
      return true;
    },
    [ensureSignedIn, profile, regenerateSchedule, showNotice, writeProfileInternal],
  );

  const swapDays = useCallback(
    async (dayIndexA: number, dayIndexB: number): Promise<boolean> => {
      const activeUser = await ensureSignedIn();
      if (!activeUser) return false;
      const nextSchedule = swapScheduleDays(weeklySchedule, dayIndexA, dayIndexB);
      const scoped: WeeklySchedule = { ...nextSchedule, ownerId: activeUser.uid };
      try {
        await setDoc(
          doc(db, 'weekly_schedules', scopedDocId(activeUser.uid, scoped.id)),
          stripUndefined(scoped),
        );
      } catch (error: unknown) {
        handleFirestoreError(
          error,
          OperationType.WRITE,
          `weekly_schedules/${scopedDocId(activeUser.uid, scoped.id)}`,
        );
      }
      setWeeklySchedule(scoped);
      showNotice('Jours permutés — vérifie les alertes de récupération.');
      return true;
    },
    [ensureSignedIn, showNotice, weeklySchedule],
  );

  const overrideDayAndReplan = useCallback(
    async (
      dayIndex: number,
      newSessionType: SessionType,
    ): Promise<ScheduleReplanChange[]> => {
      const { schedule: nextSchedule, changes } = replanWeekAfterDayOverride({
        schedule: weeklySchedule,
        dayIndex,
        newSessionType,
        bonusEnabled: profile.bonusSessionEnabled,
        bonusModule: profile.bonusModule,
        recentClimbingLogs: climbingLogs,
      });

      const current = auth.currentUser ?? userRef.current;
      if (current) {
        const scoped: WeeklySchedule = { ...nextSchedule, ownerId: current.uid };
        try {
          await setDoc(
            doc(db, 'weekly_schedules', scopedDocId(current.uid, scoped.id)),
            stripUndefined(scoped),
          );
        } catch (error: unknown) {
          handleFirestoreError(
            error,
            OperationType.WRITE,
            `weekly_schedules/${scopedDocId(current.uid, scoped.id)}`,
          );
        }
        setWeeklySchedule(scoped);
      } else {
        setWeeklySchedule(nextSchedule);
      }

      if (changes.length > 0) {
        const summary = changes
          .slice(0, 3)
          .map((c) => c.dayLabel)
          .join(', ');
        showNotice(`Semaine rééquilibrée (${summary}).`);
      } else {
        showNotice('Planning mis à jour.');
      }
      return changes;
    },
    [climbingLogs, profile.bonusModule, profile.bonusSessionEnabled, showNotice, weeklySchedule],
  );

  const triggerDeload = useCallback(async (): Promise<boolean> => {
    const ok = await updateProfile({ deloadActive: true, deloadSnoozedWeeks: 0 });
    if (ok) showNotice('Semaine de décharge activée (-40 % volume, -15 % charge).');
    return ok;
  }, [showNotice, updateProfile]);

  const snoozeDeload = useCallback(async (): Promise<boolean> => {
    const nextSnooze = Math.min(4, profile.deloadSnoozedWeeks + 1);
    const ok = await updateProfile({ deloadActive: false, deloadSnoozedWeeks: nextSnooze });
    if (ok) showNotice('Décharge repoussée d’une semaine.');
    return ok;
  }, [profile.deloadSnoozedWeeks, showNotice, updateProfile]);

  const skipDeloadReset = useCallback(async (): Promise<boolean> => {
    const ok = await updateProfile({
      deloadActive: false,
      weeksSinceDeload: 0,
      deloadSnoozedWeeks: 0,
    });
    if (ok) showNotice('Cycle remis à zéro — reprise progressive.');
    return ok;
  }, [showNotice, updateProfile]);

  const logClimbing = useCallback(
    async (input: LogClimbingInput): Promise<boolean> => {
      const activeUser = await ensureSignedIn();
      if (!activeUser) return false;
      const loggedAt = input.loggedAt ?? new Date().toISOString();
      const dateKey = toRecordDateKey(loggedAt);
      const id = input.id ?? `climb-${dateKey}`;
      const sameDayDuplicates = climbingLogs.filter(
        (item) => toRecordDateKey(item.loggedAt) === dateKey && item.id !== id,
      );
      const isUpdate =
        climbingLogs.some((item) => item.id === id) || sameDayDuplicates.length > 0;

      const cleanNotes = input.notes?.trim().slice(0, 400);
      const record: ClimbingLog = {
        id,
        ownerId: activeUser.uid,
        loggedAt,
        durationMin: Math.min(360, Math.max(15, Math.round(input.durationMin))),
        intensityRpe: Math.min(10, Math.max(1, Math.round(input.intensityRpe))),
        dominantStyle: input.dominantStyle,
        fingersState: input.fingersState,
        elbowsState: input.elbowsState,
        ...(cleanNotes ? { notes: cleanNotes } : {}),
      };
      const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [
        (batch) => {
          batch.set(
            doc(db, 'climbing_logs', scopedDocId(activeUser.uid, id)),
            stripUndefined(record),
          );
        },
      ];
      for (const dup of sameDayDuplicates) {
        ops.push((batch) => {
          batch.delete(doc(db, 'climbing_logs', scopedDocId(activeUser.uid, dup.id)));
        });
      }
      try {
        await commitInChunks(ops);
      } catch (error: unknown) {
        handleFirestoreError(
          error,
          OperationType.WRITE,
          `climbing_logs/${scopedDocId(activeUser.uid, id)}`,
        );
      }
      setClimbingLogs((prev) =>
        sortDescByIso(
          [
            record,
            ...prev.filter((i) => i.id !== id && toRecordDateKey(i.loggedAt) !== dateKey),
          ],
          (i) => i.loggedAt,
        ),
      );
      showNotice(
        isUpdate
          ? 'Séance de bloc du jour mise à jour.'
          : input.dominantStyle === 'overhang_physical'
            ? 'Bloc dévers enregistré — vigilance tirage activée.'
            : 'Séance d’escalade enregistrée.',
      );
      return true;
    },
    [climbingLogs, ensureSignedIn, showNotice],
  );

  const logBodyweight = useCallback(
    async (weightKg: number, notes?: string): Promise<boolean> => {
      const activeUser = await ensureSignedIn();
      if (!activeUser) return false;
      const now = new Date().toISOString();
      const dateKey = toRecordDateKey(now);
      const id = `bw-${dateKey}`;
      const sameDayDuplicates = bodyweightLogs.filter(
        (item) => toRecordDateKey(item.loggedAt) === dateKey && item.id !== id,
      );
      const record: BodyweightLog = {
        id,
        ownerId: activeUser.uid,
        loggedAt: now,
        weightKg,
        ...(notes?.trim() ? { notes: notes.trim() } : {}),
      };
      const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [
        (batch) => {
          batch.set(
            doc(db, 'bodyweight_logs', scopedDocId(activeUser.uid, id)),
            stripUndefined(record),
          );
        },
      ];
      for (const dup of sameDayDuplicates) {
        ops.push((batch) => {
          batch.delete(doc(db, 'bodyweight_logs', scopedDocId(activeUser.uid, dup.id)));
        });
      }
      try {
        await commitInChunks(ops);
      } catch (error: unknown) {
        handleFirestoreError(
          error,
          OperationType.WRITE,
          `bodyweight_logs/${scopedDocId(activeUser.uid, id)}`,
        );
      }
      await writeProfileInternal(activeUser.uid, {
        ...profile,
        id: activeUser.uid,
        ownerId: activeUser.uid,
        currentWeightKg: weightKg,
        updatedAt: now,
      });
      setBodyweightLogs((prev) =>
        sortDescByIso(
          [
            record,
            ...prev.filter((i) => i.id !== id && toRecordDateKey(i.loggedAt) !== dateKey),
          ],
          (i) => i.loggedAt,
        ),
      );
      showNotice('Poids de corps enregistré.');
      return true;
    },
    [bodyweightLogs, ensureSignedIn, profile, showNotice, writeProfileInternal],
  );

  const updateGoal = useCallback(
    async (goalIdOrCategory: string, patch: Partial<Goal>): Promise<boolean> => {
      const activeUser = await ensureSignedIn();
      if (!activeUser) return false;
      const existing = goals.find(
        (g) => g.id === goalIdOrCategory || g.category === goalIdOrCategory,
      );
      if (!existing) return false;
      const updated: Goal = {
        ...existing,
        ...patch,
        id: existing.id,
        ownerId: activeUser.uid,
        updatedAt: new Date().toISOString(),
      };
      try {
        await setDoc(
          doc(db, 'goals', scopedDocId(activeUser.uid, updated.id)),
          stripUndefined(updated),
        );
      } catch (error: unknown) {
        handleFirestoreError(
          error,
          OperationType.WRITE,
          `goals/${scopedDocId(activeUser.uid, updated.id)}`,
        );
      }
      setGoals((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
      showNotice('Objectif mis à jour.');
      return true;
    },
    [ensureSignedIn, goals, showNotice],
  );

  const submitCheckin = useCallback(
    async (input: CheckinModeInput): Promise<TendonCheckin | null> => {
      const activeUser = await ensureSignedIn();
      if (!activeUser) return null;
      const now = new Date().toISOString();
      const todayKey = toRecordDateKey(now);
      const computed = computeCheckinMode(input, climbingLogs, now);
      const id = `checkin-${todayKey}`;
      const sameDayDuplicates = tendonCheckins.filter(
        (item) => toRecordDateKey(item.loggedAt) === todayKey && item.id !== id,
      );
      const isUpdate =
        tendonCheckins.some((item) => item.id === id) || sameDayDuplicates.length > 0;

      const record: TendonCheckin = {
        id,
        ownerId: activeUser.uid,
        loggedAt: now,
        energyScore: input.energyScore,
        anteriorShoulders: input.anteriorShoulders,
        elbowsBiceps: input.elbowsBiceps,
        wrists: input.wrists,
        fingersForearms: input.fingersForearms,
        computedMode: computed.computedMode,
        adjustmentSummary: computed.adjustmentSummary,
      };
      const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [
        (batch) => {
          batch.set(
            doc(db, 'tendon_checkins', scopedDocId(activeUser.uid, id)),
            stripUndefined(record),
          );
        },
      ];
      for (const dup of sameDayDuplicates) {
        ops.push((batch) => {
          batch.delete(doc(db, 'tendon_checkins', scopedDocId(activeUser.uid, dup.id)));
        });
      }
      try {
        await commitInChunks(ops);
      } catch (error: unknown) {
        handleFirestoreError(
          error,
          OperationType.WRITE,
          `tendon_checkins/${scopedDocId(activeUser.uid, id)}`,
        );
      }
      setTendonCheckins((prev) =>
        sortDescByIso(
          [
            record,
            ...prev.filter((i) => i.id !== id && toRecordDateKey(i.loggedAt) !== todayKey),
          ],
          (i) => i.loggedAt,
        ),
      );
      showNotice(
        isUpdate
          ? 'Check-in du jour mis à jour — séance recalibrée.'
          : 'Check-in enregistré — séance calibrée pour aujourd’hui.',
      );
      return record;
    },
    [climbingLogs, ensureSignedIn, showNotice, tendonCheckins],
  );

  const setExercisePreference = useCallback(
    async (
      exerciseId: string,
      status: ExercisePreferenceStatus,
      permanentSwapExerciseId?: string,
    ): Promise<boolean> => {
      const activeUser = await ensureSignedIn();
      if (!activeUser) return false;
      const existing = preferences.find((p) => p.exerciseId === exerciseId);
      const id = existing?.id ?? `pref-${exerciseId}`;
      const record: ExercisePreference = {
        id,
        ownerId: activeUser.uid,
        exerciseId,
        status,
        ...(permanentSwapExerciseId ? { permanentSwapExerciseId } : {}),
        updatedAt: new Date().toISOString(),
      };
      try {
        await setDoc(
          doc(db, 'exercise_preferences', scopedDocId(activeUser.uid, id)),
          stripUndefined(record),
        );
      } catch (error: unknown) {
        handleFirestoreError(
          error,
          OperationType.WRITE,
          `exercise_preferences/${scopedDocId(activeUser.uid, id)}`,
        );
      }
      setPreferences((prev) => [...prev.filter((p) => p.exerciseId !== exerciseId), record]);
      showNotice(
        permanentSwapExerciseId
          ? 'Remplacement permanent enregistré.'
          : status === 'pinned'
            ? 'Exercice épinglé.'
            : status === 'excluded'
              ? 'Exercice exclu — variante de secours active.'
              : 'Préférence d’exercice réinitialisée.',
      );
      return true;
    },
    [ensureSignedIn, preferences, showNotice],
  );

  const swapExerciseForToday = useCallback(
    (originalExerciseId: string, replacementExerciseId: string) => {
      setSessionSwaps((prev) => ({
        ...prev,
        [originalExerciseId]: replacementExerciseId,
      }));
      showNotice('Exercice remplacé pour la séance du jour.');
    },
    [showNotice],
  );

  const saveWorkoutSession = useCallback(
    async (session: WorkoutSession): Promise<boolean> => {
      const activeUser = await ensureSignedIn();
      if (!activeUser) return false;
      const cleanTitle = (session.title.trim() || 'Séance').slice(0, 120);
      const cleanNotes = session.notes?.trim().slice(0, 1000);
      const cleanDuration =
        session.durationMin !== undefined
          ? Math.min(360, Math.max(5, Math.round(session.durationMin)))
          : undefined;
      const record: WorkoutSession = {
        ...session,
        ownerId: activeUser.uid,
        title: cleanTitle,
        ...(cleanDuration !== undefined ? { durationMin: cleanDuration } : {}),
        exercises: session.exercises.slice(0, 16),
        ...(cleanNotes ? { notes: cleanNotes } : {}),
        updatedAt: new Date().toISOString(),
      };
      if (!cleanNotes) {
        delete record.notes;
      }
      try {
        await setDoc(
          doc(db, 'workout_sessions', scopedDocId(activeUser.uid, record.id)),
          stripUndefined(record),
        );
      } catch (error: unknown) {
        handleFirestoreError(
          error,
          OperationType.WRITE,
          `workout_sessions/${scopedDocId(activeUser.uid, record.id)}`,
        );
      }
      setWorkoutSessions((prev) =>
        sortDescByIso([record, ...prev.filter((s) => s.id !== record.id)], (s) => s.updatedAt),
      );
      showNotice('Séance enregistrée.');
      return true;
    },
    [ensureSignedIn, showNotice],
  );

  const completeWorkoutSession = useCallback(
    async (
      session: WorkoutSession,
      feedback: SessionFeedback,
      notes?: string,
    ): Promise<boolean> => {
      const now = new Date().toISOString();
      const mergedNotes = (notes?.trim() || session.notes?.trim() || '').slice(0, 1000);
      const completed: WorkoutSession = {
        ...session,
        postFeedback: feedback,
        ...(mergedNotes ? { notes: mergedNotes } : {}),
        completedAt: now,
        updatedAt: now,
      };
      if (!mergedNotes) {
        delete completed.notes;
      }
      const ok = await saveWorkoutSession(completed);
      if (ok) {
        setSessionSwaps({});
        showNotice('Séance terminée et sauvegardée. Bravo !');
      }
      return ok;
    },
    [saveWorkoutSession, showNotice],
  );

  const addPersonalRecord = useCallback(
    async (input: AddPersonalRecordInput): Promise<boolean> => {
      const activeUser = await ensureSignedIn();
      if (!activeUser) return false;
      const achievedAt = input.achievedAt ?? new Date().toISOString();
      const dateKey = toRecordDateKey(achievedAt);
      const existingSame = personalRecords.find(
        (pr) =>
          toRecordDateKey(pr.achievedAt) === dateKey &&
          pr.exerciseId === input.exerciseId &&
          pr.metricType === input.metricType &&
          pr.value === input.value &&
          pr.isStrict === input.isStrict,
      );
      const id = existingSame?.id ?? makeEntityId('pr');
      const record: PersonalRecord = {
        id,
        ownerId: activeUser.uid,
        exerciseId: input.exerciseId,
        exerciseName: input.exerciseName,
        metricType: input.metricType,
        value: input.value,
        unit: input.unit,
        bodyweightAtPr: input.bodyweightAtPr ?? profile.currentWeightKg,
        isStrict: input.isStrict,
        aiVideoVerified: input.aiVideoVerified,
        ...(input.aiAnalysisId ? { aiAnalysisId: input.aiAnalysisId } : {}),
        achievedAt,
        ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
      };
      try {
        await setDoc(
          doc(db, 'personal_records', scopedDocId(activeUser.uid, id)),
          stripUndefined(record),
        );
      } catch (error: unknown) {
        handleFirestoreError(
          error,
          OperationType.WRITE,
          `personal_records/${scopedDocId(activeUser.uid, id)}`,
        );
      }
      setPersonalRecords((prev) =>
        sortDescByIso([record, ...prev.filter((r) => r.id !== id)], (r) => r.achievedAt),
      );
      showNotice(
        existingSame
          ? 'Record du jour mis à jour.'
          : 'Nouveau record ajouté à ton mur des PR.',
      );
      return true;
    },
    [ensureSignedIn, personalRecords, profile.currentWeightKg, showNotice],
  );

  const resetTrainingHistory = useCallback(async (): Promise<boolean> => {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return false;
    const uid = activeUser.uid;
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    for (const s of workoutSessions) {
      ops.push((batch) => {
        batch.delete(doc(db, 'workout_sessions', scopedDocId(uid, s.id)));
      });
    }
    for (const c of climbingLogs) {
      ops.push((batch) => {
        batch.delete(doc(db, 'climbing_logs', scopedDocId(uid, c.id)));
      });
    }
    for (const ch of tendonCheckins) {
      ops.push((batch) => {
        batch.delete(doc(db, 'tendon_checkins', scopedDocId(uid, ch.id)));
      });
    }

    const nextProfile: AthleteProfile = {
      ...profile,
      id: uid,
      ownerId: uid,
      weeksSinceDeload: 0,
      deloadActive: false,
      deloadSnoozedWeeks: 0,
      updatedAt: new Date().toISOString(),
    };
    ops.push((batch) => {
      batch.set(doc(db, 'athlete_profiles', uid), stripUndefined(nextProfile));
    });

    try {
      await commitInChunks(ops);
    } catch (error: unknown) {
      handleFirestoreError(error, OperationType.DELETE, 'reset_training_history');
    }

    setWorkoutSessions([]);
    setClimbingLogs([]);
    setTendonCheckins([]);
    setSessionSwaps({});
    setProfile(nextProfile);
    showNotice('Historique des séances remis à zéro (vidéos, records et réglages conservés).');
    return true;
  }, [climbingLogs, ensureSignedIn, profile, showNotice, tendonCheckins, workoutSessions]);

  const exportBackupJson = useCallback((): string => {
    return buildExportBackup({
      profile,
      bodyweightLogs,
      goals,
      equipmentProfiles,
      exercisePreferences: preferences,
      weeklySchedule,
      climbingLogs,
      tendonCheckins,
      workoutSessions,
      personalRecords,
      aiHistory,
    });
  }, [
    aiHistory,
    bodyweightLogs,
    climbingLogs,
    equipmentProfiles,
    goals,
    personalRecords,
    preferences,
    profile,
    tendonCheckins,
    weeklySchedule,
    workoutSessions,
  ]);

  const importBackupJson = useCallback(
    async (rawJson: string): Promise<boolean> => {
      const activeUser = await ensureSignedIn();
      if (!activeUser) return false;
      let backup;
      try {
        backup = parseImportBackup(rawJson);
      } catch (error: unknown) {
        showNotice(
          error instanceof Error ? error.message : 'Fichier de sauvegarde invalide.',
        );
        return false;
      }

      const uid = activeUser.uid;
      const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

      const restoredProfile: AthleteProfile = {
        ...backup.profile,
        id: uid,
        ownerId: uid,
        updatedAt: new Date().toISOString(),
      };
      ops.push((batch) => {
        batch.set(doc(db, 'athlete_profiles', uid), stripUndefined(restoredProfile));
      });

      const addMany = <T extends { id: string; ownerId: string }>(
        colName: string,
        items: T[],
      ) => {
        for (const item of items) {
          const scoped: T = { ...item, ownerId: uid };
          ops.push((batch) => {
            batch.set(doc(db, colName, scopedDocId(uid, item.id)), stripUndefined(scoped));
          });
        }
      };

      addMany('bodyweight_logs', backup.bodyweightLogs);
      addMany('goals', backup.goals);
      addMany('equipment_profiles', backup.equipmentProfiles);
      addMany('exercise_preferences', backup.exercisePreferences);
      ops.push((batch) => {
        const scopedWeek: WeeklySchedule = { ...backup.weeklySchedule, ownerId: uid };
        batch.set(
          doc(db, 'weekly_schedules', scopedDocId(uid, scopedWeek.id)),
          stripUndefined(scopedWeek),
        );
      });
      addMany('climbing_logs', backup.climbingLogs);
      addMany('tendon_checkins', backup.tendonCheckins);
      addMany('workout_sessions', backup.workoutSessions);
      addMany('personal_records', backup.personalRecords);
      addMany('ai_history', backup.aiHistory);

      try {
        await commitInChunks(ops);
      } catch (error: unknown) {
        handleFirestoreError(error, OperationType.WRITE, 'import_backup_batch');
      }

      showNotice('Sauvegarde importée et synchronisée.');
      return true;
    },
    [ensureSignedIn, showNotice],
  );

  const recordAiEntry = useCallback(
    async (entry: RecordAiEntryInput): Promise<AiHistoryEntry | null> => {
      const activeUser = await ensureSignedIn();
      if (!activeUser) return null;
      const id = entry.id ?? makeEntityId('ai');
      const record: AiHistoryEntry = {
        id,
        ownerId: activeUser.uid,
        kind: entry.kind,
        title: entry.title.slice(0, 160),
        promptOrMeta: entry.promptOrMeta.slice(0, 600),
        structuredResultJson: entry.structuredResultJson.slice(0, 12000),
        proposedActions: entry.proposedActions.slice(0, 6),
        createdAt: entry.createdAt ?? new Date().toISOString(),
      };
      try {
        await setDoc(
          doc(db, 'ai_history', scopedDocId(activeUser.uid, id)),
          stripUndefined(record),
        );
      } catch (error: unknown) {
        handleFirestoreError(
          error,
          OperationType.WRITE,
          `ai_history/${scopedDocId(activeUser.uid, id)}`,
        );
      }
      setAiHistory((prev) =>
        sortDescByIso([record, ...prev.filter((item) => item.id !== id)], (i) => i.createdAt),
      );
      return record;
    },
    [ensureSignedIn],
  );

  const applyAiActions = useCallback(
    async (historyEntryId: string, actions: AiProposedAction[]): Promise<boolean> => {
      const activeUser = await ensureSignedIn();
      if (!activeUser || actions.length === 0) return false;

      const uid = activeUser.uid;
      const now = new Date().toISOString();
      const historyEntry = aiHistory.find((item) => item.id === historyEntryId);

      // Snapshot affected state BEFORE mutations so Undo can restore cleanly.
      const snapshot: ActionUndoSnapshot = {
        profile: { ...profile },
        goals: goals.map((g) => ({ ...g })),
        preferences: preferences.map((p) => ({ ...p })),
        weeklySchedule: {
          ...weeklySchedule,
          days: weeklySchedule.days.map((d) => ({ ...d })),
          warnings: [...weeklySchedule.warnings],
        },
        addedPersonalRecordIds: [],
      };

      let nextProfile: AthleteProfile = { ...profile, id: uid, ownerId: uid, updatedAt: now };
      let nextGoals: Goal[] = goals.map((g) => ({ ...g, ownerId: uid }));
      let nextPrefs: ExercisePreference[] = preferences.map((p) => ({ ...p, ownerId: uid }));
      let nextSchedule: WeeklySchedule = {
        ...weeklySchedule,
        ownerId: uid,
        days: weeklySchedule.days.map((d) => ({ ...d })),
        warnings: [...weeklySchedule.warnings],
        updatedAt: now,
      };
      let scheduleDirty = false;
      let trainingConfigDirty = false;
      let nextCycle: TrainingCycle = {
        ...trainingCycle,
        slots: trainingCycle.slots.map((s) => ({ ...s })),
      };
      let nextActiveIds: string[] = [...trainingConfig.activeExerciseIds];
      let nextTemplates: WorkoutTemplate[] = trainingConfig.templates.map((t) => ({
        ...t,
        blocks: t.blocks.map((b) => ({ ...b })),
      }));
      const modifiedTemplateIds = new Set<string>();
      const changedGoalIds = new Set<string>();
      const changedPrefIds = new Set<string>();
      const newPrs: PersonalRecord[] = [];

      for (const action of actions) {
        const { payload } = action;
        switch (action.type) {
          case 'set_block':
            if (payload.block) {
              nextProfile = { ...nextProfile, activeBlock: payload.block };
            }
            break;
          case 'set_equipment_profile':
            if (
              payload.equipmentProfileId &&
              equipmentProfiles.some((e) => e.id === payload.equipmentProfileId)
            ) {
              nextProfile = {
                ...nextProfile,
                activeEquipmentProfileId: payload.equipmentProfileId,
              };
            }
            break;
          case 'set_bonus_enabled':
            if (typeof payload.bonusEnabled === 'boolean') {
              nextProfile = {
                ...nextProfile,
                bonusSessionEnabled: payload.bonusEnabled,
              };
              scheduleDirty = true;
            }
            break;
          case 'set_bonus_module':
            if (payload.bonusModule) {
              nextProfile = {
                ...nextProfile,
                bonusModule: payload.bonusModule,
              };
              scheduleDirty = true;
            }
            break;
          case 'trigger_deload':
            nextProfile = {
              ...nextProfile,
              deloadActive: true,
              deloadSnoozedWeeks: 0,
            };
            break;
          case 'exclude_exercise':
            if (payload.exerciseId) {
              const exId = payload.exerciseId;
              const existing = nextPrefs.find((p) => p.exerciseId === exId);
              const id = existing?.id ?? `pref-${exId}`;
              const updated: ExercisePreference = {
                id,
                ownerId: uid,
                exerciseId: exId,
                status: 'excluded',
                updatedAt: now,
              };
              nextPrefs = [
                ...nextPrefs.filter((p) => p.exerciseId !== exId),
                updated,
              ];
              changedPrefIds.add(id);
              if (nextActiveIds.includes(exId) && nextActiveIds.length > 1) {
                nextActiveIds = nextActiveIds.filter((i) => i !== exId);
                trainingConfigDirty = true;
              }
            }
            break;
          case 'pin_exercise':
            if (payload.exerciseId) {
              const exId = payload.exerciseId;
              const existing = nextPrefs.find((p) => p.exerciseId === exId);
              const id = existing?.id ?? `pref-${exId}`;
              const updated: ExercisePreference = {
                id,
                ownerId: uid,
                exerciseId: exId,
                status: 'pinned',
                updatedAt: now,
              };
              nextPrefs = [
                ...nextPrefs.filter((p) => p.exerciseId !== exId),
                updated,
              ];
              changedPrefIds.add(id);
              if (!nextActiveIds.includes(exId)) {
                nextActiveIds = [...nextActiveIds, exId];
                trainingConfigDirty = true;
              }
            }
            break;
          case 'set_exercise_active':
            if (payload.exerciseId && typeof payload.active === 'boolean') {
              const exId = payload.exerciseId;
              if (payload.active && !nextActiveIds.includes(exId)) {
                nextActiveIds = [...nextActiveIds, exId];
                trainingConfigDirty = true;
              } else if (!payload.active && nextActiveIds.includes(exId) && nextActiveIds.length > 1) {
                nextActiveIds = nextActiveIds.filter((i) => i !== exId);
                trainingConfigDirty = true;
              }
            }
            break;
          case 'set_cycle_adaptation_mode':
            if (payload.adaptationMode) {
              if (!snapshot.previousCycle) {
                snapshot.previousCycle = trainingCycle;
              }
              nextCycle = {
                ...nextCycle,
                adaptationMode: payload.adaptationMode,
                updatedAt: now,
              };
              trainingConfigDirty = true;
            }
            break;
          case 'update_cycle':
            if (payload.cycleSlots && payload.cycleSlots.length >= 3) {
              if (!snapshot.previousCycle) {
                snapshot.previousCycle = trainingCycle;
              }
              const nextSlots: CycleSlot[] = payload.cycleSlots.slice(0, 28).map((s, idx) => ({
                id: `day-${idx + 1}`,
                kind: s.kind,
                ...(s.kind === 'template' && s.templateId ? { templateId: s.templateId } : {}),
              }));
              nextCycle = {
                ...nextCycle,
                name: payload.cycleName?.trim() || nextCycle.name,
                lengthDays: nextSlots.length,
                slots: nextSlots,
                updatedAt: now,
              };
              trainingConfigDirty = true;
            }
            break;
          case 'update_template_block':
            if (payload.templateId && payload.exerciseId) {
              const targetIdx = nextTemplates.findIndex((t) => t.id === payload.templateId);
              if (targetIdx >= 0) {
                const origTpl = trainingConfig.templates.find((t) => t.id === payload.templateId);
                if (origTpl && !modifiedTemplateIds.has(origTpl.id)) {
                  modifiedTemplateIds.add(origTpl.id);
                  snapshot.previousModifiedTemplates = [
                    ...(snapshot.previousModifiedTemplates ?? []),
                    origTpl,
                  ];
                }
                nextTemplates = nextTemplates.map((tpl, idx) => {
                  if (idx !== targetIdx) return tpl;
                  return {
                    ...tpl,
                    blocks: tpl.blocks.map((b) =>
                      b.exerciseId === payload.exerciseId
                        ? {
                            ...b,
                            ...(payload.sets !== undefined ? { sets: payload.sets } : {}),
                            ...(payload.repsOrSec !== undefined ? { repsOrSec: payload.repsOrSec } : {}),
                            ...(payload.restSec !== undefined ? { restSec: payload.restSec } : {}),
                            ...(payload.targetLoadKg !== undefined
                              ? { targetLoadKg: payload.targetLoadKg }
                              : {}),
                          }
                        : b,
                    ),
                    updatedAt: now,
                  };
                });
                trainingConfigDirty = true;
              }
            }
            break;
          case 'swap_exercise_permanent':
            if (payload.exerciseId && payload.replacementExerciseId) {
              const existing = nextPrefs.find((p) => p.exerciseId === payload.exerciseId);
              const id = existing?.id ?? `pref-${payload.exerciseId}`;
              const updated: ExercisePreference = {
                id,
                ownerId: uid,
                exerciseId: payload.exerciseId,
                status: 'neutral',
                permanentSwapExerciseId: payload.replacementExerciseId,
                updatedAt: now,
              };
              nextPrefs = [
                ...nextPrefs.filter((p) => p.exerciseId !== payload.exerciseId),
                updated,
              ];
              changedPrefIds.add(id);
            }
            break;
          case 'update_goal_current':
            if (payload.goalCategory && typeof payload.value === 'number') {
              nextGoals = nextGoals.map((g) => {
                if (g.category !== payload.goalCategory) return g;
                changedGoalIds.add(g.id);
                return {
                  ...g,
                  currentValue: payload.value ?? g.currentValue,
                  currentLabel: payload.valueLabel ?? `${payload.value} ${g.unit}`,
                  updatedAt: now,
                };
              });
            }
            break;
          case 'update_goal_targets':
            if (payload.goalCategory) {
              nextGoals = nextGoals.map((g) => {
                if (g.category !== payload.goalCategory) return g;
                changedGoalIds.add(g.id);
                return {
                  ...g,
                  target6mRealistic: payload.target6mRealistic ?? g.target6mRealistic,
                  target1yRealistic: payload.target1yRealistic ?? g.target1yRealistic,
                  updatedAt: now,
                };
              });
            }
            break;
          case 'add_strict_pr':
            if (payload.exerciseId && typeof payload.value === 'number') {
              const ex = EXERCISE_CATALOG.find((item) => item.id === payload.exerciseId);
              const metricType = payload.prMetricType ?? '1rm_kg';
              const unit: PersonalRecord['unit'] =
                metricType === 'hold_sec'
                  ? 'sec'
                  : metricType === 'reps'
                    ? 'reps'
                    : 'kg';
              const prId = makeEntityId('pr-ai');
              const pr: PersonalRecord = {
                id: prId,
                ownerId: uid,
                exerciseId: payload.exerciseId,
                exerciseName: ex?.name ?? payload.exerciseId,
                metricType,
                value: payload.value,
                unit,
                bodyweightAtPr: nextProfile.currentWeightKg,
                isStrict: true,
                aiVideoVerified: historyEntry?.kind === 'video',
                ...(historyEntry?.kind === 'video' ? { aiAnalysisId: historyEntryId } : {}),
                achievedAt: now,
                ...(payload.valueLabel ? { notes: payload.valueLabel } : {}),
              };
              newPrs.push(pr);
              snapshot.addedPersonalRecordIds.push(prId);
            }
            break;
          case 'reschedule_mode_protection':
            scheduleDirty = true;
            break;
        }
      }

      if (
        trainingConfigDirty &&
        nextActiveIds.length !== trainingConfig.activeExerciseIds.length &&
        !snapshot.previousActiveExerciseIds
      ) {
        snapshot.previousActiveExerciseIds = [...trainingConfig.activeExerciseIds];
      }

      if (scheduleDirty) {
        const climbingDays = nextSchedule.days
          .filter((d) => d.sessionType === 'climbing')
          .map((d) => d.dayIndex);
        const unavailableDays = nextSchedule.days
          .filter((d) => d.unavailable)
          .map((d) => d.dayIndex);
        const hasProtectionAction = actions.some(
          (a) => a.type === 'reschedule_mode_protection',
        );
        const syntheticLogs: ClimbingLog[] = hasProtectionAction
          ? [
              ...climbingLogs,
              {
                id: 'temp-protect',
                ownerId: uid,
                loggedAt: now,
                durationMin: 120,
                intensityRpe: 9,
                dominantStyle: 'overhang_physical',
                fingersState: 'yellow',
                elbowsState: 'yellow',
              },
            ]
          : climbingLogs;

        nextSchedule = generateWeeklySchedule({
          weekStartDate: nextSchedule.weekStartDate || getMondayIsoDate(),
          climbingDayIndices: climbingDays,
          unavailableDayIndices: unavailableDays,
          bonusEnabled: nextProfile.bonusSessionEnabled,
          bonusModule: nextProfile.bonusModule,
          recentClimbingLogs: syntheticLogs,
          existingDays: nextSchedule.days,
          ownerId: uid,
        });
      }

      const serializedSnapshot = JSON.stringify(snapshot).slice(0, 12000);
      const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

      ops.push((batch) => {
        batch.set(doc(db, 'athlete_profiles', uid), stripUndefined(nextProfile));
      });
      for (const goalId of changedGoalIds) {
        const updatedGoal = nextGoals.find((g) => g.id === goalId);
        if (updatedGoal) {
          ops.push((batch) => {
            batch.set(
              doc(db, 'goals', scopedDocId(uid, updatedGoal.id)),
              stripUndefined(updatedGoal),
            );
          });
        }
      }
      for (const prefId of changedPrefIds) {
        const updatedPref = nextPrefs.find((p) => p.id === prefId);
        if (updatedPref) {
          ops.push((batch) => {
            batch.set(
              doc(db, 'exercise_preferences', scopedDocId(uid, updatedPref.id)),
              stripUndefined(updatedPref),
            );
          });
        }
      }
      if (scheduleDirty) {
        ops.push((batch) => {
          batch.set(
            doc(db, 'weekly_schedules', scopedDocId(uid, nextSchedule.id)),
            stripUndefined(nextSchedule),
          );
        });
      }
      for (const pr of newPrs) {
        ops.push((batch) => {
          batch.set(doc(db, 'personal_records', scopedDocId(uid, pr.id)), stripUndefined(pr));
        });
      }

      if (historyEntry) {
        const updatedHistory: AiHistoryEntry = {
          ...historyEntry,
          ownerId: uid,
          appliedAt: now,
          previousStateSnapshotJson: serializedSnapshot,
        };
        delete updatedHistory.undoneAt;
        ops.push((batch) => {
          batch.set(
            doc(db, 'ai_history', scopedDocId(uid, updatedHistory.id)),
            stripUndefined(updatedHistory),
          );
        });
      }

      try {
        await commitInChunks(ops);
      } catch (error: unknown) {
        handleFirestoreError(error, OperationType.WRITE, 'apply_ai_actions_batch');
      }

      setProfile(nextProfile);
      setGoals(nextGoals);
      setPreferences(nextPrefs);
      if (scheduleDirty) setWeeklySchedule(nextSchedule);
      if (newPrs.length > 0) {
        setPersonalRecords((prev) => sortDescByIso([...newPrs, ...prev], (r) => r.achievedAt));
      }
      if (trainingConfigDirty) {
        await persistTrainingConfig({
          ...trainingConfig,
          ownerId: uid,
          activeExerciseIds: nextActiveIds,
          templates: nextTemplates,
          cycle: nextCycle,
          updatedAt: now,
        });
      }
      showNotice('Ajustements appliqués — annulation disponible à tout moment.');
      return true;
    },
    [
      aiHistory,
      climbingLogs,
      ensureSignedIn,
      equipmentProfiles,
      goals,
      persistTrainingConfig,
      preferences,
      profile,
      showNotice,
      trainingConfig,
      trainingCycle,
      weeklySchedule,
    ],
  );

  const undoAiActions = useCallback(
    async (historyEntryId: string): Promise<boolean> => {
      const activeUser = await ensureSignedIn();
      if (!activeUser) return false;
      const entry = aiHistory.find((item) => item.id === historyEntryId);
      if (!entry?.previousStateSnapshotJson) {
        return false;
      }

      let snapshot: ActionUndoSnapshot;
      try {
        snapshot = JSON.parse(entry.previousStateSnapshotJson) as ActionUndoSnapshot;
      } catch {
        showNotice('Impossible de lire l’état précédent.');
        return false;
      }

      const uid = activeUser.uid;
      const now = new Date().toISOString();
      const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

      ops.push((batch) => {
        batch.set(
          doc(db, 'athlete_profiles', uid),
          stripUndefined({ ...snapshot.profile, id: uid, ownerId: uid }),
        );
      });

      for (const g of snapshot.goals) {
        ops.push((batch) => {
          batch.set(doc(db, 'goals', scopedDocId(uid, g.id)), stripUndefined({ ...g, ownerId: uid }));
        });
      }

      const previousPrefIds = new Set(snapshot.preferences.map((p) => p.id));
      for (const p of snapshot.preferences) {
        ops.push((batch) => {
          batch.set(
            doc(db, 'exercise_preferences', scopedDocId(uid, p.id)),
            stripUndefined({ ...p, ownerId: uid }),
          );
        });
      }
      for (const currentPref of preferences) {
        if (!previousPrefIds.has(currentPref.id)) {
          ops.push((batch) => {
            batch.delete(doc(db, 'exercise_preferences', scopedDocId(uid, currentPref.id)));
          });
        }
      }

      ops.push((batch) => {
        batch.set(
          doc(db, 'weekly_schedules', scopedDocId(uid, snapshot.weeklySchedule.id)),
          stripUndefined({ ...snapshot.weeklySchedule, ownerId: uid }),
        );
      });

      const updatedHistory: AiHistoryEntry = {
        ...entry,
        ownerId: uid,
        undoneAt: now,
      };
      ops.push((batch) => {
        batch.set(
          doc(db, 'ai_history', scopedDocId(uid, updatedHistory.id)),
          stripUndefined(updatedHistory),
        );
      });

      for (const prId of snapshot.addedPersonalRecordIds ?? []) {
        ops.push((batch) => {
          batch.delete(doc(db, 'personal_records', scopedDocId(uid, prId)));
        });
      }

      try {
        await commitInChunks(ops);
      } catch (error: unknown) {
        handleFirestoreError(error, OperationType.WRITE, 'undo_ai_actions_batch');
      }

      setProfile({ ...snapshot.profile, id: uid, ownerId: uid });
      setGoals(snapshot.goals.map((g) => ({ ...g, ownerId: uid })));
      setPreferences(snapshot.preferences.map((p) => ({ ...p, ownerId: uid })));
      setWeeklySchedule({ ...snapshot.weeklySchedule, ownerId: uid });
      if ((snapshot.addedPersonalRecordIds ?? []).length > 0) {
        const removedSet = new Set(snapshot.addedPersonalRecordIds);
        setPersonalRecords((prev) => prev.filter((pr) => !removedSet.has(pr.id)));
      }
      if (
        snapshot.previousCycle ||
        snapshot.previousActiveExerciseIds ||
        (snapshot.previousModifiedTemplates && snapshot.previousModifiedTemplates.length > 0)
      ) {
        const restoreMap = new Map(
          (snapshot.previousModifiedTemplates ?? []).map((t) => [t.id, t]),
        );
        await persistTrainingConfig({
          ...trainingConfig,
          ownerId: uid,
          activeExerciseIds:
            snapshot.previousActiveExerciseIds ?? trainingConfig.activeExerciseIds,
          templates:
            restoreMap.size > 0
              ? trainingConfig.templates.map((t) => restoreMap.get(t.id) ?? t)
              : trainingConfig.templates,
          ...(snapshot.previousCycle ? { cycle: snapshot.previousCycle } : {}),
          updatedAt: now,
        });
      }
      showNotice('Modifications annulées — état précédent restauré.');
      return true;
    },
    [aiHistory, ensureSignedIn, persistTrainingConfig, preferences, showNotice, trainingConfig],
  );

  const toggleActiveExercise = useCallback(
    async (exerciseId: string): Promise<boolean> => {
      const current = trainingConfig.activeExerciseIds;
      const exists = current.includes(exerciseId);
      if (exists && current.length <= 1) {
        showNotice('Garde au moins 1 exercice actif.');
        return false;
      }
      const nextIds = exists
        ? current.filter((id) => id !== exerciseId)
        : [...current, exerciseId];
      const nextConfig: TrainingManagerConfig = {
        ...trainingConfig,
        activeExerciseIds: nextIds,
        updatedAt: new Date().toISOString(),
      };
      return persistTrainingConfig(
        nextConfig,
        exists
          ? 'Exercice mis en réserve.'
          : 'Exercice activé dans ton pool focus.',
      );
    },
    [persistTrainingConfig, showNotice, trainingConfig],
  );

  const saveWorkoutTemplate = useCallback(
    async (template: WorkoutTemplate): Promise<boolean> => {
      const normalizedTemplate: WorkoutTemplate = {
        ...template,
        name: template.name.trim() || 'Séance sans nom',
        shortName: (
          template.shortName.trim() || deriveTemplateShortName(template.name)
        ).slice(0, 40),
      };
      const exists = trainingConfig.templates.some((t) => t.id === normalizedTemplate.id);
      if (!exists && trainingConfig.templates.length >= 30) {
        showNotice('Limite atteinte (30 séances maximum). Supprime une séance perso avant d’en ajouter une.');
        return false;
      }
      const nextTemplates = exists
        ? trainingConfig.templates.map((t) =>
            t.id === normalizedTemplate.id ? normalizedTemplate : t,
          )
        : [...trainingConfig.templates, normalizedTemplate];
      const nextConfig: TrainingManagerConfig = {
        ...trainingConfig,
        templates: nextTemplates,
        updatedAt: new Date().toISOString(),
      };
      return persistTrainingConfig(
        nextConfig,
        `Séance « ${normalizedTemplate.shortName} » enregistrée.`,
      );
    },
    [persistTrainingConfig, showNotice, trainingConfig],
  );

  const deleteWorkoutTemplate = useCallback(
    async (templateId: string): Promise<boolean> => {
      const target = trainingConfig.templates.find((t) => t.id === templateId);
      if (!target || target.isDefault) {
        showNotice('Les séances par défaut ne peuvent pas être supprimées.');
        return false;
      }
      const cleanedCycle: TrainingCycle | undefined = trainingConfig.cycle
        ? {
            ...trainingConfig.cycle,
            slots: trainingConfig.cycle.slots.map((slot) =>
              slot.kind === 'template' && slot.templateId === templateId
                ? { id: slot.id, kind: 'rest' }
                : slot,
            ),
            updatedAt: new Date().toISOString(),
          }
        : undefined;
      const nextConfig: TrainingManagerConfig = {
        ...trainingConfig,
        templates: trainingConfig.templates.filter((t) => t.id !== templateId),
        ...(cleanedCycle ? { cycle: cleanedCycle } : {}),
        updatedAt: new Date().toISOString(),
      };
      return persistTrainingConfig(nextConfig, 'Séance personnalisée supprimée.');
    },
    [persistTrainingConfig, showNotice, trainingConfig],
  );

  const resetTrainingManagerDefaults = useCallback(async (): Promise<boolean> => {
    const uid = userRef.current?.uid ?? DEFAULT_OWNER_ID;
    const defaults = createDefaultTrainingManagerConfig(uid);
    return persistTrainingConfig(
      defaults,
      'Séances types, cycle et pool focus (32 exercices) restaurés.',
    );
  }, [persistTrainingConfig]);

  const updateTrainingCycle = useCallback(
    async (nextCycle: TrainingCycle, notice?: string): Promise<boolean> => {
      const nextConfig: TrainingManagerConfig = {
        ...trainingConfig,
        cycle: { ...nextCycle, updatedAt: new Date().toISOString() },
        updatedAt: new Date().toISOString(),
      };
      return persistTrainingConfig(nextConfig, notice ?? 'Cycle mis à jour.');
    },
    [persistTrainingConfig, trainingConfig],
  );

  const setCycleAdaptationMode = useCallback(
    async (mode: CycleAdaptationMode): Promise<boolean> => {
      const nextCycle: TrainingCycle = {
        ...trainingCycle,
        adaptationMode: mode,
        updatedAt: new Date().toISOString(),
      };
      return updateTrainingCycle(
        nextCycle,
        mode === 'auto'
          ? 'Mode auto-adaptatif activé (progression & récupération).'
          : 'Mode manuel activé (paramètres exacts de tes séances types).',
      );
    },
    [trainingCycle, updateTrainingCycle],
  );

  const assignTemplateToCycleDay = useCallback(
    async (dayIndex: number, slotPatch: Partial<CycleSlot>): Promise<boolean> => {
      const nextCycle = updateCycleSlot(trainingCycle, dayIndex, slotPatch);
      return updateTrainingCycle(nextCycle, `Jour ${dayIndex + 1} mis à jour dans le cycle.`);
    },
    [trainingCycle, updateTrainingCycle],
  );

  const appendTemplateToCycle = useCallback(
    async (templateId: string): Promise<boolean> => {
      if (trainingCycle.slots.length >= 28) {
        showNotice('Le cycle est limité à 28 jours maximum.');
        return false;
      }
      const nextCycle = addCycleSlot(trainingCycle, { kind: 'template', templateId });
      return updateTrainingCycle(
        nextCycle,
        `Séance ajoutée en Jour ${nextCycle.slots.length} du cycle.`,
      );
    },
    [showNotice, trainingCycle, updateTrainingCycle],
  );

  const swapCycleDays = useCallback(
    async (idxA: number, idxB: number): Promise<boolean> => {
      const nextCycle = swapCycleSlots(trainingCycle, idxA, idxB);
      return updateTrainingCycle(nextCycle, 'Jours du cycle permutés.');
    },
    [trainingCycle, updateTrainingCycle],
  );

  const moveCycleDay = useCallback(
    async (fromIdx: number, toIdx: number): Promise<boolean> => {
      const nextCycle = moveCycleSlot(trainingCycle, fromIdx, toIdx);
      return updateTrainingCycle(
        nextCycle,
        `Jour ${fromIdx + 1} déplacé en position ${toIdx + 1}.`,
      );
    },
    [trainingCycle, updateTrainingCycle],
  );

  const resizeCycle = useCallback(
    async (newLengthDays: number): Promise<boolean> => {
      const nextCycle = resizeTrainingCycle(trainingCycle, newLengthDays);
      return updateTrainingCycle(nextCycle, `Cycle ajusté à ${nextCycle.lengthDays} jours.`);
    },
    [trainingCycle, updateTrainingCycle],
  );

  const removeCycleDay = useCallback(
    async (dayIndex: number): Promise<boolean> => {
      if (trainingCycle.slots.length <= 3) {
        showNotice('Un cycle doit contenir au moins 3 jours.');
        return false;
      }
      const nextCycle = removeCycleSlot(trainingCycle, dayIndex);
      return updateTrainingCycle(nextCycle, `Cycle réduit à ${nextCycle.lengthDays} jours.`);
    },
    [showNotice, trainingCycle, updateTrainingCycle],
  );

  const setCycleTodayIndex = useCallback(
    async (dayIndex: number): Promise<boolean> => {
      const nextCycle = setTodayCycleDay(trainingCycle, dayIndex, getTodayIsoDate());
      return updateTrainingCycle(nextCycle, `Aujourd’hui aligné sur le Jour ${dayIndex + 1}.`);
    },
    [trainingCycle, updateTrainingCycle],
  );

  const optimizeCycle = useCallback(async (): Promise<boolean> => {
    const nextCycle = optimizeTrainingCycle(
      trainingCycle,
      trainingConfig.templates,
      climbingLogs,
    );
    return updateTrainingCycle(nextCycle, 'Cycle optimisé pour espacer Push / Pull / Escalade.');
  }, [climbingLogs, trainingConfig.templates, trainingCycle, updateTrainingCycle]);

  const previewCycleRefresh = useCallback(
    (options?: { forceDeload?: boolean }): CycleRefreshPreview => {
      return computeNextCycleBaseline({
        currentBaseline: activeCycleBaseline,
        templates: trainingConfig.templates,
        catalog: EXERCISE_CATALOG,
        profile,
        completedSessions: workoutSessions.filter((s) => Boolean(s.completedAt)),
        climbingLogs,
        tendonCheckins,
        equipmentProfile: activeEquipmentProfile,
        forceDeload: options?.forceDeload,
        nextGeneration: (trainingCycle.cycleGeneration ?? 1) + 1,
      });
    },
    [
      activeCycleBaseline,
      activeEquipmentProfile,
      climbingLogs,
      profile,
      tendonCheckins,
      trainingConfig.templates,
      trainingCycle.cycleGeneration,
      workoutSessions,
    ],
  );

  const syncProfileDeloadFlag = useCallback(
    async (isDeload: boolean): Promise<void> => {
      if (profile.deloadActive === isDeload) return;
      const now = new Date().toISOString();
      const nextProfile: AthleteProfile = {
        ...profile,
        deloadActive: isDeload,
        ...(isDeload ? { weeksSinceDeload: 0 } : {}),
        updatedAt: now,
      };
      setProfile(nextProfile);
      const activeUser = userRef.current;
      if (activeUser) {
        await writeProfileInternal(activeUser.uid, {
          ...nextProfile,
          id: activeUser.uid,
          ownerId: activeUser.uid,
        });
      }
    },
    [profile, writeProfileInternal],
  );

  const applyCycleRefresh = useCallback(
    async (preview: CycleRefreshPreview, selectedKeys?: string[]): Promise<boolean> => {
      const selectedSet = selectedKeys ? new Set(selectedKeys) : undefined;
      const nextCycle = applyCycleBaselineRefresh(
        trainingCycle,
        activeCycleBaseline,
        preview.nextBaseline,
        selectedSet,
      );
      const ok = await updateTrainingCycle(
        nextCycle,
        preview.nextBaseline.isDeload
          ? 'Cycle Deload appliqué (-15 % charge / -40 % volume).'
          : 'Cycle actualisé selon tes performances récentes.',
      );
      if (ok) {
        await syncProfileDeloadFlag(preview.nextBaseline.isDeload);
      }
      return ok;
    },
    [activeCycleBaseline, syncProfileDeloadFlag, trainingCycle, updateTrainingCycle],
  );

  const revertCycleToPreviousBaseline = useCallback(async (): Promise<boolean> => {
    if (!trainingCycle.previousBaseline) {
      showNotice('Aucune base précédente disponible à restaurer.');
      return false;
    }
    const prevLabel = trainingCycle.previousBaseline.label;
    const prevIsDeload = trainingCycle.previousBaseline.isDeload;
    const nextCycle = revertToPreviousCycleBaseline(trainingCycle);
    const ok = await updateTrainingCycle(nextCycle, `Base précédente restaurée (${prevLabel}).`);
    if (ok) {
      await syncProfileDeloadFlag(prevIsDeload);
    }
    return ok;
  }, [showNotice, syncProfileDeloadFlag, trainingCycle, updateTrainingCycle]);

  const value: TrainingContextValue = {
    user,
    authLoading,
    authError,
    isEmbeddedIframe,
    isAuthenticated: Boolean(user),
    needsSyncBanner: !user && !authLoading,
    signInWithGoogle,
    signOutUser,

    theme,
    toggleTheme,

    profile,
    bodyweightLogs,
    goals,
    equipmentProfiles,
    activeEquipmentProfile,
    catalog: EXERCISE_CATALOG,
    preferences,
    weeklySchedule,
    climbingLogs,
    tendonCheckins,
    workoutSessions,
    personalRecords,
    aiHistory,

    todaySession,
    todayCompletedSessionsCount,
    todayPlannedType,
    trainingCycle,
    todayCycleInfo,
    activeCheckin,
    deloadStatus,
    tendonSummary,
    lifetimeStats,

    aiKeyStatus,
    refreshAiKeyStatus,
    saveAiApiKey,

    trainingConfig,
    activeExerciseIds: trainingConfig.activeExerciseIds,
    workoutTemplates: trainingConfig.templates,
    toggleActiveExercise,
    saveWorkoutTemplate,
    deleteWorkoutTemplate,
    resetTrainingManagerDefaults,

    updateTrainingCycle,
    setCycleAdaptationMode,
    assignTemplateToCycleDay,
    appendTemplateToCycle,
    swapCycleDays,
    moveCycleDay,
    resizeCycle,
    removeCycleDay,
    setCycleTodayIndex,
    optimizeCycle,

    activeCycleBaseline,
    hasPreviousCycleBaseline: Boolean(trainingCycle.previousBaseline),
    previousCycleBaselineLabel: trainingCycle.previousBaseline?.label,
    previewCycleRefresh,
    applyCycleRefresh,
    revertCycleToPreviousBaseline,

    updateProfile,
    switchBlock,
    switchEquipmentProfile,
    saveCustomEquipmentProfile,
    toggleBonusSession,
    regenerateSchedule,
    swapDays,
    overrideDayAndReplan,
    triggerDeload,
    snoozeDeload,
    skipDeloadReset,
    logClimbing,
    logBodyweight,
    updateGoal,
    submitCheckin,
    setExercisePreference,
    swapExerciseForToday,
    saveWorkoutSession,
    completeWorkoutSession,
    addPersonalRecord,
    resetTrainingHistory,
    exportBackupJson,
    importBackupJson,
    getIdToken,
    recordAiEntry,
    applyAiActions,
    undoAiActions,
    lastNotice,
    clearNotice,
  };

  return (
    <TrainingContext.Provider value={value}>{children}</TrainingContext.Provider>
  );
}

export function useTraining(): TrainingContextValue {
  const context = useContext(TrainingContext);
  if (!context) {
    throw new Error('useTraining doit être utilisé à l’intérieur de TrainingProvider.');
  }
  return context;
}
