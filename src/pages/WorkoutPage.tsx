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
  Luggage,
  Minus,
  Moon,
  Play,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sun,
  TrendingUp,
  Zap,
} from 'lucide-react';
import {
  applyExpressModeToSession,
  generateWarmupSets,
  generateWorkoutSession,
  getProgrammingPhase,
  getSessionTitle,
  type ScheduleReplanChange,
  type TrainableSessionType,
} from '../domain/index.js';
import type {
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
  SESSION_TYPE_LABELS,
  formatWeightKg,
} from '../components/ui/domain-labels.ts';
import { CheckInCard } from '../components/workout/CheckInCard.tsx';
import { LiveSetRow } from '../components/workout/LiveSetRow.tsx';
import { RestTimerBar } from '../components/workout/RestTimerBar.tsx';
import { IsometricTimerModal } from '../components/workout/IsometricTimerModal.tsx';
import { ExerciseSheet, type ExerciseSheetTab } from '../components/workout/ExerciseSheet.tsx';
import { WorkoutSummaryView } from '../components/workout/WorkoutSummaryView.tsx';

type WorkoutPhase = 'lobby' | 'active' | 'summary' | 'completed';
type AddExerciseFilter = 'all' | 'push' | 'pull' | 'skill' | 'core_prehab';

interface WorkoutPageProps {
  onNavigateVideoAnalysis: (exerciseId: string) => void;
  onNavigateSetup: () => void;
  onNavigateProgress: () => void;
}

const SESSION_CHOICES: Array<{ type: TrainableSessionType; short: string }> = [
  { type: 'pull_force_mu', short: 'Pull & MU' },
  { type: 'push_1_planche_hspu', short: 'Push #1' },
  { type: 'push_2_planche_dips', short: 'Push #2' },
  { type: 'bonus_6', short: 'Bonus #6' },
];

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

function getTodayDayIndex(): number {
  const jsDay = new Date().getDay();
  return jsDay === 0 ? 6 : jsDay - 1;
}

