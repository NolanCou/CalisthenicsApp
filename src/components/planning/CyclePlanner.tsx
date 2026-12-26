import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CalendarDays,
  GripVertical,
  Minus,
  Mountain,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Slash,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  getCycleDayDisplayLabel,
  validateTrainingCycle,
  type TodayCycleInfo,
} from '../../domain/cycle.js';
import type {
  ClimbingLog,
  CycleAdaptationMode,
  CycleSlot,
  TrainingCycle,
  WorkoutTemplate,
} from '../../domain/schemas.js';
import { Badge, Button, Card, SectionHeader } from '../ui/Primitives.tsx';

interface CyclePlannerProps {
  cycle: TrainingCycle;
  todayCycleInfo: TodayCycleInfo;
  templates: WorkoutTemplate[];
  climbingLogs: ClimbingLog[];
  onMoveDay: (fromIdx: number, toIdx: number) => Promise<boolean> | void;
  onAssignSlot: (dayIndex: number, slotPatch: Partial<CycleSlot>) => Promise<boolean> | void;
  onResizeCycle: (newLengthDays: number) => Promise<boolean> | void;
  onRemoveDay: (dayIndex: number) => Promise<boolean> | void;
  onSetTodayIndex: (dayIndex: number) => Promise<boolean> | void;
  onSetAdaptationMode: (mode: CycleAdaptationMode) => Promise<boolean> | void;
  onOptimize: () => Promise<boolean> | void;
  onEditTemplate: (templateId: string) => void;
  onOpenTemplatesTab: () => void;
  onAskAiToAdaptCycle: () => void;
}

const LENGTH_PRESETS = [
  { days: 7, label: '7 j (1 sem.)' },
  { days: 10, label: '10 j' },
  { days: 14, label: '14 j (2 sem.)' },
] as const;

interface RowSnapshot {
  top: number;
  height: number;
  midY: number;
}

