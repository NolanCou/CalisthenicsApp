import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  BatteryCharging,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Dumbbell,
  Layers,
  Luggage,
  Minus,
  Moon,
  Play,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Timer,
  TrendingUp,
  Zap,
} from 'lucide-react';
import {
  applyExpressModeToSession,
  generateWarmupSets,
  generateWorkoutSession,
  getProgrammingPhase,
  getSessionTitle,
  getWarmupZonesForSession,
  type TrainableSessionType,
} from '../domain/index.js';
import type {
  AbsFinisherMode,
  Exercise,
  PlannedExerciseBlock,
  SessionFeedback,
  WorkoutSession,
  WorkoutSet,
} from '../domain/schemas.js';
import { useTraining } from '../lib/training-store.tsx';
import { unlockAudio } from '../lib/audio-wakelock.ts';
import { Badge, Button, Card, Sheet } from '../components/ui/Primitives.tsx';
import {
  BLOCK_LABELS,
  READINESS_LABELS,
  SECTION_LABELS,
  formatWeightKg,
} from '../components/ui/domain-labels.ts';
import { CheckInCard } from '../components/workout/CheckInCard.tsx';
import { LiveSetRow } from '../components/workout/LiveSetRow.tsx';
import { RestTimerBar } from '../components/workout/RestTimerBar.tsx';
import { IsometricTimerModal } from '../components/workout/IsometricTimerModal.tsx';
import {
  CircuitIntervalModal,
  type CircuitStationItem,
} from '../components/workout/CircuitIntervalModal.tsx';
import { ExerciseSheet, type ExerciseSheetTab } from '../components/workout/ExerciseSheet.tsx';
import { WorkoutSummaryView } from '../components/workout/WorkoutSummaryView.tsx';
import { AiWorkoutLogSheet } from '../components/workout/AiWorkoutLogSheet.tsx';

type WorkoutPhase = 'lobby' | 'active' | 'summary' | 'completed';
type AddExerciseFilter = 'all' | 'push' | 'pull' | 'skill' | 'core_prehab';

interface WorkoutPageProps {
  preselectedTemplateId?: string | null;
  onConsumePreselectedTemplate?: () => void;
  onNavigateVideoAnalysis: (exerciseId: string) => void;
  onNavigateSetup: () => void;
  onNavigateWorkoutManager?: () => void;
  onNavigateProgress: () => void;
  onNavigateCoach?: () => void;
}

const ADD_EXERCISE_FILTERS: Array<{ value: AddExerciseFilter; label: string }> = [
  { value: 'all', label: 'Tous' },
  { value: 'push', label: 'Push' },
  { value: 'pull', label: 'Pull' },
  { value: 'skill', label: 'HS / Statique' },
  { value: 'core_prehab', label: 'Core & Préhab' },
];

function formatElapsedMmSs(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

function resolveSectionForExercise(exercise: Exercise): PlannedExerciseBlock['section'] {
  if (exercise.movementPattern === 'warmup') return 'warmup';
  if (exercise.movementPattern === 'balance_hs') return 'handstand_fresh';
  if (
    exercise.movementPattern === 'core_compression' ||
    exercise.movementPattern === 'prehab_joint'
  ) {
    return 'accessory_core_prehab';
  }
  return 'main';
}

function matchesAddFilter(exercise: Exercise, filter: AddExerciseFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'push') {
    return (
      exercise.movementPattern === 'horizontal_push_dyn' ||
      exercise.movementPattern === 'horizontal_push_iso' ||
      exercise.movementPattern === 'vertical_push' ||
      exercise.movementPattern === 'weighted_dip_push'
    );
  }
  if (filter === 'pull') {
    return (
      exercise.movementPattern === 'explosive_pull' ||
      exercise.movementPattern === 'vertical_pull' ||
      exercise.movementPattern === 'front_lever_pull'
    );
  }
  if (filter === 'skill') {
    return (
      exercise.movementPattern === 'balance_hs' ||
      exercise.movementPattern === 'horizontal_push_iso' ||
      exercise.movementPattern === 'front_lever_pull'
    );
  }
  return (
    exercise.movementPattern === 'core_compression' ||
    exercise.movementPattern === 'prehab_joint' ||
    exercise.movementPattern === 'warmup'
  );
}

