import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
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
  onSwapDays: (idxA: number, idxB: number) => Promise<boolean> | void;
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

export function CyclePlanner({
  cycle,
  todayCycleInfo,
  templates,
  climbingLogs,
  onSwapDays,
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
  const [selectedSwapDay, setSelectedSwapDay] = useState<number | null>(null);
  const [editingDayIdx, setEditingDayIdx] = useState<number | null>(null);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const dragSourceRef = useRef<number | null>(null);
  const dragTargetRef = useRef<number | null>(null);

  const templateMap = useMemo(
    () => new Map(templates.map((t) => [t.id, t])),
    [templates],
  );

  const warnings = useMemo(
    () => validateTrainingCycle(cycle, templates, climbingLogs),
    [cycle, templates, climbingLogs],
  );

  function findDayIndexAtPoint(clientX: number, clientY: number): number | null {
    if (typeof document === 'undefined' || !document.elementsFromPoint) {
      return null;
    }
    const stack = document.elementsFromPoint(clientX, clientY);
    for (const el of stack) {
      const slotEl = el.closest('[data-cycle-day-index]') as HTMLElement | null;
      if (slotEl) {
        const parsed = Number(slotEl.dataset.cycleDayIndex);
        if (Number.isInteger(parsed) && parsed >= 0 && parsed < cycle.slots.length) {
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
    setDraggingIdx(dayIndex);
    setDragOverIdx(dayIndex);
    setEditingDayIdx(null);
    setSelectedSwapDay(null);
  }

  function handleHandlePointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
    if (dragSourceRef.current === null) return;
    const hit = findDayIndexAtPoint(e.clientX, e.clientY);
    if (hit !== null && hit !== dragTargetRef.current) {
      dragTargetRef.current = hit;
      setDragOverIdx(hit);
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
    setDraggingIdx(null);
    setDragOverIdx(null);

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
    setDraggingIdx(null);
    setDragOverIdx(null);
  }

  async function handleTapDay(dayIndex: number) {
    if (selectedSwapDay !== null) {
      if (selectedSwapDay === dayIndex) {
        setSelectedSwapDay(null);
        return;
      }
      setBusy(true);
      try {
        await onSwapDays(selectedSwapDay, dayIndex);
        setSelectedSwapDay(null);
        setEditingDayIdx(null);
      } finally {
        setBusy(false);
      }
      return;
    }
    setEditingDayIdx((prev) => (prev === dayIndex ? null : dayIndex));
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

  return (
    <Card id="cycle-planner-card" className="surface-card space-y-4">
      <SectionHeader
        title="Mon cycle d’entraînement"
        subtitle={
          draggingIdx !== null
            ? `Relâche sur un jour pour permuter J${draggingIdx + 1}${dragOverIdx !== null && dragOverIdx !== draggingIdx ? ` ↔ J${dragOverIdx + 1}` : ''}`
            : selectedSwapDay !== null
              ? `Choisis le jour à échanger avec J${selectedSwapDay + 1}`
              : `${cycle.slots.length} jours · ${modeLabel}`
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

      {/* Drag banner */}
      {draggingIdx !== null ? (
        <div
          id="cycle-drag-banner"
          className="flex items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs font-extrabold"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--accent)',
            color: 'var(--accent)',
          }}
        >
          <ArrowLeftRight size={14} />
          <span>
            Déplacement : J{draggingIdx + 1}
            {dragOverIdx !== null && dragOverIdx !== draggingIdx
              ? ` ↔ J${dragOverIdx + 1}`
              : ' → glisse vers un autre jour'}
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

      {/* Cycle slots list */}
      <div className="space-y-2">
        {cycle.slots.map((slot, dayIndex) => {
          const dayLabel = getCycleDayDisplayLabel(cycle, dayIndex);
          const isToday = dayIndex === todayCycleInfo.dayIndex;
          const tpl = slot.kind === 'template' && slot.templateId ? templateMap.get(slot.templateId) : undefined;
          const isSwapSource = selectedSwapDay === dayIndex;
          const isEditing = editingDayIdx === dayIndex;
          const isSwapTarget = selectedSwapDay !== null && !isSwapSource;
          const isDraggingSource = draggingIdx === dayIndex;
          const isDropTarget =
            draggingIdx !== null && dragOverIdx === dayIndex && draggingIdx !== dayIndex;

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
                  ? `${tpl.blocks.length} exos · ~${tpl.durationMin} min`
                  : 'Choisis une séance ci-dessous';

          const badgeColor = slot.unavailable
            ? 'var(--muted)'
            : slot.kind === 'climbing'
              ? 'var(--skill)'
              : slot.kind === 'rest'
                ? 'var(--ok)'
                : 'var(--accent)';

          return (
            <div key={slot.id} data-cycle-day-index={dayIndex}>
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
                        : isToday
                          ? 'var(--accent)'
                          : isEditing
                            ? 'var(--border-strong)'
                            : 'var(--border)',
                  borderStyle: isDropTarget ? 'dashed' : 'solid',
                }}
              >
                <button
                  id={`cycle-day-drag-${dayIndex}`}
                  type="button"
                  aria-label={`Glisser ${dayLabel.badge} pour réorganiser`}
                  onPointerDown={(e) => handleHandlePointerDown(e, dayIndex)}
                  onPointerMove={handleHandlePointerMove}
                  onPointerUp={(e) => void handleHandlePointerUp(e)}
                  onPointerCancel={handleHandlePointerCancel}
                  className="flex h-[58px] w-12 shrink-0 cursor-grab touch-none items-center justify-center active:cursor-grabbing"
                  style={{ color: 'var(--muted)' }}
                >
                  <GripVertical size={18} />
                </button>

                <button
                  id={`cycle-day-btn-${dayIndex}`}
                  type="button"
                  disabled={busy}
                  onClick={() => void handleTapDay(dayIndex)}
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
                      {isDropTarget
                        ? `Relâche pour échanger avec J${draggingIdx + 1}`
                        : isSwapTarget
                          ? 'Touche ici pour échanger les deux jours'
                          : metaText}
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
                  className="mt-2 space-y-3 rounded-2xl border p-3"
                  style={{
                    backgroundColor: 'var(--surface-elevated)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      id={`cycle-day-swap-${dayIndex}`}
                      variant="skill"
                      disabled={busy}
                      className="px-2 text-xs"
                      onClick={() => setSelectedSwapDay(dayIndex)}
                    >
                      <ArrowLeftRight size={14} />
                      Échanger
                    </Button>
                    <Button
                      id={`cycle-day-anchor-${dayIndex}`}
                      variant={isToday ? 'primary' : 'secondary'}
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
                      {isToday ? 'Jour actuel' : 'C’est aujourd’hui'}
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
                              {item.blocks.length} exos · ~{item.durationMin}m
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

      {selectedSwapDay !== null ? (
        <Button
          id="cycle-swap-cancel-btn"
          variant="ghost"
          fullWidth
          onClick={() => setSelectedSwapDay(null)}
        >
          Annuler l’échange
        </Button>
      ) : null}
    </Card>
  );
}