export function CyclePlanner({
  cycle,
  todayCycleInfo,
  templates,
  climbingLogs,
  onMoveDay,
  onAssignSlot,
  onResizeCycle,
  onRemoveDay,
  onSetTodayIndex,
  onSetAdaptationMode,
  onOptimize,
  onEditTemplate,
  onOpenTemplatesTab,
  onAskAiToAdaptCycle,
}: CyclePlannerProps) {
  const [editingDayIdx, setEditingDayIdx] = useState<number | null>(null);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [targetInsertIdx, setTargetInsertIdx] = useState<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [rowPitch, setRowPitch] = useState(70);
  const [busy, setBusy] = useState(false);

  const rowRefs = useRef<Array<HTMLDivElement | null>>([]);
  const listRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    sourceIdx: number;
    startClientY: number;
    origMidY: number;
    snapshots: RowSnapshot[];
    pitch: number;
    targetIdx: number;
  } | null>(null);

  const templateMap = useMemo(
    () => new Map(templates.map((t) => [t.id, t])),
    [templates],
  );

  const warnings = useMemo(
    () => validateTrainingCycle(cycle, templates, climbingLogs),
    [cycle, templates, climbingLogs],
  );

  function handleHandlePointerDown(e: ReactPointerEvent<HTMLButtonElement>, dayIndex: number) {
    if (busy) return;
    e.stopPropagation();

    const snapshots: RowSnapshot[] = cycle.slots.map((_, idx) => {
      const el = rowRefs.current[idx];
      if (!el) return { top: 0, height: 62, midY: idx * 70 + 31 };
      const rect = el.getBoundingClientRect();
      return {
        top: rect.top,
        height: rect.height,
        midY: rect.top + rect.height / 2,
      };
    });

    const firstHeight = snapshots[dayIndex]?.height ?? 62;
    const measuredPitch =
      snapshots.length >= 2 && snapshots[1].top > snapshots[0].top
        ? snapshots[1].top - snapshots[0].top
        : firstHeight + 8;

    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      sourceIdx: dayIndex,
      startClientY: e.clientY,
      origMidY: snapshots[dayIndex]?.midY ?? e.clientY,
      snapshots,
      pitch: measuredPitch,
      targetIdx: dayIndex,
    };

    setEditingDayIdx(null);
    setRowPitch(measuredPitch);
    setDragOffsetY(0);
    setDraggingIdx(dayIndex);
    setTargetInsertIdx(dayIndex);

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(10);
      } catch {
        // Ignore vibration permission errors.
      }
    }
  }

  function handleHandlePointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
    const state = dragStateRef.current;
    if (!state) return;

    const deltaY = e.clientY - state.startClientY;
    const draggedCenterY = state.origMidY + deltaY;

    let nextIdx = state.snapshots.length - 1;
    for (let i = 0; i < state.snapshots.length; i += 1) {
      if (draggedCenterY < state.snapshots[i].midY) {
        nextIdx = i;
        break;
      }
    }
    const clampedIdx = Math.max(0, Math.min(state.snapshots.length - 1, nextIdx));
    state.targetIdx = clampedIdx;
    setDragOffsetY(deltaY);
    setTargetInsertIdx(clampedIdx);
  }

  async function handleHandlePointerUp(e: ReactPointerEvent<HTMLButtonElement>) {
    const state = dragStateRef.current;
    if (!state) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const fromIdx = state.sourceIdx;
    const toIdx = state.targetIdx;

    dragStateRef.current = null;
    setDraggingIdx(null);
    setTargetInsertIdx(null);
    setDragOffsetY(0);

    if (toIdx !== fromIdx) {
      setBusy(true);
      try {
        await onMoveDay(fromIdx, toIdx);
      } finally {
        setBusy(false);
      }
    }
  }

  function handleHandlePointerCancel() {
    dragStateRef.current = null;
    setDraggingIdx(null);
    setTargetInsertIdx(null);
    setDragOffsetY(0);
  }

  async function runBusy(fn: () => Promise<boolean | void> | void) {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  }

  const modeLabel = cycle.adaptationMode === 'auto' ? 'Auto-adaptatif' : 'Manuel (fixe)';

  const indicatorTopPx = (() => {
    const state = dragStateRef.current;
    if (draggingIdx === null || targetInsertIdx === null || !state || !listRef.current) {
      return null;
    }
    const listTop = listRef.current.getBoundingClientRect().top;
    if (targetInsertIdx === draggingIdx) return null;
    if (targetInsertIdx > draggingIdx) {
      const targetSnap = state.snapshots[targetInsertIdx];
      return targetSnap ? targetSnap.top - listTop + targetSnap.height + 2 : null;
    }
    const targetSnap = state.snapshots[targetInsertIdx];
    return targetSnap ? targetSnap.top - listTop - 5 : null;
  })();

  return (
    <Card id="cycle-planner-card" className="surface-card space-y-4">
      <SectionHeader
        title="Mon cycle d’entraînement"
        subtitle={
          draggingIdx !== null && targetInsertIdx !== null
            ? `Déplacer J${draggingIdx + 1} → position J${targetInsertIdx + 1}`
            : `${cycle.slots.length} jours · ${modeLabel} · glisse pour réinsérer`
        }
        action={
          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              id="cycle-optimize-btn"
              variant="secondary"
              disabled={busy}
              className="px-2.5 text-xs"
              onClick={() => void runBusy(onOptimize)}
            >
              <RefreshCw size={14} />
              Auto
            </Button>
            <Button
              id="cycle-ask-ai-btn"
              variant="skill"
              disabled={busy}
              className="px-2.5 text-xs"
              onClick={onAskAiToAdaptCycle}
            >
              <Sparkles size={14} />
              Coach IA
            </Button>
          </div>
        }
      />

      {/* Adaptation Mode Toggle */}
      <div
        className="space-y-1.5 rounded-2xl border p-2.5"
        style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}
      >
        <div className="grid grid-cols-2 gap-1.5">
          <button
            id="cycle-mode-auto"
            type="button"
            disabled={busy}
            aria-pressed={cycle.adaptationMode === 'auto'}
            onClick={() => void runBusy(() => onSetAdaptationMode('auto'))}
            className="min-h-[48px] rounded-xl border px-2 text-xs font-extrabold transition-colors"
            style={{
              backgroundColor: cycle.adaptationMode === 'auto' ? 'var(--accent)' : 'var(--surface)',
              borderColor: cycle.adaptationMode === 'auto' ? 'var(--accent)' : 'var(--border)',
              color: cycle.adaptationMode === 'auto' ? 'var(--accent-ink)' : 'var(--ink-secondary)',
            }}
          >
            Auto-adaptatif
          </button>
          <button
            id="cycle-mode-manual"
            type="button"
            disabled={busy}
            aria-pressed={cycle.adaptationMode === 'manual'}
            onClick={() => void runBusy(() => onSetAdaptationMode('manual'))}
            className="min-h-[48px] rounded-xl border px-2 text-xs font-extrabold transition-colors"
            style={{
              backgroundColor: cycle.adaptationMode === 'manual' ? 'var(--skill)' : 'var(--surface)',
              borderColor: cycle.adaptationMode === 'manual' ? 'var(--skill)' : 'var(--border)',
              color: cycle.adaptationMode === 'manual' ? '#090b0e' : 'var(--ink-secondary)',
            }}
          >
            Manuel (fixe)
          </button>
        </div>
        <p className="px-1 text-[11px] leading-snug" style={{ color: 'var(--muted)' }}>
          {cycle.adaptationMode === 'auto'
            ? 'Ajuste automatiquement charges, répétitions, décharge et fatigue tendineuse à partir de tes séances types.'
            : 'Suit exactement les séries, répétitions, charges et repos définis dans tes séances types (seul le matériel s’adapte).'}
        </p>
      </div>

      {/* Cycle Length Selector */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
            Durée du cycle
          </span>
          <div className="flex items-center gap-1.5">
            <button
              id="cycle-length-minus"
              type="button"
              aria-label="Retirer un jour au cycle"
              disabled={busy || cycle.slots.length <= 3}
              onClick={() => void runBusy(() => onResizeCycle(cycle.slots.length - 1))}
              className="flex h-12 w-12 items-center justify-center rounded-xl border disabled:opacity-35"
              style={{
                backgroundColor: 'var(--surface-muted)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            >
              <Minus size={15} />
            </button>
            <span className="font-mono-num min-w-[44px] text-center text-xs font-extrabold" style={{ color: 'var(--ink)' }}>
              {cycle.slots.length} j
            </span>
            <button
              id="cycle-length-plus"
              type="button"
              aria-label="Ajouter un jour au cycle"
              disabled={busy || cycle.slots.length >= 28}
              onClick={() => void runBusy(() => onResizeCycle(cycle.slots.length + 1))}
              className="flex h-12 w-12 items-center justify-center rounded-xl border disabled:opacity-35"
              style={{
                backgroundColor: 'var(--surface-muted)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            >
              <Plus size={15} />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {LENGTH_PRESETS.map((preset) => {
            const active = cycle.slots.length === preset.days;
            return (
              <button
                key={preset.days}
                id={`cycle-length-${preset.days}`}
                type="button"
                disabled={busy}
                aria-pressed={active}
                onClick={() => void runBusy(() => onResizeCycle(preset.days))}
                className="min-h-[48px] rounded-xl border px-2 text-xs font-bold transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--surface-muted)',
                  borderColor: active ? 'var(--accent)' : 'var(--border)',
                  color: active ? 'var(--accent)' : 'var(--ink-secondary)',
                }}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Drag Banner */}
      {draggingIdx !== null && targetInsertIdx !== null ? (
        <div
          id="cycle-drag-banner"
          className="flex items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs font-extrabold"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--accent)',
            color: 'var(--accent)',
          }}
        >
          <span>
            {targetInsertIdx === draggingIdx
              ? `Glisse J${draggingIdx + 1} entre deux jours pour le réinsérer`
              : `Insertion : J${draggingIdx + 1} → position J${targetInsertIdx + 1}`}
          </span>
        </div>
      ) : null}

      {/* Live warnings */}
      {warnings.length > 0 ? (
        <div
          id="cycle-warnings"
          className="space-y-1.5 rounded-2xl border p-3"
          style={{
            backgroundColor: 'var(--warn-soft)',
            borderColor: 'var(--warn)',
            color: 'var(--warn)',
          }}
        >
          {warnings.map((warning, idx) => (
            <div key={idx} className="flex items-start gap-2 text-xs font-semibold leading-snug">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <span>{warning}</span>
            </div>
          ))}
        </div>
      ) : (
        <div
          className="flex items-center gap-2 rounded-2xl border px-3 py-2 text-xs font-semibold"
          style={{
            backgroundColor: 'var(--ok-soft)',
            borderColor: 'transparent',
            color: 'var(--ok)',
          }}
        >
          <CalendarDays size={15} className="shrink-0" />
          <span>Contraintes respectées sur les {cycle.slots.length} jours du cycle.</span>
        </div>
      )}

      {/* Cycle slots list with insertion drag & drop */}
      <div ref={listRef} className="relative space-y-2">
        {indicatorTopPx !== null ? (
          <div
            id="cycle-drop-indicator"
            aria-hidden="true"
            className="pointer-events-none absolute right-2 left-2 z-20 flex items-center"
            style={{ top: `${indicatorTopPx}px` }}
          >
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: 'var(--accent)' }}
            />
            <span
              className="h-[3px] flex-1 rounded-full"
              style={{
                backgroundColor: 'var(--accent)',
                boxShadow: '0 0 10px var(--accent)',
              }}
            />
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: 'var(--accent)' }}
            />
          </div>
        ) : null}

        {cycle.slots.map((slot, dayIndex) => {
          const dayLabel = getCycleDayDisplayLabel(cycle, dayIndex);
          const isToday = dayIndex === todayCycleInfo.dayIndex;
          const tpl = slot.kind === 'template' && slot.templateId ? templateMap.get(slot.templateId) : undefined;
          const isEditing = editingDayIdx === dayIndex && draggingIdx === null;
          const isDraggingSource = draggingIdx === dayIndex;

          let shiftY = 0;
          if (draggingIdx !== null && targetInsertIdx !== null && !isDraggingSource) {
            if (
              targetInsertIdx > draggingIdx &&
              dayIndex > draggingIdx &&
              dayIndex <= targetInsertIdx
            ) {
              shiftY = -rowPitch;
            } else if (
              targetInsertIdx < draggingIdx &&
              dayIndex >= targetInsertIdx &&
              dayIndex < draggingIdx
            ) {
              shiftY = rowPitch;
            }
          }

          const title = slot.unavailable
            ? 'Indisponible'
            : slot.kind === 'climbing'
              ? 'Escalade (bloc)'
              : slot.kind === 'rest'
                ? 'Repos complet'
                : tpl?.name ?? 'Séance retirée';

          const metaText = slot.unavailable
            ? 'Journée bloquée — repos forcé'
            : slot.kind === 'climbing'
              ? 'Zéro lesté derrière — vigilance doigts'
              : slot.kind === 'rest'
                ? 'Récupération tendineuse'
                : tpl
                  ? `${tpl.blocks.filter((b) => b.section !== 'warmup').length} exos · ~${tpl.durationMin} min`
                  : 'Choisis une séance ci-dessous';

          const badgeColor = slot.unavailable
            ? 'var(--muted)'
            : slot.kind === 'climbing'
              ? 'var(--skill)'
              : slot.kind === 'rest'
                ? 'var(--ok)'
                : 'var(--accent)';

          return (
            <div
              key={slot.id}
              ref={(el) => {
                rowRefs.current[dayIndex] = el;
              }}
              data-cycle-day-index={dayIndex}
              style={{
                position: isDraggingSource ? 'relative' : 'static',
                zIndex: isDraggingSource ? 30 : 1,
                transform: isDraggingSource
                  ? `translate3d(0, ${dragOffsetY}px, 0) scale(1.025)`
                  : `translate3d(0, ${shiftY}px, 0)`,
                transition: isDraggingSource
                  ? 'box-shadow 150ms ease, border-color 150ms ease'
                  : draggingIdx !== null
                    ? 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)'
                    : undefined,
                willChange: draggingIdx !== null ? 'transform' : undefined,
              }}
            >
              <div
                className="flex min-h-[62px] w-full items-center rounded-2xl border"
                style={{
                  backgroundColor: isDraggingSource
                    ? 'var(--surface-elevated)'
                    : isEditing
                      ? 'var(--surface-elevated)'
                      : 'var(--surface-muted)',
                  borderColor: isDraggingSource
                    ? 'var(--accent)'
                    : isToday
                      ? 'var(--accent)'
                      : isEditing
                        ? 'var(--border-strong)'
                        : 'var(--border)',
                  boxShadow: isDraggingSource ? '0 14px 32px rgba(0, 0, 0, 0.35)' : 'none',
                }}
              >
                <button
                  id={`cycle-day-drag-${dayIndex}`}
                  type="button"
                  aria-label={`Glisser ${dayLabel.badge} entre deux jours`}
                  onPointerDown={(e) => handleHandlePointerDown(e, dayIndex)}
                  onPointerMove={handleHandlePointerMove}
                  onPointerUp={(e) => void handleHandlePointerUp(e)}
                  onPointerCancel={handleHandlePointerCancel}
                  className="flex h-[58px] w-12 shrink-0 cursor-grab touch-none items-center justify-center active:cursor-grabbing"
                  style={{ color: isDraggingSource ? 'var(--accent)' : 'var(--muted)' }}
                >
                  <GripVertical size={18} />
                </button>

                <button
                  id={`cycle-day-btn-${dayIndex}`}
                  type="button"
                  disabled={busy}
                  onClick={() => setEditingDayIdx((prev) => (prev === dayIndex ? null : dayIndex))}
                  className="flex min-h-[58px] min-w-0 flex-1 items-center gap-3 py-2.5 pr-3 text-left"
                >
                  <div
                    className="font-mono-num flex h-11 min-w-[46px] shrink-0 items-center justify-center rounded-xl px-1.5 text-[11px] font-extrabold"
                    style={{
                      backgroundColor: 'var(--surface)',
                      color: badgeColor,
                    }}
                  >
                    {dayLabel.badge}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="truncate text-sm font-extrabold"
                        style={{ color: slot.unavailable ? 'var(--muted)' : 'var(--ink)' }}
                      >
                        {title}
                      </span>
                      {isToday ? <Badge tone="accent">Aujourd’hui</Badge> : null}
                    </div>
                    <p className="mt-0.5 truncate text-[11px]" style={{ color: 'var(--muted)' }}>
                      {metaText}
                    </p>
                  </div>
                </button>
              </div>

              {isEditing ? (
                <div
                  className="mt-2 space-y-3 rounded-2xl border p-3"
                  style={{
                    backgroundColor: 'var(--surface-elevated)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <div className="grid grid-cols-3 gap-1.5">
                    <Button
                      id={`cycle-day-up-${dayIndex}`}
                      variant="secondary"
                      disabled={busy || dayIndex === 0}
                      className="px-2 text-xs"
                      onClick={() =>
                        void runBusy(async () => {
                          await onMoveDay(dayIndex, dayIndex - 1);
                          setEditingDayIdx(Math.max(0, dayIndex - 1));
                        })
                      }
                    >
                      <ArrowUp size={14} />
                      Monter
                    </Button>
                    <Button
                      id={`cycle-day-down-${dayIndex}`}
                      variant="secondary"
                      disabled={busy || dayIndex === cycle.slots.length - 1}
                      className="px-2 text-xs"
                      onClick={() =>
                        void runBusy(async () => {
                          await onMoveDay(dayIndex, dayIndex + 1);
                          setEditingDayIdx(Math.min(cycle.slots.length - 1, dayIndex + 1));
                        })
                      }
                    >
                      <ArrowDown size={14} />
                      Descendre
                    </Button>
                    <Button
                      id={`cycle-day-anchor-${dayIndex}`}
                      variant={isToday ? 'primary' : 'skill'}
                      disabled={busy || isToday}
                      className="px-2 text-xs"
                      onClick={() =>
                        void runBusy(async () => {
                          await onSetTodayIndex(dayIndex);
                          setEditingDayIdx(null);
                        })
                      }
                    >
                      <CalendarDays size={14} />
                      {isToday ? 'Actuel' : 'Aujourd’hui'}
                    </Button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <Button
                      id={`cycle-day-climb-${dayIndex}`}
                      variant={slot.kind === 'climbing' && !slot.unavailable ? 'primary' : 'secondary'}
                      disabled={busy}
                      className="px-2 text-xs"
                      onClick={() =>
                        void runBusy(async () => {
                          await onAssignSlot(dayIndex, { kind: 'climbing', unavailable: false });
                          setEditingDayIdx(null);
                        })
                      }
                    >
                      <Mountain size={14} />
                      Escalade
                    </Button>
                    <Button
                      id={`cycle-day-rest-${dayIndex}`}
                      variant={slot.kind === 'rest' && !slot.unavailable ? 'primary' : 'secondary'}
                      disabled={busy}
                      className="px-2 text-xs"
                      onClick={() =>
                        void runBusy(async () => {
                          await onAssignSlot(dayIndex, { kind: 'rest', unavailable: false });
                          setEditingDayIdx(null);
                        })
                      }
                    >
                      Repos
                    </Button>
                    <Button
                      id={`cycle-day-unavail-${dayIndex}`}
                      variant={slot.unavailable ? 'danger' : 'secondary'}
                      disabled={busy}
                      className="px-2 text-xs"
                      onClick={() =>
                        void runBusy(async () => {
                          await onAssignSlot(dayIndex, { kind: 'rest', unavailable: !slot.unavailable });
                          setEditingDayIdx(null);
                        })
                      }
                    >
                      <Slash size={14} />
                      Indispo
                    </Button>
                  </div>

                  <div className="border-t pt-2.5" style={{ borderColor: 'var(--border)' }}>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                        Séances disponibles
                      </p>
                      <button
                        type="button"
                        onClick={onOpenTemplatesTab}
                        className="text-[11px] font-bold underline"
                        style={{ color: 'var(--skill)' }}
                      >
                        + Créer
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {templates.map((item) => {
                        const isAssigned = slot.kind === 'template' && slot.templateId === item.id;
                        return (
                          <button
                            key={item.id}
                            id={`cycle-assign-${dayIndex}-${item.id}`}
                            type="button"
                            disabled={busy}
                            aria-pressed={isAssigned}
                            onClick={() =>
                              void runBusy(async () => {
                                await onAssignSlot(dayIndex, {
                                  kind: 'template',
                                  templateId: item.id,
                                  unavailable: false,
                                });
                                setEditingDayIdx(null);
                              })
                            }
                            className="flex min-h-[48px] flex-col justify-center rounded-xl border px-2.5 py-1.5 text-left transition-colors"
                            style={{
                              backgroundColor: isAssigned ? 'var(--accent)' : 'var(--surface)',
                              borderColor: isAssigned ? 'var(--accent)' : 'var(--border)',
                              color: isAssigned ? 'var(--accent-ink)' : 'var(--ink)',
                            }}
                          >
                            <span className="truncate text-xs font-extrabold">{item.shortName}</span>
                            <span
                              className="text-[10px] font-medium"
                              style={{
                                color: isAssigned ? 'var(--accent-ink)' : 'var(--muted)',
                                opacity: isAssigned ? 0.85 : 1,
                              }}
                            >
                              {item.blocks.filter((b) => b.section !== 'warmup').length} exos · ~{item.durationMin}m
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5" style={{ borderColor: 'var(--border)' }}>
                    {tpl ? (
                      <Button
                        id={`cycle-edit-template-${dayIndex}`}
                        variant="ghost"
                        className="px-2 text-xs"
                        onClick={() => onEditTemplate(tpl.id)}
                      >
                        <SlidersHorizontal size={14} />
                        Modifier « {tpl.shortName} »
                      </Button>
                    ) : <span />}

                    {cycle.slots.length > 3 ? (
                      <Button
                        id={`cycle-remove-day-${dayIndex}`}
                        variant="danger"
                        disabled={busy}
                        className="px-2.5 text-xs"
                        onClick={() =>
                          void runBusy(async () => {
                            await onRemoveDay(dayIndex);
                            setEditingDayIdx(null);
                          })
                        }
                      >
                        <Trash2 size={13} />
                        Supprimer jour
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
