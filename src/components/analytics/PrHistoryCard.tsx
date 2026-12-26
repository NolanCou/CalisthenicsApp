import { useMemo, useState } from 'react';
import { Award, BadgeCheck, History, TrendingUp } from 'lucide-react';
import { getPersonalRecordHistory } from '../../domain/index.js';
import type { PersonalRecord } from '../../domain/schemas.js';
import { Badge, Card, SectionHeader } from '../ui/Primitives.tsx';
import { formatShortDate, formatWeightKg } from '../ui/domain-labels.ts';

interface PrHistoryCardProps {
  records: PersonalRecord[];
}

function formatPrValue(value: number, unit: PersonalRecord['unit']): string {
  if (unit === 'kg') return `+${formatWeightKg(value)}`;
  if (unit === 'sec') return `${value.toString().replace('.', ',')} s`;
  return `${value} reps`;
}

function formatDelta(delta: number, unit: PersonalRecord['unit']): string {
  const sign = delta > 0 ? '+' : '';
  if (unit === 'kg') return `${sign}${formatWeightKg(delta)}`;
  if (unit === 'sec') return `${sign}${delta.toString().replace('.', ',')} s`;
  return `${sign}${delta} rep${Math.abs(delta) > 1 ? 's' : ''}`;
}

export function PrHistoryCard({ records }: PrHistoryCardProps) {
  const [filterExerciseId, setFilterExerciseId] = useState<string>('all');

  const history = useMemo(() => getPersonalRecordHistory(records), [records]);

  const exerciseOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of history) {
      if (!map.has(entry.record.exerciseId)) {
        map.set(entry.record.exerciseId, entry.record.exerciseName);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [history]);

  const filtered = useMemo(
    () =>
      filterExerciseId === 'all'
        ? history
        : history.filter((entry) => entry.record.exerciseId === filterExerciseId),
    [history, filterExerciseId],
  );

  return (
    <Card id="pr-history-card">
      <SectionHeader
        title="Historique des records"
        subtitle="Anciennes marques et progression vers tes meilleurs records actuels."
        action={<History size={19} style={{ color: 'var(--skill)' }} />}
      />

      {exerciseOptions.length > 1 ? (
        <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          <button
            id="pr-history-filter-all"
            type="button"
            aria-pressed={filterExerciseId === 'all'}
            onClick={() => setFilterExerciseId('all')}
            className="min-h-[40px] shrink-0 rounded-xl border px-3 text-xs font-bold"
            style={{
              backgroundColor:
                filterExerciseId === 'all' ? 'var(--accent)' : 'var(--surface-muted)',
              borderColor:
                filterExerciseId === 'all' ? 'var(--accent)' : 'var(--border)',
              color:
                filterExerciseId === 'all' ? 'var(--accent-ink)' : 'var(--ink-secondary)',
            }}
          >
            Tous
          </button>
          {exerciseOptions.map((opt) => {
            const active = filterExerciseId === opt.id;
            return (
              <button
                key={opt.id}
                id={`pr-history-filter-${opt.id}`}
                type="button"
                aria-pressed={active}
                onClick={() => setFilterExerciseId(opt.id)}
                className="min-h-[40px] shrink-0 rounded-xl border px-3 text-xs font-bold"
                style={{
                  backgroundColor: active ? 'var(--skill)' : 'var(--surface-muted)',
                  borderColor: active ? 'var(--skill)' : 'var(--border)',
                  color: active ? '#0b0d10' : 'var(--ink-secondary)',
                }}
              >
                {opt.name}
              </button>
            );
          })}
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <p className="text-xs" style={{ color: 'var(--muted)' }}>
          Aucun record enregistré pour ce filtre.
        </p>
      ) : (
        <div className="space-y-2">
          {filtered.map(({ record: pr, isCurrentBest, deltaFromPrevious }) => (
            <div
              key={pr.id}
              id={`pr-history-item-${pr.id}`}
              className="rounded-2xl border p-3"
              style={{
                backgroundColor: isCurrentBest ? 'var(--surface-elevated)' : 'var(--surface-muted)',
                borderColor: isCurrentBest ? 'var(--accent)' : 'var(--border)',
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-extrabold" style={{ color: 'var(--ink)' }}>
                    {pr.exerciseName}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <Badge tone={isCurrentBest ? 'accent' : 'neutral'}>
                      {isCurrentBest ? 'Record actuel' : 'Ancien record'}
                    </Badge>
                    <Badge tone={pr.isStrict ? 'ok' : 'warn'}>
                      <Award size={11} />
                      {pr.isStrict ? 'Strict' : 'Non strict'}
                    </Badge>
                    {pr.aiVideoVerified ? (
                      <Badge tone="skill">
                        <BadgeCheck size={11} />
                        Vidéo vérifiée IA
                      </Badge>
                    ) : null}
                    {deltaFromPrevious !== undefined && deltaFromPrevious !== 0 ? (
                      <Badge tone={deltaFromPrevious > 0 ? 'ok' : 'warn'}>
                        <TrendingUp size={11} />
                        {formatDelta(deltaFromPrevious, pr.unit)}
                      </Badge>
                    ) : null}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p
                    className="font-mono-num text-sm font-extrabold"
                    style={{ color: isCurrentBest ? 'var(--accent)' : 'var(--ink-secondary)' }}
                  >
                    {formatPrValue(pr.value, pr.unit)}
                  </p>
                  <p className="font-mono-num text-[10px]" style={{ color: 'var(--muted)' }}>
                    {formatShortDate(pr.achievedAt)}
                  </p>
                </div>
              </div>
              {pr.notes ? (
                <p className="mt-1.5 text-[11px] leading-snug" style={{ color: 'var(--muted)' }}>
                  {pr.notes}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
