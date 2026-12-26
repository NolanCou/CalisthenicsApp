import { useEffect, useMemo, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';
import type { ClimbingLog, TendonCheckin, TrafficLight } from '../../domain/schemas.js';
import { Badge, Button, Card, TrafficLightSelector } from '../ui/Primitives.tsx';
import {
  CLIMBING_STYLE_LABELS,
  READINESS_LABELS,
  formatShortDate,
} from '../ui/domain-labels.ts';

interface CheckInCardProps {
  activeCheckin: TendonCheckin | null;
  latestClimbingLog: ClimbingLog | null;
  isPullSession: boolean;
  onSubmit: (payload: {
    energyScore: number;
    anteriorShoulders: TrafficLight;
    elbowsBiceps: TrafficLight;
    wrists: TrafficLight;
    fingersForearms: TrafficLight;
  }) => Promise<void> | void;
}

function previewReadiness(
  energy: number,
  lights: TrafficLight[],
): { mode: 'full_send' | 'standard' | 'protection'; summary: string } {
  const redCount = lights.filter((l) => l === 'red').length;
  const yellowCount = lights.filter((l) => l === 'yellow').length;
  if (redCount >= 1 || energy <= 2 || yellowCount >= 3) {
    return {
      mode: 'protection',
      summary: 'Mode Protection conseillé : volume réduit (-25 à -40 %), zéro lesté lourd sur zone irritée.',
    };
  }
  if (yellowCount >= 1 || energy === 3) {
    return {
      mode: 'standard',
      summary: 'Mode Standard : séance calibrée avec échauffement articulaire prolongé et RPE ≤ 8.',
    };
  }
  return {
    mode: 'full_send',
    summary: 'Mode Full Send : feux au vert, tu peux charger et chercher la meilleure qualité technique.',
  };
}

export function CheckInCard({
  activeCheckin,
  latestClimbingLog,
  isPullSession,
  onSubmit,
}: CheckInCardProps) {
  const [expanded, setExpanded] = useState(!activeCheckin);
  const [energyScore, setEnergyScore] = useState(activeCheckin?.energyScore ?? 4);
  const [anteriorShoulders, setAnteriorShoulders] = useState<TrafficLight>(
    activeCheckin?.anteriorShoulders ?? 'green',
  );
  const [elbowsBiceps, setElbowsBiceps] = useState<TrafficLight>(
    activeCheckin?.elbowsBiceps ?? 'green',
  );
  const [wrists, setWrists] = useState<TrafficLight>(activeCheckin?.wrists ?? 'green');
  const [fingersForearms, setFingersForearms] = useState<TrafficLight>(
    activeCheckin?.fingersForearms ?? 'green',
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!activeCheckin) return;
    setEnergyScore(activeCheckin.energyScore);
    setAnteriorShoulders(activeCheckin.anteriorShoulders);
    setElbowsBiceps(activeCheckin.elbowsBiceps);
    setWrists(activeCheckin.wrists);
    setFingersForearms(activeCheckin.fingersForearms);
  }, [activeCheckin]);

  const preview = useMemo(
    () => previewReadiness(energyScore, [anteriorShoulders, elbowsBiceps, wrists, fingersForearms]),
    [energyScore, anteriorShoulders, elbowsBiceps, wrists, fingersForearms],
  );

  const climbingAlert = useMemo(() => {
    if (!latestClimbingLog) return null;
    const isOverhang = latestClimbingLog.dominantStyle === 'overhang_physical';
    const stressed =
      latestClimbingLog.fingersState !== 'green' || latestClimbingLog.elbowsState !== 'green';
    if (!isOverhang && !stressed) return null;
    if (!isPullSession && !stressed) return null;
    return latestClimbingLog;
  }, [latestClimbingLog, isPullSession]);

  const activeMeta = activeCheckin ? READINESS_LABELS[activeCheckin.computedMode] : null;
  const previewMeta = READINESS_LABELS[preview.mode];

  async function handleValidate() {
    setSubmitting(true);
    try {
      await onSubmit({
        energyScore,
        anteriorShoulders,
        elbowsBiceps,
        wrists,
        fingersForearms,
      });
      setExpanded(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card id="checkin-card">
      <button
        id="checkin-toggle-btn"
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex min-h-[48px] w-full items-center justify-between gap-3 text-left"
        aria-expanded={expanded}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: 'var(--surface-elevated)', color: 'var(--accent)' }}
          >
            <Activity size={19} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-extrabold" style={{ color: 'var(--ink)' }}>
                Check-in 10 s
              </span>
              {activeMeta ? (
                <Badge tone={activeMeta.tone}>{activeMeta.label}</Badge>
              ) : (
                <Badge tone="neutral">À compléter</Badge>
              )}
            </div>
            <p className="mt-0.5 truncate text-xs" style={{ color: 'var(--muted)' }}>
              {activeCheckin
                ? activeCheckin.adjustmentSummary
                : 'Énergie + 4 voyants tendineux pour calibrer la séance.'}
            </p>
          </div>
        </div>
        <span style={{ color: 'var(--muted)' }} className="shrink-0">
          {expanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
        </span>
      </button>

      {climbingAlert ? (
        <div
          id="climbing-impact-alert"
          className="mt-3 flex items-start gap-2.5 rounded-2xl border px-3 py-2.5 text-xs"
          style={{
            backgroundColor: 'var(--warn-soft)',
            borderColor: 'var(--warn)',
            color: 'var(--warn)',
          }}
        >
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <div className="min-w-0 leading-snug">
            <strong className="font-extrabold">
              Alerte bloc ({formatShortDate(climbingAlert.loggedAt)}) :
            </strong>{' '}
            {CLIMBING_STYLE_LABELS[climbingAlert.dominantStyle]}, intensité{' '}
            <span className="font-mono-num">{climbingAlert.intensityRpe}/10</span>.{' '}
            {isPullSession
              ? 'Évite le lesté max sur les doigts et surveille tes coudes sur le tirage.'
              : 'Garde les poignets et doigts bien échauffés avant de charger.'}
          </div>
        </div>
      ) : null}

      {expanded ? (
        <div className="mt-4 space-y-4 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
                Énergie du jour
              </span>
              <span className="font-mono-num text-xs font-extrabold" style={{ color: 'var(--accent)' }}>
                {energyScore} / 5
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((score) => {
                const active = energyScore === score;
                return (
                  <button
                    key={score}
                    id={`checkin-energy-${score}`}
                    type="button"
                    onClick={() => setEnergyScore(score)}
                    aria-pressed={active}
                    className="font-mono-num flex min-h-[48px] items-center justify-center rounded-xl border text-base font-extrabold transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent)' : 'var(--surface-muted)',
                      borderColor: active ? 'var(--accent)' : 'var(--border)',
                      color: active ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                    }}
                  >
                    {score}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <TrafficLightSelector
              idPrefix="checkin-shoulders"
              label="Épaules antérieures"
              value={anteriorShoulders}
              onChange={setAnteriorShoulders}
            />
            <TrafficLightSelector
              idPrefix="checkin-elbows"
              label="Coudes / biceps"
              value={elbowsBiceps}
              onChange={setElbowsBiceps}
            />
            <TrafficLightSelector
              idPrefix="checkin-wrists"
              label="Poignets"
              value={wrists}
              onChange={setWrists}
            />
            <TrafficLightSelector
              idPrefix="checkin-fingers"
              label="Doigts / avant-bras"
              value={fingersForearms}
              onChange={setFingersForearms}
            />
          </div>

          <div
            className="rounded-2xl border p-3"
            style={{
              backgroundColor: 'var(--surface-elevated)',
              borderColor: 'var(--border)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                Mode calculé
              </span>
              <Badge tone={previewMeta.tone}>{previewMeta.label}</Badge>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
              {preview.summary}
            </p>
          </div>

          <Button
            id="checkin-submit-btn"
            variant="primary"
            fullWidth
            size="lg"
            disabled={submitting}
            onClick={() => void handleValidate()}
          >
            <CheckCircle2 size={18} />
            {submitting
              ? 'Ajustement...'
              : activeCheckin
                ? 'Mettre à jour le check-in du jour'
                : 'Valider le check-in'}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}
