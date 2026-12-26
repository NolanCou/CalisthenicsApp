import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BatteryCharging,
  CalendarDays,
  Check,
  GripVertical,
  Minus,
  Mountain,
  Plus,
  RefreshCw,
  RotateCcw,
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
import type { CycleDiffKind, CycleRefreshPreview } from '../../domain/cycle-progression.js';
import type { DeloadEvaluation } from '../../domain/autoregulation.js';
import type {
  ClimbingLog,
  CycleBaselineSnapshot,
  CycleSlot,
  TrainingCycle,
  WorkoutTemplate,
} from '../../domain/schemas.js';
import { usePointerReorder } from '../../lib/use-pointer-reorder.ts';
import { Badge, Button, Card, SectionHeader, Sheet } from '../ui/Primitives.tsx';

interface CyclePlannerProps {
  cycle: TrainingCycle;
  todayCycleInfo: TodayCycleInfo;
  templates: WorkoutTemplate[];
  climbingLogs: ClimbingLog[];
  activeBaseline: CycleBaselineSnapshot;
  hasPreviousBaseline: boolean;
  previousBaselineLabel?: string;
  deloadStatus: DeloadEvaluation;
  tendonAlertsCount: number;
  onMoveDay: (fromIdx: number, toIdx: number) => Promise<boolean> | void;
  onAssignSlot: (dayIndex: number, slotPatch: Partial<CycleSlot>) => Promise<boolean> | void;
  onResizeCycle: (newLengthDays: number) => Promise<boolean> | void;
  onRemoveDay: (dayIndex: number) => Promise<boolean> | void;
  onSetTodayIndex: (dayIndex: number) => Promise<boolean> | void;
  onOptimize: () => Promise<boolean> | void;
  onPreviewRefresh: (options?: { forceDeload?: boolean }) => CycleRefreshPreview;
  onApplyRefresh: (preview: CycleRefreshPreview, selectedKeys?: string[]) => Promise<boolean>;
  onRevertPreviousBaseline: () => Promise<boolean>;
  onEditTemplate: (templateId: string) => void;
  onOpenTemplatesTab: () => void;
  onAskAiToAdaptCycle: () => void;
}

const LENGTH_PRESETS = [
  { days: 7, label: '7 j (1 sem.)' },
  { days: 10, label: '10 j' },
  { days: 14, label: '14 j (2 sem.)' },
] as const;

const DIFF_META: Record<CycleDiffKind, { label: string; tone: 'accent' | 'ok' | 'warn' | 'skill' | 'neutral' }> = {
  upgrade_variant: { label: 'Variante +', tone: 'skill' },
  load_up: { label: 'Charge +', tone: 'accent' },
  reps_up: { label: 'Reps / Hold +', tone: 'ok' },
  deload: { label: 'Deload', tone: 'warn' },
  protect: { label: 'Protection', tone: 'warn' },
  keep: { label: 'Maintien', tone: 'neutral' },
};