export function WorkoutPage({
  onNavigateVideoAnalysis,
  onNavigateSetup,
  onNavigateProgress,
}: WorkoutPageProps) {
  const {
    profile,
    equipmentProfiles,
    activeEquipmentProfile,
    catalog,
    preferences,
    climbingLogs,
    tendonCheckins,
    workoutSessions,
    todaySession,
    todayPlannedType,
    activeCheckin,
    deloadStatus,
    theme,
    toggleTheme,
    switchEquipmentProfile,
    submitCheckin,
    setExercisePreference,
    swapExerciseForToday,
    overrideDayAndReplan,
    completeWorkoutSession,
  } = useTraining();

  const [phase, setPhase] = useState<WorkoutPhase>('lobby');
  const [selectedSessionType, setSelectedSessionType] = useState<TrainableSessionType | null>(null);
  const [draftSession, setDraftSession] = useState<WorkoutSession | null>(todaySession);
  const [expressMode, setExpressMode] = useState(false);
  const preExpressRef = useRef<WorkoutSession | null>(null);

  const [activeExerciseIndex, setActiveExerciseIndex] = useState(0);
  const [showWarmupsMap, setShowWarmupsMap] = useState<Record<string, boolean>>({});
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const timerStartRef = useRef<number | null>(null);

  const [showEquipSheet, setShowEquipSheet] = useState(false);
  const [showCheckinSheet, setShowCheckinSheet] = useState(false);
  const [showAddSheet, setShowAddSheet] = useState(false);
  const [addSearch, setAddSearch] = useState('');
  const [addFilter, setAddFilter] = useState<AddExerciseFilter>('all');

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

  const [replanChanges, setReplanChanges] = useState<ScheduleReplanChange[] | null>(null);
  const [durationMin, setDurationMin] = useState<number>(60);
  const [feedback, setFeedback] = useState<SessionFeedback>('calibrated');
  const [sessionNotes, setSessionNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const catalogMap = useMemo(() => new Map(catalog.map((ex) => [ex.id, ex])), [catalog]);
  const prefMap = useMemo(() => new Map(preferences.map((p) => [p.exerciseId, p])), [preferences]);
  const latestClimbingLog = useMemo(() => {
    if (climbingLogs.length === 0) return null;
    return climbingLogs.slice().sort((a, b) => b.loggedAt.localeCompare(a.loggedAt))[0];
  }, [climbingLogs]);

  // Synchronize draft session while in lobby (avoid wiping live sets while training!).
  useEffect(() => {
    if (phase === 'active' || phase === 'summary') return;

    const targetType: TrainableSessionType | null =
      selectedSessionType ?? todaySession?.sessionType ?? null;

    let base: WorkoutSession | null = null;
    if (selectedSessionType === null && todaySession) {
      base = todaySession;
    } else if (targetType) {
      base = generateWorkoutSession({
        id: `session-${new Date().toISOString().slice(0, 10)}-${targetType}`,
        ownerId: profile.ownerId,
        scheduledDate: new Date().toISOString().slice(0, 10),
        sessionType: targetType,
        profile,
        equipmentProfile: activeEquipmentProfile,
        catalog,
        preferences,
        pastSessions: workoutSessions,
        recentCheckins: tendonCheckins,
        recentClimbingLogs: climbingLogs,
        activeCheckin,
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
  }, [
    phase,
    selectedSessionType,
    todaySession,
    expressMode,
    profile,
    activeEquipmentProfile,
    catalog,
    preferences,
    workoutSessions,
    tendonCheckins,
    climbingLogs,
    activeCheckin,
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
    selectedSessionType ?? todaySession?.sessionType ?? null;

  const isOverridingPlanned =
    activeSessionType !== null && activeSessionType !== todayPlannedType;

  const readinessMeta = activeCheckin
    ? READINESS_LABELS[activeCheckin.computedMode]
    : null;

  const { completedSetsCount, totalWorkingSetsCount, cleanSetsCount } = useMemo(() => {
    if (!draftSession) return { completedSetsCount: 0, totalWorkingSetsCount: 0, cleanSetsCount: 0 };
    let done = 0;
    let total = 0;
    let clean = 0;
    for (const blk of draftSession.exercises) {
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
  }, [draftSession]);

  const cleanRatePct =
    completedSetsCount > 0 ? Math.round((cleanSetsCount / completedSetsCount) * 100) : null;
  const overallProgressPct =
    totalWorkingSetsCount > 0 ? Math.round((completedSetsCount / totalWorkingSetsCount) * 100) : 0;

  const filteredCatalogToAdd = useMemo(() => {
    const q = addSearch.trim().toLowerCase();
    return catalog.filter((ex) => {
      if (!matchesAddFilter(ex, addFilter)) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        ex.shortName.toLowerCase().includes(q) ||
        ex.primaryMuscles.some((m) => m.toLowerCase().includes(q))
      );
    });
  }, [catalog, addSearch, addFilter]);

  function handleStartWorkout(startAtIndex = 0) {
    if (!draftSession) {
      const fallbackType: TrainableSessionType =
        selectedSessionType ?? 'pull_force_mu';
      setSelectedSessionType(fallbackType);
      return;
    }
    unlockAudio();
    if (!draftSession.startedAt) {
      setDraftSession({ ...draftSession, startedAt: new Date().toISOString() });
    }
    timerStartRef.current = Date.now() - elapsedSeconds * 1000;
    setActiveExerciseIndex(Math.min(startAtIndex, Math.max(0, draftSession.exercises.length - 1)));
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

  async function handleAdaptWeek() {
    if (!activeSessionType) return;
    const changes = await overrideDayAndReplan(getTodayDayIndex(), activeSessionType);
    setReplanChanges(changes);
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
                      ? `Au lieu de ${SESSION_TYPE_LABELS[todayPlannedType].shortLabel}`
                      : `Prévu • ${BLOCK_LABELS[profile.activeBlock].shortLabel}`}
                  </Badge>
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
                  {getProgrammingPhase(workoutSessions.filter((s) => Boolean(s.completedAt)).length).subtitle}
                </p>
                {draftSession ? (
                  <p className="mt-1 text-xs font-medium" style={{ color: 'var(--muted)' }}>
                    {draftSession.exercises.length} exercices •{' '}
                    <span className="font-mono-num">{totalWorkingSetsCount}</span> séries de travail • ~
                    {durationMin} min
                  </p>
                ) : (
                  <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                    Journée de récupération dans ton Setup. Choisis une séance ci-dessous si tu veux quand même t’entraîner.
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

            {/* Session picker row */}
            <div>
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                Choisir une autre séance
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {SESSION_CHOICES.map((choice) => {
                  const isSelected = activeSessionType === choice.type;
                  return (
                    <button
                      key={choice.type}
                      id={`workout-session-choice-${choice.type}`}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        setReplanChanges(null);
                        setExpressMode(false);
                        setSelectedSessionType(choice.type);
                      }}
                      className="min-h-[48px] rounded-xl border px-1.5 text-[11px] font-bold transition-colors"
                      style={{
                        backgroundColor: isSelected ? 'var(--accent)' : 'var(--surface-muted)',
                        borderColor: isSelected ? 'var(--accent)' : 'var(--border)',
                        color: isSelected ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                      }}
                    >
                      {choice.short}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dynamic auto-replan prompt if overriding planned session */}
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
                  Prévu : <strong>{SESSION_TYPE_LABELS[todayPlannedType].shortLabel}</strong>. Rééquilibrer le reste de la semaine ?
                </p>
                <Button
                  id="workout-adapt-week-btn"
                  variant="secondary"
                  onClick={() => void handleAdaptWeek()}
                >
                  <RefreshCw size={14} />
                  Adapter la semaine
                </Button>
                {replanChanges && replanChanges.length > 0 ? (
                  <p className="w-full text-[11px] font-semibold" style={{ color: 'var(--ok)' }}>
                    Semaine adaptée ({replanChanges.map((c) => `${c.dayLabel} → ${SESSION_TYPE_LABELS[c.to].shortLabel}`).join(' · ')}).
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
              onClick={() => handleStartWorkout(0)}
            >
              <Play size={19} fill="currentColor" />
              {!draftSession
                ? 'Choisir & lancer Pull & MU'
                : completedSetsCount > 0
                  ? `Reprendre (${completedSetsCount}/${totalWorkingSetsCount} séries)`
                  : 'Lancer l’entraînement'}
            </Button>

            <Button
              id="workout-open-setup-btn"
              variant="ghost"
              fullWidth
              onClick={onNavigateSetup}
            >
              <SlidersHorizontal size={15} />
              Modifier mon Setup / Planning
            </Button>
          </Card>

          {/* Compact preview list of exercises (no cluttered set rows!) */}
          {draftSession ? (
            <Card id="workout-preview-list" className="surface-card">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                  Aperçu du programme ({draftSession.exercises.length})
                </h3>
                <span className="text-[11px] font-medium" style={{ color: 'var(--muted)' }}>
                  Touche un exo pour le guide
                </span>
              </div>
              <div className="space-y-1.5">
                {draftSession.exercises.map((block, idx) => {
                  const ex = catalogMap.get(block.exerciseId);
                  if (!ex) return null;
                  const working = block.sets.filter((s) => !s.isWarmup);
                  const sampleTarget = working[0];
                  const doneInBlock = working.filter((s) => Boolean(s.completedAt)).length;
                  const targetLabel = sampleTarget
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
                        backgroundColor: 'var(--surface-elevated)',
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
                                : 'var(--surface)',
                            color:
                              doneInBlock >= working.length && working.length > 0
                                ? 'var(--ok)'
                                : 'var(--accent)',
                          }}
                        >
                          {doneInBlock >= working.length && working.length > 0 ? <Check size={14} /> : idx + 1}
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
                })}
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

          {/* Horizontal exercise stepper rail */}
          <div
            id="workout-exercise-stepper"
            className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar"
          >
            {draftSession.exercises.map((blk, idx) => {
              const ex = catalogMap.get(blk.exerciseId);
              const working = blk.sets.filter((s) => !s.isWarmup);
              const allDone = working.length > 0 && working.every((s) => Boolean(s.completedAt));
              const isCurrent = idx === activeExerciseIndex;
              return (
                <button
                  key={`${blk.exerciseId}-${idx}`}
                  id={`workout-step-chip-${idx}`}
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
                  <span className="font-mono-num">{allDone && !isCurrent ? <Check size={14} /> : idx + 1}</span>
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
            const isLastExercise = activeExerciseIndex >= draftSession.exercises.length - 1;

            return (
              <div className="space-y-3">
                <Card id="workout-active-exercise-card" className="surface-card space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge tone={activeBlock.section === 'main' ? 'accent' : activeBlock.section === 'handstand_fresh' ? 'skill' : 'neutral'}>
                      {SECTION_LABELS[activeBlock.section].title}
                    </Badge>
                    <span className="font-mono-num text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
                      Exercice {activeExerciseIndex + 1} / {draftSession.exercises.length}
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

                  {/* Active exercise working sets */}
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
                    disabled={activeExerciseIndex === 0}
                    onClick={() => {
                      setActiveExerciseIndex((prev) => Math.max(0, prev - 1));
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
                        setActiveExerciseIndex((prev) =>
                          Math.min(draftSession.exercises.length - 1, prev + 1),
                        );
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
            preferences={preferences}
            elapsedSeconds={elapsedSeconds}
            durationMin={durationMin}
            onDurationChange={setDurationMin}
            feedback={feedback}
            onFeedbackChange={setFeedback}
            notes={sessionNotes}
            onNotesChange={setSessionNotes}
            onRateExercise={async (exId, status) => {
              await setExercisePreference(exId, status);
            }}
            onBackToActive={() => setPhase('active')}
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
                Tes séries, ton ressenti et tes préférences alimentent automatiquement ta prochaine séance et tes statistiques.
              </p>
            </div>
            <div className="space-y-2">
              <Button variant="primary" size="lg" fullWidth onClick={onNavigateProgress}>
                <TrendingUp size={18} />
                Voir mes Progrès &amp; Stats
              </Button>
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

      {/* Interactive Exercise Guide & Options Sheet */}
      <ExerciseSheet
        open={Boolean(sheetState)}
        exercise={sheetState?.exercise ?? null}
        initialTab={sheetState?.tab ?? 'guide'}
        catalog={catalog}
        activeEquipment={activeEquipmentProfile}
        preferences={preferences}
        preference={sheetState ? prefMap.get(sheetState.exercise.id) : undefined}
        onClose={() => setSheetState(null)}
        onSetPreference={async (exId, status) => {
          await setExercisePreference(exId, status);
        }}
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
        subtitle={`Piocher librement dans les ${catalog.length} exercices du catalogue.`}
      >
        <div className="space-y-3">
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
    </div>
  );
}
