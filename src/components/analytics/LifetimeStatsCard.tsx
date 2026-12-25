import {
  Activity,
  Award,
  Car,
  CheckCircle2,
  Clock,
  Compass,
  Dumbbell,
  Flame,
  Lock,
  Mountain,
  ShieldCheck,
  Timer,
  Trophy,
  Video,
} from 'lucide-react';
import type { LifetimeStatsResult } from '../../domain/stats.js';
import { Badge, Card, SectionHeader } from '../ui/Primitives.tsx';

interface LifetimeStatsCardProps {
  lifetimeStats: LifetimeStatsResult;
}

function formatIsoCompact(totalSec: number): string {
  if (totalSec < 60) return `${totalSec} s`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return secs === 0 ? `${mins} min` : `${mins}m${String(secs).padStart(2, '0')}`;
}

function getFunIcon(id: string) {
  switch (id) {
    case 'fun-tonnage':
      return Car;
    case 'fun-pull-climb':
      return Mountain;
    case 'fun-iso':
      return Timer;
    case 'fun-climbing':
      return Compass;
    default:
      return Activity;
  }
}

function getFunColor(id: string): string {
  switch (id) {
    case 'fun-tonnage':
      return 'var(--skill)';
    case 'fun-pull-climb':
      return 'var(--accent)';
    case 'fun-iso':
      return 'var(--ok)';
    case 'fun-climbing':
      return 'var(--warn)';
    default:
      return 'var(--ink)';
  }
}