export function WorkoutPage({
  preselectedTemplateId,
  onConsumePreselectedTemplate,
  onNavigateVideoAnalysis,
  onNavigateSetup,
  onNavigateWorkoutManager,
  onNavigateProgress,
  onNavigateCoach,
}: WorkoutPageProps) {
  const {
    user,
    aiKeyStatus,
    getIdToken,
    profile,
    equipmentProfiles,
    activeEquipmentProfile,
    catalog,
    activeExerciseIds,
    workoutTemplates,
    trainingCycle,
    todayCycleInfo,
    activeCycleBaseline,
    todayCompletedSessionsCount,
    preferences,
    climbingLogs,
    tendonCheckins,
    workoutSessions,
    todaySession,
    activeCheckin,
    deloadStatus,
    theme,
    toggleTheme,
    switchEquipmentProfile,
    submitCheckin,
    logClimbing,
    toggleActiveExercise,
    swapExerciseForToday,
    assignTemplateToCycleDay,
    saveWorkoutTemplate,
    completeWorkoutSession,
  } = useTraining();

  const [phase, setPhase] = useState<WorkoutPhase>('lobby');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [pickerScope, setPickerScope] = useState<'cycle' | 'all'>('all');
  const [absFinisherMode, setAbsFinisherMode] = useState<AbsFinisherMode>('none');
  const [draftSession, setDraftSession] = useState<WorkoutSession | null>(todaySession);
  const [expressMode, setExpressMode] = useState(false);
  const preExpressRef = useRef<WorkoutSession | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const [activeExerciseIndex, setActiveExerciseIndex] = useState(0);
  const [circuitRoundIdx, setCircuitRoundIdx] = useState(0);
  const [showWarmupsMap, setShowWarmupsMap] = useState<Record<string, boolean>>({});
  const [showPreviewWarmupDetails, setShowPreviewWarmupDetails] = useState(false);
  const [showActiveWarmupDetails, setShowActiveWarmupDetails] = useState(false);
  const [showAiLogSheet, setShowAiLogSheet] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const timerStartRef = useRef<number | null>(null);

  const [showEquipSheet, setShowEquipSheet] = useState(false);
  const [showCheckinSheet, setShowCheckinSheet] = useState(false);
  const [showAddSheet, setShowAddSheet] = useState(false);
  const [addSearch, setAddSearch] = useState('');
  const [addFilter, setAddFilter] = useState<AddExerciseFilter>('all');
  const [poolOnlyInAdd, setPoolOnlyInAdd] = useState(true);
  const [showCircuitModal, setShowCircuitModal] = useState(false);

  const [sheetState, setSheetState] = useState<{
    exercise: Exercise;
    tab: ExerciseSheetTab;
  } | null>(null);

  const [restTimer, setRestTimer] = useState<{
    seconds: number;
    label: string;
    key: number;
  } | null>(null);

  const [isoModal, setIsoModal] = useState<{
    blockIndex: number;
    setId: string;
    exerciseName: string;
    targetSec: number;
  } | null>(null);

  const [cycleReplacedToday, setCycleReplacedToday] = useState(false);
  const [durationMin, setDurationMin] = useState<number>(60);
  const [feedback, setFeedback] = useState<SessionFeedback>('calibrated');
  const [sessionNotes, setSessionNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const catalogMap = useMemo(() => new Map(catalog.map((ex) => [ex.id, ex])), [catalog]);
  const activePoolSet = useMemo(() => new Set(activeExerciseIds), [activeExerciseIds]);
  const latestClimbingLog = useMemo(() => {
    if (climbingLogs.length === 0) return null;
    return climbingLogs.slice().sort((a, b) => b.loggedAt.localeCompare(a.loggedAt))[0];
  }, [climbingLogs]);

  const cycleTemplateIdSet = useMemo(() => {
    const ids = new Set<string>();
    for (const slot of trainingCycle.slots) {
      if (slot.kind === 'template' && slot.templateId) {
        ids.add(slot.templateId);
      }
    }
    return ids;
  }, [trainingCycle.slots]);

  const visiblePickerTemplates = useMemo(() => {
    const list =
      pickerScope === 'cycle'
        ? workoutTemplates.filter((t) => cycleTemplateIdSet.has(t.id))
        : workoutTemplates;
    return list.length > 0 ? list : workoutTemplates;
  }, [pickerScope, workoutTemplates, cycleTemplateIdSet]);

  // Accept cross-tab template launch requests (e.g. from Setup Manager or post-climbing abs CTA).
  useEffect(() => {
    if (!preselectedTemplateId) return;
    const tpl = workoutTemplates.find((t) => t.id === preselectedTemplateId);
    if (tpl) {
      setSelectedTemplateId(tpl.id);
      setAbsFinisherMode('none');
      setExpressMode(false);
      setCycleReplacedToday(false);
      setElapsedSeconds(0);
      timerStartRef.current = null;
      setPhase('lobby');
    }
    onConsumePreselectedTemplate?.();
  }, [preselectedTemplateId, workoutTemplates, onConsumePreselectedTemplate]);

  const selectedTemplate = useMemo(
    () => (selectedTemplateId ? workoutTemplates.find((t) => t.id === selectedTemplateId) : undefined),
    [selectedTemplateId, workoutTemplates],
  );

  // Synchronize draft session while in lobby (avoid wiping live sets or completed summary!).
  useEffect(() => {
    if (phase !== 'lobby') return;

    let base: WorkoutSession | null = null;
    if (selectedTemplate) {
      base = generateWorkoutSession({
        id: `session-${new Date().toISOString().slice(0, 10)}-${selectedTemplate.id}`,
        ownerId: profile.ownerId,
        scheduledDate: new Date().toISOString().slice(0, 10),
        sessionType: selectedTemplate.baseSessionType,
        profile,
        equipmentProfile: activeEquipmentProfile,
        catalog,
        preferences,
        pastSessions: workoutSessions,
        recentCheckins: tendonCheckins,
        recentClimbingLogs: climbingLogs,
        activeCheckin,
        template: selectedTemplate,
        activeExerciseIds,
        absFinisherMode: selectedTemplate.category === 'abs' ? 'none' : absFinisherMode,
        autoAdapt: trainingCycle.adaptationMode === 'auto',
        cycleBaseline: activeCycleBaseline,
      });
    } else if (absFinisherMode === 'none' && todaySession) {
      base = todaySession;
    } else if (todayCycleInfo.template) {
      base = generateWorkoutSession({
        id: `session-${new Date().toISOString().slice(0, 10)}-${todayCycleInfo.template.id}`,
        ownerId: profile.ownerId,
        scheduledDate: new Date().toISOString().slice(0, 10),
        sessionType: todayCycleInfo.template.baseSessionType,
        profile,
        equipmentProfile: activeEquipmentProfile,
        catalog,
        preferences,
        pastSessions: workoutSessions,
        recentCheckins: tendonCheckins,
        recentClimbingLogs: climbingLogs,
        activeCheckin,
        template: todayCycleInfo.template,
        activeExerciseIds,
        absFinisherMode,
        autoAdapt: trainingCycle.adaptationMode === 'auto',
        cycleBaseline: activeCycleBaseline,
      });
    }

    if (base && expressMode) {
      preExpressRef.current = base;
      setDraftSession(applyExpressModeToSession(base));
      setDurationMin(40);
    } else {
      preExpressRef.current = null;
      setDraftSession(base);
      setDurationMin(base?.durationMin ?? (base?.sessionType === 'bonus_6' ? 50 : 75));
    }
    setActiveExerciseIndex(0);
    setCircuitRoundIdx(0);
  }, [
    phase,
    selectedTemplate,
    todayCycleInfo.template,
    todaySession,
    expressMode,
    absFinisherMode,
    profile,
    activeEquipmentProfile,
    catalog,
    activeExerciseIds,
    preferences,
    workoutSessions,
    tendonCheckins,
    climbingLogs,
    activeCheckin,
    trainingCycle.adaptationMode,
    activeCycleBaseline,
  ]);

  // Live elapsed timer during active workout.
  useEffect(() => {
    if (phase !== 'active') return;
    if (timerStartRef.current === null) {
      timerStartRef.current = Date.now() - elapsedSeconds * 1000;
    }
    const interval = window.setInterval(() => {
      if (timerStartRef.current !== null) {
        setElapsedSeconds(Math.floor((Date.now() - timerStartRef.current) / 1000));
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [phase, elapsedSeconds]);

  const isVacation =
    activeEquipmentProfile.presetType === 'vacation_bar_only' ||
    activeEquipmentProfile.presetType === 'vacation_none';

  const activeSessionType: TrainableSessionType | null =
    selectedTemplate?.baseSessionType ?? todayCycleInfo.template?.baseSessionType ?? todaySession?.sessionType ?? null;

  const isOverridingPlanned =
    Boolean(selectedTemplate) &&
    selectedTemplate?.id !== todayCycleInfo.template?.id &&
    !selectedTemplate?.category?.match(/abs|explore/);

  const readinessMeta = activeCheckin
    ? READINESS_LABELS[activeCheckin.computedMode]
    : null;

  const warmupInfo = useMemo(() => {
    if (!draftSession) return { zones: [] as string[], warmupBlocks: [] as PlannedExerciseBlock[] };
    return getWarmupZonesForSession(draftSession.exercises, catalogMap, draftSession.sessionType);
  }, [draftSession, catalogMap]);

  const mainExerciseIndices = useMemo(() => {
    if (!draftSession) return [] as number[];
    const nonWarmup = draftSession.exercises
      .map((blk, idx) => ({ blk, idx }))
      .filter(({ blk }) => blk.section !== 'warmup')
      .map(({ idx }) => idx);
    return nonWarmup.length > 0 ? nonWarmup : draftSession.exercises.map((_, idx) => idx);
  }, [draftSession]);

  const allWarmupsDone = useMemo(() => {
    if (!draftSession || warmupInfo.warmupBlocks.length === 0) return false;
    const allSets = warmupInfo.warmupBlocks.flatMap((blk) => blk.sets);
    return allSets.length > 0 && allSets.every((s) => Boolean(s.completedAt));
  }, [draftSession, warmupInfo.warmupBlocks]);

  const { completedSetsCount, totalWorkingSetsCount, cleanSetsCount } = useMemo(() => {
    if (!draftSession) return { completedSetsCount: 0, totalWorkingSetsCount: 0, cleanSetsCount: 0 };
    let done = 0;
    let total = 0;
    let clean = 0;
    for (const blk of draftSession.exercises) {
      if (blk.section === 'warmup' && mainExerciseIndices.length < draftSession.exercises.length) {
        continue;
      }
      for (const s of blk.sets) {
        if (s.isWarmup) continue;
        total += 1;
        if (s.completedAt) {
          done += 1;
          if (s.isClean) clean += 1;
        }
      }
    }
    return { completedSetsCount: done, totalWorkingSetsCount: total, cleanSetsCount: clean };
  }, [draftSession, mainExerciseIndices.length]);

  const cleanRatePct =
    completedSetsCount > 0 ? Math.round((cleanSetsCount / completedSetsCount) * 100) : null;
  const overallProgressPct =
    totalWorkingSetsCount > 0 ? Math.round((completedSetsCount / totalWorkingSetsCount) * 100) : 0;

  const filteredCatalogToAdd = useMemo(() => {
    const q = addSearch.trim().toLowerCase();
    return catalog.filter((ex) => {
      if (poolOnlyInAdd && !activePoolSet.has(ex.id)) return false;
      if (!matchesAddFilter(ex, addFilter)) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        ex.shortName.toLowerCase().includes(q) ||
        (ex.standardName?.toLowerCase().includes(q) ?? false) ||
        ex.primaryMuscles.some((m) => m.toLowerCase().includes(q))
      );
    });
  }, [catalog, poolOnlyInAdd, activePoolSet, addSearch, addFilter]);

  function handleToggleAllWarmupsDone() {
    unlockAudio();
    const markDone = !allWarmupsDone;
    const nowIso = new Date().toISOString();
    setDraftSession((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        exercises: prev.exercises.map((blk) =>
          blk.section !== 'warmup'
            ? blk
            : {
                ...blk,
                sets: blk.sets.map((s) => ({
                  ...s,
                  completedAt: markDone ? nowIso : undefined,
                  actualLoadKg: s.actualLoadKg ?? s.targetLoadKg,
                  actualRepsOrSec: s.actualRepsOrSec ?? s.targetRepsOrSec,
                })),
              },
        ),
        startedAt: prev.startedAt ?? nowIso,
        updatedAt: nowIso,
      };
    });
  }

  function handleStartWorkout(startAtIndex?: number) {
    if (!draftSession) {
      setSelectedTemplateId('tpl-pull-force');
      return;
    }
    unlockAudio();
    if (!draftSession.startedAt) {
      setDraftSession({ ...draftSession, startedAt: new Date().toISOString() });
    }
    timerStartRef.current = Date.now() - elapsedSeconds * 1000;
    const targetIdx = startAtIndex ?? mainExerciseIndices[0] ?? 0;
    setActiveExerciseIndex(Math.min(targetIdx, Math.max(0, draftSession.exercises.length - 1)));
    setPhase('active');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }

  function handleToggleExpress() {
    if (!draftSession) return;
    if (!expressMode) {
      preExpressRef.current = draftSession;
      setDraftSession(applyExpressModeToSession(draftSession));
      setDurationMin(40);
      setExpressMode(true);
    } else {
      if (preExpressRef.current) {
        setDraftSession(preExpressRef.current);
      }
      setDurationMin(draftSession.sessionType === 'bonus_6' ? 50 : 75);
      setExpressMode(false);
    }
  }

  async function handleReplaceTodayInCycle() {
    if (!selectedTemplate) return;
    await assignTemplateToCycleDay(todayCycleInfo.dayIndex, {
      kind: 'template',
      templateId: selectedTemplate.id,
      unavailable: false,
    });
    setCycleReplacedToday(true);
  }

  function updateSet(blockIndex: number, setId: string, patch: Partial<WorkoutSet>) {
    setDraftSession((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        exercises: prev.exercises.map((block, idx) =>
          idx !== blockIndex
            ? block
            : { ...block, sets: block.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)) },
        ),
        startedAt: prev.startedAt ?? new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    });
  }

  function handleCompleteToggle(
    blockIndex: number,
    set: WorkoutSet,
    exercise: Exercise,
    nextCompleted: boolean,
  ) {
    unlockAudio();
    if (nextCompleted && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(12);
      } catch {
        // Ignore vibration permission errors on browsers without support.
      }
    }
    updateSet(blockIndex, set.id, {
      completedAt: nextCompleted ? new Date().toISOString() : undefined,
      actualLoadKg: set.actualLoadKg ?? set.targetLoadKg,
      actualRepsOrSec: set.actualRepsOrSec ?? set.targetRepsOrSec,
    });
    if (nextCompleted && set.restSec > 0) {
      setRestTimer({
        seconds: set.restSec,
        label: `Repos — ${exercise.shortName}`,
        key: Date.now(),
      });
    }
  }

  function handleToggleAllSetsForBlock(blockIndex: number, markDone: boolean) {
    unlockAudio();
    if (markDone && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(12);
      } catch {
        // Ignore vibration permission errors on browsers without support.
      }
    }
    const nowIso = new Date().toISOString();
    setDraftSession((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        exercises: prev.exercises.map((blk, idx) =>
          idx !== blockIndex
            ? blk
            : {
                ...blk,
                sets: blk.sets.map((s) =>
                  s.isWarmup
                    ? s
                    : {
                        ...s,
                        completedAt: markDone ? s.completedAt ?? nowIso : undefined,
                        actualLoadKg: s.actualLoadKg ?? s.targetLoadKg,
                        actualRepsOrSec: s.actualRepsOrSec ?? s.targetRepsOrSec,
                      },
                ),
              },
        ),
        startedAt: prev.startedAt ?? nowIso,
        updatedAt: nowIso,
      };
    });
  }

  function handleAddSet(blockIndex: number) {
    setDraftSession((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        exercises: prev.exercises.map((blk, idx) => {
          if (idx !== blockIndex || blk.sets.length >= 12) return blk;
          const working = blk.sets.filter((s) => !s.isWarmup);
          const ref = working[working.length - 1] ?? blk.sets[blk.sets.length - 1];
          const newSet: WorkoutSet = {
            id: `set-extra-${blk.exerciseId}-${Date.now()}`,
            exerciseId: blk.exerciseId,
            setOrder: blk.sets.length + 1,
            isWarmup: false,
            targetLoadKg: ref?.targetLoadKg ?? 0,
            targetRepsOrSec: ref?.targetRepsOrSec ?? 5,
            tempoOrPauseTag: ref?.tempoOrPauseTag ?? 'standard',
            isClean: true,
            restSec: ref?.restSec ?? 120,
          };
          return { ...blk, sets: [...blk.sets, newSet] };
        }),
        updatedAt: new Date().toISOString(),
      };
    });
  }

  function handleRemoveSet(blockIndex: number) {
    setDraftSession((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        exercises: prev.exercises.map((blk, idx) => {
          if (idx !== blockIndex) return blk;
          const working = blk.sets.filter((s) => !s.isWarmup);
          if (working.length <= 1) return blk;
          const lastWorkingUnfinished = [...blk.sets]
            .reverse()
            .find((s) => !s.isWarmup && !s.completedAt);
          const removeId = lastWorkingUnfinished?.id ?? working[working.length - 1].id;
          return {
            ...blk,
            sets: blk.sets
              .filter((s) => s.id !== removeId)
              .map((s, i) => ({ ...s, setOrder: i + 1 })),
          };
        }),
        updatedAt: new Date().toISOString(),
      };
    });
  }

  function handleSwapExerciseLocal(fromId: string, toId: string) {
    const replacement = catalogMap.get(toId);
    if (!replacement) return;
    swapExerciseForToday(fromId, toId);
    setDraftSession((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        exercises: prev.exercises.map((blk) => {
          if (blk.exerciseId !== fromId) return blk;
          return {
            ...blk,
            exerciseId: replacement.id,
            originalExerciseId: blk.originalExerciseId ?? fromId,
            substitutedReason: `Remplacé manuellement par ${replacement.shortName}.`,
            sets: blk.sets.map((s) => ({
              ...s,
              exerciseId: replacement.id,
              targetLoadKg: replacement.metricType === 'weighted_reps' ? s.targetLoadKg : 0,
              targetRepsOrSec:
                replacement.metricType === 'isometric_sec' ? replacement.repRangeMin : s.targetRepsOrSec,
            })),
          };
        }),
        updatedAt: new Date().toISOString(),
      };
    });
  }

  function handleRemoveExerciseToday(exerciseId: string) {
    setDraftSession((prev) => {
      if (!prev || prev.exercises.length <= 1) return prev;
      const next = prev.exercises.filter((blk) => blk.exerciseId !== exerciseId);
      setActiveExerciseIndex((curr) => Math.min(curr, Math.max(0, next.length - 1)));
      return { ...prev, exercises: next, updatedAt: new Date().toISOString() };
    });
  }

  function handleAppendFreeExercise(exercise: Exercise) {
    setDraftSession((prev) => {
      if (!prev || prev.exercises.length >= 16) return prev;
      const newSets: WorkoutSet[] = Array.from({ length: exercise.defaultSets }, (_, i) => ({
        id: `set-free-${exercise.id}-${Date.now()}-${i + 1}`,
        exerciseId: exercise.id,
        setOrder: i + 1,
        isWarmup: false,
        targetLoadKg: 0,
        targetRepsOrSec: exercise.repRangeMin,
        tempoOrPauseTag: exercise.metricType === 'isometric_sec' ? 'strict_iso' : 'standard',
        isClean: true,
        restSec: exercise.defaultRestSec,
      }));
      const newBlock: PlannedExerciseBlock = {
        exerciseId: exercise.id,
        section: resolveSectionForExercise(exercise),
        progressionCue: 'Ajouté librement pour cette séance.',
        sets: newSets,
      };
      const nextExercises = [...prev.exercises, newBlock];
      if (phase === 'active') {
        setActiveExerciseIndex(nextExercises.length - 1);
      }
      return { ...prev, exercises: nextExercises, updatedAt: new Date().toISOString() };
    });
    setShowAddSheet(false);
    setAddSearch('');
  }

  function handleGoToSummary() {
    setRestTimer(null);
    const elapsedMins = Math.floor(elapsedSeconds / 60);
    if (elapsedMins >= 5) {
      setDurationMin(Math.min(180, Math.round(elapsedMins / 5) * 5));
    }
    setPhase('summary');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }

  async function handleSaveComplete() {
    if (!draftSession) return;
    setSaving(true);
    try {
      const ok = await completeWorkoutSession(
        {
          ...draftSession,
          durationMin,
          notes: sessionNotes.trim() || undefined,
          postFeedback: feedback,
        },
        feedback,
        sessionNotes.trim() || undefined,
      );
      if (ok) {
        setRestTimer(null);
        setPhase('completed');
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }
    } finally {
      setSaving(false);
    }
  }

  const activeBlock = draftSession?.exercises[activeExerciseIndex] ?? null;
  const activeExercise = activeBlock ? catalogMap.get(activeBlock.exerciseId) ?? null : null;

  return (
    <div id="workout-page" className="space-y-4">
      {/* Phase 1: Clean Lobby / Launch Screen */}
      {phase === 'lobby' ? (
        <>
          <header className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-widest" style={{ color: 'var(--accent)' }}>
                Séance guidée
              </p>
              <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight" style={{ color: 'var(--ink)' }}>
                Entraînement
              </h1>
            </div>
            <button
              id="workout-theme-toggle-btn"
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Passer en mode clair plein soleil' : 'Passer en mode sombre'}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            >
              {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
            </button>
          </header>

          {/* Compact context pills */}
          <div className="flex flex-wrap gap-2">
            <button
              id="workout-equipment-pill"
              type="button"
              onClick={() => setShowEquipSheet(true)}
              className="inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border px-3 text-xs font-bold"
              style={{
                backgroundColor: isVacation ? 'var(--warn-soft)' : 'var(--surface)',
                borderColor: isVacation ? 'var(--warn)' : 'var(--border)',
                color: isVacation ? 'var(--warn)' : 'var(--ink-secondary)',
              }}
            >
              {isVacation ? <Luggage size={14} /> : <Dumbbell size={14} style={{ color: 'var(--skill)' }} />}
              {activeEquipmentProfile.name}
            </button>

            <button
              id="workout-checkin-pill"
              type="button"
              onClick={() => setShowCheckinSheet(true)}
              className="inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border px-3 text-xs font-bold"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                color: readinessMeta ? 'var(--ink)' : 'var(--muted)',
              }}
            >
              <TrendingUp size={14} style={{ color: 'var(--accent)' }} />
              {readinessMeta ? readinessMeta.label : 'Check-in 10 s'}
            </button>
          </div>

          {profile.deloadActive || deloadStatus.shouldRecommendDeload ? (
            <div
              id="workout-deload-banner"
              className="flex items-start gap-2.5 rounded-2xl border p-3 text-xs font-semibold leading-snug"
              style={{
                backgroundColor: profile.deloadActive ? 'var(--skill-soft)' : 'var(--warn-soft)',
                borderColor: profile.deloadActive ? 'var(--skill)' : 'var(--warn)',
                color: profile.deloadActive ? 'var(--skill)' : 'var(--warn)',
              }}
            >
              <BatteryCharging size={17} className="mt-0.5 shrink-0" />
              <span>
                {profile.deloadActive
                  ? 'Semaine de décharge active : volume allégé (-40 %), focus technique.'
                  : deloadStatus.message}
              </span>
            </div>
          ) : null}

          {/* Main launch card */}
          <Card id="workout-launch-card" className="surface-card space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={isOverridingPlanned ? 'warn' : 'accent'}>
                    {isOverridingPlanned
                      ? `Hors cycle (prévu : ${todayCycleInfo.template?.shortName ?? todayCycleInfo.label})`
                      : `Jour ${todayCycleInfo.dayIndex + 1}/${trainingCycle.slots.length} • ${BLOCK_LABELS[profile.activeBlock].shortLabel}`}
                  </Badge>
                  <Badge tone={activeCycleBaseline.isDeload ? 'warn' : 'ok'}>
                    {activeCycleBaseline.isDeload ? 'Deload actif' : activeCycleBaseline.label}
                  </Badge>
                  {todayCompletedSessionsCount > 0 ? (
                    <span id="workout-today-done-badge" className="inline-flex">
                      <Badge tone="ok">
                        ✓ {todayCompletedSessionsCount} séance{todayCompletedSessionsCount > 1 ? 's' : ''} faite{todayCompletedSessionsCount > 1 ? 's' : ''} aujourd’hui
                      </Badge>
                    </span>
                  ) : null}
                  <Badge tone="neutral">
                    {getProgrammingPhase(workoutSessions.filter((s) => Boolean(s.completedAt)).length).label}
                  </Badge>
                  {expressMode ? <Badge tone="skill">Express ~40 min</Badge> : null}
                </div>
                <h2 className="mt-2 text-xl font-extrabold tracking-tight" style={{ color: 'var(--ink)' }}>
                  {draftSession
                    ? draftSession.title
                    : activeSessionType
                      ? getSessionTitle(activeSessionType, profile.bonusModule)
                      : 'Repos prévu aujourd’hui'}
                </h2>
                <p className="mt-0.5 text-[11px] font-medium" style={{ color: 'var(--muted)' }}>
                  {activeCycleBaseline.isDeload
                    ? 'Base Deload active : volume allégé (-40 %) et charges -15 %.'
                    : 'Base de cycle stable — actualisable à la demande dans Setup → Cycle.'}
                </p>
                {draftSession ? (
                  <p className="mt-1 text-xs font-medium" style={{ color: 'var(--muted)' }}>
                    {draftSession.exercises.length} exercices •{' '}
                    <span className="font-mono-num">{totalWorkingSetsCount}</span> séries de travail • ~
                    {durationMin} min
                  </p>
                ) : (
                  <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                    Journée de récupération dans ton cycle. Choisis une séance ci-dessous si tu veux quand même t’entraîner.
                  </p>
                )}
              </div>
              {draftSession ? (
                <button
                  id="workout-express-toggle-btn"
                  type="button"
                  aria-pressed={expressMode}
                  onClick={handleToggleExpress}
                  className="flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-2xl border px-3 text-xs font-extrabold transition-colors"
                  style={{
                    backgroundColor: expressMode ? 'var(--skill)' : 'var(--surface-elevated)',
                    borderColor: expressMode ? 'var(--skill)' : 'var(--border)',
                    color: expressMode ? '#0b0d10' : 'var(--ink-secondary)',
                  }}
                >
                  <Zap size={14} />
                  Express
                </button>
              ) : null}
            </div>

            {/* Unified Session Picker */}
            <div className="space-y-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                    Choisir une séance
                  </p>
                  <div className="flex gap-1">
                    <button
                      id="workout-picker-scope-cycle"
                      type="button"
                      aria-pressed={pickerScope === 'cycle'}
                      onClick={() => setPickerScope('cycle')}
                      className="min-h-[48px] rounded-xl border px-2.5 text-[10px] font-extrabold transition-colors"
                      style={{
                        backgroundColor: pickerScope === 'cycle' ? 'var(--accent)' : 'var(--surface-muted)',
                        borderColor: pickerScope === 'cycle' ? 'var(--accent)' : 'var(--border)',
                        color: pickerScope === 'cycle' ? 'var(--accent-ink)' : 'var(--muted)',
                      }}
                    >
                      Mon cycle
                    </button>
                    <button
                      id="workout-picker-scope-all"
                      type="button"
                      aria-pressed={pickerScope === 'all'}
                      onClick={() => setPickerScope('all')}
                      className="min-h-[48px] rounded-xl border px-2.5 text-[10px] font-extrabold transition-colors"
                      style={{
                        backgroundColor: pickerScope === 'all' ? 'var(--skill)' : 'var(--surface-muted)',
                        borderColor: pickerScope === 'all' ? 'var(--skill)' : 'var(--border)',
                        color: pickerScope === 'all' ? '#090b0e' : 'var(--muted)',
                      }}
                    >
                      Toutes ({workoutTemplates.length})
                    </button>
                  </div>
                </div>
                <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  {visiblePickerTemplates.map((tpl) => {
                    const isSelected = selectedTemplate
                      ? selectedTemplate.id === tpl.id
                      : todayCycleInfo.template?.id === tpl.id;
                    const inCycle = cycleTemplateIdSet.has(tpl.id);
                    return (
                      <button
                        key={tpl.id}
                        id={`workout-template-choice-${tpl.id}`}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          setCycleReplacedToday(false);
                          setExpressMode(false);
                          setSelectedTemplateId(tpl.id);
                          if (tpl.category === 'abs') {
                            setAbsFinisherMode('none');
                          }
                        }}
                        className="flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-[11px] font-bold whitespace-nowrap transition-colors"
                        style={{
                          backgroundColor: isSelected ? 'var(--accent)' : 'var(--surface-muted)',
                          borderColor: isSelected ? 'var(--accent)' : 'var(--border)',
                          color: isSelected ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                        }}
                      >
                        {inCycle && !isSelected ? (
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: 'var(--accent)' }}
                            aria-hidden="true"
                          />
                        ) : null}
                        {tpl.shortName}
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedTemplate?.category !== 'abs' ? (
                <div>
                  <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                    Complément abdos en fin de séance
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { v: 'none', label: 'Aucun' },
                        { v: 'feeling', label: 'Feeling' },
                        { v: 'circuit_30_10', label: 'Circuit 30/10' },
                      ] as const
                    ).map((opt) => {
                      const isSelected = absFinisherMode === opt.v;
                      return (
                        <button
                          key={opt.v}
                          id={`workout-abs-finisher-${opt.v}`}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setAbsFinisherMode(opt.v)}
                          className="min-h-[48px] rounded-xl border px-2 text-[11px] font-bold transition-colors"
                          style={{
                            backgroundColor: isSelected ? 'var(--ok-soft)' : 'var(--surface-muted)',
                            borderColor: isSelected ? 'var(--ok)' : 'var(--border)',
                            color: isSelected ? 'var(--ok)' : 'var(--ink-secondary)',
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Dynamic cycle override prompt */}
            {isOverridingPlanned ? (
              <div
                id="workout-override-banner"
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3"
                style={{
                  backgroundColor: 'var(--warn-soft)',
                  borderColor: 'var(--warn)',
                }}
              >
                <p className="text-xs font-semibold leading-snug" style={{ color: 'var(--ink)' }}>
                  Prévu : <strong>{todayCycleInfo.template?.shortName ?? todayCycleInfo.label}</strong>. Remplacer aujourd’hui (Jour {todayCycleInfo.dayIndex + 1}) dans le cycle ?
                </p>
                <Button
                  id="workout-adapt-cycle-btn"
                  variant="secondary"
                  onClick={() => void handleReplaceTodayInCycle()}
                >
                  <RefreshCw size={14} />
                  Remplacer Jour {todayCycleInfo.dayIndex + 1}
                </Button>
                {cycleReplacedToday ? (
                  <p className="w-full text-[11px] font-semibold" style={{ color: 'var(--ok)' }}>
                    Jour {todayCycleInfo.dayIndex + 1} mis à jour dans ton cycle.
                  </p>
                ) : null}
              </div>
            ) : null}

            {/* Primary launch button */}
            <Button
              id="workout-start-btn"
              variant="primary"
              size="lg"
              fullWidth
              onClick={() => handleStartWorkout()}
            >
              <Play size={19} fill="currentColor" />
              {!draftSession
                ? 'Choisir & lancer Pull & MU'
                : completedSetsCount > 0
                  ? `Reprendre (${completedSetsCount}/${totalWorkingSetsCount} séries)`
                  : 'Lancer l’entraînement'}
            </Button>

            <Button
              id="workout-ai-dictate-lobby-btn"
              variant="skill"
              fullWidth
              onClick={() => setShowAiLogSheet(true)}
            >
              <Sparkles size={16} />
              Dicter / Logger par IA
            </Button>

            <div className="grid grid-cols-2 gap-2">
              <Button
                id="workout-open-setup-btn"
                variant="ghost"
                className="px-2 text-xs"
                onClick={onNavigateSetup}
              >
                <SlidersHorizontal size={14} />
                Planning / Setup
              </Button>
              <Button
                id="workout-open-manager-btn"
                variant="ghost"
                className="px-2 text-xs"
                onClick={() => {
                  if (onNavigateWorkoutManager) {
                    onNavigateWorkoutManager();
                  } else {
                    window.dispatchEvent(new CustomEvent('apex:open-workout-manager'));
                  }
                }}
              >
                <Layers size={14} />
                Gérer &amp; focus ({activeExerciseIds.length})
              </Button>
            </div>
          </Card>

          {/* Compact preview list of exercises with grouped Warmup Zone + visual Circuit Grouping */}
          {draftSession ? (
            <Card id="workout-preview-list" className="surface-card space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                  Aperçu du programme ({mainExerciseIndices.length} exos)
                </h3>
                <span className="text-[11px] font-medium" style={{ color: 'var(--muted)' }}>
                  Touche un exo pour le guide
                </span>
              </div>

              {warmupInfo.zones.length > 0 ? (
                <div
                  id="preview-warmup-zone-card"
                  className="space-y-2 rounded-2xl border p-3"
                  style={{
                    backgroundColor: 'var(--ok-soft)',
                    borderColor: 'var(--ok)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold" style={{ color: 'var(--ok)' }}>
                        Échauffement
                      </span>
                      <span className="font-mono-num text-[11px] font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                        ~8 min
                      </span>
                    </div>
                    {warmupInfo.warmupBlocks.length > 0 ? (
                      <button
                        id="preview-warmup-details-toggle"
                        type="button"
                        onClick={() => setShowPreviewWarmupDetails((v) => !v)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold"
                        style={{
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        {showPreviewWarmupDetails ? 'Masquer' : `Détails (${warmupInfo.warmupBlocks.length})`}
                        {showPreviewWarmupDetails ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      </button>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {warmupInfo.zones.map((zone) => (
                      <span
                        key={zone}
                        className="rounded-full border px-2.5 py-1 text-[11px] font-bold"
                        style={{
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                          color: 'var(--ink)',
                        }}
                      >
                        {zone}
                      </span>
                    ))}
                  </div>
                  {showPreviewWarmupDetails && warmupInfo.warmupBlocks.length > 0 ? (
                    <div className="space-y-1.5 pt-1">
                      {warmupInfo.warmupBlocks.map((wb, wi) => {
                        const ex = catalogMap.get(wb.exerciseId);
                        if (!ex) return null;
                        return (
                          <button
                            key={`${wb.exerciseId}-${wi}`}
                            type="button"
                            onClick={() => setSheetState({ exercise: ex, tab: 'guide' })}
                            className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-left text-xs font-bold"
                            style={{
                              backgroundColor: 'var(--surface)',
                              borderColor: 'var(--border)',
                              color: 'var(--ink)',
                            }}
                          >
                            <span className="truncate">{ex.shortName}</span>
                            <BookOpen size={14} style={{ color: 'var(--ok)' }} className="shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="space-y-2">
                {(() => {
                  type PreviewGroup =
                    | { kind: 'single'; block: PlannedExerciseBlock; idx: number; displayNum: number }
                    | {
                        kind: 'circuit';
                        groupId: string;
                        label: string;
                        rounds: number;
                        mode: 'rounds' | 'interval_30_10';
                        workSec?: number;
                        restSec?: number;
                        items: Array<{ block: PlannedExerciseBlock; idx: number; displayNum: number }>;
                      };

                  const groups: PreviewGroup[] = [];
                  const circuitGroupMap = new Map<string, Extract<PreviewGroup, { kind: 'circuit' }>>();
                  mainExerciseIndices.forEach((idx, pos) => {
                    const block = draftSession.exercises[idx];
                    if (!block) return;
                    const displayNum = pos + 1;
                    if (block.circuitGroupId) {
                      const existing = circuitGroupMap.get(block.circuitGroupId);
                      if (existing) {
                        existing.items.push({ block, idx, displayNum });
                      } else {
                        const created: Extract<PreviewGroup, { kind: 'circuit' }> = {
                          kind: 'circuit',
                          groupId: block.circuitGroupId,
                          label: block.circuitLabel ?? 'Circuit',
                          rounds: block.circuitRounds ?? 3,
                          mode: block.circuitMode ?? 'rounds',
                          workSec: block.circuitWorkSec,
                          restSec: block.circuitRestSec,
                          items: [{ block, idx, displayNum }],
                        };
                        circuitGroupMap.set(block.circuitGroupId, created);
                        groups.push(created);
                      }
                    } else {
                      groups.push({ kind: 'single', block, idx, displayNum });
                    }
                  });

                  const renderRow = (
                    block: PlannedExerciseBlock,
                    idx: number,
                    displayNum: number,
                    stationLetter?: string,
                  ) => {
                    const ex = catalogMap.get(block.exerciseId);
                    if (!ex) return null;
                    const working = block.sets.filter((s) => !s.isWarmup);
                    const sampleTarget = working[0];
                    const doneInBlock = working.filter((s) => Boolean(s.completedAt)).length;
                    const targetLabel =
                      block.circuitMode === 'interval_30_10'
                        ? `${block.circuitWorkSec ?? 30}s / ${block.circuitRestSec ?? 10}s`
                        : sampleTarget
                          ? `${working.length}×${sampleTarget.targetRepsOrSec}${
                              ex.metricType === 'isometric_sec' ? ' s' : ''
                            }${
                              ex.metricType === 'weighted_reps' && sampleTarget.targetLoadKg > 0
                                ? ` (+${formatWeightKg(sampleTarget.targetLoadKg)})`
                                : ''
                            }`
                          : `${block.sets.length} séries`;

                    return (
                      <button
                        key={`${block.exerciseId}-${idx}`}
                        id={`preview-exercise-${block.exerciseId}`}
                        type="button"
                        onClick={() => setSheetState({ exercise: ex, tab: 'guide' })}
                        className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-left transition-colors"
                        style={{
                          backgroundColor: stationLetter ? 'var(--surface)' : 'var(--surface-elevated)',
                          borderColor: 'var(--border)',
                        }}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="font-mono-num flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-extrabold"
                            style={{
                              backgroundColor:
                                doneInBlock >= working.length && working.length > 0
                                  ? 'var(--ok-soft)'
                                  : stationLetter
                                    ? 'var(--skill-soft)'
                                    : 'var(--surface)',
                              color:
                                doneInBlock >= working.length && working.length > 0
                                  ? 'var(--ok)'
                                  : stationLetter
                                    ? 'var(--skill)'
                                    : 'var(--accent)',
                            }}
                          >
                            {doneInBlock >= working.length && working.length > 0 ? (
                              <Check size={14} />
                            ) : (
                              stationLetter ?? displayNum
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold" style={{ color: 'var(--ink)' }}>
                              {ex.shortName}
                            </p>
                            <p className="text-[10px] font-medium" style={{ color: 'var(--muted)' }}>
                              {SECTION_LABELS[block.section].title}
                            </p>
                          </div>
                        </div>
                        <span className="font-mono-num shrink-0 text-[11px] font-bold" style={{ color: 'var(--skill)' }}>
                          {targetLabel}
                        </span>
                      </button>
                    );
                  };

                  return groups.map((group, gIdx) => {
                    if (group.kind === 'single') {
                      return renderRow(group.block, group.idx, group.displayNum);
                    }
                    const circuitHeader =
                      group.mode === 'interval_30_10'
                        ? `CIRCUIT ${group.workSec ?? 30}s/${group.restSec ?? 10}s · ${group.rounds} TOURS`
                        : `CIRCUIT · ${group.rounds} TOURS${group.restSec ? ` · ${group.restSec}s` : ''}`;
                    return (
                      <div
                        key={`circuit-${group.groupId}-${gIdx}`}
                        id={`preview-circuit-${group.groupId}`}
                        className="space-y-1.5 rounded-2xl border-2 border-dashed p-2.5"
                        style={{
                          backgroundColor: 'var(--skill-soft)',
                          borderColor: 'var(--skill)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2 px-1">
                          <span
                            className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider"
                            style={{ color: 'var(--skill)' }}
                          >
                            <Layers size={12} />
                            {group.label}
                          </span>
                          <span
                            className="font-mono-num text-[10px] font-extrabold"
                            style={{ color: 'var(--ink-secondary)' }}
                          >
                            {circuitHeader}
                          </span>
                        </div>
                        {group.items.map((item, sIdx) =>
                          renderRow(
                            item.block,
                            item.idx,
                            item.displayNum,
                            String.fromCharCode(65 + sIdx),
                          ),
                        )}
                      </div>
                    );
                  });
                })()}
              </div>
            </Card>
          ) : null}
        </>
      ) : null}

      {/* Phase 2: Guided Step-by-Step Active Workout (1 exercise at a time!) */}
      {phase === 'active' && draftSession && activeBlock && activeExercise ? (
        <>
          <header className="sr-only">
            <h1>{draftSession.title}</h1>
          </header>

          {/* Compact sticky HUD */}
          <div
            id="workout-active-hud"
            className="surface-card sticky top-2 z-20 rounded-2xl border p-3 backdrop-blur-md"
            style={{
              backgroundColor: 'var(--nav-bg)',
              borderColor: 'var(--border)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <button
                id="workout-back-lobby-btn"
                type="button"
                aria-label="Retour à l'aperçu"
                onClick={() => setPhase('lobby')}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                style={{
                  backgroundColor: 'var(--surface-elevated)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              >
                <ArrowLeft size={18} />
              </button>

              <div className="flex min-w-0 flex-1 items-center justify-center gap-3">
                <span className="font-mono-num inline-flex items-center gap-1 text-xs font-extrabold" style={{ color: 'var(--ink)' }}>
                  <Clock size={13} style={{ color: 'var(--skill)' }} />
                  {formatElapsedMmSs(elapsedSeconds)}
                </span>
                <span className="font-mono-num text-xs font-extrabold" style={{ color: 'var(--accent)' }}>
                  {completedSetsCount}/{totalWorkingSetsCount}
                </span>
                {cleanRatePct !== null ? (
                  <Badge tone={cleanRatePct >= 85 ? 'ok' : 'warn'}>{cleanRatePct} %</Badge>
                ) : null}
              </div>

              <button
                id="workout-finish-trigger-btn"
                type="button"
                onClick={handleGoToSummary}
                className="min-h-[40px] shrink-0 rounded-xl border px-3 text-xs font-extrabold"
                style={{
                  backgroundColor: 'var(--ok-soft)',
                  borderColor: 'var(--ok)',
                  color: 'var(--ok)',
                }}
              >
                Terminer
              </button>
            </div>

            <div
              className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full"
              style={{ backgroundColor: 'var(--surface-muted)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${overallProgressPct}%`,
                  backgroundColor: 'var(--accent)',
                }}
              />
            </div>
          </div>

          {/* Grouped Warmup Zone banner (1-tap validate + optional guides) */}
          {warmupInfo.zones.length > 0 ? (
            <div
              id="active-warmup-zone-card"
              className="space-y-2 rounded-2xl border p-3"
              style={{
                backgroundColor: allWarmupsDone ? 'var(--surface-muted)' : 'var(--ok-soft)',
                borderColor: allWarmupsDone ? 'var(--border)' : 'var(--ok)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--ok)' }}>
                    Zone d’échauffement
                  </p>
                  <p className="mt-0.5 text-xs font-bold leading-snug" style={{ color: 'var(--ink)' }}>
                    {warmupInfo.zones.join(' · ')}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {warmupInfo.warmupBlocks.length > 0 ? (
                    <button
                      id="active-warmup-guides-toggle"
                      type="button"
                      onClick={() => setShowActiveWarmupDetails((v) => !v)}
                      className="min-h-[40px] rounded-xl border px-2.5 text-[11px] font-bold"
                      style={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--border)',
                        color: 'var(--ink-secondary)',
                      }}
                    >
                      {showActiveWarmupDetails ? 'Masquer' : 'Guides'}
                    </button>
                  ) : null}
                  {warmupInfo.warmupBlocks.length > 0 ? (
                    <button
                      id="active-warmup-done-btn"
                      type="button"
                      aria-pressed={allWarmupsDone}
                      onClick={handleToggleAllWarmupsDone}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border px-2.5 text-[11px] font-extrabold"
                      style={{
                        backgroundColor: allWarmupsDone ? 'var(--ok)' : 'var(--surface)',
                        borderColor: 'var(--ok)',
                        color: allWarmupsDone ? '#ffffff' : 'var(--ok)',
                      }}
                    >
                      <Check size={13} strokeWidth={3} />
                      {allWarmupsDone ? 'Fait' : 'Valider échauff.'}
                    </button>
                  ) : null}
                </div>
              </div>

              {showActiveWarmupDetails && warmupInfo.warmupBlocks.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {warmupInfo.warmupBlocks.map((wb, wi) => {
                    const ex = catalogMap.get(wb.exerciseId);
                    if (!ex) return null;
                    return (
                      <button
                        key={`${wb.exerciseId}-${wi}`}
                        type="button"
                        onClick={() => setSheetState({ exercise: ex, tab: 'guide' })}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold"
                        style={{
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                          color: 'var(--ink)',
                        }}
                      >
                        <BookOpen size={12} style={{ color: 'var(--ok)' }} />
                        {ex.shortName}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Horizontal exercise stepper rail (main exercises only) */}
          <div
            id="workout-exercise-stepper"
            className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar"
          >
            {mainExerciseIndices.map((idx, pos) => {
              const blk = draftSession.exercises[idx];
              if (!blk) return null;
              const ex = catalogMap.get(blk.exerciseId);
              const working = blk.sets.filter((s) => !s.isWarmup);
              const allDone = working.length > 0 && working.every((s) => Boolean(s.completedAt));
              const isCurrent = idx === activeExerciseIndex;
              return (
                <button
                  key={`${blk.exerciseId}-${idx}`}
                  id={`workout-step-chip-${pos}`}
                  type="button"
                  aria-current={isCurrent ? 'step' : undefined}
                  onClick={() => setActiveExerciseIndex(idx)}
                  className="flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-2xl border px-3 text-xs font-bold transition-colors"
                  style={{
                    backgroundColor: isCurrent
                      ? 'var(--accent)'
                      : allDone
                        ? 'var(--ok-soft)'
                        : 'var(--surface)',
                    borderColor: isCurrent
                      ? 'var(--accent)'
                      : allDone
                        ? 'var(--ok)'
                        : 'var(--border)',
                    color: isCurrent
                      ? 'var(--accent-ink)'
                      : allDone
                        ? 'var(--ok)'
                        : 'var(--ink-secondary)',
                  }}
                >
                  <span className="font-mono-num">{allDone && !isCurrent ? <Check size={14} /> : pos + 1}</span>
                  <span className="max-w-[96px] truncate">{ex?.shortName ?? 'Exo'}</span>
                </button>
              );
            })}

            <button
              id="workout-add-exercise-btn"
              type="button"
              onClick={() => setShowAddSheet(true)}
              className="flex min-h-[48px] shrink-0 items-center gap-1 rounded-2xl border px-3 text-xs font-bold"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--skill)',
              }}
            >
              <Plus size={15} />
              Exo
            </button>
          </div>

          {/* Single active exercise focused card */}
          {(() => {
            const warmupSets = activeBlock.sets.filter((s) => s.isWarmup);
            const workingSets = activeBlock.sets.filter((s) => !s.isWarmup);
            const showWarmups = Boolean(showWarmupsMap[activeBlock.exerciseId]);
            const firstWorkingLoad = workingSets[0]?.targetLoadKg ?? 0;
            const warmupPreview =
              activeExercise.metricType === 'weighted_reps' && firstWorkingLoad > 0
                ? generateWarmupSets(firstWorkingLoad, activeEquipmentProfile.minPlateIncrementKg)
                : [];
            const currentAllDone =
              workingSets.length > 0 && workingSets.every((s) => Boolean(s.completedAt));
            const currentMainPos = mainExerciseIndices.indexOf(activeExerciseIndex);
            const effectivePos = currentMainPos >= 0 ? currentMainPos : 0;
            const isFirstExercise = effectivePos === 0;
            const isLastExercise = effectivePos >= mainExerciseIndices.length - 1;

            const circuitStations = activeBlock.circuitGroupId
              ? draftSession.exercises
                  .map((blk, idx) => ({ blk, idx }))
                  .filter((item) => item.blk.circuitGroupId === activeBlock.circuitGroupId)
              : [];
            const currentStationPos = circuitStations.findIndex((item) => item.idx === activeExerciseIndex);
            const circuitRounds = activeBlock.circuitRounds ?? 3;
            const isInterval3010 = activeBlock.circuitMode === 'interval_30_10';
            const activeTemplateBlock = (selectedTemplate ?? todayCycleInfo.template)?.blocks.find(
              (b) =>
                b.exerciseId === activeBlock.exerciseId ||
                (activeBlock.originalExerciseId
                  ? b.exerciseId === activeBlock.originalExerciseId
                  : false),
            );

            return (
              <div
                className="space-y-3"
                onTouchStart={(e) => {
                  const t = e.touches[0];
                  if (!t) return;
                  const tag = (e.target as HTMLElement | null)?.tagName;
                  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
                    touchStartRef.current = null;
                    return;
                  }
                  touchStartRef.current = { x: t.clientX, y: t.clientY };
                }}
                onTouchEnd={(e) => {
                  const start = touchStartRef.current;
                  touchStartRef.current = null;
                  const t = e.changedTouches[0];
                  if (!start || !t) return;
                  const dx = t.clientX - start.x;
                  const dy = Math.abs(t.clientY - start.y);
                  if (Math.abs(dx) < 60 || dy >= 40) return;
                  if (dx < 0 && !isLastExercise) {
                    const nextIdx =
                      mainExerciseIndices[
                        Math.min(mainExerciseIndices.length - 1, effectivePos + 1)
                      ] ?? activeExerciseIndex;
                    setActiveExerciseIndex(nextIdx);
                  } else if (dx > 0 && !isFirstExercise) {
                    const prevIdx = mainExerciseIndices[Math.max(0, effectivePos - 1)] ?? 0;
                    setActiveExerciseIndex(prevIdx);
                  }
                }}
              >
                <Card id="workout-active-exercise-card" className="surface-card space-y-3">
                  {circuitStations.length > 1 ? (
                    <div
                      id="workout-circuit-strip"
                      className="space-y-2 rounded-2xl border p-2.5"
                      style={{
                        backgroundColor: 'var(--skill-soft)',
                        borderColor: 'var(--skill)',
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--skill)' }}>
                          <Layers size={13} />
                          {activeBlock.circuitLabel ?? 'Circuit'}
                        </span>
                        <Badge tone="accent">
                          Tour {Math.min(circuitRoundIdx + 1, circuitRounds)} / {circuitRounds}
                        </Badge>
                      </div>

                      <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                        {circuitStations.map((st, sPos) => {
                          const stEx = catalogMap.get(st.blk.exerciseId);
                          const isHere = st.idx === activeExerciseIndex;
                          return (
                            <button
                              key={`${st.blk.exerciseId}-${st.idx}`}
                              type="button"
                              onClick={() => setActiveExerciseIndex(st.idx)}
                              className="flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold"
                              style={{
                                backgroundColor: isHere ? 'var(--skill)' : 'var(--surface)',
                                borderColor: isHere ? 'var(--skill)' : 'var(--border)',
                                color: isHere ? '#090b0e' : 'var(--ink-secondary)',
                              }}
                            >
                              <span className="font-mono-num">{String.fromCharCode(65 + sPos)}</span>
                              <span className="max-w-[78px] truncate">{stEx?.shortName ?? 'Exo'}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className={isInterval3010 ? 'grid grid-cols-2 gap-2' : ''}>
                        {isInterval3010 ? (
                          <Button
                            id="workout-launch-circuit-timer-btn"
                            variant="primary"
                            className="px-2 text-xs"
                            onClick={() => {
                              unlockAudio();
                              setShowCircuitModal(true);
                            }}
                          >
                            <Timer size={14} />
                            Chrono {activeBlock.circuitWorkSec ?? 30}s / {activeBlock.circuitRestSec ?? 10}s
                          </Button>
                        ) : null}
                        <Button
                          id="workout-next-station-btn"
                          variant="secondary"
                          fullWidth={!isInterval3010}
                          className="px-2 text-xs"
                          onClick={() => {
                            const nextPos = currentStationPos + 1;
                            if (nextPos < circuitStations.length) {
                              setActiveExerciseIndex(circuitStations[nextPos].idx);
                            } else if (circuitRoundIdx + 1 < circuitRounds) {
                              setCircuitRoundIdx((r) => r + 1);
                              setActiveExerciseIndex(circuitStations[0].idx);
                            } else {
                              const afterIdx = circuitStations[circuitStations.length - 1].idx + 1;
                              if (afterIdx < draftSession.exercises.length) {
                                setActiveExerciseIndex(afterIdx);
                              } else {
                                handleGoToSummary();
                              }
                            }
                          }}
                        >
                          {currentStationPos + 1 < circuitStations.length
                            ? `Station ${String.fromCharCode(65 + currentStationPos + 1)} →`
                            : circuitRoundIdx + 1 < circuitRounds
                              ? `Tour ${circuitRoundIdx + 2} (Station A) →`
                              : 'Fin du circuit →'}
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={activeBlock.section === 'main' ? 'accent' : activeBlock.section === 'handstand_fresh' ? 'skill' : 'neutral'}>
                        {SECTION_LABELS[activeBlock.section].title}
                      </Badge>
                      {activeCycleBaseline.isDeload ? (
                        <Badge tone="warn">Deload</Badge>
                      ) : null}
                      {activeTemplateBlock?.loadPercent1RM ? (
                        <Badge tone="skill">{activeTemplateBlock.loadPercent1RM} % 1RM</Badge>
                      ) : null}
                      {activeTemplateBlock?.adaptiveVariant ? (
                        <Badge tone="ok">Variante auto</Badge>
                      ) : null}
                    </div>
                    <span className="font-mono-num text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
                      Exercice {effectivePos + 1} / {mainExerciseIndices.length}
                    </span>
                  </div>

                  <div>
                    <h2 className="text-xl font-extrabold leading-snug tracking-tight" style={{ color: 'var(--ink)' }}>
                      {activeExercise.name}
                    </h2>
                    {activeBlock.lastSessionSummary ? (
                      <p className="mt-1 text-xs font-semibold" style={{ color: 'var(--skill)' }}>
                        {activeBlock.lastSessionSummary}
                      </p>
                    ) : null}
                    <p className="mt-0.5 text-xs" style={{ color: 'var(--muted)' }}>
                      {activeBlock.progressionCue}
                    </p>
                  </div>

                  {activeBlock.substitutedReason ? (
                    <div
                      className="rounded-xl border px-3 py-2 text-[11px] font-semibold"
                      style={{
                        backgroundColor: 'var(--warn-soft)',
                        borderColor: 'transparent',
                        color: 'var(--warn)',
                      }}
                    >
                      {activeBlock.substitutedReason}
                    </div>
                  ) : null}

                  {/* Prominent interactive Guide & Swap buttons */}
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      id="open-exercise-guide-btn"
                      variant="skill"
                      onClick={() => setSheetState({ exercise: activeExercise, tab: 'guide' })}
                    >
                      <BookOpen size={16} />
                      Guide &amp; Schéma
                    </Button>
                    <Button
                      id="workout-swap-exercise-btn"
                      variant="secondary"
                      onClick={() => setSheetState({ exercise: activeExercise, tab: 'actions' })}
                    >
                      <ArrowLeftRight size={16} />
                      Changer
                    </Button>
                  </div>

                  {/* Collapsible warm-ups */}
                  {warmupSets.length > 0 ? (
                    <div>
                      <button
                        id={`warmup-toggle-${activeBlock.exerciseId}`}
                        type="button"
                        aria-expanded={showWarmups}
                        onClick={() =>
                          setShowWarmupsMap((prev) => ({
                            ...prev,
                            [activeBlock.exerciseId]: !prev[activeBlock.exerciseId],
                          }))
                        }
                        className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border px-3 text-xs font-bold"
                        style={{
                          backgroundColor: 'var(--surface-muted)',
                          borderColor: 'var(--border)',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        <span className="truncate">
                          Échauffement ({warmupSets.length})
                          {warmupPreview.length > 0
                            ? ` : ${warmupPreview.map((w) => (w.loadKg === 0 ? 'PDC' : formatWeightKg(w.loadKg))).join(' → ')}`
                            : ''}
                        </span>
                        {showWarmups ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </button>
                      {showWarmups ? (
                        <div className="mt-2 space-y-2">
                          {warmupSets.map((set, wIdx) => (
                            <LiveSetRow
                              key={set.id}
                              set={set}
                              exercise={activeExercise}
                              indexLabel={`É${wIdx + 1}`}
                              onUpdate={(patch) => updateSet(activeExerciseIndex, set.id, patch)}
                              onCompleteToggle={(next) =>
                                handleCompleteToggle(activeExerciseIndex, set, activeExercise, next)
                              }
                              onOpenIsoTimer={() =>
                                setIsoModal({
                                  blockIndex: activeExerciseIndex,
                                  setId: set.id,
                                  exerciseName: activeExercise.shortName,
                                  targetSec: set.targetRepsOrSec,
                                })
                              }
                            />
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Active exercise working sets + 1-tap bulk toggle */}
                  {workingSets.length > 0 ? (
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                        Séries de travail ({workingSets.filter((s) => Boolean(s.completedAt)).length}/{workingSets.length})
                      </span>
                      <button
                        id="workout-toggle-all-sets-btn"
                        type="button"
                        aria-pressed={currentAllDone}
                        onClick={() => handleToggleAllSetsForBlock(activeExerciseIndex, !currentAllDone)}
                        className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold transition-colors"
                        style={{
                          backgroundColor: currentAllDone ? 'var(--ok-soft)' : 'var(--surface-muted)',
                          borderColor: currentAllDone ? 'var(--ok)' : 'var(--border)',
                          color: currentAllDone ? 'var(--ok)' : 'var(--ink-secondary)',
                        }}
                      >
                        <Check size={14} strokeWidth={2.5} />
                        {currentAllDone ? 'Tout décocher' : 'Tout cocher'}
                      </button>
                    </div>
                  ) : null}

                  <div className="space-y-2">
                    {workingSets.map((set, sIdx) => (
                      <LiveSetRow
                        key={set.id}
                        set={set}
                        exercise={activeExercise}
                        indexLabel={`S${sIdx + 1}`}
                        onUpdate={(patch) => updateSet(activeExerciseIndex, set.id, patch)}
                        onCompleteToggle={(next) =>
                          handleCompleteToggle(activeExerciseIndex, set, activeExercise, next)
                        }
                        onOpenIsoTimer={() =>
                          setIsoModal({
                            blockIndex: activeExerciseIndex,
                            setId: set.id,
                            exerciseName: activeExercise.shortName,
                            targetSec: set.targetRepsOrSec,
                          })
                        }
                      />
                    ))}
                  </div>

                  {/* Quick add/remove set */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <Button
                      id={`remove-set-${activeBlock.exerciseId}`}
                      variant="ghost"
                      disabled={workingSets.length <= 1}
                      onClick={() => handleRemoveSet(activeExerciseIndex)}
                    >
                      <Minus size={15} />
                      Série
                    </Button>
                    <Button
                      id={`add-set-${activeBlock.exerciseId}`}
                      variant="secondary"
                      disabled={activeBlock.sets.length >= 12}
                      onClick={() => handleAddSet(activeExerciseIndex)}
                    >
                      <Plus size={15} />
                      Série
                    </Button>
                  </div>
                </Card>

                {/* Prev / Next navigation buttons */}
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    id="workout-prev-ex-btn"
                    variant="secondary"
                    size="lg"
                    disabled={isFirstExercise}
                    onClick={() => {
                      const prevIdx = mainExerciseIndices[Math.max(0, effectivePos - 1)] ?? 0;
                      setActiveExerciseIndex(prevIdx);
                      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
                    }}
                  >
                    <ArrowLeft size={17} />
                    Précédent
                  </Button>

                  {isLastExercise ? (
                    <Button
                      id="workout-next-ex-btn"
                      variant="primary"
                      size="lg"
                      onClick={handleGoToSummary}
                    >
                      <CheckCircle2 size={17} />
                      Terminer
                    </Button>
                  ) : (
                    <Button
                      id="workout-next-ex-btn"
                      variant={currentAllDone ? 'primary' : 'secondary'}
                      size="lg"
                      onClick={() => {
                        const nextIdx =
                          mainExerciseIndices[
                            Math.min(mainExerciseIndices.length - 1, effectivePos + 1)
                          ] ?? activeExerciseIndex;
                        setActiveExerciseIndex(nextIdx);
                        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
                      }}
                    >
                      Suivant
                      <ArrowRight size={17} />
                    </Button>
                  )}
                </div>
              </div>
            );
          })()}
        </>
      ) : null}

      {/* Phase 3: Post-session summary */}
      {phase === 'summary' && draftSession ? (
        <>
          <header className="sr-only">
            <h1>Bilan de la séance</h1>
          </header>
          <WorkoutSummaryView
            session={draftSession}
            catalogMap={catalogMap}
            elapsedSeconds={elapsedSeconds}
            durationMin={durationMin}
            onDurationChange={setDurationMin}
            feedback={feedback}
            onFeedbackChange={setFeedback}
            notes={sessionNotes}
            onNotesChange={setSessionNotes}
            onBackToActive={() => setPhase('active')}
            onOpenAiDictate={() => setShowAiLogSheet(true)}
            onSaveComplete={handleSaveComplete}
            saving={saving}
          />
        </>
      ) : null}

      {/* Phase 4: Completion confirmation */}
      {phase === 'completed' ? (
        <>
          <header>
            <p className="text-[11px] font-bold uppercase tracking-widest" style={{ color: 'var(--ok)' }}>
              Enregistré
            </p>
            <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight" style={{ color: 'var(--ink)' }}>
              Séance validée !
            </h1>
          </header>
          <Card id="workout-completed-card" className="surface-card space-y-4 text-center">
            <div
              className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl"
              style={{ backgroundColor: 'var(--ok-soft)', color: 'var(--ok)' }}
            >
              <CheckCircle2 size={32} />
            </div>
            <div>
              <p className="text-base font-extrabold" style={{ color: 'var(--ink)' }}>
                {draftSession?.title ?? 'Entraînement'} • {durationMin} min
              </p>
              <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>
                Tes séries, ton ressenti et tes réglages alimentent automatiquement ta prochaine séance et tes statistiques.
              </p>
            </div>
            <div className="space-y-2">
              {selectedTemplate?.category !== 'abs' ? (
                <div
                  className="rounded-2xl border p-3 text-left"
                  style={{
                    backgroundColor: 'var(--surface-muted)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--ok)' }}>
                    Enchaîner un complément abdos
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      id="completed-abs-circuit-btn"
                      variant="secondary"
                      className="px-2 text-xs"
                      onClick={() => {
                        setSelectedTemplateId('tpl-abs-circuit');
                        setAbsFinisherMode('none');
                        setElapsedSeconds(0);
                        timerStartRef.current = null;
                        setPhase('lobby');
                      }}
                    >
                      Circuit 30s / 10s
                    </Button>
                    <Button
                      id="completed-abs-feeling-btn"
                      variant="secondary"
                      className="px-2 text-xs"
                      onClick={() => {
                        setSelectedTemplateId('tpl-abs-feeling');
                        setAbsFinisherMode('none');
                        setElapsedSeconds(0);
                        timerStartRef.current = null;
                        setPhase('lobby');
                      }}
                    >
                      Abdos au feeling
                    </Button>
                  </div>
                </div>
              ) : null}
              <Button variant="primary" size="lg" fullWidth onClick={onNavigateProgress}>
                <TrendingUp size={18} />
                Voir mes Progrès &amp; Stats
              </Button>
              {draftSession ? (
                <Button
                  id="completed-edit-session-btn"
                  variant="secondary"
                  fullWidth
                  onClick={() => {
                    const firstMainIdx = draftSession.exercises.findIndex((b) => b.section !== 'warmup');
                    setActiveExerciseIndex(firstMainIdx >= 0 ? firstMainIdx : 0);
                    setRestTimer(null);
                    setPhase('active');
                    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
                  }}
                >
                  <SlidersHorizontal size={16} />
                  Modifier cette séance
                </Button>
              ) : null}
              <Button
                variant="secondary"
                fullWidth
                onClick={() => {
                  setElapsedSeconds(0);
                  timerStartRef.current = null;
                  setPhase('lobby');
                }}
              >
                Retour à Entraînement
              </Button>
            </div>
          </Card>
        </>
      ) : null}

      {/* Floating rest timer */}
      {restTimer ? (
        <RestTimerBar
          initialSeconds={restTimer.seconds}
          label={restTimer.label}
          timerKey={restTimer.key}
          onDismiss={() => setRestTimer(null)}
        />
      ) : null}

      {/* Isometric hold timer */}
      <IsometricTimerModal
        open={Boolean(isoModal)}
        exerciseName={isoModal?.exerciseName ?? ''}
        defaultTargetSec={isoModal?.targetSec ?? 10}
        onClose={() => setIsoModal(null)}
        onSaveSeconds={(seconds) => {
          if (!isoModal) return;
          updateSet(isoModal.blockIndex, isoModal.setId, { actualRepsOrSec: seconds });
        }}
      />

      {/* Full-screen 30s/10s Circuit Interval Timer */}
      {(() => {
        const currentGroupId = activeBlock?.circuitGroupId;
        const intervalStations: CircuitStationItem[] =
          draftSession && currentGroupId && activeBlock?.circuitMode === 'interval_30_10'
            ? draftSession.exercises
                .map((blk, idx) => ({ blk, idx }))
                .filter((item) => item.blk.circuitGroupId === currentGroupId)
                .flatMap((item) => {
                  const ex = catalogMap.get(item.blk.exerciseId);
                  if (!ex) return [];
                  return [
                    {
                      blockIndex: item.idx,
                      exercise: ex,
                      targetRepsOrSec: item.blk.sets[0]?.targetRepsOrSec ?? 30,
                      cue: item.blk.progressionCue,
                    },
                  ];
                })
            : [];

        return (
          <CircuitIntervalModal
            open={showCircuitModal && intervalStations.length > 0}
            circuitLabel={activeBlock?.circuitLabel ?? 'Circuit Abdos 30s/10s'}
            stations={intervalStations}
            rounds={activeBlock?.circuitRounds ?? 2}
            workSec={activeBlock?.circuitWorkSec ?? 30}
            restSec={activeBlock?.circuitRestSec ?? 10}
            onClose={() => setShowCircuitModal(false)}
            onCompleteCircuit={(completedIndices) => {
              const idxSet = new Set(completedIndices);
              const nowIso = new Date().toISOString();
              setDraftSession((prev) => {
                if (!prev) return prev;
                return {
                  ...prev,
                  exercises: prev.exercises.map((blk, idx) =>
                    !idxSet.has(idx)
                      ? blk
                      : {
                          ...blk,
                          sets: blk.sets.map((s) => ({
                            ...s,
                            completedAt: s.completedAt ?? nowIso,
                            actualRepsOrSec: s.actualRepsOrSec ?? s.targetRepsOrSec,
                            isClean: true,
                          })),
                        },
                  ),
                  updatedAt: nowIso,
                };
              });
            }}
          />
        );
      })()}

      {/* Interactive Exercise Guide & Options Sheet */}
      <ExerciseSheet
        open={Boolean(sheetState)}
        exercise={sheetState?.exercise ?? null}
        initialTab={sheetState?.tab ?? 'guide'}
        catalog={catalog}
        activeEquipment={activeEquipmentProfile}
        preferences={preferences}
        activeExerciseIds={activeExerciseIds}
        isActiveInPool={sheetState ? activePoolSet.has(sheetState.exercise.id) : false}
        onClose={() => setSheetState(null)}
        onToggleActiveInPool={toggleActiveExercise}
        onSwapToday={handleSwapExerciseLocal}
        onRemoveToday={handleRemoveExerciseToday}
        onAnalyzeVideo={onNavigateVideoAnalysis}
      />

      {/* Quick equipment switcher */}
      <Sheet
        id="quick-equipment-sheet"
        open={showEquipSheet}
        onClose={() => setShowEquipSheet(false)}
        title="Changer de matériel"
        subtitle="Adapte instantanément les exercices de la séance."
      >
        <div className="space-y-2">
          {equipmentProfiles.map((prof) => {
            const active = prof.id === activeEquipmentProfile.id;
            return (
              <button
                key={prof.id}
                id={`quick-equip-${prof.id}`}
                type="button"
                onClick={() => {
                  void switchEquipmentProfile(prof.id);
                  setShowEquipSheet(false);
                }}
                className="flex min-h-[52px] w-full items-center justify-between gap-2 rounded-2xl border px-3.5 text-left"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--surface-muted)',
                  borderColor: active ? 'var(--accent)' : 'var(--border)',
                  color: 'var(--ink)',
                }}
              >
                <span className="text-sm font-bold">{prof.name}</span>
                {active ? <Badge tone="accent">Actif</Badge> : null}
              </button>
            );
          })}
        </div>
      </Sheet>

      {/* Quick check-in drawer */}
      <Sheet
        id="quick-checkin-sheet"
        open={showCheckinSheet}
        onClose={() => setShowCheckinSheet(false)}
        title="Check-in rapide"
        subtitle="Ajuste l’intensité selon ton énergie et tes tendons."
      >
        <CheckInCard
          activeCheckin={activeCheckin ?? null}
          latestClimbingLog={latestClimbingLog}
          isPullSession={activeSessionType === 'pull_force_mu'}
          onSubmit={async (payload) => {
            await submitCheckin(payload);
            setShowCheckinSheet(false);
          }}
        />
      </Sheet>

      {/* Add free exercise sheet */}
      <Sheet
        id="add-exercise-sheet"
        open={showAddSheet}
        onClose={() => setShowAddSheet(false)}
        title="Ajouter un exercice"
        subtitle={
          poolOnlyInAdd
            ? `Pool actif focus (${activeExerciseIds.length} exercices) — bascule sur Tout pour explorer.`
            : `Tout le catalogue (${catalog.length} exercices).`
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              id="add-exercise-scope-pool"
              type="button"
              aria-pressed={poolOnlyInAdd}
              onClick={() => setPoolOnlyInAdd(true)}
              className="min-h-[44px] rounded-xl border px-2 text-xs font-bold"
              style={{
                backgroundColor: poolOnlyInAdd ? 'var(--accent)' : 'var(--surface-muted)',
                borderColor: poolOnlyInAdd ? 'var(--accent)' : 'var(--border)',
                color: poolOnlyInAdd ? 'var(--accent-ink)' : 'var(--ink-secondary)',
              }}
            >
              Pool actif ({activeExerciseIds.length})
            </button>
            <button
              id="add-exercise-scope-all"
              type="button"
              aria-pressed={!poolOnlyInAdd}
              onClick={() => setPoolOnlyInAdd(false)}
              className="min-h-[44px] rounded-xl border px-2 text-xs font-bold"
              style={{
                backgroundColor: !poolOnlyInAdd ? 'var(--skill)' : 'var(--surface-muted)',
                borderColor: !poolOnlyInAdd ? 'var(--skill)' : 'var(--border)',
                color: !poolOnlyInAdd ? '#090b0e' : 'var(--ink-secondary)',
              }}
            >
              Tout le catalogue ({catalog.length})
            </button>
          </div>

          <div className="relative">
            <Search
              size={16}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
              style={{ color: 'var(--muted)' }}
            />
            <input
              id="add-exercise-search-input"
              type="search"
              value={addSearch}
              onChange={(e) => setAddSearch(e.target.value)}
              placeholder="Rechercher un exercice..."
              className="min-h-[48px] w-full rounded-2xl border pr-3 pl-9 text-sm"
              style={{
                backgroundColor: 'var(--surface-muted)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            />
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {ADD_EXERCISE_FILTERS.map((f) => {
              const active = addFilter === f.value;
              return (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setAddFilter(f.value)}
                  className="min-h-[40px] shrink-0 rounded-xl border px-3 text-xs font-bold"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'var(--surface-elevated)',
                    borderColor: active ? 'var(--accent)' : 'var(--border)',
                    color: active ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                  }}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <div className="max-h-[44dvh] space-y-1.5 overflow-y-auto pr-0.5">
            {filteredCatalogToAdd.map((ex) => (
              <button
                key={ex.id}
                id={`add-exercise-option-${ex.id}`}
                type="button"
                onClick={() => handleAppendFreeExercise(ex)}
                className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left"
                style={{
                  backgroundColor: 'var(--surface-elevated)',
                  borderColor: 'var(--border)',
                }}
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold" style={{ color: 'var(--ink)' }}>
                    {ex.name}
                  </p>
                  <p className="text-[10px]" style={{ color: 'var(--muted)' }}>
                    {ex.defaultSets}×{ex.repRangeMin}–{ex.repRangeMax}
                    {ex.metricType === 'isometric_sec' ? ' s' : ''}
                  </p>
                </div>
                <Plus size={16} style={{ color: 'var(--accent)' }} className="shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </Sheet>

      <AiWorkoutLogSheet
        open={showAiLogSheet}
        onClose={() => setShowAiLogSheet(false)}
        templates={workoutTemplates}
        catalog={catalog}
        activeExerciseIds={activeExerciseIds}
        launchedTemplateId={selectedTemplate?.id}
        launchedSessionTitle={draftSession?.title}
        durationMinHint={
          elapsedSeconds >= 60 ? Math.max(5, Math.round(elapsedSeconds / 60)) : durationMin
        }
        ownerId={user?.uid ?? profile.ownerId}
        equipmentProfileId={activeEquipmentProfile.id}
        activeBlock={profile.activeBlock}
        getIdToken={getIdToken}
        aiKeyConfigured={aiKeyStatus.configured}
        onSaveWorkoutSession={async (builtSession, fb, notes) => {
          const ok = await completeWorkoutSession(builtSession, fb, notes);
          if (ok) {
            setDraftSession(builtSession);
            setDurationMin(builtSession.durationMin ?? durationMin);
            setFeedback(fb);
            setSessionNotes(notes ?? '');
            setRestTimer(null);
            setPhase('completed');
            window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
          }
          return ok;
        }}
        onOpenInActiveWorkout={(builtSession, fb, notes) => {
          setDraftSession(builtSession);
          setDurationMin(builtSession.durationMin ?? durationMin);
          setFeedback(fb);
          setSessionNotes(notes ?? '');
          const firstMainIdx = builtSession.exercises.findIndex((b) => b.section !== 'warmup');
          setActiveExerciseIndex(firstMainIdx >= 0 ? firstMainIdx : 0);
          setRestTimer(null);
          setPhase('active');
          window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        }}
        onSaveAsTemplate={saveWorkoutTemplate}
        onSaveClimbingLog={logClimbing}
        onOpenCoachTab={() => {
          onNavigateCoach?.();
        }}
      />
    </div>
  );
}
