import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CalendarDays,
  GripVertical,
  Lock,
  Mountain,
  RefreshCw,
  Slash,
} from 'lucide-react';
import { validateWeeklySchedule } from '../../domain/index.js';
import type {
  ClimbingLog,
  ScheduleDaySlot,
  SessionType,
  WeeklySchedule,
} from '../../domain/schemas.js';
import { Badge, Button, Card, SectionHeader } from '../ui/Primitives.tsx';
import { SESSION_TYPE_LABELS } from '../ui/domain-labels.ts';

const OVERRIDE_OPTIONS: Array<{ type: SessionType; label: string }> = [
  { type: 'push_1_planche_hspu', label: 'Push #1' },
  { type: 'push_2_planche_dips', label: 'Push #2' },
  { type: 'pull_force_mu', label: 'Pull & MU' },
  { type: 'bonus_6', label: 'Bonus #6' },
  { type: 'climbing', label: 'Escalade' },
  { type: 'rest', label: 'Repos' },
];

interface WeekPlannerProps {
  schedule: WeeklySchedule;
  climbingLogs: ClimbingLog[];
  onSwapDays: (dayIndexA: number, dayIndexB: number) => Promise<void> | void;
  onRegenerate: (climbingDays: number[], unavailableDays: number[]) => Promise<void> | void;
  onOverrideDayAndReplan: (dayIndex: number, newSessionType: SessionType) => Promise<void> | void;
}