export function LifetimeStatsCard({ lifetimeStats }: LifetimeStatsCardProps) {
  const {
    totalTrainingHours,
    streetHours,
    climbingHours,
    avgSessionDurationMin,
    totalSessionsCount,
    totalWorkingSets,
    cleanSetsCount,
    cleanRatePercent,
    totalIsometricSeconds,
    totalAddedTonnageKg,
    uniqueExercisesPracticed,
    topExercises,
    weeklyStreakCount,
    activeDaysLast30,
    distribution,
    formChecksCount,
    cleanVerdictsCount,
    avgFormScore,
    funEquivalents,
    milestones,
  } = lifetimeStats;

  const totalDistSessions =
    distribution.pushSessions +
    distribution.pullSessions +
    distribution.bonusSessions +
    distribution.climbingSessions;

  const distSegments = [
    { key: 'push', label: 'Push', count: distribution.pushSessions, color: 'var(--skill)' },
    { key: 'pull', label: 'Pull', count: distribution.pullSessions, color: 'var(--accent)' },
    { key: 'bonus', label: 'Bonus #6', count: distribution.bonusSessions, color: 'var(--ok)' },
    { key: 'climbing', label: 'Escalade', count: distribution.climbingSessions, color: 'var(--warn)' },
  ];

  const maxTopSets = topExercises[0]?.setsCount ?? 1;
  const unlockedCount = milestones.filter((m) => m.unlocked).length;

  return (
    <div id="lifetime-stats-section" className="space-y-4">
      <Card id="lifetime-stats-hero-card">
        <SectionHeader
          title="Tableau de bord cumulé"
          subtitle="Streetlifting, Calisthenics & Escalade (bloc) réunis."
          action={
            <Badge tone="accent">
              <Flame size={12} />
              {weeklyStreakCount > 0 ? `${weeklyStreakCount} sem.` : 'Départ'}
            </Badge>
          }
        />

        {totalSessionsCount === 0 ? (
          <div
            id="lifetime-empty-tip"
            className="mb-3 flex items-start gap-2.5 rounded-2xl border px-3 py-2.5 text-xs font-medium leading-snug"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--accent)',
              color: 'var(--ink)',
            }}
          >
            <Trophy size={16} className="mt-0.5 shrink-0" style={{ color: 'var(--accent)' }} />
            <span>
              Termine ta première séance ou ajoute une sortie bloc pour faire décoller tes compteurs et débloquer tes badges.
            </span>
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-2.5">
          <div
            id="kpi-total-hours"
            className="min-w-0 rounded-2xl border p-3"
            style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
                Heures totales
              </span>
              <Clock size={14} className="shrink-0" style={{ color: 'var(--accent)' }} />
            </div>
            <p className="font-mono-num mt-1 text-xl font-extrabold leading-none" style={{ color: 'var(--accent)' }}>
              {totalTrainingHours.toFixed(1).replace('.', ',')} h
            </p>
            <p className="font-mono-num mt-1.5 truncate text-[10px] font-semibold" style={{ color: 'var(--ink-secondary)' }}>
              Street {streetHours.toFixed(1).replace('.', ',')}h · Bloc {climbingHours.toFixed(1).replace('.', ',')}h
            </p>
          </div>

          <div
            id="kpi-sessions-count"
            className="min-w-0 rounded-2xl border p-3"
            style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
                Séances
              </span>
              <Dumbbell size={14} className="shrink-0" style={{ color: 'var(--skill)' }} />
            </div>
            <p className="font-mono-num mt-1 text-xl font-extrabold leading-none" style={{ color: 'var(--ink)' }}>
              {totalSessionsCount}
            </p>
            <p className="font-mono-num mt-1.5 truncate text-[10px] font-semibold" style={{ color: 'var(--ink-secondary)' }}>
              {avgSessionDurationMin > 0 ? `Moy. ${avgSessionDurationMin} min` : 'En attente'}
            </p>
          </div>

          <div
            id="kpi-weekly-streak"
            className="min-w-0 rounded-2xl border p-3"
            style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
                Série active
              </span>
              <Flame
                size={14}
                className="shrink-0"
                style={{ color: weeklyStreakCount > 0 ? 'var(--warn)' : 'var(--muted)' }}
              />
            </div>
            <p
              className="font-mono-num mt-1 text-xl font-extrabold leading-none"
              style={{ color: weeklyStreakCount > 0 ? 'var(--warn)' : 'var(--ink)' }}
            >
              {weeklyStreakCount} sem.
            </p>
            <p className="font-mono-num mt-1.5 truncate text-[10px] font-semibold" style={{ color: 'var(--ink-secondary)' }}>
              {activeDaysLast30} j actifs / 30 j
            </p>
          </div>

          <div
            id="kpi-clean-rate"
            className="min-w-0 rounded-2xl border p-3"
            style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
                Rep Clean
              </span>
              <ShieldCheck size={14} className="shrink-0" style={{ color: 'var(--ok)' }} />
            </div>
            <p className="font-mono-num mt-1 text-xl font-extrabold leading-none" style={{ color: 'var(--ok)' }}>
              {totalWorkingSets > 0 ? `${cleanRatePercent} %` : '—'}
            </p>
            <p className="font-mono-num mt-1.5 truncate text-[10px] font-semibold" style={{ color: 'var(--ink-secondary)' }}>
              {cleanSetsCount}/{totalWorkingSets} séries
            </p>
          </div>

          <div
            id="kpi-tonnage"
            className="min-w-0 rounded-2xl border p-3"
            style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
                Tonnage lesté
              </span>
              <Activity size={14} className="shrink-0" style={{ color: 'var(--skill)' }} />
            </div>
            <p className="font-mono-num mt-1 text-xl font-extrabold leading-none" style={{ color: 'var(--skill)' }}>
              {totalAddedTonnageKg.toLocaleString('fr-FR')} kg
            </p>
            <p className="mt-1.5 truncate text-[10px] font-semibold" style={{ color: 'var(--ink-secondary)' }}>
              Hors poids de corps
            </p>
          </div>

          <div
            id="kpi-isometric-time"
            className="min-w-0 rounded-2xl border p-3"
            style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
                Isométrie
              </span>
              <Timer size={14} className="shrink-0" style={{ color: 'var(--accent)' }} />
            </div>
            <p className="font-mono-num mt-1 text-xl font-extrabold leading-none" style={{ color: 'var(--ink)' }}>
              {formatIsoCompact(totalIsometricSeconds)}
            </p>
            <p className="font-mono-num mt-1.5 truncate text-[10px] font-semibold" style={{ color: 'var(--ink-secondary)' }}>
              {uniqueExercisesPracticed} exos pratiqués
            </p>
          </div>
        </div>

        {formChecksCount > 0 ? (
          <div
            className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-xs"
            style={{ backgroundColor: 'var(--skill-soft)', borderColor: 'transparent' }}
          >
            <span className="flex items-center gap-1.5 font-bold" style={{ color: 'var(--skill)' }}>
              <Video size={14} />
              {formChecksCount} check{formChecksCount > 1 ? 's' : ''} vidéo IA
            </span>
            <span className="font-mono-num font-extrabold" style={{ color: 'var(--ink)' }}>
              {cleanVerdictsCount} clean · moy. {avgFormScore}/100
            </span>
          </div>
        ) : null}
      </Card>

      <Card id="lifetime-fun-equivalents-card">
        <SectionHeader
          title="Équivalents fun"
          subtitle="Tes efforts traduits en repères concrets du quotidien."
          action={<Trophy size={18} style={{ color: 'var(--warn)' }} />}
        />

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {funEquivalents.map((item) => {
            const Icon = getFunIcon(item.id);
            const color = getFunColor(item.id);
            return (
              <div
                key={item.id}
                id={`fun-card-${item.id}`}
                className="flex items-start gap-3 rounded-2xl border p-3"
                style={{
                  backgroundColor: 'var(--surface-muted)',
                  borderColor: 'var(--border)',
                }}
              >
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: 'var(--surface-elevated)', color }}
                >
                  <Icon size={20} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
                    {item.label}
                  </p>
                  <p className="font-mono-num mt-0.5 text-base font-extrabold leading-tight" style={{ color }}>
                    {item.valueText}
                  </p>
                  <p className="mt-1 text-[11px] leading-snug" style={{ color: 'var(--ink-secondary)' }}>
                    {item.detail}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Card id="lifetime-distribution-card">
        <SectionHeader
          title="Répartition & Top exercices"
          subtitle={
            totalDistSessions > 0
              ? `Équilibre sur ${totalDistSessions} séance${totalDistSessions > 1 ? 's' : ''} enregistrée${totalDistSessions > 1 ? 's' : ''}.`
              : 'Visualise ton équilibre Push / Pull / Escalade.'
          }
        />

        <div
          className="flex h-3.5 w-full overflow-hidden rounded-full"
          style={{ backgroundColor: 'var(--surface-muted)' }}
          role="img"
          aria-label="Répartition des séances"
        >
          {totalDistSessions > 0 ? (
            distSegments.map((seg) => {
              if (seg.count === 0) return null;
              const pct = (seg.count / totalDistSessions) * 100;
              return (
                <div
                  key={seg.key}
                  style={{
                    width: `${pct}%`,
                    backgroundColor: seg.color,
                  }}
                  title={`${seg.label}: ${seg.count}`}
                />
              );
            })
          ) : (
            <div className="h-full w-full opacity-25" style={{ backgroundColor: 'var(--border-strong)' }} />
          )}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {distSegments.map((seg) => {
            const pct = totalDistSessions > 0 ? Math.round((seg.count / totalDistSessions) * 100) : 0;
            return (
              <div
                key={seg.key}
                className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2"
                style={{ backgroundColor: 'var(--surface-muted)' }}
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span className="truncate text-[11px] font-bold" style={{ color: 'var(--ink-secondary)' }}>
                    {seg.label}
                  </span>
                </div>
                <span className="font-mono-num shrink-0 text-[11px] font-extrabold" style={{ color: 'var(--ink)' }}>
                  {seg.count}
                  <span className="ml-0.5 font-semibold" style={{ color: 'var(--muted)' }}>
                    ({pct}%)
                  </span>
                </span>
              </div>
            );
          })}
        </div>

        <div className="mt-4 border-t pt-3.5" style={{ borderColor: 'var(--border)' }}>
          <h3 className="mb-2.5 text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
            Top exercices pratiqués
          </h3>
          {topExercises.length === 0 ? (
            <p className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
              Tes 5 exercices favoris apparaîtront ici dès tes premières séries validées.
            </p>
          ) : (
            <div className="space-y-2.5">
              {topExercises.map((ex, idx) => {
                const widthPct = Math.max(10, Math.round((ex.setsCount / maxTopSets) * 100));
                return (
                  <div key={ex.exerciseId} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="min-w-0 truncate font-bold" style={{ color: 'var(--ink)' }}>
                        <span className="font-mono-num mr-1.5" style={{ color: 'var(--accent)' }}>
                          #{idx + 1}
                        </span>
                        {ex.name}
                      </span>
                      <span className="font-mono-num shrink-0 text-[11px] font-bold" style={{ color: 'var(--ink-secondary)' }}>
                        {ex.setsCount} sér. · {ex.sessionsCount} séanc.
                      </span>
                    </div>
                    <div
                      className="h-2 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: 'var(--surface-muted)' }}
                    >
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: idx === 0 ? 'var(--accent)' : 'var(--skill)',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Card>

      <Card id="lifetime-milestones-card">
        <SectionHeader
          title="Jalons & Badges"
          subtitle="Objectifs de régularité et de maîtrise strictes."
          action={
            <Badge tone={unlockedCount > 0 ? 'accent' : 'neutral'}>
              <Award size={12} />
              {unlockedCount} / {milestones.length}
            </Badge>
          }
        />

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {milestones.map((badge) => (
            <div
              key={badge.id}
              id={`milestone-${badge.id}`}
              className="flex flex-col justify-between rounded-2xl border p-3"
              style={{
                backgroundColor: badge.unlocked ? 'var(--accent-soft)' : 'var(--surface-muted)',
                borderColor: badge.unlocked ? 'var(--accent)' : 'var(--border)',
              }}
            >
              <div className="flex items-start gap-2.5">
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: badge.unlocked ? 'var(--accent)' : 'var(--surface-elevated)',
                    color: badge.unlocked ? 'var(--accent-ink)' : 'var(--muted)',
                  }}
                >
                  {badge.unlocked ? <CheckCircle2 size={18} /> : <Lock size={16} />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <p className="truncate text-xs font-extrabold" style={{ color: 'var(--ink)' }}>
                      {badge.title}
                    </p>
                    <span
                      className="font-mono-num shrink-0 text-[10px] font-extrabold"
                      style={{ color: badge.unlocked ? 'var(--accent)' : 'var(--muted)' }}
                    >
                      {badge.progressPercent} %
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--ink-secondary)' }}>
                    {badge.description}
                  </p>
                </div>
              </div>

              <div className="mt-2.5 space-y-1">
                <div
                  className="h-1.5 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--surface)' }}
                >
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${badge.unlocked ? 100 : Math.max(3, badge.progressPercent)}%`,
                      backgroundColor: badge.unlocked ? 'var(--accent)' : 'var(--skill)',
                    }}
                  />
                </div>
                <p className="font-mono-num text-right text-[10px] font-bold" style={{ color: 'var(--muted)' }}>
                  {badge.currentLabel} / {badge.targetLabel}
                </p>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
