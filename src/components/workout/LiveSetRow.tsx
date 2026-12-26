import { Check, Minus, Plus, Timer } from 'lucide-react';
import type { Exercise, WorkoutSet } from '../../domain/schemas.js';
import { Badge, NumericInput } from '../ui/Primitives.tsx';
import { TEMPO_LABELS } from '../ui/domain-labels.ts';

interface LiveSetRowProps {
  set: WorkoutSet;
  exercise: Exercise;
  indexLabel: string;
  onUpdate: (patch: Partial<WorkoutSet>) => void;
  onCompleteToggle: (nextCompleted: boolean) => void;
  onOpenIsoTimer: () => void;
}

const RPE_VALUES = [7, 7.5, 8, 8.5, 9, 9.5, 10];

export function LiveSetRow({
  set,
  exercise,
  indexLabel,
  onUpdate,
  onCompleteToggle,
  onOpenIsoTimer,
}: LiveSetRowProps) {
  const isCompleted = Boolean(set.completedAt);
  const isWeighted = exercise.metricType === 'weighted_reps';
  const isIso = exercise.metricType === 'isometric_sec';
  const loadValue = set.actualLoadKg ?? set.targetLoadKg;
  const repsValue = set.actualRepsOrSec ?? set.targetRepsOrSec;
  const loadStep = isWeighted ? 2.5 : 1;

  return (
    <div
      id={`set-row-${set.id}`}
      className="rounded-2xl border p-3 transition-colors"
      style={{
        backgroundColor: isCompleted ? 'var(--surface-muted)' : 'var(--surface-elevated)',
        borderColor: isCompleted ? 'var(--ok)' : 'var(--border)',
      }}
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className="font-mono-num inline-flex h-7 min-w-[36px] items-center justify-center rounded-lg px-2 text-xs font-extrabold"
            style={{
              backgroundColor: isCompleted ? 'var(--ok-soft)' : 'var(--surface)',
              color: isCompleted ? 'var(--ok)' : 'var(--ink)',
            }}
          >
            {indexLabel}
          </span>
          {set.isWarmup ? <Badge tone="neutral">Échauff.</Badge> : null}
          {set.tempoOrPauseTag !== 'standard' ? (
            <Badge tone="skill">{TEMPO_LABELS[set.tempoOrPauseTag]}</Badge>
          ) : null}
          {set.assistanceCue ? <Badge tone="warn">{set.assistanceCue}</Badge> : null}
        </div>

        <button
          id={`set-complete-btn-${set.id}`}
          type="button"
          onClick={() => onCompleteToggle(!isCompleted)}
          aria-pressed={isCompleted}
          aria-label={isCompleted ? `Annuler la série ${indexLabel}` : `Valider la série ${indexLabel}`}
          className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-extrabold transition-colors"
          style={{
            backgroundColor: isCompleted ? 'var(--ok)' : 'var(--accent)',
            borderColor: 'transparent',
            color: isCompleted ? '#ffffff' : 'var(--accent-ink)',
          }}
        >
          <Check size={16} strokeWidth={3} />
          {isCompleted ? 'Fait' : 'Valider'}
        </button>
      </div>

      <div className={`grid gap-2 ${isWeighted ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {isWeighted ? (
          <div
            className="flex flex-col gap-1 rounded-xl border p-2"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
              Lest (kg)
            </span>
            <div className="flex items-center justify-between gap-1">
              <button
                id={`set-load-minus-${set.id}`}
                type="button"
                aria-label="Retirer 2,5 kg"
                onClick={() =>
                  onUpdate({ actualLoadKg: Math.max(0, Number((loadValue - loadStep).toFixed(1))) })
                }
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border"
                style={{
                  backgroundColor: 'var(--surface-elevated)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              >
                <Minus size={16} />
              </button>
              <NumericInput
                id={`set-load-input-${set.id}`}
                value={loadValue}
                min={0}
                max={200}
                allowDecimal
                fallback={set.targetLoadKg}
                ariaLabel="Lest en kg"
                onChange={(next) => {
                  if (next !== undefined) onUpdate({ actualLoadKg: next });
                }}
                className="font-mono-num h-12 min-w-0 flex-1 rounded-lg bg-transparent text-center text-base font-extrabold focus:outline-none"
                style={{ color: 'var(--ink)' }}
              />
              <button
                id={`set-load-plus-${set.id}`}
                type="button"
                aria-label="Ajouter 2,5 kg"
                onClick={() =>
                  onUpdate({ actualLoadKg: Math.min(200, Number((loadValue + loadStep).toFixed(1))) })
                }
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border"
                style={{
                  backgroundColor: 'var(--surface-elevated)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              >
                <Plus size={16} />
              </button>
            </div>
          </div>
        ) : null}

        <div
          className="flex flex-col gap-1 rounded-xl border p-2"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
              {isIso ? 'Secondes' : 'Répétitions'}
            </span>
            <span className="font-mono-num text-[10px] font-semibold" style={{ color: 'var(--muted)' }}>
              Cible : {set.targetRepsOrSec}
              {isIso ? ' s' : ''}
            </span>
          </div>
          <div className="flex items-center justify-between gap-1">
            <button
              id={`set-reps-minus-${set.id}`}
              type="button"
              aria-label={isIso ? 'Retirer 1 seconde' : 'Retirer 1 répétition'}
              onClick={() => onUpdate({ actualRepsOrSec: Math.max(0, repsValue - 1) })}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border"
              style={{
                backgroundColor: 'var(--surface-elevated)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            >
              <Minus size={16} />
            </button>
            <div className="flex min-w-0 flex-1 items-center justify-center">
              <NumericInput
                id={`set-reps-input-${set.id}`}
                value={repsValue}
                min={0}
                max={300}
                fallback={set.targetRepsOrSec}
                ariaLabel={isIso ? 'Durée en secondes' : 'Nombre de répétitions'}
                onChange={(next) => {
                  if (next !== undefined) onUpdate({ actualRepsOrSec: next });
                }}
                className="font-mono-num h-12 min-w-0 w-full rounded-lg bg-transparent text-center text-base font-extrabold focus:outline-none"
                style={{ color: 'var(--ink)' }}
              />
            </div>
            <button
              id={`set-reps-plus-${set.id}`}
              type="button"
              aria-label={isIso ? 'Ajouter 1 seconde' : 'Ajouter 1 répétition'}
              onClick={() => onUpdate({ actualRepsOrSec: Math.min(300, repsValue + 1) })}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border"
              style={{
                backgroundColor: 'var(--surface-elevated)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            >
              <Plus size={16} />
            </button>
            {isIso ? (
              <button
                id={`set-iso-timer-btn-${set.id}`}
                type="button"
                onClick={onOpenIsoTimer}
                aria-label="Lancer le chrono isométrique"
                className="flex h-12 shrink-0 items-center gap-1 rounded-xl border px-3 text-xs font-extrabold"
                style={{
                  backgroundColor: 'var(--skill-soft)',
                  borderColor: 'var(--skill)',
                  color: 'var(--skill)',
                }}
              >
                <Timer size={16} />
                Hold
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {!set.isWarmup ? (
        <div className="mt-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
              Rep Clean
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                id={`set-clean-yes-${set.id}`}
                type="button"
                aria-pressed={set.isClean}
                onClick={() => onUpdate({ isClean: true })}
                className="min-h-[48px] min-w-[68px] rounded-xl border px-3 text-xs font-bold"
                style={{
                  backgroundColor: set.isClean ? 'var(--ok-soft)' : 'var(--surface)',
                  borderColor: set.isClean ? 'var(--ok)' : 'var(--border)',
                  color: set.isClean ? 'var(--ok)' : 'var(--muted)',
                }}
              >
                Oui
              </button>
              <button
                id={`set-clean-no-${set.id}`}
                type="button"
                aria-pressed={!set.isClean}
                onClick={() => onUpdate({ isClean: false })}
                className="min-h-[48px] min-w-[68px] rounded-xl border px-3 text-xs font-bold"
                style={{
                  backgroundColor: !set.isClean ? 'var(--danger-soft)' : 'var(--surface)',
                  borderColor: !set.isClean ? 'var(--danger)' : 'var(--border)',
                  color: !set.isClean ? 'var(--danger)' : 'var(--muted)',
                }}
              >
                Non
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
            <span className="shrink-0 text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
              RPE
            </span>
            {RPE_VALUES.map((val) => {
              const active = set.rpe === val;
              const isHigh = val >= 9;
              return (
                <button
                  key={val}
                  id={`set-rpe-${set.id}-${String(val).replace('.', '_')}`}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onUpdate({ rpe: active ? undefined : val })}
                  className="font-mono-num flex min-h-[48px] min-w-[46px] shrink-0 items-center justify-center rounded-xl border px-2 text-xs font-bold"
                  style={{
                    backgroundColor: active
                      ? isHigh
                        ? 'var(--warn-soft)'
                        : 'var(--accent)'
                      : 'var(--surface)',
                    borderColor: active
                      ? isHigh
                        ? 'var(--warn)'
                        : 'var(--accent)'
                      : 'var(--border)',
                    color: active
                      ? isHigh
                        ? 'var(--warn)'
                        : 'var(--accent-ink)'
                      : 'var(--ink-secondary)',
                  }}
                >
                  {val.toString().replace('.', ',')}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
