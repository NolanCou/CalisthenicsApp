import { useEffect, useMemo, useState } from 'react';
import {
  BatteryCharging,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Dumbbell,
  Luggage,
  Minus,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import {
  applyExpressModeToSession,
  generateWarmupSets,
  generateWorkoutSession,
  getSessionTitle,
  type ScheduleReplanChange,
  type TrainableSessionType,
} from '../domain/index.js';
import type {
  Exercise,
  PlannedExerciseBlock,
  SessionFeedback,
  SessionType,
  WorkoutSession,
  WorkoutSet,
} from '../domain/schemas.js';
import { useTraining } from '../lib/training-store.tsx';
import { unlockAudio } from '../lib/audio-wakelock.ts';
import { Badge, Button, Card, Sheet } from '../components/ui/Primitives.tsx';
import {
  BLOCK_LABELS,
  FEEDBACK_LABELS,
  SECTION_LABELS,
  SESSION_TYPE_LABELS,
  formatWeightKg,
} from '../components/ui/domain-labels.ts';
import { CheckInCard } from '../components/workout/CheckInCard.tsx';
import { LiveSetRow } from '../components/workout/LiveSetRow.tsx';
import { RestTimerBar } from '../components/workout/RestTimerBar.tsx';
import { IsometricTimerModal } from '../components/workout/IsometricTimerModal.tsx';
import { ExerciseSheet } from '../components/workout/ExerciseSheet.tsx';

interface TodayPageProps {
  onNavigateVideoAnalysis: (exerciseId: string) => void;
  onNavigatePlanning: () => void;
}

const SESSION_CHOICES: Array<{ type: TrainableSessionType; short: string }> = [
  { type: 'pull_force_mu', short: 'Pull & MU' },
  { type: 'push_1_planche_hspu', short: 'Push #1' },
  { type: 'push_2_planche_dips', short: 'Push #2' },
  { type: 'bonus_6', short: 'Bonus #6' },
];

const CHANGE_PLAN_OPTIONS: Array<{ type: SessionType; label: string; subtitle: string }> = [
  { type: 'pull_force_mu', label: 'Pull & MU', subtitle: 'Tirage lourd, Muscle-Up & gainage' },
  { type: 'push_1_planche_hspu', label: 'Push #1', subtitle: 'Planche force & HSPU' },
  { type: 'push_2_planche_dips', label: 'Push #2', subtitle: 'Planche dynamique & Dips lestés' },
  { type: 'bonus_6', label: 'Bonus #6', subtitle: 'Module technique & préhab' },
  { type: 'climbing', label: 'Escalade', subtitle: 'Bloc aujourd’hui, tirage écarté automatiquement' },
  { type: 'rest', label: 'Repos', subtitle: 'Récupération tendineuse, séances reportées' },
];

const DURATION_PRESETS = [35, 50, 75, 90] as const;

type AddExerciseFilter = 'all' | 'push' | 'pull' | 'skill' | 'core_prehab';

const ADD_EXERCISE_FILTERS: Array<{ value: AddExerciseFilter; label: string }> = [
  { value: 'all', label: 'Tous' },
  { value: 'push', label: 'Push' },
  { value: 'pull', label: 'Pull' },
  { value: 'skill', label: 'HS / Statique' },
  { value: 'core_prehab', label: 'Core & Préhab' },
];

const SECTION_ORDER: Array<PlannedExerciseBlock['section']> = [
  'warmup',
  'handstand_fresh',
  'main',
  'bonus_fl',
  'accessory_core_prehab',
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

export function TodayPage({
  onNavigateVideoAnalysis,
  onNavigatePlanning,
}: TodayPageProps) {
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
    overrideDayAndReplan,
    submitCheckin,
    setExercisePreference,
    swapExerciseForToday,
    saveWorkoutSession,
    completeWorkoutSession,
  } = useTraining();

  const todayDayIndex = useMemo(() => (new Date().getDay() + 6) % 7, []);

  const [selectedSessionType, setSelectedSessionType] = useState<TrainableSessionType | null>(null);
  const [draftSession, setDraftSession] = useState<WorkoutSession | null>(todaySession);
  const [expressMode, setExpressMode] = useState(false);
  const [preExpressBackup, setPreExpressBackup] = useState<WorkoutSession | null>(null);
  const [showWarmupsMap, setShowWarmupsMap] = useState<Record<string, boolean>>({});
  const [showEquipSheet, setShowEquipSheet] = useState(false);
  const [showChangePlanSheet, setShowChangePlanSheet] = useState(false);
  const [showAddExerciseSheet, setShowAddExerciseSheet] = useState(false);
  const [addExerciseSearch, setAddExerciseSearch] = useState('');
  const [addExerciseFilter, setAddExerciseFilter] = useState<AddExerciseFilter>('all');
  const [activeExerciseSheet, setActiveExerciseSheet] = useState<Exercise | null>(null);
  const [adaptingWeek, setAdaptingWeek] = useState(false);
  const [replanSummary, setReplanSummary] = useState<{
    message: string;
    changes: ScheduleReplanChange[];
  } | null>(null);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);

  const [sessionMountMs] = useState(() => Date.now());
  const [nowMs, setNowMs] = useState(() => Date.now());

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

  const [feedback, setFeedback] = useState<SessionFeedback>('calibrated');
  const [sessionNotes, setSessionNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const catalogMap = useMemo(() => {
    const map = new Map<string, Exercise>();
    for (const ex of catalog) {
      map.set(ex.id, ex);
    }
    return map;
  }, [catalog]);

  const prefMap = useMemo(() => {
    const map = new Map(preferences.map((p) => [p.exerciseId, p]));
    return map;
  }, [preferences]);

  const latestClimbingLog = useMemo(() => {
    if (climbingLogs.length === 0) return null;
    return climbingLogs.slice().sort((a, b) => b.loggedAt.localeCompare(a.loggedAt))[0];
  }, [climbingLogs]);

  // Synchronize draft session when todaySession updates (checkin, block change, equipment switch, swap).
  useEffect(() => {
    setExpressMode(false);
    setPreExpressBackup(null);

    if (selectedSessionType === null) {
      setDraftSession(todaySession);
      if (todaySession?.notes) {
        setSessionNotes(todaySession.notes);
      }
      if (todaySession?.postFeedback) {
        setFeedback(todaySession.postFeedback);
      }
      return;
    }

    const generated = generateWorkoutSession({
      id: `preview-${selectedSessionType}-${new Date().toISOString().slice(0, 10)}`,
      ownerId: profile.ownerId,
      scheduledDate: new Date().toISOString().slice(0, 10),
      sessionType: selectedSessionType,
      profile,
      equipmentProfile: activeEquipmentProfile,
      catalog,
      preferences,
      pastSessions: workoutSessions,
      recentCheckins: tendonCheckins,
      recentClimbingLogs: climbingLogs,
      activeCheckin,
    });
    setDraftSession(generated);
  }, [
    selectedSessionType,
    todaySession,
    profile,
    activeEquipmentProfile,
    catalog,
    preferences,
    workoutSessions,
    tendonCheckins,
    climbingLogs,
    activeCheckin,
  ]);

  // Live elapsed timer tick every second during an active session.
  useEffect(() => {
    if (!draftSession || draftSession.completedAt) return;
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [draftSession]);

  const elapsedStartMs = useMemo(() => {
    if (draftSession?.startedAt) {
      const parsed = Date.parse(draftSession.startedAt);
      if (Number.isFinite(parsed)) return parsed;
    }
    return sessionMountMs;
  }, [draftSession?.startedAt, sessionMountMs]);

  const elapsedSeconds = Math.max(0, Math.floor((nowMs - elapsedStartMs) / 1000));

  const isVacation =
    activeEquipmentProfile.presetType === 'vacation_bar_only' ||
    activeEquipmentProfile.presetType === 'vacation_none';

  const activeSessionType: TrainableSessionType | null =
    selectedSessionType ?? todaySession?.sessionType ?? null;

  const isOverridingPlanned =
    selectedSessionType !== null && selectedSessionType !== todayPlannedType;

  const groupedBlocks = useMemo(() => {
    if (!draftSession) return [];
    return SECTION_ORDER.map((section) => ({
      section,
      items: draftSession.exercises
        .map((block, index) => ({ block, index }))
        .filter((entry) => entry.block.section === section),
    })).filter((group) => group.items.length > 0);
  }, [draftSession]);

  const filteredAddExercises = useMemo(() => {
    const query = addExerciseSearch.trim().toLowerCase();
    return catalog.filter((ex) => {
      if (!matchesAddFilter(ex, addExerciseFilter)) return false;
      if (!query) return true;
      return (
        ex.name.toLowerCase().includes(query) ||
        ex.shortName.toLowerCase().includes(query) ||
        ex.primaryMuscles.some((m) => m.toLowerCase().includes(query))
      );
    });
  }, [catalog, addExerciseSearch, addExerciseFilter]);

  function flashNotice(message: string) {
    setLiveNotice(message);
    window.setTimeout(() => {
      setLiveNotice((prev) => (prev === message ? null : prev));
    }, 3500);
  }

  function updateSet(
    blockIndex: number,
    setId: string,
    patch: Partial<WorkoutSet>,
  ) {
    setDraftSession((prev) => {
      if (!prev) return prev;
      const nextExercises = prev.exercises.map((block, idx) => {
        if (idx !== blockIndex) return block;
        return {
          ...block,
          sets: block.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)),
        };
      });
      return {
        ...prev,
        exercises: nextExercises,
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
    const nowIso = new Date().toISOString();
    updateSet(blockIndex, set.id, {
      completedAt: nextCompleted ? nowIso : undefined,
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

  function handleToggleExpressMode() {
    if (!draftSession) return;
    if (!expressMode) {
      setPreExpressBackup(draftSession);
      setDraftSession(applyExpressModeToSession(draftSession));
      setExpressMode(true);
      flashNotice('Mode Express activé : volume ajusté ~35–45 min.');
      return;
    }

    if (preExpressBackup) {
      // Preserve logged completion & actual values from the Express session when restoring.
      const loggedMap = new Map<string, WorkoutSet>();
      for (const blk of draftSession.exercises) {
        for (const s of blk.sets) {
          if (s.completedAt || s.actualLoadKg !== undefined || s.actualRepsOrSec !== undefined) {
            loggedMap.set(s.id, s);
          }
        }
      }
      const restored: WorkoutSession = {
        ...preExpressBackup,
        startedAt: draftSession.startedAt ?? preExpressBackup.startedAt,
        durationMin: undefined,
        exercises: preExpressBackup.exercises.map((blk) => ({
          ...blk,
          sets: blk.sets.map((s) => {
            const logged = loggedMap.get(s.id);
            if (!logged) return s;
            return {
              ...s,
              completedAt: logged.completedAt,
              actualLoadKg: logged.actualLoadKg,
              actualRepsOrSec: logged.actualRepsOrSec,
              isClean: logged.isClean,
              rpe: logged.rpe,
            };
          }),
        })),
        updatedAt: new Date().toISOString(),
      };
      setDraftSession(restored);
    }
    setPreExpressBackup(null);
    setExpressMode(false);
    flashNotice('Séance complète restaurée.');
  }

  function handleAddWorkingSet(blockIndex: number) {
    setDraftSession((prev) => {
      if (!prev) return prev;
      const targetBlock = prev.exercises[blockIndex];
      if (!targetBlock || targetBlock.sets.length >= 12) return prev;
      const workingSets = targetBlock.sets.filter((s) => !s.isWarmup);
      const templateSet = workingSets[workingSets.length - 1] ?? targetBlock.sets[targetBlock.sets.length - 1];
      const exercise = catalogMap.get(targetBlock.exerciseId);

      const newSet: WorkoutSet = {
        id: `${targetBlock.exerciseId}-extra-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        exerciseId: targetBlock.exerciseId,
        ...(targetBlock.originalExerciseId
          ? { originalExerciseId: targetBlock.originalExerciseId }
          : {}),
        setOrder: targetBlock.sets.length + 1,
        isWarmup: false,
        targetLoadKg: templateSet?.targetLoadKg ?? 0,
        targetRepsOrSec: templateSet?.targetRepsOrSec ?? exercise?.repRangeMin ?? 5,
        tempoOrPauseTag: templateSet?.tempoOrPauseTag ?? 'standard',
        ...(templateSet?.assistanceCue ? { assistanceCue: templateSet.assistanceCue } : {}),
        isClean: true,
        restSec: templateSet?.restSec ?? exercise?.defaultRestSec ?? 120,
      };

      const nextExercises = prev.exercises.map((blk, idx) => {
        if (idx !== blockIndex) return blk;
        const reordered = [...blk.sets, newSet].map((s, orderIdx) => ({
          ...s,
          setOrder: orderIdx + 1,
        }));
        return { ...blk, sets: reordered };
      });

      return {
        ...prev,
        exercises: nextExercises,
        updatedAt: new Date().toISOString(),
      };
    });
  }

  function handleRemoveWorkingSet(blockIndex: number) {
    setDraftSession((prev) => {
      if (!prev) return prev;
      const targetBlock = prev.exercises[blockIndex];
      if (!targetBlock) return prev;
      const workingSets = targetBlock.sets.filter((s) => !s.isWarmup);
      if (workingSets.length <= 1) return prev;

      // Prefer removing the last uncompleted working set; otherwise remove the last working set.
      let removeId: string | null = null;
      for (let i = targetBlock.sets.length - 1; i >= 0; i -= 1) {
        const s = targetBlock.sets[i];
        if (!s.isWarmup && !s.completedAt) {
          removeId = s.id;
          break;
        }
      }
      if (!removeId) {
        removeId = workingSets[workingSets.length - 1].id;
      }

      const nextExercises = prev.exercises.map((blk, idx) => {
        if (idx !== blockIndex) return blk;
        const filtered = blk.sets
          .filter((s) => s.id !== removeId)
          .map((s, orderIdx) => ({ ...s, setOrder: orderIdx + 1 }));
        return { ...blk, sets: filtered };
      });

      return {
        ...prev,
        exercises: nextExercises,
        updatedAt: new Date().toISOString(),
      };
    });
  }

  function handleAddFreeExercise(exercise: Exercise) {
    if (!draftSession) return;
    if (draftSession.exercises.length >= 16) {
      flashNotice('Maximum de 16 exercices atteint pour cette séance.');
      setShowAddExerciseSheet(false);
      return;
    }

    const section = resolveSectionForExercise(exercise);
    const setsCount = Math.min(12, Math.max(1, exercise.defaultSets));
    const stamp = Date.now();
    const sets: WorkoutSet[] = Array.from({ length: setsCount }, (_, idx) => ({
      id: `${exercise.id}-free-${stamp}-${idx + 1}`,
      exerciseId: exercise.id,
      setOrder: idx + 1,
      isWarmup: false,
      targetLoadKg: 0,
      targetRepsOrSec: exercise.repRangeMin,
      tempoOrPauseTag: exercise.metricType === 'isometric_sec' ? 'strict_iso' : 'standard',
      isClean: true,
      restSec: exercise.defaultRestSec,
    }));

    const newBlock: PlannedExerciseBlock = {
      exerciseId: exercise.id,
      section,
      progressionCue: 'Exercice ajouté librement pour cette séance.',
      sets,
    };

    setDraftSession((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        exercises: [...prev.exercises, newBlock],
        updatedAt: new Date().toISOString(),
      };
    });

    setShowAddExerciseSheet(false);
    setAddExerciseSearch('');
    setAddExerciseFilter('all');
    flashNotice(`${exercise.shortName} ajouté à la séance.`);
  }

  function handleRemoveExerciseToday(exerciseId: string) {
    setDraftSession((prev) => {
      if (!prev) return prev;
      if (prev.exercises.length <= 1) {
        flashNotice('Garde au moins 1 exercice dans la séance.');
        return prev;
      }
      const nextExercises = prev.exercises.filter((blk) => blk.exerciseId !== exerciseId);
      if (nextExercises.length === prev.exercises.length) return prev;
      return {
        ...prev,
        exercises: nextExercises,
        updatedAt: new Date().toISOString(),
      };
    });
    const ex = catalogMap.get(exerciseId);
    flashNotice(`${ex?.shortName ?? 'Exercice'} retiré pour aujourd’hui uniquement.`);
  }

  async function handleAdaptWeek(newType: SessionType) {
    setAdaptingWeek(true);
    try {
      const changes = await overrideDayAndReplan(todayDayIndex, newType);
      const label = SESSION_TYPE_LABELS[newType].shortLabel;
      const summaryText =
        changes.length > 0
          ? `Semaine rééquilibrée pour ${label} (${changes.length} ajustement${changes.length > 1 ? 's' : ''}).`
          : `Journée passée sur ${label} — équilibre hebdo déjà respecté.`;
      setReplanSummary({ message: summaryText, changes });
      setSelectedSessionType(null);
      setShowChangePlanSheet(false);
    } finally {
      setAdaptingWeek(false);
    }
  }

  const effectiveDurationMin = useMemo(() => {
    if (draftSession?.durationMin) return draftSession.durationMin;
    if (elapsedSeconds >= 120) {
      return Math.min(360, Math.max(5, Math.round(elapsedSeconds / 60)));
    }
    return expressMode ? 40 : 60;
  }, [draftSession?.durationMin, elapsedSeconds, expressMode]);

  function handleSelectDuration(minutes: number) {
    setDraftSession((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        durationMin: minutes,
        updatedAt: new Date().toISOString(),
      };
    });
  }

  async function handleFinishSession() {
    if (!draftSession) return;
    setSaving(true);
    try {
      const ok = await completeWorkoutSession(
        {
          ...draftSession,
          durationMin: effectiveDurationMin,
          notes: sessionNotes.trim() || undefined,
          postFeedback: feedback,
        },
        feedback,
        sessionNotes.trim() || undefined,
      );
      if (ok) {
        setRestTimer(null);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickSaveDraft() {
    if (!draftSession) return;
    await saveWorkoutSession({
      ...draftSession,
      durationMin: effectiveDurationMin,
      notes: sessionNotes.trim() || undefined,
      postFeedback: feedback,
    });
  }

  const completedSetsCount = useMemo(() => {
    if (!draftSession) return 0;
    return draftSession.exercises.reduce(
      (sum, blk) => sum + blk.sets.filter((s) => !s.isWarmup && Boolean(s.completedAt)).length,
      0,
    );
  }, [draftSession]);

  const totalWorkingSetsCount = useMemo(() => {
    if (!draftSession) return 0;
    return draftSession.exercises.reduce(
      (sum, blk) => sum + blk.sets.filter((s) => !s.isWarmup).length,
      0,
    );
  }, [draftSession]);

  const cleanPct = useMemo(() => {
    if (!draftSession) return null;
    const completed = draftSession.exercises.flatMap((blk) =>
      blk.sets.filter((s) => !s.isWarmup && Boolean(s.completedAt)),
    );
    if (completed.length === 0) return null;
    const cleanCount = completed.filter((s) => s.isClean).length;
    return Math.round((cleanCount / completed.length) * 100);
  }, [draftSession]);

  const progressPct =
    totalWorkingSetsCount > 0
      ? Math.min(100, Math.round((completedSetsCount / totalWorkingSetsCount) * 100))
      : 0;

  const availableEquipmentSet = useMemo(
    () => new Set(activeEquipmentProfile.availableEquipment),
    [activeEquipmentProfile.availableEquipment],
  );

  return (
    <div id="today-page" className="space-y-4">
      {/* Top compact header */}
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-widest" style={{ color: 'var(--accent)' }}>
            Séance Live
          </p>
          <h1 className="mt-0.5 truncate text-2xl font-extrabold tracking-tight" style={{ color: 'var(--ink)' }}>
            {draftSession
              ? draftSession.title
              : activeSessionType
                ? getSessionTitle(activeSessionType, profile.bonusModule)
                : 'Repos & Récupération'}
          </h1>
        </div>
        <button
          id="today-theme-toggle-btn"
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Passer en mode clair plein soleil' : 'Passer en mode sombre'}
          className="surface-card flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--ink)',
          }}
        >
          {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
        </button>
      </header>

      {/* Quick context pills */}
      <div className="flex flex-wrap gap-2">
        <button
          id="today-block-pill"
          type="button"
          onClick={onNavigatePlanning}
          className="surface-card inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border px-3 text-xs font-bold"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--ink-secondary)',
          }}
        >
          <TrendingUp size={14} style={{ color: 'var(--accent)' }} />
          {BLOCK_LABELS[profile.activeBlock].shortLabel}
        </button>

        <button
          id="today-equipment-pill"
          type="button"
          onClick={() => setShowEquipSheet(true)}
          className="surface-card inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border px-3 text-xs font-bold"
          style={{
            backgroundColor: isVacation ? 'var(--warn-soft)' : 'var(--surface)',
            borderColor: isVacation ? 'var(--warn)' : 'var(--border)',
            color: isVacation ? 'var(--warn)' : 'var(--ink-secondary)',
          }}
        >
          {isVacation ? <Luggage size={14} /> : <Dumbbell size={14} style={{ color: 'var(--skill)' }} />}
          {activeEquipmentProfile.name}
        </button>
      </div>

      {/* Live HUD Strip */}
      {draftSession ? (
        <section
          id="today-live-hud"
          className="surface-card space-y-2.5 rounded-3xl border p-3.5"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="flex items-center gap-3">
            <div
              className="h-2 flex-1 overflow-hidden rounded-full"
              style={{ backgroundColor: 'var(--surface-muted)' }}
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Progression des séries"
            >
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${progressPct}%`,
                  backgroundColor: 'var(--accent)',
                }}
              />
            </div>
            <span
              className="font-mono-num shrink-0 text-xs font-extrabold"
              style={{ color: 'var(--accent)' }}
            >
              {completedSetsCount}/{totalWorkingSetsCount} séries
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <div
                className="flex min-h-[48px] items-center gap-1.5 rounded-2xl border px-3"
                style={{
                  backgroundColor: 'var(--surface-muted)',
                  borderColor: 'var(--border)',
                }}
              >
                <Clock size={14} style={{ color: 'var(--skill)' }} className="shrink-0" />
                <span
                  className="font-mono-num text-xs font-extrabold"
                  style={{ color: 'var(--ink)' }}
                >
                  {formatElapsedMmSs(elapsedSeconds)}
                </span>
              </div>

              <div
                className="flex min-h-[48px] items-center gap-1.5 rounded-2xl border px-3"
                style={{
                  backgroundColor:
                    cleanPct === null
                      ? 'var(--surface-muted)'
                      : cleanPct >= 85
                        ? 'var(--ok-soft)'
                        : 'var(--warn-soft)',
                  borderColor:
                    cleanPct === null
                      ? 'var(--border)'
                      : cleanPct >= 85
                        ? 'transparent'
                        : 'var(--warn)',
                }}
              >
                <span
                  className="font-mono-num text-xs font-extrabold"
                  style={{
                    color:
                      cleanPct === null
                        ? 'var(--muted)'
                        : cleanPct >= 85
                          ? 'var(--ok)'
                          : 'var(--warn)',
                  }}
                >
                  {cleanPct === null ? '—' : `${cleanPct}%`}
                </span>
                <span
                  className="text-[11px] font-bold"
                  style={{
                    color:
                      cleanPct === null
                        ? 'var(--muted)'
                        : cleanPct >= 85
                          ? 'var(--ok)'
                          : 'var(--warn)',
                  }}
                >
                  Clean
                </span>
              </div>
            </div>

            <button
              id="today-express-toggle-btn"
              type="button"
              aria-pressed={expressMode}
              onClick={handleToggleExpressMode}
              className="inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-2xl border px-3 text-xs font-extrabold transition-colors"
              style={{
                backgroundColor: expressMode ? 'var(--accent)' : 'var(--surface-elevated)',
                borderColor: expressMode ? 'var(--accent)' : 'var(--border)',
                color: expressMode ? 'var(--accent-ink)' : 'var(--ink)',
              }}
            >
              <Zap size={14} />
              Express 35m
            </button>
          </div>
        </section>
      ) : null}

      {/* Brief live feedback notice */}
      {liveNotice ? (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-xs font-semibold"
          style={{
            backgroundColor: 'var(--surface-elevated)',
            borderColor: 'var(--border-strong)',
            color: 'var(--ink)',
          }}
        >
          <span>{liveNotice}</span>
          <button
            type="button"
            aria-label="Fermer le message"
            onClick={() => setLiveNotice(null)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
            style={{ color: 'var(--muted)' }}
          >
            <X size={14} />
          </button>
        </div>
      ) : null}

      {/* Deload banner */}
      {profile.deloadActive || deloadStatus.shouldRecommendDeload ? (
        <div
          id="today-deload-banner"
          className="flex items-start gap-2.5 rounded-2xl border p-3 text-xs font-semibold leading-snug"
          style={{
            backgroundColor: profile.deloadActive ? 'var(--skill-soft)' : 'var(--warn-soft)',
            borderColor: profile.deloadActive ? 'var(--skill)' : 'var(--warn)',
            color: profile.deloadActive ? 'var(--skill)' : 'var(--warn)',
          }}
        >
          <BatteryCharging size={17} className="mt-0.5 shrink-0" />
          <div className="min-w-0 flex-1">
            {profile.deloadActive
              ? 'Semaine de décharge active : -40 % de volume, technique fluide et repos prolongé.'
              : deloadStatus.message}
          </div>
        </div>
      ) : null}

      {/* Session selector pills + Change plan button */}
      <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        {SESSION_CHOICES.map((choice) => {
          const isSelected = activeSessionType === choice.type;
          return (
            <button
              key={choice.type}
              id={`today-session-choice-${choice.type}`}
              type="button"
              aria-pressed={isSelected}
              onClick={() => {
                if (todaySession && choice.type === todaySession.sessionType) {
                  setSelectedSessionType(null);
                } else {
                  setSelectedSessionType(choice.type);
                }
              }}
              className="min-h-[48px] shrink-0 rounded-2xl border px-3.5 text-xs font-bold transition-colors"
              style={{
                backgroundColor: isSelected ? 'var(--accent)' : 'var(--surface)',
                borderColor: isSelected ? 'var(--accent)' : 'var(--border)',
                color: isSelected ? 'var(--accent-ink)' : 'var(--ink-secondary)',
              }}
            >
              {choice.short}
            </button>
          );
        })}

        <button
          id="today-change-plan-btn"
          type="button"
          onClick={() => setShowChangePlanSheet(true)}
          className="inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-2xl border px-3 text-xs font-bold"
          style={{
            backgroundColor: 'var(--surface-elevated)',
            borderColor: 'var(--border-strong)',
            color: 'var(--skill)',
          }}
        >
          <CalendarClock size={14} />
          Changer
        </button>
      </div>

      {/* Dynamic Session Override Banner */}
      {isOverridingPlanned && selectedSessionType ? (
        <div
          id="today-override-banner"
          className="surface-card space-y-2.5 rounded-2xl border p-3.5"
          style={{
            backgroundColor: 'var(--skill-soft)',
            borderColor: 'var(--skill)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-bold leading-snug" style={{ color: 'var(--ink)' }}>
              Prévu aujourd’hui :{' '}
              <span style={{ color: 'var(--skill)' }}>
                {SESSION_TYPE_LABELS[todayPlannedType].shortLabel}
              </span>{' '}
              → Tu fais{' '}
              <span style={{ color: 'var(--accent)' }}>
                {SESSION_TYPE_LABELS[selectedSessionType].shortLabel}
              </span>{' '}
              ?
            </p>
            <button
              type="button"
              onClick={() => setShowChangePlanSheet(true)}
              className="shrink-0 text-[11px] font-bold underline"
              style={{ color: 'var(--skill)' }}
            >
              Escalade / Repos
            </button>
          </div>
          <Button
            id="today-adapt-week-btn"
            variant="primary"
            fullWidth
            disabled={adaptingWeek}
            onClick={() => void handleAdaptWeek(selectedSessionType)}
          >
            <RefreshCw size={15} className={adaptingWeek ? 'animate-spin' : ''} />
            {adaptingWeek ? 'Rééquilibrage...' : 'Adapter ma semaine automatiquement'}
          </Button>
        </div>
      ) : null}

      {/* Replan Changes Summary */}
      {replanSummary ? (
        <div
          id="today-replan-summary"
          className="surface-card space-y-2 rounded-2xl border p-3"
          style={{
            backgroundColor: 'var(--ok-soft)',
            borderColor: 'var(--ok)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 text-xs font-bold" style={{ color: 'var(--ok)' }}>
              <Sparkles size={15} className="mt-0.5 shrink-0" />
              <span>{replanSummary.message}</span>
            </div>
            <button
              type="button"
              aria-label="Fermer le résumé"
              onClick={() => setReplanSummary(null)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
              style={{ color: 'var(--ok)' }}
            >
              <X size={14} />
            </button>
          </div>
          {replanSummary.changes.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {replanSummary.changes.map((ch) => (
                <span
                  key={`${ch.dayIndex}-${ch.to}`}
                  className="rounded-lg border px-2 py-1 text-[11px] font-semibold"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  {ch.dayLabel} : {SESSION_TYPE_LABELS[ch.from].shortLabel} →{' '}
                  {SESSION_TYPE_LABELS[ch.to].shortLabel}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* 10s check-in */}
      <CheckInCard
        activeCheckin={activeCheckin ?? null}
        latestClimbingLog={latestClimbingLog}
        isPullSession={activeSessionType === 'pull_force_mu'}
        onSubmit={async (payload) => {
          await submitCheckin(payload);
        }}
      />

      {/* Rest day or live exercise sections */}
      {!draftSession ? (
        <Card id="today-rest-card" className="surface-card">
          <h2 className="text-lg font-extrabold" style={{ color: 'var(--ink)' }}>
            Journée de récupération
          </h2>
          <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
            Aucune séance principale planifiée aujourd’hui. Profite de ce repos pour régénérer tes tendons ou sélectionne une séance ci-dessus si tu souhaites t’entraîner.
          </p>
          <Button
            id="today-start-bonus-btn"
            variant="secondary"
            fullWidth
            className="mt-3"
            onClick={() => setSelectedSessionType('bonus_6')}
          >
            Ouvrir la séance Bonus #6
          </Button>
        </Card>
      ) : (
        <div className="space-y-4">
          {groupedBlocks.map(({ section, items }) => {
            const secMeta = SECTION_LABELS[section];
            return (
              <section key={section} className="space-y-3">
                <div className="px-1">
                  <h2
                    className="text-sm font-extrabold uppercase tracking-wider"
                    style={{
                      color:
                        section === 'handstand_fresh'
                          ? 'var(--skill)'
                          : section === 'main'
                            ? 'var(--accent)'
                            : 'var(--ink-secondary)',
                    }}
                  >
                    {secMeta.title}
                  </h2>
                  <p className="mt-0.5 text-[11px]" style={{ color: 'var(--muted)' }}>
                    {secMeta.subtitle}
                  </p>
                </div>

                {items.map(({ block, index: blockIndex }) => {
                  const exercise = catalogMap.get(block.exerciseId);
                  if (!exercise) return null;

                  const warmupSets = block.sets.filter((s) => s.isWarmup);
                  const workingSets = block.sets.filter((s) => !s.isWarmup);
                  const showWarmups = Boolean(showWarmupsMap[block.exerciseId]);
                  const firstWorkingLoad = workingSets[0]?.targetLoadKg ?? 0;
                  const warmupPreview =
                    exercise.metricType === 'weighted_reps' && firstWorkingLoad > 0
                      ? generateWarmupSets(firstWorkingLoad, activeEquipmentProfile.minPlateIncrementKg)
                      : [];

                  return (
                    <Card
                      key={`${block.exerciseId}-${blockIndex}`}
                      id={`exercise-card-${block.exerciseId}`}
                      className="surface-card"
                    >
                      <button
                        id={`open-exercise-sheet-${block.exerciseId}`}
                        type="button"
                        onClick={() => setActiveExerciseSheet(exercise)}
                        className="mb-2 flex min-h-[48px] w-full items-start justify-between gap-2 text-left"
                      >
                        <div className="min-w-0">
                          <h3 className="text-[15px] font-extrabold leading-snug" style={{ color: 'var(--ink)' }}>
                            {exercise.name}
                          </h3>
                          {block.lastSessionSummary ? (
                            <p className="mt-0.5 text-[11px] font-semibold" style={{ color: 'var(--skill)' }}>
                              Dernière fois : {block.lastSessionSummary}
                            </p>
                          ) : null}
                          <p className="mt-0.5 text-[11px]" style={{ color: 'var(--muted)' }}>
                            {block.progressionCue}
                          </p>
                        </div>
                        <Badge tone={exercise.tendonRiskLevel === 'high' ? 'warn' : 'neutral'}>
                          Fiche
                        </Badge>
                      </button>

                      {block.substitutedReason ? (
                        <div
                          className="mb-2.5 rounded-xl border px-3 py-1.5 text-[11px] font-semibold"
                          style={{
                            backgroundColor: 'var(--warn-soft)',
                            borderColor: 'transparent',
                            color: 'var(--warn)',
                          }}
                        >
                          {block.substitutedReason}
                        </div>
                      ) : null}

                      {warmupSets.length > 0 ? (
                        <div className="mb-2.5">
                          <button
                            id={`warmup-toggle-${block.exerciseId}`}
                            type="button"
                            aria-expanded={showWarmups}
                            onClick={() =>
                              setShowWarmupsMap((prev) => ({
                                ...prev,
                                [block.exerciseId]: !prev[block.exerciseId],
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
                              Gammes d’échauffement ({warmupSets.length})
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
                                  exercise={exercise}
                                  indexLabel={`É${wIdx + 1}`}
                                  onUpdate={(patch) => updateSet(blockIndex, set.id, patch)}
                                  onCompleteToggle={(next) =>
                                    handleCompleteToggle(blockIndex, set, exercise, next)
                                  }
                                  onOpenIsoTimer={() =>
                                    setIsoModal({
                                      blockIndex,
                                      setId: set.id,
                                      exerciseName: exercise.shortName,
                                      targetSec: set.targetRepsOrSec,
                                    })
                                  }
                                />
                              ))}
                            </div>
                          ) : null}
                        </div>
                      ) : null}

                      <div className="space-y-2">
                        {workingSets.map((set, sIdx) => (
                          <LiveSetRow
                            key={set.id}
                            set={set}
                            exercise={exercise}
                            indexLabel={`S${sIdx + 1}`}
                            onUpdate={(patch) => updateSet(blockIndex, set.id, patch)}
                            onCompleteToggle={(next) =>
                              handleCompleteToggle(blockIndex, set, exercise, next)
                            }
                            onOpenIsoTimer={() =>
                              setIsoModal({
                                blockIndex,
                                setId: set.id,
                                exerciseName: exercise.shortName,
                                targetSec: set.targetRepsOrSec,
                              })
                            }
                          />
                        ))}
                      </div>

                      {/* Zero-restriction live set editing */}
                      <div className="mt-2.5 grid grid-cols-2 gap-2">
                        <button
                          id={`remove-set-${block.exerciseId}`}
                          type="button"
                          aria-label="Retirer une série"
                          disabled={workingSets.length <= 1}
                          onClick={() => handleRemoveWorkingSet(blockIndex)}
                          className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold disabled:opacity-40"
                          style={{
                            backgroundColor: 'var(--surface-muted)',
                            borderColor: 'var(--border)',
                            color: 'var(--ink-secondary)',
                          }}
                        >
                          <Minus size={14} />
                          Série
                        </button>
                        <button
                          id={`add-set-${block.exerciseId}`}
                          type="button"
                          aria-label="Ajouter une série"
                          disabled={block.sets.length >= 12}
                          onClick={() => handleAddWorkingSet(blockIndex)}
                          className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold disabled:opacity-40"
                          style={{
                            backgroundColor: 'var(--surface-elevated)',
                            borderColor: 'var(--border)',
                            color: 'var(--accent)',
                          }}
                        >
                          <Plus size={14} />
                          Série
                        </button>
                      </div>
                    </Card>
                  );
                })}
              </section>
            );
          })}

          {/* Add any free exercise on the fly */}
          <Button
            id="today-add-exercise-btn"
            variant="secondary"
            fullWidth
            size="lg"
            disabled={draftSession.exercises.length >= 16}
            onClick={() => setShowAddExerciseSheet(true)}
            className="surface-card border-dashed"
            style={{ borderColor: 'var(--border-strong)' }}
          >
            <Plus size={18} style={{ color: 'var(--accent)' }} />
            Ajouter un exercice libre
          </Button>

          {/* Session end feedback & notes */}
          <Card id="session-finish-card" className="surface-card">
            <h2 className="mb-1 text-base font-extrabold" style={{ color: 'var(--ink)' }}>
              Clôture &amp; ressenti
            </h2>
            <p className="mb-3 text-xs" style={{ color: 'var(--muted)' }}>
              Dicte ou note tes sensations pour affiner automatiquement la prochaine séance.
            </p>

            {/* Editable session duration quick pills */}
            <div className="mb-3.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
                  Durée de la séance
                </span>
                <span
                  className="font-mono-num text-xs font-extrabold"
                  style={{ color: 'var(--accent)' }}
                >
                  {effectiveDurationMin} min
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {DURATION_PRESETS.map((mins) => {
                  const active = effectiveDurationMin === mins;
                  return (
                    <button
                      key={mins}
                      id={`session-duration-${mins}`}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSelectDuration(mins)}
                      className="font-mono-num min-h-[48px] rounded-xl border text-xs font-bold transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--accent)' : 'var(--surface-muted)',
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                        color: active ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                      }}
                    >
                      {mins}m
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mb-3 grid grid-cols-3 gap-2">
              {(['too_easy', 'calibrated', 'too_hard'] as SessionFeedback[]).map((opt) => {
                const active = feedback === opt;
                return (
                  <button
                    key={opt}
                    id={`session-feedback-${opt}`}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFeedback(opt)}
                    className="min-h-[48px] rounded-xl border px-2 text-xs font-bold"
                    style={{
                      backgroundColor: active ? 'var(--accent)' : 'var(--surface-muted)',
                      borderColor: active ? 'var(--accent)' : 'var(--border)',
                      color: active ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                    }}
                  >
                    {FEEDBACK_LABELS[opt]}
                  </button>
                );
              })}
            </div>

            <textarea
              id="session-notes-textarea"
              rows={3}
              value={sessionNotes}
              onChange={(e) => setSessionNotes(e.target.value)}
              placeholder="Note de séance (compatible dictée vocale iPhone)..."
              className="mb-3 w-full rounded-2xl border p-3 text-sm leading-relaxed"
              style={{
                backgroundColor: 'var(--surface-muted)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            />

            <div className="space-y-2">
              <Button
                id="session-complete-btn"
                variant="primary"
                size="lg"
                fullWidth
                disabled={saving}
                onClick={() => void handleFinishSession()}
              >
                <CheckCircle2 size={19} />
                {saving ? 'Validation...' : 'Valider la séance'}
              </Button>
              <Button
                id="session-save-draft-btn"
                variant="secondary"
                fullWidth
                onClick={() => void handleQuickSaveDraft()}
              >
                Sauvegarder en cours
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Docked rest timer */}
      {restTimer ? (
        <RestTimerBar
          initialSeconds={restTimer.seconds}
          label={restTimer.label}
          timerKey={restTimer.key}
          onDismiss={() => setRestTimer(null)}
        />
      ) : null}

      {/* Isometric Hold Timer */}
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

      {/* Exercise details bottom sheet */}
      <ExerciseSheet
        open={Boolean(activeExerciseSheet)}
        exercise={activeExerciseSheet}
        catalog={catalog}
        activeEquipment={activeEquipmentProfile}
        preferences={preferences}
        preference={activeExerciseSheet ? prefMap.get(activeExerciseSheet.id) : undefined}
        onClose={() => setActiveExerciseSheet(null)}
        onSetPreference={async (exId, status) => {
          await setExercisePreference(exId, status);
        }}
        onSwapToday={(fromId, toId) => swapExerciseForToday(fromId, toId)}
        onRemoveToday={(exId) => handleRemoveExerciseToday(exId)}
        onAnalyzeVideo={(exId) => onNavigateVideoAnalysis(exId)}
      />

      {/* Quick equipment switcher sheet */}
      <Sheet
        id="quick-equipment-sheet"
        open={showEquipSheet}
        onClose={() => setShowEquipSheet(false)}
        title="Changer de matériel"
        subtitle="Substitution instantanée de la séance du jour."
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

      {/* Change today's plan & auto-rebalance sheet */}
      <Sheet
        id="change-plan-sheet"
        open={showChangePlanSheet}
        onClose={() => setShowChangePlanSheet(false)}
        title="Changer la séance du jour"
        subtitle="Les jours restants de la semaine se rééquilibrent automatiquement."
      >
        <div className="space-y-2">
          {CHANGE_PLAN_OPTIONS.map((opt) => {
            const isCurrentPlanned = todayPlannedType === opt.type;
            return (
              <button
                key={opt.type}
                id={`change-plan-option-${opt.type}`}
                type="button"
                disabled={adaptingWeek}
                onClick={() => void handleAdaptWeek(opt.type)}
                className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left disabled:opacity-50"
                style={{
                  backgroundColor: isCurrentPlanned ? 'var(--accent-soft)' : 'var(--surface-muted)',
                  borderColor: isCurrentPlanned ? 'var(--accent)' : 'var(--border)',
                  color: 'var(--ink)',
                }}
              >
                <div className="min-w-0">
                  <p className="text-sm font-extrabold">{opt.label}</p>
                  <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
                    {opt.subtitle}
                  </p>
                </div>
                {isCurrentPlanned ? <Badge tone="accent">Prévu</Badge> : null}
              </button>
            );
          })}
        </div>
      </Sheet>

      {/* Searchable free exercise adder sheet */}
      <Sheet
        id="add-exercise-sheet"
        open={showAddExerciseSheet}
        onClose={() => {
          setShowAddExerciseSheet(false);
          setAddExerciseSearch('');
          setAddExerciseFilter('all');
        }}
        title="Ajouter un exercice libre"
        subtitle="Ajoute n’importe quel exercice du catalogue à la séance en cours."
      >
        <div className="space-y-3">
          <div className="relative">
            <Search
              size={16}
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2"
              style={{ color: 'var(--muted)' }}
            />
            <input
              id="add-exercise-search-input"
              type="search"
              value={addExerciseSearch}
              onChange={(e) => setAddExerciseSearch(e.target.value)}
              placeholder="Rechercher (planche, traction, dips, HS...)"
              className="min-h-[48px] w-full rounded-2xl border pr-10 pl-10 text-sm font-medium"
              style={{
                backgroundColor: 'var(--surface-muted)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            />
            {addExerciseSearch ? (
              <button
                type="button"
                aria-label="Effacer la recherche"
                onClick={() => setAddExerciseSearch('')}
                className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl"
                style={{ color: 'var(--muted)' }}
              >
                <X size={15} />
              </button>
            ) : null}
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {ADD_EXERCISE_FILTERS.map((f) => {
              const active = addExerciseFilter === f.value;
              return (
                <button
                  key={f.value}
                  id={`add-exercise-filter-${f.value}`}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setAddExerciseFilter(f.value)}
                  className="min-h-[48px] shrink-0 rounded-xl border px-3 text-xs font-bold"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'var(--surface-muted)',
                    borderColor: active ? 'var(--accent)' : 'var(--border)',
                    color: active ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                  }}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <div className="max-h-[46dvh] space-y-2 overflow-y-auto pr-0.5">
            {filteredAddExercises.length === 0 ? (
              <p className="py-6 text-center text-xs font-medium" style={{ color: 'var(--muted)' }}>
                Aucun exercice ne correspond à cette recherche.
              </p>
            ) : (
              filteredAddExercises.map((ex) => {
                const isCompatible = ex.requiredEquipment.every((item) =>
                  availableEquipmentSet.has(item),
                );
                const unitLabel = ex.metricType === 'isometric_sec' ? ' s' : ' reps';
                return (
                  <button
                    key={ex.id}
                    id={`add-exercise-option-${ex.id}`}
                    type="button"
                    onClick={() => handleAddFreeExercise(ex)}
                    className="flex min-h-[56px] w-full items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left"
                    style={{
                      backgroundColor: 'var(--surface-muted)',
                      borderColor: 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold">{ex.name}</p>
                      <p className="mt-0.5 text-[11px]" style={{ color: 'var(--muted)' }}>
                        {ex.defaultSets}×{ex.repRangeMin}–{ex.repRangeMax}
                        {unitLabel} •{' '}
                        {ex.metricType === 'isometric_sec'
                          ? 'Isométrie'
                          : ex.metricType === 'weighted_reps'
                            ? 'Lesté'
                            : 'PDC'}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {!isCompatible ? <Badge tone="warn">Hors matos</Badge> : null}
                      <Plus size={16} style={{ color: 'var(--accent)' }} />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </Sheet>
    </div>
  );
}
