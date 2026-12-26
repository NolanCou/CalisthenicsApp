import { useMemo, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import type { Exercise } from '../../domain/schemas.js';
import { Badge, Sheet } from './Primitives.tsx';

export interface ExerciseSearchPickerProps {
  id: string;
  label?: string;
  exercises: Exercise[];
  value: string;
  onChange: (exerciseId: string) => void;
  activeExerciseIds?: string[];
  quickPickIds?: string[];
  placeholder?: string;
}

type PickerFilter = 'all' | 'active' | 'dip' | 'pull_mu' | 'planche' | 'hs_hspu' | 'fl' | 'abs';

const PICKER_FILTERS: Array<{ value: PickerFilter; label: string }> = [
  { value: 'all', label: 'Tous' },
  { value: 'active', label: 'Actifs' },
  { value: 'dip', label: 'Dips' },
  { value: 'pull_mu', label: 'Pull & MU' },
  { value: 'planche', label: 'Planche' },
  { value: 'hs_hspu', label: 'HS / HSPU' },
  { value: 'fl', label: 'FL' },
  { value: 'abs', label: 'Abdos' },
];

const CATEGORY_ALIASES: Record<Exercise['category'], string> = {
  warmup_mobility: 'echauffement mobilite warmup',
  prehab: 'prehab rehab coude poignet epaule doigt',
  handstand_skill: 'handstand equilibre poirier hs atr',
  planche_iso: 'planche hold iso tuck adv lean',
  planche_dynamic: 'planche dynamique push up pppu press',
  hspu: 'hspu pike push up pompe poirier vertical',
  muscle_up: 'muscle up mu transition high pull',
  weighted_pullup: 'traction tractions pull up pullup chin up chinup lestee',
  weighted_dip: 'dip dips paralleles barres lestee',
  front_lever_bonus: 'front lever fl',
  compression_core: 'abdos abdo gainage core l-sit lsit dragon flag planche',
};

function normalizeSearchText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function matchesPickerFilter(
  ex: Exercise,
  filter: PickerFilter,
  activeSet: Set<string>,
): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'active':
      return activeSet.has(ex.id);
    case 'dip':
      return ex.category === 'weighted_dip';
    case 'pull_mu':
      return ex.category === 'weighted_pullup' || ex.category === 'muscle_up';
    case 'planche':
      return ex.category === 'planche_iso' || ex.category === 'planche_dynamic';
    case 'hs_hspu':
      return ex.category === 'handstand_skill' || ex.category === 'hspu';
    case 'fl':
      return ex.category === 'front_lever_bonus';
    case 'abs':
      return ex.category === 'compression_core';
    default:
      return true;
  }
}

