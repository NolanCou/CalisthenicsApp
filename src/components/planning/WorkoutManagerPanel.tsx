import { useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  Check,
  Copy,
  GripVertical,
  Layers,
  Play,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { getCycleDayDisplayLabel } from '../../domain/cycle.js';
import {
  PROGRESSION_FAMILY_LABELS,
  computeWeightedTargetFromPercent1RM,
  getPrescriptionKeyForBlock,
  inferProgressionFamily,
  isDipWeightedExercise,
  isPullWeightedExercise,
} from '../../domain/cycle-progression.js';
import {
  assignBlockToCircuit,
  deriveTemplateShortName,
  getTemplateCircuits,
  reorderTemplateBlocks,
  updateCircuitGroupMetadata,
} from '../../domain/templates.js';
import { getWarmupZonesForTemplate } from '../../domain/workout-generator.js';
import type {
  CycleBaselineSnapshot,
  CycleSlot,
  Exercise,
  PlannedExerciseBlock,
  TrainingCycle,
  WorkoutTemplate,
  WorkoutTemplateBlock,
  WorkoutTemplateCategory,
} from '../../domain/schemas.js';
import { usePointerReorder } from '../../lib/use-pointer-reorder.ts';
import {
  Badge,
  Button,
  Card,
  NumericInput,
  SectionHeader,
  SegmentedTabs,
  Sheet,
} from '../ui/Primitives.tsx';

interface WorkoutManagerPanelProps {
  catalog: Exercise[];
  templates: WorkoutTemplate[];
  activeExerciseIds: string[];
  cycle: TrainingCycle;
  activeBaseline: CycleBaselineSnapshot;
  initialEditTemplateId?: string | null;
  onConsumeInitialEditTemplateId?: () => void;
  onLaunchTemplate: (templateId: string) => void;
  onToggleActiveExercise: (exerciseId: string) => Promise<boolean> | void;
  onSaveTemplate: (template: WorkoutTemplate) => Promise<boolean> | void;
  onDeleteTemplate: (templateId: string) => Promise<boolean> | void;
  onResetDefaults: () => Promise<boolean> | void;
  onAssignToCycleDay: (dayIndex: number, slotPatch: Partial<CycleSlot>) => Promise<boolean> | void;
  onAppendToCycle: (templateId: string) => Promise<boolean> | void;
  onAskAiCoach: () => void;
}

const CATEGORY_META: Record<
  WorkoutTemplateCategory,
  { label: string; tone: 'accent' | 'skill' | 'ok' | 'warn' | 'neutral' }
> = {
  main: { label: 'Séances types', tone: 'accent' },
  abs: { label: 'Abdos', tone: 'ok' },
  skill: { label: 'Skills libres', tone: 'skill' },
  bonus: { label: 'Bonus #6', tone: 'warn' },
  explore: { label: 'Exploration', tone: 'neutral' },
  custom: { label: 'Perso', tone: 'skill' },
};

const SECTION_SHORT: Record<PlannedExerciseBlock['section'], string> = {
  warmup: 'Échauffement',
  handstand_fresh: 'Handstand',
  main: 'Bloc principal',
  bonus_fl: 'Front Lever',
  accessory_core_prehab: 'Complément / Core',
};

const EXERCISE_CATEGORY_FILTERS: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'Tous' },
  { value: 'compression_core', label: 'Abdos' },
  { value: 'planche', label: 'Planche' },
  { value: 'handstand_skill', label: 'Handstand' },
  { value: 'hspu', label: 'HSPU' },
  { value: 'pull', label: 'Pull & MU' },
  { value: 'dip', label: 'Dips' },
  { value: 'warmup_prehab', label: 'Échauff. & Préhab' },
  { value: 'front_lever_bonus', label: 'Front Lever' },
];

function matchesExerciseFilter(ex: Exercise, filter: string): boolean {
  if (filter === 'all') return true;
  if (filter === 'planche') return ex.category === 'planche_iso' || ex.category === 'planche_dynamic';
  if (filter === 'pull') return ex.category === 'weighted_pullup' || ex.category === 'muscle_up';
  if (filter === 'dip') return ex.category === 'weighted_dip';
  if (filter === 'warmup_prehab') return ex.category === 'warmup_mobility' || ex.category === 'prehab';
  return ex.category === filter;
}

function summarizeCircuits(tpl: WorkoutTemplate): string[] {
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const b of tpl.blocks) {
    if (b.circuitGroupId && !seen.has(b.circuitGroupId)) {
      seen.add(b.circuitGroupId);
      const count = tpl.blocks.filter((x) => x.circuitGroupId === b.circuitGroupId).length;
      if (b.circuitMode === 'interval_30_10') {
        labels.push(`${b.circuitLabel ?? 'Circuit'} · ${b.circuitRounds ?? 2}×${count} (${b.circuitWorkSec ?? 30}s/${b.circuitRestSec ?? 10}s)`);
      } else {
        labels.push(`${b.circuitLabel ?? 'Circuit'} · ${b.circuitRounds ?? 3} tours (${count} exos)`);
      }
    }
  }
  return labels;
}

