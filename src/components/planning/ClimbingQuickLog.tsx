import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Minus, Mountain, Plus } from 'lucide-react';
import type {
  ClimbingDominantStyle,
  ClimbingLog,
  TrafficLight,
} from '../../domain/schemas.js';
import { Badge, Button, Card, SectionHeader, TrafficLightSelector } from '../ui/Primitives.tsx';
import { CLIMBING_STYLE_LABELS, formatShortDate } from '../ui/domain-labels.ts';

interface ClimbingQuickLogProps {
  logs: ClimbingLog[];
  onLogClimbing: (entry: {
    durationMin: number;
    intensityRpe: number;
    dominantStyle: ClimbingDominantStyle;
    fingersState: TrafficLight;
    elbowsState: TrafficLight;
    notes?: string;
  }) => Promise<void> | void;
}

const STYLE_OPTIONS: ClimbingDominantStyle[] = [
  'overhang_physical',
  'mixed',
  'slab_technical',
];

function getLocalTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function ClimbingQuickLog({ logs, onLogClimbing }: ClimbingQuickLogProps) {
  const todayKey = getLocalTodayKey();
  const todayLog = useMemo(
    () =>
      logs.find((log) => {
        const dt = new Date(log.loggedAt);
        if (Number.isNaN(dt.getTime())) return log.loggedAt.slice(0, 10) === todayKey;
        const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
        return key === todayKey;
      }) ?? null,
    [logs, todayKey],
  );

  const [durationMin, setDurationMin] = useState(todayLog?.durationMin ?? 120);
  const [intensityRpe, setIntensityRpe] = useState(todayLog?.intensityRpe ?? 7);
  const [dominantStyle, setDominantStyle] = useState<ClimbingDominantStyle>(
    todayLog?.dominantStyle ?? 'overhang_physical',
  );
  const [fingersState, setFingersState] = useState<TrafficLight>(todayLog?.fingersState ?? 'green');
  const [elbowsState, setElbowsState] = useState<TrafficLight>(todayLog?.elbowsState ?? 'green');
  const [notes, setNotes] = useState(todayLog?.notes ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!todayLog) return;
    setDurationMin(todayLog.durationMin);
    setIntensityRpe(todayLog.intensityRpe);
    setDominantStyle(todayLog.dominantStyle);
    setFingersState(todayLog.fingersState);
    setElbowsState(todayLog.elbowsState);
    setNotes(todayLog.notes ?? '');
  }, [todayLog]);

  const impactPreview = useMemo(() => {
    if (fingersState === 'red' || elbowsState === 'red') {
      return {
        tone: 'danger' as const,
        label: 'Protection forte',
        text: 'Prochain Pull basculé en Protection : zéro lesté lourd, priorité mobilité & préhab coudes/doigts.',
      };
    }
    if (
      dominantStyle === 'overhang_physical' &&
      (intensityRpe >= 7 || fingersState === 'yellow' || elbowsState === 'yellow')
    ) {
      return {
        tone: 'warn' as const,
        label: 'Pull ajusté',
        text: 'Le dévers sollicite fort poulies et biceps : laisse 24–48 h avant le lesté, volume Pull -15 %.',
      };
    }
    return {
      tone: 'ok' as const,
      label: 'Impact modéré',
      text: 'Faible stress tendineux : planning Pull maintenu normalement.',
    };
  }, [dominantStyle, intensityRpe, fingersState, elbowsState]);

  async function handleSubmit() {
    setSaving(true);
    try {
      await onLogClimbing({
        durationMin,
        intensityRpe,
        dominantStyle,
        fingersState,
        elbowsState,
        notes: notes.trim() || undefined,
      });
      setNotes('');
    } finally {
      setSaving(false);
    }
  }

  const latest = logs.slice().sort((a, b) => b.loggedAt.localeCompare(a.loggedAt)).slice(0, 2);

  return (
    <Card id="climbing-quick-log-card">
      <SectionHeader
        title="Mini-log Escalade (15 s)"
        subtitle="Renseigne ta séance de bloc pour adapter le prochain Pull."
        action={<Mountain size={20} style={{ color: 'var(--warn)' }} />}
      />

      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div
            className="rounded-2xl border p-2.5"
            style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}
          >
            <span className="mb-1.5 block text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
              Durée (min)
            </span>
            <div className="flex items-center justify-between gap-1">
              <button
                id="climb-duration-minus"
                type="button"
                aria-label="Retirer 15 minutes"
                onClick={() => setDurationMin((d) => Math.max(30, d - 15))}
                className="flex h-12 w-12 items-center justify-center rounded-xl border"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              >
                <Minus size={16} />
              </button>
              <span className="font-mono-num text-base font-extrabold" style={{ color: 'var(--ink)' }}>
                {durationMin}
              </span>
              <button
                id="climb-duration-plus"
                type="button"
                aria-label="Ajouter 15 minutes"
                onClick={() => setDurationMin((d) => Math.min(300, d + 15))}
                className="flex h-12 w-12 items-center justify-center rounded-xl border"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              >
                <Plus size={16} />
              </button>
            </div>
          </div>

          <div
            className="rounded-2xl border p-2.5"
            style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}
          >
            <span className="mb-1.5 block text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
              Intensité /10
            </span>
            <div className="flex items-center justify-between gap-1">
              <button
                id="climb-rpe-minus"
                type="button"
                aria-label="Baisser l'intensité"
                onClick={() => setIntensityRpe((r) => Math.max(1, r - 1))}
                className="flex h-12 w-12 items-center justify-center rounded-xl border"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              >
                <Minus size={16} />
              </button>
              <span className="font-mono-num text-base font-extrabold" style={{ color: 'var(--ink)' }}>
                {intensityRpe}
              </span>
              <button
                id="climb-rpe-plus"
                type="button"
                aria-label="Augmenter l'intensité"
                onClick={() => setIntensityRpe((r) => Math.min(10, r + 1))}
                className="flex h-12 w-12 items-center justify-center rounded-xl border"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              >
                <Plus size={16} />
              </button>
            </div>
          </div>
        </div>

        <div>
          <span className="mb-2 block text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
            Style dominant
          </span>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {STYLE_OPTIONS.map((style) => {
              const active = dominantStyle === style;
              return (
                <button
                  key={style}
                  id={`climb-style-${style}`}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDominantStyle(style)}
                  className="min-h-[48px] rounded-xl border px-3 text-xs font-bold transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--warn-soft)' : 'var(--surface-muted)',
                    borderColor: active ? 'var(--warn)' : 'var(--border)',
                    color: active ? 'var(--warn)' : 'var(--muted)',
                  }}
                >
                  {CLIMBING_STYLE_LABELS[style]}
                </button>
              );
            })}
          </div>
        </div>

        <TrafficLightSelector
          idPrefix="climb-fingers"
          label="État des doigts / poulies"
          value={fingersState}
          onChange={setFingersState}
        />

        <TrafficLightSelector
          idPrefix="climb-elbows"
          label="État des coudes"
          value={elbowsState}
          onChange={setElbowsState}
        />

        <input
          id="climb-notes-input"
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Note rapide (ex : dévers arquées, chauffe légère)..."
          className="min-h-[48px] w-full rounded-xl border px-3.5 text-sm"
          style={{
            backgroundColor: 'var(--surface-muted)',
            borderColor: 'var(--border)',
            color: 'var(--ink)',
          }}
        />

        <div
          id="climb-impact-preview"
          className="rounded-2xl border p-3"
          style={{
            backgroundColor: 'var(--surface-elevated)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
              Impact prochain Pull
            </span>
            <Badge tone={impactPreview.tone}>{impactPreview.label}</Badge>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
            {impactPreview.text}
          </p>
        </div>

        <Button
          id="climb-submit-btn"
          variant="primary"
          fullWidth
          size="lg"
          disabled={saving}
          onClick={() => void handleSubmit()}
        >
          <CheckCircle2 size={18} />
          {saving
            ? 'Enregistrement...'
            : todayLog
              ? 'Mettre à jour la séance bloc du jour'
              : 'Enregistrer la séance de bloc'}
        </Button>

        <div
          className="rounded-2xl border p-3"
          style={{
            backgroundColor: 'var(--surface-muted)',
            borderColor: 'var(--border)',
          }}
        >
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--ok)' }}>
            Enchaîner un complément abdos
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button
              id="climb-launch-abs-circuit-btn"
              variant="secondary"
              className="px-2 text-xs"
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent('apex:launch-template', {
                    detail: { templateId: 'tpl-abs-circuit' },
                  }),
                )
              }
            >
              Circuit 30s / 10s
            </Button>
            <Button
              id="climb-launch-abs-feeling-btn"
              variant="secondary"
              className="px-2 text-xs"
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent('apex:launch-template', {
                    detail: { templateId: 'tpl-abs-feeling' },
                  }),
                )
              }
            >
              Abdos au feeling
            </Button>
          </div>
        </div>

        {latest.length > 0 ? (
          <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
            <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
              Dernières séances
            </span>
            {latest.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 text-xs"
                style={{ color: 'var(--ink-secondary)' }}
              >
                <span className="truncate font-semibold">
                  {formatShortDate(item.loggedAt)} • {CLIMBING_STYLE_LABELS[item.dominantStyle]}
                </span>
                <span className="font-mono-num shrink-0 font-bold" style={{ color: 'var(--muted)' }}>
                  {item.durationMin}m • {item.intensityRpe}/10
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </Card>
  );
}