export function CyclePlanner({
  cycle,
  todayCycleInfo,
  templates,
  climbingLogs,
  activeBaseline,
  hasPreviousBaseline,
  previousBaselineLabel,
  deloadStatus,
  tendonAlertsCount,
  onMoveDay,
  onAssignSlot,
  onResizeCycle,
  onRemoveDay,
  onSetTodayIndex,
  onOptimize,
  onPreviewRefresh,
  onApplyRefresh,
  onRevertPreviousBaseline,
  onEditTemplate,
  onOpenTemplatesTab,
  onAskAiToAdaptCycle,
}: CyclePlannerProps) {
  const [editingDayIdx, setEditingDayIdx] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshPreview, setRefreshPreview] = useState<CycleRefreshPreview | null>(null);
  const [selectedDiffKeys, setSelectedDiffKeys] = useState<Set<string>>(new Set());

  const {
    listRef,
    rowRefs,
    draggingIdx,
    targetInsertIdx,
    indicatorTopPx,
    getItemStyle,
    getHandleProps,
  } = usePointerReorder({
    itemCount: cycle.slots.length,
    disabled: busy,
    onDragStart: () => setEditingDayIdx(null),
    onMove: async (fromIdx, toIdx) => {
      setBusy(true);
      try {
        await onMoveDay(fromIdx, toIdx);
      } finally {
        setBusy(false);
      }
    },
  });

  const templateMap = useMemo(
    () => new Map(templates.map((t) => [t.id, t])),
    [templates],
  );

  const warnings = useMemo(
    () => validateTrainingCycle(cycle, templates, climbingLogs),
    [cycle, templates, climbingLogs],
  );

  const suggestDeload = deloadStatus.shouldRecommendDeload || tendonAlertsCount >= 2;

  async function runBusy(fn: () => Promise<boolean | void> | void) {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  }

  function openRefreshModal(forceDeload: boolean) {
    const preview = onPreviewRefresh({ forceDeload });
    setRefreshPreview(preview);
    setSelectedDiffKeys(new Set(preview.diffs.map((d) => d.key)));
  }

  function toggleDiffKey(key: string) {
    setSelectedDiffKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function handleConfirmRefresh() {
    if (!refreshPreview) return;
    setBusy(true);
    try {
      const ok = await onApplyRefresh(
        refreshPreview,
        refreshPreview.diffs.length > 0 ? Array.from(selectedDiffKeys) : undefined,
      );
      if (ok) {
        setRefreshPreview(null);
      }
    } finally {
      setBusy(false);
    }
  }

  function jumpToDay(dayIndex: number) {
    setEditingDayIdx((prev) => (prev === dayIndex ? null : dayIndex));
    const el = rowRefs.current[dayIndex];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  return (
    <Card id="cycle-planner-card" className="surface-card space-y-4">
      <SectionHeader
        title="Mon cycle d’entraînement"
        subtitle={
          draggingIdx !== null && targetInsertIdx !== null
            ? `Déplacer J${draggingIdx + 1} → position J${targetInsertIdx + 1}`
            : `${cycle.slots.length} jours · glisse un jour entre deux autres`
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

      {/* Cycle Progression & Rolling Baseline Card */}
      <div
        id="cycle-progression-card"
        className="space-y-3 rounded-2xl border p-3"
        style={{
          backgroundColor: activeBaseline.isDeload ? 'var(--warn-soft)' : 'var(--surface-muted)',
          borderColor: activeBaseline.isDeload ? 'var(--warn)' : 'var(--border)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-extrabold" style={{ color: 'var(--ink)' }}>
                {activeBaseline.label}
              </span>
              <Badge tone={activeBaseline.isDeload ? 'warn' : 'ok'}>
                {activeBaseline.isDeload ? 'Deload actif' : 'Base stable'}
              </Badge>
            </div>
            <p className="font-mono-num mt-0.5 text-[11px] font-medium" style={{ color: 'var(--muted)' }}>
              1RM strict estimés : Pull {activeBaseline.estimatedPull1RMKg} kg · Dips {activeBaseline.estimatedDip1RMKg} kg
            </p>
          </div>
        </div>

        {suggestDeload && !activeBaseline.isDeload ? (
          <div
            className="flex items-start gap-2 rounded-xl border px-2.5 py-2 text-[11px] font-semibold leading-snug"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--warn)',
              color: 'var(--warn)',
            }}
          >
            <BatteryCharging size={14} className="mt-0.5 shrink-0" />
            <span>
              Deload conseillé : {deloadStatus.shouldRecommendDeload ? deloadStatus.message : `${tendonAlertsCount} zones tendineuses en vigilance.`}
            </span>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Button
            id="cycle-refresh-perfs-btn"
            variant="primary"
            disabled={busy}
            className="px-3 text-xs"
            onClick={() => openRefreshModal(false)}
          >
            <RefreshCw size={14} />
            Actualiser selon perfs
          </Button>
          <Button
            id="cycle-deload-btn"
            variant={suggestDeload && !activeBaseline.isDeload ? 'skill' : 'secondary'}
            disabled={busy}
            className="px-3 text-xs"
            onClick={() => openRefreshModal(true)}
          >
            <BatteryCharging size={14} />
            {suggestDeload && !activeBaseline.isDeload ? 'Deload conseillé' : 'Option Deload'}
          </Button>
        </div>

        {hasPreviousBaseline ? (
          <Button
            id="cycle-revert-prev-btn"
            variant="ghost"
            fullWidth
            disabled={busy}
            className="px-3 text-xs"
            onClick={() => void runBusy(onRevertPreviousBaseline)}
          >
            <RotateCcw size={14} />
            Revenir au cycle précédent
            {previousBaselineLabel ? ` (${previousBaselineLabel})` : ''}
          </Button>
        ) : null}

        <p className="text-[11px] leading-snug" style={{ color: 'var(--muted)' }}>
          Tes séances gardent cette base tant que tu n’actualises pas. Une actualisation validée remplace la base précédente.
        </p>
      </div>

      {/* Horizontal quick-jump strip */}
      <div
        id="cycle-quick-strip"
        className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar"
        aria-label="Accès rapide aux jours du cycle"
      >
        {cycle.slots.map((slot, idx) => {
          const isToday = idx === todayCycleInfo.dayIndex;
          const isSelected = editingDayIdx === idx;
          const chipLabel = getCycleDayDisplayLabel(cycle, idx).badge;
          return (
            <button
              key={`strip-${slot.id}`}
              type="button"
              onClick={() => jumpToDay(idx)}
              className="font-mono-num flex min-h-[42px] shrink-0 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-extrabold whitespace-nowrap transition-colors"
              style={{
                backgroundColor: isSelected
                  ? 'var(--skill)'
                  : isToday
                    ? 'var(--accent)'
                    : 'var(--surface-muted)',
                borderColor: isSelected
                  ? 'var(--skill)'
                  : isToday
                    ? 'var(--accent)'
                    : 'var(--border)',
                color: isSelected
                  ? '#090b0e'
                  : isToday
                    ? 'var(--accent-ink)'
                    : 'var(--ink-secondary)',
              }}
            >
              {chipLabel}
            </button>
          );
        })}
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
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: 'var(--accent)' }} />
            <span
              className="h-[3px] flex-1 rounded-full"
              style={{
                backgroundColor: 'var(--accent)',
                boxShadow: '0 0 10px var(--accent)',
              }}
            />
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: 'var(--accent)' }} />
          </div>
        ) : null}

        {cycle.slots.map((slot, dayIndex) => {
          const dayLabel = getCycleDayDisplayLabel(cycle, dayIndex);
          const isToday = dayIndex === todayCycleInfo.dayIndex;
          const tpl = slot.kind === 'template' && slot.templateId ? templateMap.get(slot.templateId) : undefined;
          const isEditing = editingDayIdx === dayIndex && draggingIdx === null;
          const isDraggingSource = draggingIdx === dayIndex;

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
              style={getItemStyle(dayIndex)}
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
                  {...getHandleProps(dayIndex)}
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

      {/* Refresh / Deload Preview Sheet */}
      <Sheet
        id="cycle-refresh-preview-sheet"
        open={Boolean(refreshPreview)}
        onClose={() => setRefreshPreview(null)}
        title={
          refreshPreview?.nextBaseline.isDeload
            ? 'Passer en Cycle Deload'
            : 'Actualiser selon tes perfs'
        }
        subtitle={
          refreshPreview
            ? `${refreshPreview.sessionsAnalyzedCount} séance(s) récente(s) analysée(s) · coche ce que tu veux appliquer.`
            : undefined
        }
      >
        {refreshPreview ? (
          <div className="space-y-4">
            {refreshPreview.deloadRecommended && !refreshPreview.nextBaseline.isDeload ? (
              <div
                className="flex items-start gap-2 rounded-2xl border p-3 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--warn-soft)',
                  borderColor: 'var(--warn)',
                  color: 'var(--warn)',
                }}
              >
                <BatteryCharging size={16} className="mt-0.5 shrink-0" />
                <span>
                  Deload recommandé ({refreshPreview.deloadReason}). Tu peux activer l’option Deload à la place si tu ressens de la fatigue.
                </span>
              </div>
            ) : null}

            <div
              className="rounded-2xl border p-3 text-xs"
              style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}
            >
              <p className="font-extrabold" style={{ color: 'var(--ink)' }}>
                1RM strict estimés : Pull {activeBaseline.estimatedPull1RMKg} → {refreshPreview.nextBaseline.estimatedPull1RMKg} kg · Dips {activeBaseline.estimatedDip1RMKg} → {refreshPreview.nextBaseline.estimatedDip1RMKg} kg
              </p>
              <p className="mt-1 text-[11px]" style={{ color: 'var(--muted)' }}>
                La base actuelle ({activeBaseline.label}) deviendra la base de retour rapide.
              </p>
            </div>

            {refreshPreview.diffs.length === 0 ? (
              <div
                className="rounded-2xl border p-4 text-center text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--surface-elevated)',
                  borderColor: 'var(--border)',
                  color: 'var(--muted)',
                }}
              >
                Aucun palier supérieur détecté pour l’instant. Tu peux quand même consolider la nouvelle base ou activer un Deload.
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
                  <span>Ajustements proposés ({selectedDiffKeys.size}/{refreshPreview.diffs.length})</span>
                  <button
                    type="button"
                    className="underline"
                    style={{ color: 'var(--skill)' }}
                    onClick={() =>
                      setSelectedDiffKeys(
                        selectedDiffKeys.size === refreshPreview.diffs.length
                          ? new Set()
                          : new Set(refreshPreview.diffs.map((d) => d.key)),
                      )
                    }
                  >
                    {selectedDiffKeys.size === refreshPreview.diffs.length ? 'Tout décocher' : 'Tout cocher'}
                  </button>
                </div>

                {refreshPreview.diffs.map((diff) => {
                  const checked = selectedDiffKeys.has(diff.key);
                  const meta = DIFF_META[diff.kind];
                  return (
                    <button
                      key={diff.key}
                      type="button"
                      aria-pressed={checked}
                      onClick={() => toggleDiffKey(diff.key)}
                      className="flex min-h-[56px] w-full items-start gap-3 rounded-2xl border p-3 text-left transition-colors"
                      style={{
                        backgroundColor: checked ? 'var(--surface-elevated)' : 'var(--surface-muted)',
                        borderColor: checked ? 'var(--accent)' : 'var(--border)',
                        opacity: checked ? 1 : 0.65,
                      }}
                    >
                      <span
                        className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border"
                        style={{
                          backgroundColor: checked ? 'var(--accent)' : 'var(--surface)',
                          borderColor: checked ? 'var(--accent)' : 'var(--border)',
                          color: 'var(--accent-ink)',
                        }}
                      >
                        {checked ? <Check size={14} strokeWidth={3} /> : null}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-xs font-extrabold" style={{ color: 'var(--ink)' }}>
                            {diff.title}
                          </span>
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                        </div>
                        <p className="font-mono-num text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                          {diff.beforeText} → <strong>{diff.afterText}</strong>
                        </p>
                        <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
                          {diff.reason}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="space-y-2 pt-1">
              <Button
                id="cycle-apply-refresh-btn"
                variant="primary"
                size="lg"
                fullWidth
                disabled={busy}
                onClick={() => void handleConfirmRefresh()}
              >
                <Check size={18} />
                {refreshPreview.nextBaseline.isDeload
                  ? 'Appliquer le Cycle Deload'
                  : 'Appliquer l’actualisation'}
              </Button>
              <Button variant="ghost" fullWidth onClick={() => setRefreshPreview(null)}>
                Annuler
              </Button>
            </div>
          </div>
        ) : null}
      </Sheet>
    </Card>
  );
}
