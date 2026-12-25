import { Target } from 'lucide-react';
import type { Goal, GoalMode } from '../../domain/schemas.js';
import { Badge, Card, SectionHeader, SegmentedTabs } from '../ui/Primitives.tsx';

interface GoalProgressBarsProps {
  goals: Goal[];
  goalMode: GoalMode;
  onChangeMode: (mode: GoalMode) => Promise<void> | void;
}

function calcPercent(baseline: number, current: number, target: number): number {
  const denom = target - baseline;
  if (denom <= 0) return current >= target ? 100 : 0;
  return Math.max(0, Math.min(100, Math.round(((current - baseline) / denom) * 100)));
}

export function GoalProgressBars({ goals, goalMode, onChangeMode }: GoalProgressBarsProps) {
  return (
    <Card id="goals-progress-card">
      <SectionHeader
        title="Objectifs 6 mois & 1 an"
        subtitle="Priorité Handstand / HSPU et Planche bras tendus."
        action={<Target size={20} style={{ color: 'var(--accent)' }} />}
      />

      <div className="mb-4">
        <SegmentedTabs
          idPrefix="goal-mode"
          value={goalMode}
          onChange={(mode) => void onChangeMode(mode)}
          options={[
            { value: 'realistic', label: 'Réalistes', badge: 'Recommandé' },
            { value: 'stretch', label: 'Stretch', badge: 'Ambitieux' },
          ]}
        />
      </div>

      <div className="space-y-4">
        {goals.map((goal) => {
          const target6m =
            goalMode === 'realistic' ? goal.target6mRealistic : goal.target6mStretch;
          const label6m =
            goalMode === 'realistic' ? goal.target6mRealisticLabel : goal.target6mStretchLabel;
          const target1y =
            goalMode === 'realistic' ? goal.target1yRealistic : goal.target1yStretch;
          const label1y =
            goalMode === 'realistic' ? goal.target1yRealisticLabel : goal.target1yStretchLabel;

          const pct6m = calcPercent(goal.baselineValue, goal.currentValue, target6m);
          const pct1y = calcPercent(goal.baselineValue, goal.currentValue, target1y);

          return (
            <div
              key={goal.id}
              id={`goal-row-${goal.category}`}
              className="border-t pt-3 first:border-t-0 first:pt-0"
              style={{ borderColor: 'var(--border)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-extrabold" style={{ color: 'var(--ink)' }}>
                  {goal.title}
                </span>
                <Badge tone={goal.priority === 'high' ? 'accent' : 'neutral'}>
                  {goal.priority === 'high' ? 'Prioritaire' : 'Objectif'}
                </Badge>
              </div>
              <p className="mt-1 text-xs font-medium" style={{ color: 'var(--ink-secondary)' }}>
                Actuel : {goal.currentLabel}
              </p>

              <div className="mt-2.5 space-y-2">
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate font-semibold" style={{ color: 'var(--muted)' }}>
                      6 mois : {label6m}
                    </span>
                    <span className="font-mono-num shrink-0 font-bold" style={{ color: 'var(--accent)' }}>
                      {pct6m} %
                    </span>
                  </div>
                  <div
                    className="h-2 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: 'var(--surface-muted)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(4, pct6m)}%`,
                        backgroundColor: 'var(--accent)',
                      }}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate font-semibold" style={{ color: 'var(--muted)' }}>
                      1 an : {label1y}
                    </span>
                    <span className="font-mono-num shrink-0 font-bold" style={{ color: 'var(--skill)' }}>
                      {pct1y} %
                    </span>
                  </div>
                  <div
                    className="h-2 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: 'var(--surface-muted)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(3, pct1y)}%`,
                        backgroundColor: 'var(--skill)',
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
