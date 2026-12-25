import { useEffect, useMemo, useState } from 'react';
import {
  BatteryCharging,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Luggage,
  Moon,
  Sun,
  TrendingUp,
} from 'lucide-react';
import {
  generateWarmupSets,
  generateWorkoutSession,
  getSessionTitle,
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
  FEEDBACK_LABELS,
  SECTION_LABELS,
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

const SECTION_ORDER: Array<PlannedExerciseBlock['section']> = [
  'warmup',
  'handstand_fresh',
  'main',
  'bonus_fl',
  'accessory_core_prehab',
];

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
    activeCheckin,
    deloadStatus,
    theme,
    toggleTheme,
    switchEquipmentProfile,
    submitCheckin,
    setExercisePreference,
    swapExerciseForToday,
    saveWorkoutSession,
    completeWorkoutSession,
  } = useTraining();

  const [selectedSessionType, setSelectedSessionType] = useState<TrainableSessionType | null>(null);
  const [draftSession, setDraftSession] = useState<WorkoutSession | null>(todaySession);
  const [showWarmupsMap, setShowWarmupsMap] = useState<Record<string, boolean>>({});
  const [showEquipSheet, setShowEquipSheet] = useState(false);
  const [activeExerciseSheet, setActiveExerciseSheet] = useState<Exercise | null>(null);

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

  const isVacation =
    activeEquipmentProfile.presetType === 'vacation_bar_only' ||
    activeEquipmentProfile.presetType === 'vacation_none';

  const activeSessionType: TrainableSessionType | null =
    selectedSessionType ?? todaySession?.sessionType ?? null;

  const groupedBlocks = useMemo(() => {
    if (!draftSession) return [];
    return SECTION_ORDER.map((section) => ({
      section,
      items: draftSession.exercises
        .map((block, index) => ({ block, index }))
        .filter((entry) => entry.block.section === section),
    })).filter((group) => group.items.length > 0);
  }, [draftSession]);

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

  async function handleFinishSession() {
    if (!draftSession) return;
    setSaving(true);
    try {
      const ok = await completeWorkoutSession(
        {
          ...draftSession,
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

      {/* Quick context pills */}
      <div className="flex flex-wrap gap-2">
        <button
          id="today-block-pill"
          type="button"
          onClick={onNavigatePlanning}
          className="inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border px-3 text-xs font-bold"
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

        {totalWorkingSetsCount > 0 ? (
          <div
            className="font-mono-num inline-flex min-h-[48px] items-center rounded-2xl border px-3 text-xs font-extrabold"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--accent)',
            }}
          >
            {completedSetsCount}/{totalWorkingSetsCount} séries
          </div>
        ) : null}
      </div>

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

      {/* Session selector pills */}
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
      </div>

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
        <Card id="today-rest-card">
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
                    <Card key={`${block.exerciseId}-${blockIndex}`} id={`exercise-card-${block.exerciseId}`}>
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
                    </Card>
                  );
                })}
              </section>
            );
          })}

          {/* Session end feedback & notes */}
          <Card id="session-finish-card">
            <h2 className="mb-1 text-base font-extrabold" style={{ color: 'var(--ink)' }}>
              Clôture &amp; ressenti
            </h2>
            <p className="mb-3 text-xs" style={{ color: 'var(--muted)' }}>
              Dicte ou note tes sensations pour affiner automatiquement la prochaine séance.
            </p>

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
    </div>
  );
}
