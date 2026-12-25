import { BatteryCharging, Clock, RotateCcw, ShieldCheck } from 'lucide-react';
import { Badge, Button, Card, SectionHeader } from '../ui/Primitives.tsx';

interface DeloadControlCardProps {
  weeksSinceDeload: number;
  deloadIntervalWeeks: number;
  deloadActive: boolean;
  shouldRecommend: boolean;
  reason?: string;
  onTrigger: () => Promise<void> | void;
  onSnooze: () => Promise<void> | void;
  onSkipReset: () => Promise<void> | void;
}

export function DeloadControlCard({
  weeksSinceDeload,
  deloadIntervalWeeks,
  deloadActive,
  shouldRecommend,
  reason,
  onTrigger,
  onSnooze,
  onSkipReset,
}: DeloadControlCardProps) {
  const pct = Math.min(100, Math.round((weeksSinceDeload / Math.max(1, deloadIntervalWeeks)) * 100));

  return (
    <Card id="deload-control-card">
      <SectionHeader
        title="Cycle de décharge (Deload)"
        subtitle={
          deloadActive
            ? 'Semaine allégée active : -40 % de volume, technique propre.'
            : reason || 'Prévu toutes les 5 à 6 semaines pour consolider les tendons.'
        }
        action={
          deloadActive ? (
            <Badge tone="skill">Deload actif</Badge>
          ) : shouldRecommend ? (
            <Badge tone="warn">Recommandé</Badge>
          ) : (
            <Badge tone="neutral">
              <span className="font-mono-num">
                {weeksSinceDeload} / {deloadIntervalWeeks} sem.
              </span>
            </Badge>
          )
        }
      />

      <div className="mb-4 space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold">
          <span style={{ color: 'var(--muted)' }}>Charge cumulée du cycle</span>
          <span className="font-mono-num" style={{ color: 'var(--ink)' }}>
            {weeksSinceDeload} / {deloadIntervalWeeks} semaines
          </span>
        </div>
        <div
          className="h-2.5 w-full overflow-hidden rounded-full"
          style={{ backgroundColor: 'var(--surface-muted)' }}
        >
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${deloadActive ? 100 : pct}%`,
              backgroundColor: deloadActive
                ? 'var(--skill)'
                : shouldRecommend
                  ? 'var(--warn)'
                  : 'var(--accent)',
            }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Button
          id="deload-trigger-btn"
          variant={deloadActive ? 'skill' : shouldRecommend ? 'primary' : 'secondary'}
          onClick={() => void onTrigger()}
        >
          {deloadActive ? <ShieldCheck size={16} /> : <BatteryCharging size={16} />}
          {deloadActive ? 'Maintenir deload' : 'Activer deload'}
        </Button>
        <Button id="deload-snooze-btn" variant="secondary" onClick={() => void onSnooze()}>
          <Clock size={16} />
          Reporter +1 sem.
        </Button>
        <Button id="deload-skip-btn" variant="ghost" onClick={() => void onSkipReset()}>
          <RotateCcw size={16} />
          Pause déjà faite
        </Button>
      </div>
    </Card>
  );
}