export function WorkoutManagerPanel({
  catalog,
  templates,
  activeExerciseIds,
  cycle,
  activeBaseline,
  initialEditTemplateId,
  onConsumeInitialEditTemplateId,
  onLaunchTemplate,
  onToggleActiveExercise,
  onSaveTemplate,
  onDeleteTemplate,
  onResetDefaults,
  onAssignToCycleDay,
  onAppendToCycle,
  onAskAiCoach,
}: WorkoutManagerPanelProps) {
  const [innerTab, setInnerTab] = useState<'templates' | 'pool'>('templates');
  const [editing, setEditing] = useState<WorkoutTemplate | null>(null);
  const [cyclePickerTpl, setCyclePickerTpl] = useState<WorkoutTemplate | null>(null);
  const [showAddBlockPicker, setShowAddBlockPicker] = useState(false);
  const [addBlockSearch, setAddBlockSearch] = useState('');
  const [poolSearch, setPoolSearch] = useState('');
  const [poolCat, setPoolCat] = useState('all');
  const [poolStatusFilter, setPoolStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shortNameCustom, setShortNameCustom] = useState(false);

  const blockReorder = usePointerReorder({
    itemCount: editing?.blocks.length ?? 0,
    onMove: (fromIdx, toIdx) =>
      setEditing((prev) =>
        prev ? { ...prev, blocks: reorderTemplateBlocks(prev.blocks, fromIdx, toIdx) } : prev,
      ),
    gapPx: 8,
  });

  const editingCircuits = useMemo(
    () => (editing ? getTemplateCircuits(editing.blocks) : []),
    [editing],
  );

  useEffect(() => {
    if (!initialEditTemplateId) return;
    const found = templates.find((t) => t.id === initialEditTemplateId);
    if (found) {
      setInnerTab('templates');
      setShortNameCustom(false);
      setEditing({ ...found, blocks: found.blocks.map((b) => ({ ...b })) });
    }
    onConsumeInitialEditTemplateId?.();
  }, [initialEditTemplateId, templates, onConsumeInitialEditTemplateId]);

  const catalogMap = useMemo(() => new Map(catalog.map((e) => [e.id, e])), [catalog]);
  const activeSet = useMemo(() => new Set(activeExerciseIds), [activeExerciseIds]);
  const cycleCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const slot of cycle.slots) {
      if (slot.kind === 'template' && slot.templateId) {
        map.set(slot.templateId, (map.get(slot.templateId) ?? 0) + 1);
      }
    }
    return map;
  }, [cycle.slots]);

  const filteredPool = useMemo(() => {
    const q = poolSearch.trim().toLowerCase();
    return catalog.filter((ex) => {
      if (!matchesExerciseFilter(ex, poolCat)) return false;
      const isActive = activeSet.has(ex.id);
      if (poolStatusFilter === 'active' && !isActive) return false;
      if (poolStatusFilter === 'inactive' && isActive) return false;
      if (q) {
        return (
          ex.name.toLowerCase().includes(q) ||
          ex.shortName.toLowerCase().includes(q) ||
          (ex.standardName?.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });
  }, [catalog, poolCat, poolStatusFilter, poolSearch, activeSet]);

  const addableExercises = useMemo(() => {
    const q = addBlockSearch.trim().toLowerCase();
    return catalog
      .filter((ex) => {
        if (!q) return true;
        return (
          ex.name.toLowerCase().includes(q) ||
          ex.shortName.toLowerCase().includes(q) ||
          (ex.standardName?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => Number(activeSet.has(b.id)) - Number(activeSet.has(a.id)));
  }, [catalog, addBlockSearch, activeSet]);

  function handleCreateCustom() {
    const now = new Date().toISOString();
    const id = `tpl-custom-${Date.now()}`;
    setShortNameCustom(false);
    setEditing({
      id,
      name: 'Nouvelle séance perso',
      shortName: 'Séance perso',
      category: 'custom',
      baseSessionType: 'bonus_6',
      description: 'Séance personnalisée créée depuis le gestionnaire.',
      durationMin: 40,
      isDefault: false,
      blocks: [
        {
          exerciseId: 'warmup-wrist-prep',
          section: 'warmup',
          sets: 2,
          repsOrSec: 30,
          restSec: 20,
        },
        {
          exerciseId: 'abs-lsit-floor',
          section: 'accessory_core_prehab',
          sets: 3,
          repsOrSec: 20,
          restSec: 60,
        },
      ],
      updatedAt: now,
    });
  }

  function handleDuplicate(tpl: WorkoutTemplate) {
    const now = new Date().toISOString();
    setShortNameCustom(false);
    setEditing({
      ...tpl,
      id: `tpl-custom-${Date.now()}`,
      name: `${tpl.name} (copie)`.slice(0, 100),
      shortName: `${tpl.shortName} *`.slice(0, 40),
      category: 'custom',
      isDefault: false,
      blocks: tpl.blocks.map((b) => ({ ...b })),
      updatedAt: now,
    });
  }

  function updateEditingBlock(index: number, patch: Partial<WorkoutTemplateBlock>) {
    setEditing((prev) => {
      if (!prev) return prev;
      const blocks = prev.blocks.map((b, i) => (i === index ? { ...b, ...patch } : b));
      return { ...prev, blocks };
    });
  }

  function removeEditingBlock(index: number) {
    setEditing((prev) => {
      if (!prev || prev.blocks.length <= 1) return prev;
      return { ...prev, blocks: prev.blocks.filter((_, i) => i !== index) };
    });
  }

  function addBlockToEditing(ex: Exercise) {
    setEditing((prev) => {
      if (!prev || prev.blocks.length >= 16) return prev;
      const section: PlannedExerciseBlock['section'] =
        ex.movementPattern === 'warmup'
          ? 'warmup'
          : ex.movementPattern === 'balance_hs'
            ? 'handstand_fresh'
            : ex.movementPattern === 'core_compression' || ex.movementPattern === 'prehab_joint'
              ? 'accessory_core_prehab'
              : ex.category === 'front_lever_bonus'
                ? 'bonus_fl'
                : 'main';
      return {
        ...prev,
        blocks: [
          ...prev.blocks,
          {
            exerciseId: ex.id,
            section,
            sets: Math.min(8, Math.max(1, ex.defaultSets)),
            repsOrSec: ex.metricType === 'isometric_sec' ? Math.max(5, ex.repRangeMin) : ex.repRangeMin,
            restSec: ex.defaultRestSec,
          },
        ],
      };
    });
    setShowAddBlockPicker(false);
    setAddBlockSearch('');
  }

  async function handleSaveEditing() {
    if (!editing) return;
    setBusy(true);
    try {
      const finalName = editing.name.trim() || 'Séance sans nom';
      const finalShortName = (
        shortNameCustom && editing.shortName.trim()
          ? editing.shortName.trim()
          : deriveTemplateShortName(finalName)
      ).slice(0, 40);
      const cleaned: WorkoutTemplate = {
        ...editing,
        name: finalName,
        shortName: finalShortName,
        updatedAt: new Date().toISOString(),
      };
      await onSaveTemplate(cleaned);
      setEditing(null);
      setShortNameCustom(false);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteEditing() {
    if (!editing || editing.isDefault) return;
    setBusy(true);
    try {
      await onDeleteTemplate(editing.id);
      setEditing(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div id="workout-manager-panel" className="space-y-4">
      <Card className="surface-card space-y-3">
        <SectionHeader
          title="Gestionnaire de séances & exercices"
          subtitle="Crée, ajuste et intègre tes séances à ton cycle, puis choisis tes seuls exercices actifs."
          action={<SlidersHorizontal size={19} style={{ color: 'var(--accent)' }} />}
        />

        <SegmentedTabs
          idPrefix="manager-tab"
          value={innerTab}
          onChange={setInnerTab}
          options={[
            { value: 'templates', label: `Séances (${templates.length})` },
            { value: 'pool', label: `Exercices (${activeExerciseIds.length}/${catalog.length})` },
          ]}
        />
      </Card>

      {innerTab === 'templates' ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Button id="manager-new-template-btn" variant="primary" onClick={handleCreateCustom}>
              <Plus size={16} />
              Nouvelle séance
            </Button>
            <Button id="manager-ask-ai-btn" variant="skill" onClick={onAskAiCoach}>
              <Sparkles size={15} />
              Adapter avec IA
            </Button>
          </div>
          <Button
            id="manager-reset-defaults-btn"
            variant={confirmReset ? 'danger' : 'ghost'}
            fullWidth
            disabled={busy}
            onClick={async () => {
              if (!confirmReset) {
                setConfirmReset(true);
                return;
              }
              setBusy(true);
              try {
                await onResetDefaults();
                setConfirmReset(false);
              } finally {
                setBusy(false);
              }
            }}
          >
            <RotateCcw size={15} />
            {confirmReset ? 'Confirmer la restauration de base' : 'Restaurer les modèles de base'}
          </Button>

          {confirmReset ? (
            <p className="text-[11px] font-semibold" style={{ color: 'var(--warn)' }}>
              Touche à nouveau pour restaurer les 10 séances types, le cycle 7 jours et les 32 exercices actifs d’origine (tes vidéos et séances effectuées restent intactes).
            </p>
          ) : null}

          {templates.map((tpl) => {
            const cat = CATEGORY_META[tpl.category];
            const circuits = summarizeCircuits(tpl);
            const cycleCount = cycleCountMap.get(tpl.id) ?? 0;
            return (
              <Card key={tpl.id} id={`manager-template-card-${tpl.id}`} className="surface-card space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={cat.tone}>{cat.label}</Badge>
                      {cycleCount > 0 ? (
                        <Badge tone="ok">Dans le cycle (×{cycleCount})</Badge>
                      ) : null}
                      <Badge tone="neutral">{tpl.blocks.length} exos</Badge>
                      <span className="font-mono-num text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
                        ~{tpl.durationMin} min
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-sm font-extrabold" style={{ color: 'var(--ink)' }}>
                      {tpl.name}
                    </h3>
                    <p className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--muted)' }}>
                      {tpl.description}
                    </p>
                    {(() => {
                      const zones = getWarmupZonesForTemplate(tpl, catalogMap);
                      if (zones.length === 0) return null;
                      return (
                        <p className="mt-1 text-[11px] font-semibold" style={{ color: 'var(--ok)' }}>
                          Échauffement : {zones.join(' · ')}
                        </p>
                      );
                    })()}
                  </div>
                </div>

                {circuits.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {circuits.map((label, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 rounded-xl border px-2 py-1 text-[10px] font-bold"
                        style={{
                          backgroundColor: 'var(--skill-soft)',
                          borderColor: 'transparent',
                          color: 'var(--skill)',
                        }}
                      >
                        <Layers size={11} />
                        {label}
                      </span>
                    ))}
                  </div>
                ) : null}

                <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
                  <Button
                    id={`manager-launch-${tpl.id}`}
                    variant="primary"
                    className="px-2 text-xs"
                    onClick={() => onLaunchTemplate(tpl.id)}
                  >
                    <Play size={13} fill="currentColor" />
                    Lancer
                  </Button>
                  <Button
                    id={`manager-edit-${tpl.id}`}
                    variant="secondary"
                    className="px-2 text-xs"
                    onClick={() => {
                      setShortNameCustom(false);
                      setEditing({ ...tpl, blocks: tpl.blocks.map((b) => ({ ...b })) });
                    }}
                  >
                    Modifier
                  </Button>
                  <Button
                    id={`manager-add-cycle-${tpl.id}`}
                    variant="skill"
                    className="px-2 text-xs"
                    onClick={() => setCyclePickerTpl(tpl)}
                  >
                    <CalendarPlus size={13} />
                    + Cycle
                  </Button>
                  <Button
                    id={`manager-dup-${tpl.id}`}
                    variant="ghost"
                    className="px-2 text-xs"
                    onClick={() => handleDuplicate(tpl)}
                  >
                    <Copy size={13} />
                    Copier
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          <Card className="surface-card space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold" style={{ color: 'var(--ink)' }}>
                Focus actif :{' '}
                <span className="font-mono-num" style={{ color: 'var(--accent)' }}>
                  {activeExerciseIds.length}
                </span>{' '}
                / {catalog.length} exercices
              </p>
              <Badge tone="neutral">{catalog.length - activeExerciseIds.length} en réserve</Badge>
            </div>
            <p className="text-[11px] leading-snug" style={{ color: 'var(--muted)' }}>
              Les adaptations automatiques et remplacements privilégient uniquement tes exercices actifs. Active un exercice en 1 tap quand tu veux l’intégrer.
            </p>

            <div className="relative">
              <Search
                size={15}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
                style={{ color: 'var(--muted)' }}
              />
              <input
                id="manager-pool-search"
                type="search"
                value={poolSearch}
                onChange={(e) => setPoolSearch(e.target.value)}
                placeholder="Rechercher un exercice..."
                className="min-h-[48px] w-full rounded-xl border pr-3 pl-9 text-xs"
                style={{
                  backgroundColor: 'var(--surface-muted)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              />
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { v: 'all', l: 'Tous' },
                  { v: 'active', l: 'Actifs' },
                  { v: 'inactive', l: 'En réserve' },
                ] as const
              ).map((opt) => {
                const selected = poolStatusFilter === opt.v;
                return (
                  <button
                    key={opt.v}
                    id={`manager-pool-status-${opt.v}`}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setPoolStatusFilter(opt.v)}
                    className="min-h-[48px] rounded-xl border px-2 text-xs font-bold"
                    style={{
                      backgroundColor: selected ? 'var(--accent)' : 'var(--surface-muted)',
                      borderColor: selected ? 'var(--accent)' : 'var(--border)',
                      color: selected ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                    }}
                  >
                    {opt.l}
                  </button>
                );
              })}
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {EXERCISE_CATEGORY_FILTERS.map((f) => {
                const active = poolCat === f.value;
                return (
                  <button
                    key={f.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setPoolCat(f.value)}
                    className="min-h-[48px] shrink-0 rounded-xl border px-3 text-[11px] font-bold"
                    style={{
                      backgroundColor: active ? 'var(--skill-soft)' : 'var(--surface-muted)',
                      borderColor: active ? 'var(--skill)' : 'var(--border)',
                      color: active ? 'var(--skill)' : 'var(--ink-secondary)',
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </Card>

          <div className="space-y-1.5">
            {filteredPool.map((ex) => {
              const isActive = activeSet.has(ex.id);
              return (
                <button
                  key={ex.id}
                  id={`manager-pool-toggle-${ex.id}`}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => void onToggleActiveExercise(ex.id)}
                  className="flex min-h-[58px] w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-colors"
                  style={{
                    backgroundColor: isActive ? 'var(--surface)' : 'var(--surface-muted)',
                    borderColor: isActive ? 'var(--accent)' : 'var(--border)',
                  }}
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold" style={{ color: 'var(--ink)' }}>
                      {ex.shortName}
                    </p>
                    <p className="truncate text-[10px] font-medium" style={{ color: 'var(--muted)' }}>
                      {ex.standardName ?? ex.name}
                    </p>
                  </div>
                  <span
                    className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full border px-2.5 text-[11px] font-extrabold"
                    style={{
                      backgroundColor: isActive ? 'var(--accent)' : 'transparent',
                      borderColor: isActive ? 'var(--accent)' : 'var(--border-strong)',
                      color: isActive ? 'var(--accent-ink)' : 'var(--muted)',
                    }}
                  >
                    {isActive ? <Check size={13} /> : null}
                    {isActive ? 'Actif' : 'Réserve'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Template editor Sheet */}
      <Sheet
        id="template-editor-sheet"
        open={Boolean(editing)}
        onClose={() => {
          setEditing(null);
          setShowAddBlockPicker(false);
        }}
        title={editing?.name ?? 'Modifier la séance'}
        subtitle="Modèle structurel : exercices, circuits, variantes auto et % 1RM. Glisse les poignées pour réordonner."
      >
        {editing ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="manager-edit-name-input"
                  className="mb-1 block text-[11px] font-bold"
                  style={{ color: 'var(--muted)' }}
                >
                  Nom de la séance
                </label>
                <input
                  id="manager-edit-name-input"
                  type="text"
                  value={editing.name}
                  onChange={(e) => {
                    const nextName = e.target.value.slice(0, 100);
                    setEditing((prev) =>
                      prev
                        ? {
                            ...prev,
                            name: nextName,
                            ...(shortNameCustom
                              ? {}
                              : { shortName: deriveTemplateShortName(nextName) }),
                          }
                        : prev,
                    );
                  }}
                  className="min-h-[48px] w-full rounded-xl border px-3 text-xs font-bold"
                  style={{
                    backgroundColor: 'var(--surface-muted)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                />
              </div>
              <div>
                <label
                  htmlFor="manager-edit-shortname-input"
                  className="mb-1 block text-[11px] font-bold"
                  style={{ color: 'var(--muted)' }}
                >
                  Nom court (onglets &amp; cycle)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id="manager-edit-shortname-input"
                    type="text"
                    value={editing.shortName}
                    onChange={(e) => {
                      setShortNameCustom(true);
                      setEditing({ ...editing, shortName: e.target.value.slice(0, 40) });
                    }}
                    className="min-h-[48px] w-full rounded-xl border px-3 text-xs font-bold"
                    style={{
                      backgroundColor: 'var(--surface-muted)',
                      borderColor: 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  />
                  {shortNameCustom ? (
                    <button
                      id="manager-edit-shortname-auto-btn"
                      type="button"
                      onClick={() => {
                        setShortNameCustom(false);
                        setEditing((prev) =>
                          prev ? { ...prev, shortName: deriveTemplateShortName(prev.name) } : prev,
                        );
                      }}
                      className="min-h-[48px] shrink-0 rounded-xl border px-2.5 text-[11px] font-extrabold"
                      style={{
                        backgroundColor: 'var(--surface-elevated)',
                        borderColor: 'var(--border)',
                        color: 'var(--accent)',
                      }}
                    >
                      Auto
                    </button>
                  ) : null}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:col-span-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
                    Catégorie
                  </label>
                  <select
                    value={editing.category}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        category: e.target.value as WorkoutTemplateCategory,
                      })
                    }
                    className="min-h-[48px] w-full rounded-xl border px-2 text-xs font-bold"
                    style={{
                      backgroundColor: 'var(--surface-muted)',
                      borderColor: 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  >
                    <option value="main">Principale</option>
                    <option value="abs">Abdos</option>
                    <option value="skill">Skill libre</option>
                    <option value="bonus">Bonus #6</option>
                    <option value="explore">Exploration</option>
                    <option value="custom">Perso</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="manager-edit-duration-input"
                    className="mb-1 block text-[11px] font-bold"
                    style={{ color: 'var(--muted)' }}
                  >
                    Durée (min)
                  </label>
                  <NumericInput
                    id="manager-edit-duration-input"
                    value={editing.durationMin}
                    min={10}
                    max={180}
                    fallback={40}
                    ariaLabel="Durée de la séance en minutes"
                    onChange={(next) => {
                      if (next === undefined) return;
                      setEditing({
                        ...editing,
                        durationMin: next,
                      });
                    }}
                    className="font-mono-num min-h-[48px] w-full rounded-xl border px-3 text-base font-bold"
                    style={{
                      backgroundColor: 'var(--surface-muted)',
                      borderColor: 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                  Exercices ({editing.blocks.length}/16)
                </span>
                <Button
                  id="manager-add-block-btn"
                  variant="skill"
                  className="px-3 text-xs"
                  disabled={editing.blocks.length >= 16}
                  onClick={() => setShowAddBlockPicker((v) => !v)}
                >
                  <Plus size={14} />
                  Ajouter
                </Button>
              </div>

              {showAddBlockPicker ? (
                <div
                  className="space-y-2 rounded-2xl border p-3"
                  style={{
                    backgroundColor: 'var(--surface-elevated)',
                    borderColor: 'var(--skill)',
                  }}
                >
                  <input
                    id="manager-add-block-search"
                    type="search"
                    value={addBlockSearch}
                    onChange={(e) => setAddBlockSearch(e.target.value)}
                    placeholder="Chercher un exercice à ajouter..."
                    className="min-h-[48px] w-full rounded-xl border px-3 text-xs"
                    style={{
                      backgroundColor: 'var(--surface-muted)',
                      borderColor: 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  />
                  <div className="max-h-48 space-y-1 overflow-y-auto">
                    {addableExercises.slice(0, 20).map((ex) => (
                      <button
                        key={ex.id}
                        id={`manager-add-block-opt-${ex.id}`}
                        type="button"
                        onClick={() => addBlockToEditing(ex)}
                        className="flex min-h-[48px] w-full items-center justify-between rounded-xl border px-3 text-left text-xs font-bold"
                        style={{
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                          color: 'var(--ink)',
                        }}
                      >
                        <span className="truncate">{ex.shortName}</span>
                        {activeSet.has(ex.id) ? <Badge tone="accent">Actif</Badge> : <Badge tone="neutral">Réserve</Badge>}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              <div ref={blockReorder.listRef} className="relative space-y-2">
                {blockReorder.indicatorTopPx !== null ? (
                  <div
                    id="manager-drop-indicator"
                    aria-hidden="true"
                    className="pointer-events-none absolute right-1 left-1 z-40 h-1 rounded-full"
                    style={{
                      top: `${blockReorder.indicatorTopPx}px`,
                      backgroundColor: 'var(--accent)',
                      boxShadow: '0 0 12px var(--accent)',
                    }}
                  />
                ) : null}

                {editing.blocks.map((blk, idx) => {
                  const ex = catalogMap.get(blk.exerciseId);
                  const inCircuit = Boolean(blk.circuitGroupId);
                  const isDragging = blockReorder.draggingIdx === idx;
                  const family = ex ? inferProgressionFamily(ex.id) : undefined;
                  const rxKey = getPrescriptionKeyForBlock(blk);
                  const rx = activeBaseline.prescriptions[rxKey];
                  const resolvedEx = rx ? catalogMap.get(rx.resolvedExerciseId) : undefined;
                  const isWeightedLift =
                    ex?.metricType === 'weighted_reps' &&
                    (isPullWeightedExercise(ex.id) || isDipWeightedExercise(ex.id));
                  const est1RM =
                    ex && isDipWeightedExercise(ex.id)
                      ? activeBaseline.estimatedDip1RMKg
                      : activeBaseline.estimatedPull1RMKg;
                  const pctChoices = isWeightedLift
                    ? Array.from(
                        new Set(
                          blk.loadPercent1RM
                            ? [75, 82, 87, 92, blk.loadPercent1RM]
                            : [75, 82, 87, 92],
                        ),
                      ).sort((a, b) => a - b)
                    : [];
                  const pctPreview =
                    isWeightedLift && blk.loadPercent1RM && est1RM > 0
                      ? computeWeightedTargetFromPercent1RM(est1RM, blk.loadPercent1RM, 2.5)
                      : null;

                  return (
                    <div
                      key={`${blk.exerciseId}-${idx}`}
                      ref={(el) => {
                        blockReorder.rowRefs.current[idx] = el;
                      }}
                      data-template-block-index={idx}
                      className="space-y-2.5 rounded-2xl border p-3"
                      style={{
                        ...blockReorder.getItemStyle(idx),
                        backgroundColor: 'var(--surface-muted)',
                        borderColor: isDragging
                          ? 'var(--accent)'
                          : inCircuit
                            ? 'var(--skill)'
                            : 'var(--border)',
                        boxShadow: isDragging ? '0 10px 28px rgba(0, 0, 0, 0.35)' : undefined,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <button
                            id={`manager-block-drag-${idx}`}
                            type="button"
                            aria-label={`Réordonner ${ex?.shortName ?? blk.exerciseId}`}
                            className="flex h-12 w-12 shrink-0 touch-none cursor-grab items-center justify-center rounded-xl border active:cursor-grabbing"
                            style={{
                              backgroundColor: isDragging ? 'var(--accent-soft)' : 'var(--surface)',
                              borderColor: isDragging ? 'var(--accent)' : 'var(--border)',
                              color: isDragging ? 'var(--accent)' : 'var(--muted)',
                            }}
                            {...blockReorder.getHandleProps(idx)}
                          >
                            <GripVertical size={18} />
                          </button>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-extrabold" style={{ color: 'var(--ink)' }}>
                              {idx + 1}. {ex?.shortName ?? blk.exerciseId}
                            </p>
                            <p
                              className="text-[10px] font-medium"
                              style={{ color: blk.section === 'warmup' ? 'var(--ok)' : 'var(--muted)' }}
                            >
                              {blk.section === 'warmup'
                                ? 'Zone d’échauffement — regroupée en début de séance'
                                : SECTION_SHORT[blk.section]}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label="Retirer"
                          disabled={editing.blocks.length <= 1}
                          onClick={() => removeEditingBlock(idx)}
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border disabled:opacity-35"
                          style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>

                      <div className={`grid gap-2 ${inCircuit ? 'grid-cols-1' : 'grid-cols-2'}`}>
                        {!inCircuit ? (
                          <div>
                            <label
                              htmlFor={`manager-block-sets-${idx}`}
                              className="text-[10px] font-bold"
                              style={{ color: 'var(--muted)' }}
                            >
                              Séries
                            </label>
                            <NumericInput
                              id={`manager-block-sets-${idx}`}
                              value={blk.sets}
                              min={1}
                              max={8}
                              fallback={3}
                              ariaLabel="Nombre de séries"
                              onChange={(nextSets) => {
                                if (nextSets === undefined) return;
                                updateEditingBlock(idx, { sets: nextSets });
                              }}
                              className="font-mono-num min-h-[48px] w-full rounded-xl border px-2 text-base font-bold"
                              style={{
                                backgroundColor: 'var(--surface)',
                                borderColor: 'var(--border)',
                                color: 'var(--ink)',
                              }}
                            />
                          </div>
                        ) : null}
                        <div>
                          <label
                            htmlFor={`manager-block-rest-${idx}`}
                            className="text-[10px] font-bold"
                            style={{ color: 'var(--muted)' }}
                          >
                            Repos (s)
                          </label>
                          <NumericInput
                            id={`manager-block-rest-${idx}`}
                            value={blk.restSec}
                            min={0}
                            max={360}
                            fallback={90}
                            ariaLabel="Temps de repos en secondes"
                            onChange={(nextRest) => {
                              if (nextRest === undefined) return;
                              updateEditingBlock(idx, { restSec: nextRest });
                            }}
                            className="font-mono-num min-h-[48px] w-full rounded-xl border px-2 text-base font-bold"
                            style={{
                              backgroundColor: 'var(--surface)',
                              borderColor: 'var(--border)',
                              color: 'var(--ink)',
                            }}
                          />
                        </div>
                      </div>

                      {family ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-2.5 py-2" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
                          <div className="min-w-0">
                            <p className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                              {blk.adaptiveVariant ? PROGRESSION_FAMILY_LABELS[family] : 'Exercice fixe'}
                            </p>
                            <p className="truncate text-[11px] font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                              Actuelle : {resolvedEx?.shortName ?? ex?.shortName ?? blk.exerciseId}
                            </p>
                          </div>
                          <button
                            id={`manager-block-adaptive-${idx}`}
                            type="button"
                            aria-pressed={Boolean(blk.adaptiveVariant)}
                            onClick={() =>
                              updateEditingBlock(
                                idx,
                                blk.adaptiveVariant
                                  ? { adaptiveVariant: false, progressionFamily: undefined }
                                  : { adaptiveVariant: true, progressionFamily: family },
                              )
                            }
                            className="min-h-[44px] shrink-0 rounded-xl border px-3 text-[11px] font-extrabold transition-colors"
                            style={{
                              backgroundColor: blk.adaptiveVariant ? 'var(--accent)' : 'var(--surface-muted)',
                              borderColor: blk.adaptiveVariant ? 'var(--accent)' : 'var(--border)',
                              color: blk.adaptiveVariant ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                            }}
                          >
                            {blk.adaptiveVariant ? 'Variante auto' : 'Exo fixe'}
                          </button>
                        </div>
                      ) : null}

                      {isWeightedLift ? (
                        <div className="space-y-1.5 rounded-xl border px-2.5 py-2" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <span className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                              Intensité (% 1RM)
                            </span>
                            {pctPreview ? (
                              <span className="font-mono-num text-[11px] font-extrabold" style={{ color: 'var(--accent)' }}>
                                ≈ +{pctPreview.loadKg} kg · {pctPreview.targetReps} reps
                              </span>
                            ) : (
                              <span className="text-[10px] font-medium" style={{ color: 'var(--muted)' }}>
                                Charge pilotée par le cycle
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {pctChoices.map((pct) => {
                              const active = blk.loadPercent1RM === pct;
                              return (
                                <button
                                  key={pct}
                                  id={`manager-block-pct-${idx}-${pct}`}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() =>
                                    updateEditingBlock(idx, {
                                      loadPercent1RM: active ? undefined : pct,
                                    })
                                  }
                                  className="font-mono-num min-h-[44px] rounded-xl border px-2.5 text-[11px] font-extrabold transition-colors"
                                  style={{
                                    backgroundColor: active ? 'var(--accent)' : 'var(--surface-muted)',
                                    borderColor: active ? 'var(--accent)' : 'var(--border)',
                                    color: active ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                                  }}
                                >
                                  {pct} %
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : null}

                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {inCircuit && blk.circuitGroupId ? (
                          <>
                            <span
                              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border px-2.5 text-[11px] font-extrabold"
                              style={{
                                backgroundColor: 'var(--skill-soft)',
                                borderColor: 'var(--skill)',
                                color: 'var(--skill)',
                              }}
                            >
                              <Layers size={12} />
                              {blk.circuitLabel ?? 'Circuit'} · {blk.circuitRounds ?? 3} tours
                            </span>
                            <button
                              id={`manager-block-leave-circuit-${idx}`}
                              type="button"
                              onClick={() =>
                                setEditing((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        blocks: assignBlockToCircuit(prev.blocks, idx, null, prev.id),
                                      }
                                    : prev,
                                )
                              }
                              className="min-h-[44px] rounded-xl border px-2.5 text-[11px] font-bold"
                              style={{
                                backgroundColor: 'var(--surface)',
                                borderColor: 'var(--border)',
                                color: 'var(--danger)',
                              }}
                            >
                              Retirer du circuit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const groupId = blk.circuitGroupId;
                                if (!groupId) return;
                                setEditing((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        blocks: updateCircuitGroupMetadata(prev.blocks, groupId, {
                                          circuitMode:
                                            blk.circuitMode === 'interval_30_10'
                                              ? 'rounds'
                                              : 'interval_30_10',
                                          ...(blk.circuitMode === 'interval_30_10'
                                            ? { circuitRestSec: 90 }
                                            : { circuitWorkSec: 30, circuitRestSec: 10 }),
                                        }),
                                      }
                                    : prev,
                                );
                              }}
                              className="min-h-[44px] rounded-xl border px-2.5 text-[11px] font-bold"
                              style={{
                                backgroundColor: 'var(--surface)',
                                borderColor: 'var(--border)',
                                color: 'var(--ink-secondary)',
                              }}
                            >
                              {blk.circuitMode === 'interval_30_10' ? 'Chrono 30s / 10s' : 'Par tours'}
                            </button>
                            <label
                              className="inline-flex items-center gap-1 text-[10px] font-bold"
                              style={{ color: 'var(--muted)' }}
                            >
                              Tours
                              <NumericInput
                                id={`manager-block-rounds-${idx}`}
                                value={blk.circuitRounds ?? 3}
                                min={1}
                                max={6}
                                fallback={3}
                                ariaLabel="Nombre de tours du circuit"
                                onChange={(nextRounds) => {
                                  const groupId = blk.circuitGroupId;
                                  if (nextRounds === undefined || !groupId) return;
                                  setEditing((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          blocks: updateCircuitGroupMetadata(prev.blocks, groupId, {
                                            circuitRounds: nextRounds,
                                          }),
                                        }
                                      : prev,
                                  );
                                }}
                                className="font-mono-num h-[48px] w-16 rounded-xl border px-2 text-center text-base font-bold"
                                style={{
                                  backgroundColor: 'var(--surface)',
                                  borderColor: 'var(--border)',
                                  color: 'var(--ink)',
                                }}
                              />
                            </label>
                          </>
                        ) : (
                          <>
                            {editingCircuits.map((c, cIdx) => (
                              <button
                                key={c.groupId}
                                id={
                                  cIdx === 0
                                    ? `manager-block-join-circuit-${idx}`
                                    : `manager-block-join-circuit-${idx}-${c.groupId}`
                                }
                                type="button"
                                onClick={() =>
                                  setEditing((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          blocks: assignBlockToCircuit(
                                            prev.blocks,
                                            idx,
                                            c.groupId,
                                            prev.id,
                                          ),
                                        }
                                      : prev,
                                  )
                                }
                                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border px-2.5 text-[11px] font-extrabold"
                                style={{
                                  backgroundColor: 'var(--skill-soft)',
                                  borderColor: 'var(--skill)',
                                  color: 'var(--skill)',
                                }}
                              >
                                <Layers size={12} />
                                + Rejoindre « {c.label} »
                              </button>
                            ))}
                            <button
                              id={`manager-block-new-circuit-${idx}`}
                              type="button"
                              onClick={() =>
                                setEditing((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        blocks: assignBlockToCircuit(
                                          prev.blocks,
                                          idx,
                                          'new',
                                          prev.id,
                                        ),
                                      }
                                    : prev,
                                )
                              }
                              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold"
                              style={{
                                backgroundColor: 'var(--surface)',
                                borderColor: 'var(--border)',
                                color: 'var(--muted)',
                              }}
                            >
                              <Layers size={12} />
                              + Nouveau circuit
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <p className="rounded-xl border px-3 py-2 text-[11px] leading-snug" style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)', color: 'var(--muted)' }}>
                Les reps, temps de hold, charges et variantes évoluent lors de « Actualiser selon perfs » dans Setup → Cycle.
              </p>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <Button variant="primary" size="lg" fullWidth disabled={busy} onClick={() => void handleSaveEditing()}>
                Enregistrer la séance
              </Button>
              {!editing.isDefault ? (
                <Button variant="danger" fullWidth disabled={busy} onClick={() => void handleDeleteEditing()}>
                  <Trash2 size={15} />
                  Supprimer cette séance perso
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </Sheet>

      {/* Quick assign template into Cycle Sheet */}
      <Sheet
        id="template-cycle-picker-sheet"
        open={Boolean(cyclePickerTpl)}
        onClose={() => setCyclePickerTpl(null)}
        title={cyclePickerTpl ? `Intégrer « ${cyclePickerTpl.shortName} »` : 'Intégrer au cycle'}
        subtitle="Remplace un jour existant ou ajoute un nouveau jour à ton cycle."
      >
        {cyclePickerTpl ? (
          <div className="space-y-3">
            {cycle.slots.length < 28 ? (
              <Button
                id="cycle-picker-append-btn"
                variant="primary"
                fullWidth
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onAppendToCycle(cyclePickerTpl.id);
                    setCyclePickerTpl(null);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Plus size={16} />
                Ajouter en Jour {cycle.slots.length + 1} (allonger le cycle)
              </Button>
            ) : null}

            <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
              Ou remplacer un jour existant
            </p>
            <div className="space-y-1.5">
              {cycle.slots.map((slot, idx) => {
                const label = getCycleDayDisplayLabel(cycle, idx);
                const currentTpl =
                  slot.kind === 'template' && slot.templateId
                    ? templates.find((t) => t.id === slot.templateId)?.shortName ?? 'Séance'
                    : slot.unavailable
                      ? 'Indisponible'
                      : slot.kind === 'climbing'
                        ? 'Escalade'
                        : 'Repos';
                const alreadyHere =
                  slot.kind === 'template' && slot.templateId === cyclePickerTpl.id;
                return (
                  <button
                    key={slot.id}
                    id={`cycle-picker-day-${idx}`}
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await onAssignToCycleDay(idx, {
                          kind: 'template',
                          templateId: cyclePickerTpl.id,
                          unavailable: false,
                        });
                        setCyclePickerTpl(null);
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border px-3 text-left text-xs font-bold"
                    style={{
                      backgroundColor: alreadyHere ? 'var(--accent-soft)' : 'var(--surface-muted)',
                      borderColor: alreadyHere ? 'var(--accent)' : 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  >
                    <span className="font-mono-num" style={{ color: 'var(--accent)' }}>
                      {label.badge}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{currentTpl}</span>
                    {alreadyHere ? <Badge tone="accent">Actuel</Badge> : null}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
