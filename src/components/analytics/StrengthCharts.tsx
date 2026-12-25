import { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TrendingUp } from 'lucide-react';
import { calculateRelativeStrengthPercent, estimateStrict1RM } from '../../domain/index.js';
import type { PersonalRecord, WorkoutSession } from '../../domain/schemas.js';
import { Badge, Card, SectionHeader } from '../ui/Primitives.tsx';
import { formatShortDate, formatWeightKg } from '../ui/domain-labels.ts';

interface StrengthChartsProps {
  sessions: WorkoutSession[];
  personalRecords: PersonalRecord[];
  bodyweightKg: number;
}

interface StrengthPoint {
  date: string;
  pullup: number;
  dip: number;
}

interface HoldPoint {
  date: string;
  planche: number;
  handstand: number;
}

export function StrengthCharts({
  sessions,
  personalRecords,
  bodyweightKg,
}: StrengthChartsProps) {
  const { strengthData, holdData, latestPull, latestDip } = useMemo(() => {
    const basePullPr =
      personalRecords.find((p) => p.exerciseId === 'weighted-pullup' && p.isStrict)?.value ?? 37.5;
    const baseDipPr =
      personalRecords.find((p) => p.exerciseId === 'weighted-dip' && p.isStrict)?.value ?? 47.5;
    const basePlanchePr =
      personalRecords.find((p) => p.exerciseId.includes('planche') && p.metricType === 'hold_sec')
        ?.value ?? 3.5;
    const baseHsPr =
      personalRecords.find((p) => p.exerciseId === 'freestanding-handstand')?.value ?? 2;

    const strengthByDate = new Map<string, { pullup?: number; dip?: number }>();
    const holdByDate = new Map<string, { planche?: number; handstand?: number }>();

    const completed = sessions
      .filter((s) => Boolean(s.completedAt))
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));

    for (const session of completed) {
      const label = formatShortDate(session.completedAt ?? session.scheduledDate);
      for (const block of session.exercises) {
        for (const set of block.sets) {
          if (set.isWarmup || !set.completedAt || !set.isClean) continue;
          const load = set.actualLoadKg ?? set.targetLoadKg;
          const reps = set.actualRepsOrSec ?? set.targetRepsOrSec;
          if (reps <= 0) continue;

          if (block.exerciseId === 'weighted-pullup' && load > 0) {
            const e1rm = estimateStrict1RM(bodyweightKg, load, reps).added1RmKg;
            const cur = strengthByDate.get(label) ?? {};
            cur.pullup = Math.max(cur.pullup ?? 0, Number(e1rm.toFixed(1)));
            strengthByDate.set(label, cur);
          }
          if (block.exerciseId === 'weighted-dip' && load > 0) {
            const e1rm = estimateStrict1RM(bodyweightKg, load, reps).added1RmKg;
            const cur = strengthByDate.get(label) ?? {};
            cur.dip = Math.max(cur.dip ?? 0, Number(e1rm.toFixed(1)));
            strengthByDate.set(label, cur);
          }
          if (
            (block.exerciseId === 'adv-tuck-planche' || block.exerciseId === 'tuck-planche-hold') &&
            reps > 0
          ) {
            const cur = holdByDate.get(label) ?? {};
            cur.planche = Math.max(cur.planche ?? 0, reps);
            holdByDate.set(label, cur);
          }
          if (block.exerciseId === 'freestanding-handstand' && reps > 0) {
            const cur = holdByDate.get(label) ?? {};
            cur.handstand = Math.max(cur.handstand ?? 0, reps);
            holdByDate.set(label, cur);
          }
        }
      }
    }

    const sData: StrengthPoint[] = [];
    const hData: HoldPoint[] = [];

    if (strengthByDate.size === 0) {
      sData.push(
        { date: 'Départ', pullup: basePullPr, dip: baseDipPr },
        { date: 'Actuel', pullup: basePullPr, dip: baseDipPr },
      );
    } else {
      let lastP = basePullPr;
      let lastD = baseDipPr;
      for (const [date, vals] of strengthByDate.entries()) {
        if (vals.pullup) lastP = vals.pullup;
        if (vals.dip) lastD = vals.dip;
        sData.push({ date, pullup: lastP, dip: lastD });
      }
      if (sData.length === 1) {
        sData.unshift({ date: 'Base', pullup: basePullPr, dip: baseDipPr });
      }
    }

    if (holdByDate.size === 0) {
      hData.push(
        { date: 'Départ', planche: basePlanchePr, handstand: baseHsPr },
        { date: 'Actuel', planche: basePlanchePr, handstand: baseHsPr },
      );
    } else {
      let lastPl = basePlanchePr;
      let lastHs = baseHsPr;
      for (const [date, vals] of holdByDate.entries()) {
        if (vals.planche) lastPl = vals.planche;
        if (vals.handstand) lastHs = vals.handstand;
        hData.push({ date, planche: lastPl, handstand: lastHs });
      }
      if (hData.length === 1) {
        hData.unshift({ date: 'Base', planche: basePlanchePr, handstand: baseHsPr });
      }
    }

    return {
      strengthData: sData,
      holdData: hData,
      latestPull: sData[sData.length - 1]?.pullup ?? basePullPr,
      latestDip: sData[sData.length - 1]?.dip ?? baseDipPr,
    };
  }, [sessions, personalRecords, bodyweightKg]);

  const pullPct = calculateRelativeStrengthPercent(bodyweightKg, latestPull);
  const dipPct = calculateRelativeStrengthPercent(bodyweightKg, latestDip);

  return (
    <div className="space-y-4">
      <Card id="strength-chart-card">
        <SectionHeader
          title="Force lestée (e1RM strict)"
          subtitle={`Charge additionnelle estimée à ${formatWeightKg(bodyweightKg)} de PDC.`}
          action={<TrendingUp size={20} style={{ color: 'var(--accent)' }} />}
        />

        <div className="mb-3 grid grid-cols-2 gap-2">
          <div
            className="rounded-2xl border px-3 py-2.5"
            style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}
          >
            <p className="text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
              Traction lestée
            </p>
            <p className="font-mono-num mt-0.5 text-lg font-extrabold" style={{ color: 'var(--accent)' }}>
              +{formatWeightKg(latestPull)}
            </p>
            <p className="font-mono-num text-[11px] font-semibold" style={{ color: 'var(--ink-secondary)' }}>
              {pullPct.toFixed(0)} % PDC
            </p>
          </div>
          <div
            className="rounded-2xl border px-3 py-2.5"
            style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}
          >
            <p className="text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
              Dip lesté
            </p>
            <p className="font-mono-num mt-0.5 text-lg font-extrabold" style={{ color: 'var(--skill)' }}>
              +{formatWeightKg(latestDip)}
            </p>
            <p className="font-mono-num text-[11px] font-semibold" style={{ color: 'var(--ink-secondary)' }}>
              {dipPct.toFixed(0)} % PDC
            </p>
          </div>
        </div>

        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={strengthData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
              <XAxis
                dataKey="date"
                tick={{ fill: 'var(--muted)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: 'var(--muted)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                domain={['auto', 'auto']}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--surface-elevated)',
                  border: '1px solid var(--border)',
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: 'var(--ink)',
                }}
              />
              <Line
                type="monotone"
                dataKey="pullup"
                name="Traction e1RM (kg)"
                stroke="var(--accent)"
                strokeWidth={2.5}
                dot={{ r: 4, fill: 'var(--accent)' }}
                activeDot={{ r: 6 }}
              />
              <Line
                type="monotone"
                dataKey="dip"
                name="Dip e1RM (kg)"
                stroke="var(--skill)"
                strokeWidth={2.5}
                dot={{ r: 4, fill: 'var(--skill)' }}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card id="holds-chart-card">
        <SectionHeader
          title="Tenues propres (Planche & HS)"
          subtitle="Meilleure isométrie validée en secondes."
          action={<Badge tone="skill">Skill</Badge>}
        />
        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={holdData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
              <XAxis
                dataKey="date"
                tick={{ fill: 'var(--muted)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: 'var(--muted)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                unit="s"
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--surface-elevated)',
                  border: '1px solid var(--border)',
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: 'var(--ink)',
                }}
              />
              <Line
                type="monotone"
                dataKey="planche"
                name="Planche (s)"
                stroke="var(--warn)"
                strokeWidth={2.5}
                dot={{ r: 4, fill: 'var(--warn)' }}
              />
              <Line
                type="monotone"
                dataKey="handstand"
                name="Handstand libre (s)"
                stroke="var(--skill)"
                strokeWidth={2.5}
                dot={{ r: 4, fill: 'var(--skill)' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