export function WeekPlanner({
  schedule,
  climbingLogs,
  onSwapDays,
  onRegenerate,
  onOverrideDayAndReplan,
}: WeekPlannerProps) {
  const [selectedSwapDay, setSelectedSwapDay] = useState<number | null>(null);
  const [editingDay, setEditingDay] = useState<ScheduleDaySlot | null>(null);
  const [draggingDayIndex, setDraggingDayIndex] = useState<number | null>(null);
  const [dragOverDayIndex, setDragOverDayIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const dragSourceRef = useRef<number | null>(null);
  const dragTargetRef = useRef<number | null>(null);

  const climbingDays = useMemo(
    () => schedule.days.filter((d) => d.sessionType === 'climbing').map((d) => d.dayIndex),
    [schedule.days],
  );
  const unavailableDays = useMemo(
    () => schedule.days.filter((d) => d.unavailable).map((d) => d.dayIndex),
    [schedule.days],
  );

  const liveWarnings = useMemo(() => {
    const computed = validateWeeklySchedule(schedule.days, climbingLogs);
    return Array.from(new Set([...schedule.warnings, ...computed]));
  }, [schedule.days, schedule.warnings, climbingLogs]);

  function findDayIndexAtPoint(clientX: number, clientY: number): number | null {
    if (typeof document === 'undefined' || !document.elementsFromPoint) {
      return null;
    }
    const stack = document.elementsFromPoint(clientX, clientY);
    for (const el of stack) {
      const slotEl = el.closest('[data-week-day-index]') as HTMLElement | null;
      if (slotEl) {
        const parsed = Number(slotEl.dataset.weekDayIndex);
        if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 6) {
          return parsed;
        }
      }
    }
    return null;
  }

  function handleHandlePointerDown(e: ReactPointerEvent<HTMLButtonElement>, dayIndex: number) {
    if (busy) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragSourceRef.current = dayIndex;
    dragTargetRef.current = dayIndex;
    setDraggingDayIndex(dayIndex);
    setDragOverDayIndex(dayIndex);
    setEditingDay(null);
    setSelectedSwapDay(null);
  }

  function handleHandlePointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
    if (dragSourceRef.current === null) return;
    const hit = findDayIndexAtPoint(e.clientX, e.clientY);
    if (hit !== null && hit !== dragTargetRef.current) {
      dragTargetRef.current = hit;
      setDragOverDayIndex(hit);
    }
  }

  async function handleHandlePointerUp(e: ReactPointerEvent<HTMLButtonElement>) {
    if (dragSourceRef.current === null) return;
    const source = dragSourceRef.current;
    const target = findDayIndexAtPoint(e.clientX, e.clientY) ?? dragTargetRef.current;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragSourceRef.current = null;
    dragTargetRef.current = null;
    setDraggingDayIndex(null);
    setDragOverDayIndex(null);

    if (target !== null && target !== source) {
      setBusy(true);
      try {
        await onSwapDays(source, target);
      } finally {
        setBusy(false);
      }
    }
  }

  function handleHandlePointerCancel() {
    dragSourceRef.current = null;
    dragTargetRef.current = null;
    setDraggingDayIndex(null);
    setDragOverDayIndex(null);
  }

  async function handleTapDay(day: ScheduleDaySlot) {
    if (selectedSwapDay !== null) {
      if (selectedSwapDay === day.dayIndex) {
        setSelectedSwapDay(null);
        return;
      }
      setBusy(true);
      try {
        await onSwapDays(selectedSwapDay, day.dayIndex);
        setSelectedSwapDay(null);
        setEditingDay(null);
      } finally {
        setBusy(false);
      }
      return;
    }
    setEditingDay((prev) => (prev?.dayIndex === day.dayIndex ? null : day));
  }

  async function handleToggleClimbing(dayIndex: number) {
    const nextClimbing = climbingDays.includes(dayIndex)
      ? climbingDays.filter((idx) => idx !== dayIndex)
      : [...climbingDays, dayIndex].sort((a, b) => a - b);
    const nextUnavailable = unavailableDays.filter((idx) => idx !== dayIndex);
    setBusy(true);
    try {
      await onRegenerate(nextClimbing, nextUnavailable);
      setEditingDay(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleUnavailable(dayIndex: number) {
    const nextUnavailable = unavailableDays.includes(dayIndex)
      ? unavailableDays.filter((idx) => idx !== dayIndex)
      : [...unavailableDays, dayIndex].sort((a, b) => a - b);
    const nextClimbing = climbingDays.filter((idx) => idx !== dayIndex);
    setBusy(true);
    try {
      await onRegenerate(nextClimbing, nextUnavailable);
      setEditingDay(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleOverrideDay(dayIndex: number, newSessionType: SessionType) {
    setBusy(true);
    try {
      await onOverrideDayAndReplan(dayIndex, newSessionType);
      setEditingDay(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleAutoOptimize() {
    setBusy(true);
    try {
      await onRegenerate(climbingDays, unavailableDays);
      setSelectedSwapDay(null);
      setEditingDay(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card id="week-planner-card" className="surface-card">
      <SectionHeader
        title="Semaine interactive"
        subtitle={
          draggingDayIndex !== null
            ? `Relâche sur un jour pour échanger ${schedule.days[draggingDayIndex]?.dayLabel ?? ''}${dragOverDayIndex !== null && dragOverDayIndex !== draggingDayIndex ? ` ↔ ${schedule.days[dragOverDayIndex]?.dayLabel ?? ''}` : ''}`
            : selectedSwapDay !== null
              ? `Choisis le jour à échanger avec ${schedule.days[selectedSwapDay]?.dayLabel ?? ''}`
              : 'Glisse la poignée à gauche pour réorganiser, ou touche un jour.'
        }
        action={
          <Button
            id="week-planner-regenerate-btn"
            variant="secondary"
            disabled={busy}
            onClick={() => void handleAutoOptimize()}
          >
            <RefreshCw size={15} />
            Auto
          </Button>
        }
      />

      {draggingDayIndex !== null ? (
        <div
          id="week-planner-drag-banner"
          className="mb-3 flex items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs font-extrabold"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--accent)',
            color: 'var(--accent)',
          }}
        >
          <ArrowLeftRight size={14} />
          <span>
            Déplacement : {schedule.days[draggingDayIndex]?.dayLabel}
            {dragOverDayIndex !== null && dragOverDayIndex !== draggingDayIndex
              ? ` ↔ ${schedule.days[dragOverDayIndex]?.dayLabel}`
              : ' → glisse vers un autre jour'}
          </span>
        </div>
      ) : null}

      {liveWarnings.length > 0 ? (
        <div
          id="week-planner-warnings"
          className="mb-3 space-y-1.5 rounded-2xl border p-3"
          style={{
            backgroundColor: 'var(--warn-soft)',
            borderColor: 'var(--warn)',
            color: 'var(--warn)',
          }}
        >
          {liveWarnings.map((warning, idx) => (
            <div key={idx} className="flex items-start gap-2 text-xs font-semibold leading-snug">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <span>{warning}</span>
            </div>
          ))}
        </div>
      ) : (
        <div
          className="mb-3 flex items-center gap-2 rounded-2xl border px-3 py-2 text-xs font-semibold"
          style={{
            backgroundColor: 'var(--ok-soft)',
            borderColor: 'transparent',
            color: 'var(--ok)',
          }}
        >
          <CalendarDays size={15} className="shrink-0" />
          <span>Contraintes respectées (espacement Push 48–72 h &amp; protection post-bloc).</span>
        </div>
      )}

      <div className="space-y-2">
        {schedule.days.map((day) => {
          const meta = SESSION_TYPE_LABELS[day.sessionType];
          const isSwapSource = selectedSwapDay === day.dayIndex;
          const isEditing = editingDay?.dayIndex === day.dayIndex;
          const isSwapTarget = selectedSwapDay !== null && !isSwapSource;
          const isDraggingSource = draggingDayIndex === day.dayIndex;
          const isDropTarget =
            draggingDayIndex !== null &&
            dragOverDayIndex === day.dayIndex &&
            draggingDayIndex !== day.dayIndex;

          return (
            <div key={day.dayIndex} data-week-day-index={day.dayIndex}>
              <div
                className="flex min-h-[62px] w-full items-center rounded-2xl border transition-all duration-150"
                style={{
                  opacity: isDraggingSource ? 0.55 : 1,
                  transform: isDropTarget ? 'scale(1.015)' : isDraggingSource ? 'scale(0.985)' : 'none',
                  backgroundColor: isDropTarget
                    ? 'var(--accent-soft)'
                    : isSwapSource
                      ? 'var(--accent-soft)'
                      : isEditing
                        ? 'var(--surface-elevated)'
                        : 'var(--surface-muted)',
                  borderColor: isDropTarget
                    ? 'var(--accent)'
                    : isSwapSource
                      ? 'var(--accent)'
                      : isSwapTarget
                        ? 'var(--skill)'
                        : isEditing
                          ? 'var(--border-strong)'
                          : 'var(--border)',
                  borderStyle: isDropTarget ? 'dashed' : 'solid',
                }}
              >
                <button
                  id={`week-day-drag-${day.dayIndex}`}
                  type="button"
                  aria-label={`Glisser ${day.dayLabel} pour réorganiser`}
                  onPointerDown={(e) => handleHandlePointerDown(e, day.dayIndex)}
                  onPointerMove={handleHandlePointerMove}
                  onPointerUp={(e) => void handleHandlePointerUp(e)}
                  onPointerCancel={handleHandlePointerCancel}
                  className="flex h-[58px] w-11 shrink-0 cursor-grab touch-none items-center justify-center active:cursor-grabbing"
                  style={{ color: 'var(--muted)' }}
                >
                  <GripVertical size={18} />
                </button>

                <button
                  id={`week-day-btn-${day.dayIndex}`}
                  type="button"
                  disabled={busy}
                  onClick={() => void handleTapDay(day)}
                  className="flex min-h-[58px] min-w-0 flex-1 items-center gap-3 py-2.5 pr-3 text-left"
                >
                  <div
                    className="font-mono-num flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold"
                    style={{
                      backgroundColor: 'var(--surface)',
                      color: day.unavailable ? 'var(--muted)' : meta.colorVar,
                    }}
                  >
                    {day.dayLabel}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="text-sm font-extrabold"
                        style={{
                          color: day.unavailable ? 'var(--muted)' : 'var(--ink)',
                        }}
                      >
                        {day.unavailable ? 'Indisponible' : meta.label}
                      </span>
                      {day.lockedByUser ? (
                        <Lock size={12} style={{ color: 'var(--muted)' }} aria-label="Verrouillé" />
                      ) : null}
                      {day.sessionType === 'bonus_6' && day.bonusModule ? (
                        <Badge tone="ok">Mod. {day.bonusModule.charAt(0)}</Badge>
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate text-[11px]" style={{ color: 'var(--muted)' }}>
                      {isDropTarget
                        ? `Relâche pour échanger avec ${schedule.days[draggingDayIndex]?.dayLabel}`
                        : isSwapTarget
                          ? 'Touche ici pour échanger les deux jours'
                          : day.rationale}
                    </p>
                  </div>

                  {isSwapTarget || isDropTarget ? (
                    <ArrowLeftRight
                      size={17}
                      style={{ color: isDropTarget ? 'var(--accent)' : 'var(--skill)' }}
                      className="shrink-0"
                    />
                  ) : null}
                </button>
              </div>

              {isEditing && selectedSwapDay === null ? (
                <div
                  className="surface-card mt-2 space-y-2.5 rounded-2xl border p-3"
                  style={{
                    backgroundColor: 'var(--surface-elevated)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <div className="grid grid-cols-3 gap-2">
                    <Button
                      id={`week-day-swap-${day.dayIndex}`}
                      variant="skill"
                      disabled={busy}
                      onClick={() => setSelectedSwapDay(day.dayIndex)}
                      className="px-2 text-xs"
                    >
                      <ArrowLeftRight size={14} />
                      Échanger
                    </Button>
                    <Button
                      id={`week-day-climb-${day.dayIndex}`}
                      variant={day.sessionType === 'climbing' ? 'primary' : 'secondary'}
                      disabled={busy}
                      onClick={() => void handleToggleClimbing(day.dayIndex)}
                      className="px-2 text-xs"
                    >
                      <Mountain size={14} />
                      Escalade
                    </Button>
                    <Button
                      id={`week-day-unavail-${day.dayIndex}`}
                      variant={day.unavailable ? 'danger' : 'secondary'}
                      disabled={busy}
                      onClick={() => void handleToggleUnavailable(day.dayIndex)}
                      className="px-2 text-xs"
                    >
                      <Slash size={14} />
                      Indispo
                    </Button>
                  </div>

                  <div
                    className="border-t pt-2.5"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <p
                      className="text-[11px] font-bold uppercase tracking-wider"
                      style={{ color: 'var(--muted)' }}
                    >
                      Affecter &amp; rééquilibrer la semaine
                    </p>
                    <div className="mt-2 grid grid-cols-3 gap-1.5">
                      {OVERRIDE_OPTIONS.map((opt) => {
                        const isCurrent = !day.unavailable && day.sessionType === opt.type;
                        return (
                          <button
                            key={opt.type}
                            id={`week-override-${day.dayIndex}-${opt.type}`}
                            type="button"
                            disabled={busy}
                            aria-pressed={isCurrent}
                            onClick={() => void handleOverrideDay(day.dayIndex, opt.type)}
                            className="flex min-h-[48px] items-center justify-center rounded-xl border px-2 text-xs font-bold transition-colors disabled:opacity-45"
                            style={{
                              backgroundColor: isCurrent ? 'var(--accent)' : 'var(--surface)',
                              borderColor: isCurrent ? 'var(--accent)' : 'var(--border)',
                              color: isCurrent ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                            }}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {selectedSwapDay !== null ? (
        <Button
          id="week-swap-cancel-btn"
          variant="ghost"
          fullWidth
          className="mt-3"
          onClick={() => setSelectedSwapDay(null)}
        >
          Annuler l’échange
        </Button>
      ) : null}
    </Card>
  );
}