export function ExerciseSearchPicker({
  id,
  label,
  exercises,
  value,
  onChange,
  activeExerciseIds,
  quickPickIds,
  placeholder = 'Rechercher un exercice (dips, traction, MU, planche...)',
}: ExerciseSearchPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<PickerFilter>('all');

  const activeSet = useMemo(
    () => new Set(activeExerciseIds ?? []),
    [activeExerciseIds],
  );
  const exerciseById = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises],
  );

  const selected = exerciseById.get(value) ?? exercises[0];

  const quickPicks = useMemo(() => {
    if (!quickPickIds || quickPickIds.length === 0) return [];
    return quickPickIds
      .map((qid) => exerciseById.get(qid))
      .filter((ex): ex is Exercise => Boolean(ex));
  }, [quickPickIds, exerciseById]);

  const filtered = useMemo(() => {
    const q = normalizeSearchText(query);
    const terms = q.split(/\s+/).filter(Boolean);

    return exercises
      .filter((ex) => {
        if (!matchesPickerFilter(ex, filter, activeSet)) return false;
        if (terms.length === 0) return true;
        const haystack = normalizeSearchText(
          [
            ex.name,
            ex.shortName,
            ex.standardName ?? '',
            ex.videoSearchQuery ?? '',
            ex.primaryMuscles.join(' '),
            ex.id.replace(/-/g, ' '),
            CATEGORY_ALIASES[ex.category] ?? '',
          ].join(' '),
        );
        return terms.every((term) => haystack.includes(term));
      })
      .sort((a, b) => {
        const aActive = Number(activeSet.has(a.id));
        const bActive = Number(activeSet.has(b.id));
        if (aActive !== bActive) return bActive - aActive;
        return a.shortName.localeCompare(b.shortName, 'fr');
      });
  }, [exercises, filter, query, activeSet]);

  function handleSelect(exerciseId: string) {
    onChange(exerciseId);
    setOpen(false);
    setQuery('');
  }

  return (
    <div className="space-y-2">
      {label ? (
        <label
          htmlFor={id}
          className="block text-xs font-bold"
          style={{ color: 'var(--ink-secondary)' }}
        >
          {label}
        </label>
      ) : null}

      <button
        id={id}
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors"
        style={{
          backgroundColor: 'var(--surface-muted)',
          borderColor: 'var(--border)',
          color: 'var(--ink)',
        }}
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-bold" style={{ color: 'var(--ink)' }}>
            {selected?.shortName ?? 'Choisir un exercice'}
          </p>
          {selected?.standardName && selected.standardName !== selected.shortName ? (
            <p className="truncate text-[11px] font-medium" style={{ color: 'var(--muted)' }}>
              {selected.standardName}
            </p>
          ) : null}
        </div>
        <Search size={17} className="shrink-0" style={{ color: 'var(--accent)' }} />
      </button>

      {quickPicks.length > 0 ? (
        <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {quickPicks.map((ex) => {
            const isSelected = ex.id === selected?.id;
            return (
              <button
                key={ex.id}
                id={`${id}-quick-${ex.id}`}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onChange(ex.id)}
                className="min-h-[42px] shrink-0 rounded-xl border px-2.5 text-[11px] font-bold whitespace-nowrap transition-colors"
                style={{
                  backgroundColor: isSelected ? 'var(--accent)' : 'var(--surface-elevated)',
                  borderColor: isSelected ? 'var(--accent)' : 'var(--border)',
                  color: isSelected ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                }}
              >
                {ex.shortName}
              </button>
            );
          })}
        </div>
      ) : null}

      <Sheet
        id={`${id}-sheet`}
        open={open}
        onClose={() => {
          setOpen(false);
          setQuery('');
        }}
        title={label ?? 'Choisir un exercice'}
        subtitle={`${filtered.length} exercice${filtered.length > 1 ? 's' : ''} disponible${filtered.length > 1 ? 's' : ''}`}
      >
        <div className="space-y-3">
          <div className="relative">
            <Search
              size={16}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
              style={{ color: 'var(--muted)' }}
            />
            <input
              id={`${id}-search`}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              autoFocus
              className="min-h-[48px] w-full rounded-xl border pr-10 pl-9 text-sm"
              style={{
                backgroundColor: 'var(--surface-muted)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            />
            {query ? (
              <button
                type="button"
                aria-label="Effacer la recherche"
                onClick={() => setQuery('')}
                className="absolute top-1/2 right-1.5 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg"
                style={{ color: 'var(--muted)' }}
              >
                <X size={16} />
              </button>
            ) : null}
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {PICKER_FILTERS.filter((f) => f.value !== 'active' || activeSet.size > 0).map((f) => {
              const active = filter === f.value;
              return (
                <button
                  key={f.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(f.value)}
                  className="min-h-[44px] shrink-0 rounded-xl border px-3 text-[11px] font-bold whitespace-nowrap"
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

          <div className="max-h-[48dvh] space-y-1.5 overflow-y-auto pr-0.5">
            {filtered.length === 0 ? (
              <p
                className="rounded-xl border border-dashed px-4 py-6 text-center text-xs font-medium"
                style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}
              >
                Aucun exercice ne correspond à « {query} ».
              </p>
            ) : (
              filtered.map((ex) => {
                const isSelected = ex.id === selected?.id;
                const isActive = activeSet.has(ex.id);
                return (
                  <button
                    key={ex.id}
                    id={`${id}-opt-${ex.id}`}
                    type="button"
                    onClick={() => handleSelect(ex.id)}
                    className="flex min-h-[52px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors"
                    style={{
                      backgroundColor: isSelected ? 'var(--accent-soft)' : 'var(--surface-elevated)',
                      borderColor: isSelected ? 'var(--accent)' : 'var(--border)',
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
                    <div className="flex shrink-0 items-center gap-1.5">
                      {isActive ? <Badge tone="accent">Actif</Badge> : null}
                      {isSelected ? (
                        <Check size={16} style={{ color: 'var(--accent)' }} />
                      ) : null}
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
