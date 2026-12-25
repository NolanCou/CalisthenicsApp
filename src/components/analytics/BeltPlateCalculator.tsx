import { useMemo, useState } from 'react';
import { Disc, Minus, Plus } from 'lucide-react';
import {
  calculatePlateLoadout,
  calculateRelativeStrengthPercent,
} from '../../domain/index.js';
import { Card, SectionHeader } from '../ui/Primitives.tsx';
import { formatWeightKg } from '../ui/domain-labels.ts';

interface BeltPlateCalculatorProps {
  bodyweightKg: number;
}

const PLATE_STYLE: Record<number, { height: number; width: number; bg: string; fg: string }> = {
  20: { height: 74, width: 22, bg: '#2563EB', fg: '#FFFFFF' },
  15: { height: 66, width: 19, bg: '#D97706', fg: '#FFFFFF' },
  10: { height: 56, width: 16, bg: '#16A34A', fg: '#FFFFFF' },
  5: { height: 46, width: 14, bg: '#E2E8F0', fg: '#0F172A' },
  2.5: { height: 38, width: 12, bg: '#DC2626', fg: '#FFFFFF' },
};

export function BeltPlateCalculator({ bodyweightKg }: BeltPlateCalculatorProps) {
  const [targetAddedKg, setTargetAddedKg] = useState(37.5);

  const loadout = useMemo(
    () => calculatePlateLoadout(targetAddedKg, 2.5),
    [targetAddedKg],
  );

  const platesFlat = useMemo(() => {
    const arr: number[] = [];
    for (const item of loadout.plates) {
      for (let i = 0; i < item.count; i += 1) {
        arr.push(item.weightKg);
      }
    }
    return arr;
  }, [loadout.plates]);

  const totalLoad = bodyweightKg + loadout.achievedKg;
  const relPct = calculateRelativeStrengthPercent(bodyweightKg, loadout.achievedKg);

  return (
    <Card id="belt-plate-calculator-card">
      <SectionHeader
        title="Calculateur de ceinture & disques"
        subtitle="Disques standard 20 / 15 / 10 / 5 / 2,5 kg."
        action={<Disc size={20} style={{ color: 'var(--accent)' }} />}
      />

      <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl border p-2.5"
        style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}
      >
        <button
          id="plate-calc-minus-btn"
          type="button"
          aria-label="Retirer 2,5 kg"
          onClick={() => setTargetAddedKg((v) => Math.max(0, Number((v - 2.5).toFixed(1))))}
          className="flex h-12 w-12 items-center justify-center rounded-xl border"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--ink)',
          }}
        >
          <Minus size={18} />
        </button>

        <div className="text-center">
          <p className="font-mono-num text-2xl font-extrabold" style={{ color: 'var(--ink)' }}>
            +{formatWeightKg(targetAddedKg)}
          </p>
          <p className="font-mono-num text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
            Total : {formatWeightKg(totalLoad)} • {relPct.toFixed(0)} % PDC
          </p>
        </div>

        <button
          id="plate-calc-plus-btn"
          type="button"
          aria-label="Ajouter 2,5 kg"
          onClick={() => setTargetAddedKg((v) => Math.min(150, Number((v + 2.5).toFixed(1))))}
          className="flex h-12 w-12 items-center justify-center rounded-xl border"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--ink)',
          }}
        >
          <Plus size={18} />
        </button>
      </div>

      <div className="mb-3 flex flex-wrap gap-1.5">
        {[15, 25, 32.5, 37.5, 47.5, 55, 62.5].map((preset) => {
          const active = targetAddedKg === preset;
          return (
            <button
              key={preset}
              id={`plate-preset-${String(preset).replace('.', '_')}`}
              type="button"
              onClick={() => setTargetAddedKg(preset)}
              className="font-mono-num min-h-[48px] flex-1 basis-[64px] rounded-xl border px-2 text-xs font-bold"
              style={{
                backgroundColor: active ? 'var(--accent)' : 'var(--surface-muted)',
                borderColor: active ? 'var(--accent)' : 'var(--border)',
                color: active ? 'var(--accent-ink)' : 'var(--ink-secondary)',
              }}
            >
              +{String(preset).replace('.', ',')}
            </button>
          );
        })}
      </div>

      <div
        className="flex min-h-[104px] items-center justify-center gap-1.5 overflow-x-auto rounded-2xl border px-4 py-4 no-scrollbar"
        style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border)' }}
        aria-label="Empilement visuel des disques"
      >
        {platesFlat.length === 0 ? (
          <p className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
            Poids du corps seul (aucun disque à charger)
          </p>
        ) : (
          <>
            <div
              className="h-2.5 w-5 rounded-l-full"
              style={{ backgroundColor: 'var(--border-strong)' }}
            />
            {platesFlat.map((plate, idx) => {
              const st = PLATE_STYLE[plate] ?? {
                height: 44,
                width: 14,
                bg: '#64748B',
                fg: '#FFFFFF',
              };
              return (
                <div
                  key={`${plate}-${idx}`}
                  title={`Disque ${formatWeightKg(plate)}`}
                  className="font-mono-num flex shrink-0 items-center justify-center rounded-md border border-black/20 text-[9px] font-extrabold shadow-sm"
                  style={{
                    height: `${st.height}px`,
                    width: `${Math.max(24, st.width + 10)}px`,
                    backgroundColor: st.bg,
                    color: st.fg,
                  }}
                >
                  {String(plate).replace('.', ',')}
                </div>
              );
            })}
            <div
              className="h-2.5 w-5 rounded-r-full"
              style={{ backgroundColor: 'var(--border-strong)' }}
            />
          </>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold" style={{ color: 'var(--ink-secondary)' }}>
          {loadout.plates.length === 0
            ? 'Aucun disque nécessaire'
            : loadout.plates
                .map((p) => `${p.count} × ${formatWeightKg(p.weightKg)}`)
                .join(' + ')}
        </span>
        {loadout.remainderKg > 0 ? (
          <span className="font-mono-num font-bold" style={{ color: 'var(--warn)' }}>
            Reste non couvert : {formatWeightKg(loadout.remainderKg)}
          </span>
        ) : null}
      </div>
    </Card>
  );
}
