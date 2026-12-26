import { ArrowLeft, CheckCircle2, Clock, Minus, ThumbsDown, ThumbsUp } from 'lucide-react';
import type {
  Exercise,
  ExercisePreference,
  ExercisePreferenceStatus,
  SessionFeedback,
  WorkoutSession,
} from '../../domain/schemas.js';
import { Button, Card } from '../ui/Primitives.tsx';
import { FEEDBACK_LABELS } from '../ui/domain-labels.ts';

interface WorkoutSummaryViewProps {
  session: WorkoutSession;
  catalogMap: Map<string, Exercise>;
  preferences: ExercisePreference[];
  elapsedSeconds: number;
  durationMin: number;
  onDurationChange: (min: number) => void;
  feedback: SessionFeedback;
  onFeedbackChange: (fb: SessionFeedback) => void;
  notes: string;
  onNotesChange: (notes: string) => void;
  onRateExercise: (exerciseId: string, status: ExercisePreferenceStatus) => Promise<void> | void;
  onBackToActive: () => void;
  onSaveComplete: () => Promise<void>;
  saving: boolean;
}

const DURATION_PRESETS = [35, 50, 75, 90] as const;

export function WorkoutSummaryView({
  session,
  catalogMap,
  preferences,
  elapsedSeconds,
  durationMin,
  onDurationChange,
  feedback,
  onFeedbackChange,
  notes,
  onNotesChange,
  onRateExercise,
  onBackToActive,
  onSaveComplete,
  saving,
}: WorkoutSummaryViewProps) {
  const prefMap = new Map(preferences.map((p) => [p.exerciseId, p.status]));

  let doneSets = 0;
  let totalSets = 0;
  let cleanSets = 0;
  let tonnageKg = 0;
  let isoSec = 0;

  for (const blk of session.exercises) {
    const ex = catalogMap.get(blk.exerciseId);
    const isIso = ex?.metricType === 'isometric_sec';
    for (const s of blk.sets) {
      if (s.isWarmup) continue;
      totalSets += 1;
      if (!s.completedAt) continue;
      doneSets += 1;
      if (s.isClean) cleanSets += 1;
      const val = s.actualRepsOrSec ?? s.targetRepsOrSec;
      const load = s.actualLoadKg ?? s.targetLoadKg;
      if (isIso) {
        isoSec += val;
      } else if (load > 0) {
        tonnageKg += load * val;
      }
    }
  }

  const cleanPct = doneSets > 0 ? Math.round((cleanSets / doneSets) * 100) : 0;
  const elapsedMins = Math.floor(elapsedSeconds / 60);

  return (
    <div id="workout-summary-view" className="space-y-4">
      <Card id="workout-summary-hero">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest" style={{ color: 'var(--accent)' }}>
              Clôture de séance
            </p>
            <h2 className="mt-0.5 text-xl font-extrabold tracking-tight" style={{ color: 'var(--ink)' }}>
              Bilan — {session.title}
            </h2>
          </div>
          <CheckCircle2 size={26} style={{ color: 'var(--ok)' }} className="shrink-0" />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div
            className="rounded-2xl border p-3"
            style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border)' }}
          >
            <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
              Durée
            </p>
            <p className="font-mono-num mt-1 text-lg font-extrabold" style={{ color: 'var(--ink)' }}>
              {durationMin} min
            </p>
            {elapsedMins > 0 ? (
              <p className="text-[10px]" style={{ color: 'var(--muted)' }}>
                Chrono {elapsedMins} min
              </p>
            ) : null}
          </div>

          <div
            className="rounded-2xl border p-3"
            style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border)' }}
          >
            <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
              Séries faites
            </p>
            <p className="font-mono-num mt-1 text-lg font-extrabold" style={{ color: 'var(--accent)' }}>
              {doneSets}/{totalSets}
            </p>
          </div>

          <div
            className="rounded-2xl border p-3"
            style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border)' }}
          >
            <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
              Rep Clean
            </p>
            <p
              className="font-mono-num mt-1 text-lg font-extrabold"
              style={{ color: doneSets === 0 ? 'var(--muted)' : cleanPct >= 85 ? 'var(--ok)' : 'var(--warn)' }}
            >
              {doneSets > 0 ? `${cleanPct} %` : '—'}
            </p>
          </div>

          <div
            className="rounded-2xl border p-3"
            style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border)' }}
          >
            <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
              {tonnageKg > 0 ? 'Lest cumulé' : 'Isométrie'}
            </p>
            <p className="font-mono-num mt-1 text-lg font-extrabold" style={{ color: 'var(--skill)' }}>
              {tonnageKg > 0 ? `${Math.round(tonnageKg)} kg` : `${isoSec} s`}
            </p>
          </div>
        </div>
      </Card>

      <Card id="session-finish-card">
        <div className="space-y-4">
          {/* Duration */}
          <div>
            <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold" style={{ color: 'var(--ink)' }}>
              <Clock size={14} style={{ color: 'var(--skill)' }} />
              Durée enregistrée
            </div>
            <div className="grid grid-cols-4 gap-2">
              {DURATION_PRESETS.map((mins) => {
                const active = durationMin === mins;
                return (
                  <button
                    key={mins}
                    id={`session-duration-${mins}`}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onDurationChange(mins)}
                    className="font-mono-num min-h-[48px] rounded-xl border text-xs font-extrabold transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--skill)' : 'var(--surface-muted)',
                      borderColor: active ? 'var(--skill)' : 'var(--border)',
                      color: active ? '#0b0d10' : 'var(--ink-secondary)',
                    }}
                  >
                    {mins}m
                  </button>
                );
              })}
            </div>
          </div>

          {/* Difficulty / feeling */}
          <div>
            <p className="mb-2 text-xs font-extrabold" style={{ color: 'var(--ink)' }}>
              Difficulté ressentie (ajuste la prochaine séance)
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(['too_easy', 'calibrated', 'too_hard'] as SessionFeedback[]).map((opt) => {
                const active = feedback === opt;
                return (
                  <button
                    key={opt}
                    id={`session-feedback-${opt}`}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onFeedbackChange(opt)}
                    className="min-h-[48px] rounded-xl border px-2 text-xs font-bold transition-colors"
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
          </div>

          {/* Notes */}
          <div>
            <label
              htmlFor="session-notes-textarea"
              className="mb-1.5 block text-xs font-extrabold"
              style={{ color: 'var(--ink)' }}
            >
              Notes &amp; sensations (dictée vocale iPhone ok)
            </label>
            <textarea
              id="session-notes-textarea"
              rows={3}
              value={notes}
              onChange={(e) => onNotesChange(e.target.value)}
              placeholder="Ex : coude nickel, adv tuck très propre sur les 2 premières séries..."
              className="w-full rounded-2xl border p-3 text-sm leading-relaxed"
              style={{
                backgroundColor: 'var(--surface-muted)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            />
          </div>
        </div>
      </Card>

      {/* Per-exercise rating */}
      <Card id="summary-exercise-ratings">
        <h3 className="text-sm font-extrabold" style={{ color: 'var(--ink)' }}>
          Ton avis sur les exercices
        </h3>
        <p className="mt-0.5 text-xs" style={{ color: 'var(--muted)' }}>
          Épingle ceux que tu kiffes ou exclus ceux qui ne te conviennent pas pour la suite.
        </p>

        <div className="mt-3 space-y-2">
          {Array.from(
            new Map(session.exercises.map((block) => [block.exerciseId, block])).values(),
          ).map((block) => {
            const ex = catalogMap.get(block.exerciseId);
            if (!ex) return null;
            const currentStatus = prefMap.get(ex.id) ?? 'neutral';
            return (
              <div
                key={ex.id}
                className="flex items-center justify-between gap-2 rounded-2xl border px-3 py-2"
                style={{
                  backgroundColor: 'var(--surface-elevated)',
                  borderColor: 'var(--border)',
                }}
              >
                <span className="min-w-0 truncate text-xs font-bold" style={{ color: 'var(--ink)' }}>
                  {ex.shortName}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    id={`rate-ex-pinned-${ex.id}`}
                    type="button"
                    aria-label={`Aimer ${ex.shortName}`}
                    aria-pressed={currentStatus === 'pinned'}
                    onClick={() => void onRateExercise(ex.id, currentStatus === 'pinned' ? 'neutral' : 'pinned')}
                    className="flex h-12 w-12 items-center justify-center rounded-xl border transition-colors"
                    style={{
                      backgroundColor: currentStatus === 'pinned' ? 'var(--ok-soft)' : 'var(--surface)',
                      borderColor: currentStatus === 'pinned' ? 'var(--ok)' : 'var(--border)',
                      color: currentStatus === 'pinned' ? 'var(--ok)' : 'var(--muted)',
                    }}
                  >
                    <ThumbsUp size={16} />
                  </button>
                  <button
                    id={`rate-ex-neutral-${ex.id}`}
                    type="button"
                    aria-label={`Neutre ${ex.shortName}`}
                    aria-pressed={currentStatus === 'neutral'}
                    onClick={() => void onRateExercise(ex.id, 'neutral')}
                    className="flex h-12 w-12 items-center justify-center rounded-xl border transition-colors"
                    style={{
                      backgroundColor: currentStatus === 'neutral' ? 'var(--surface-muted)' : 'var(--surface)',
                      borderColor: currentStatus === 'neutral' ? 'var(--border-strong)' : 'var(--border)',
                      color: currentStatus === 'neutral' ? 'var(--ink)' : 'var(--muted)',
                    }}
                  >
                    <Minus size={16} />
                  </button>
                  <button
                    id={`rate-ex-excluded-${ex.id}`}
                    type="button"
                    aria-label={`Éviter ${ex.shortName}`}
                    aria-pressed={currentStatus === 'excluded'}
                    onClick={() => void onRateExercise(ex.id, currentStatus === 'excluded' ? 'neutral' : 'excluded')}
                    className="flex h-12 w-12 items-center justify-center rounded-xl border transition-colors"
                    style={{
                      backgroundColor: currentStatus === 'excluded' ? 'var(--danger-soft)' : 'var(--surface)',
                      borderColor: currentStatus === 'excluded' ? 'var(--danger)' : 'var(--border)',
                      color: currentStatus === 'excluded' ? 'var(--danger)' : 'var(--muted)',
                    }}
                  >
                    <ThumbsDown size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="space-y-2">
        <Button
          id="session-complete-btn"
          variant="primary"
          size="lg"
          fullWidth
          disabled={saving}
          onClick={() => void onSaveComplete()}
        >
          <CheckCircle2 size={19} />
          {saving ? 'Enregistrement...' : 'Enregistrer la séance'}
        </Button>

        <Button
          id="summary-back-active-btn"
          variant="secondary"
          fullWidth
          onClick={onBackToActive}
        >
          <ArrowLeft size={16} />
          Retour aux exercices
        </Button>
      </div>
    </div>
  );
}
