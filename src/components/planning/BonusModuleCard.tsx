import { Sparkles } from 'lucide-react';
import type { BonusModule } from '../../domain/schemas.js';
import { Badge, Card, SectionHeader } from '../ui/Primitives.tsx';
import { BONUS_MODULE_LABELS } from '../ui/domain-labels.ts';

interface BonusModuleCardProps {
  enabled: boolean;
  activeModule: BonusModule;
  onToggle: (enabled: boolean, module: BonusModule) => Promise<void> | void;
}

const MODULES: BonusModule[] = [
  'A_hs_mobility_compression',
  'B_dips_volume_clean',
  'C_mu_explosive_prehab',
];

export function BonusModuleCard({
  enabled,
  activeModule,
  onToggle,
}: BonusModuleCardProps) {
  return (
    <Card id="bonus-module-card">
      <SectionHeader
        title="Séance Bonus #6"
        subtitle="Optionnelle — Front Lever contrôlé toujours inclus."
        action={
          <button
            id="bonus-session-toggle"
            type="button"
            role="switch"
            aria-checked={enabled}
            onClick={() => void onToggle(!enabled, activeModule)}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-full border px-4 text-xs font-extrabold transition-colors"
            style={{
              backgroundColor: enabled ? 'var(--accent)' : 'var(--surface-muted)',
              borderColor: enabled ? 'var(--accent)' : 'var(--border)',
              color: enabled ? 'var(--accent-ink)' : 'var(--muted)',
            }}
          >
            <Sparkles size={14} />
            {enabled ? 'Active' : 'Inactive'}
          </button>
        }
      />

      <div className="space-y-2">
        {MODULES.map((mod) => {
          const info = BONUS_MODULE_LABELS[mod];
          const selected = activeModule === mod;
          return (
            <button
              key={mod}
              id={`bonus-module-btn-${info.code}`}
              type="button"
              aria-pressed={selected}
              onClick={() => void onToggle(true, mod)}
              className="flex min-h-[60px] w-full items-start gap-3 rounded-2xl border p-3 text-left transition-colors"
              style={{
                backgroundColor:
                  selected && enabled ? 'var(--ok-soft)' : 'var(--surface-muted)',
                borderColor:
                  selected && enabled ? 'var(--ok)' : selected ? 'var(--border-strong)' : 'var(--border)',
              }}
            >
              <span
                className="font-mono-num flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold"
                style={{
                  backgroundColor: selected && enabled ? 'var(--ok)' : 'var(--surface)',
                  color: selected && enabled ? '#ffffff' : 'var(--ink)',
                }}
              >
                {info.code}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-extrabold" style={{ color: 'var(--ink)' }}>
                    {info.title}
                  </span>
                  {selected && enabled ? <Badge tone="ok">Choisi</Badge> : null}
                </div>
                <p className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--muted)' }}>
                  {info.details}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
