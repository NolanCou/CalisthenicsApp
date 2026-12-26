import { useEffect, useRef, useState } from 'react';
import { Check, Pause, Play, SkipForward, X } from 'lucide-react';
import type { Exercise } from '../../domain/schemas.js';
import {
  playFinishChime,
  playTickBeep,
  releaseWakeLock,
  requestWakeLock,
  unlockAudio,
} from '../../lib/audio-wakelock.ts';
import { Badge, Button } from '../ui/Primitives.tsx';

export interface CircuitStationItem {
  blockIndex: number;
  exercise: Exercise;
  targetRepsOrSec: number;
  cue: string;
}

interface CircuitIntervalModalProps {
  open: boolean;
  circuitLabel: string;
  stations: CircuitStationItem[];
  rounds: number;
  workSec: number;
  restSec: number;
  onClose: () => void;
  onCompleteCircuit: (completedBlockIndices: number[]) => void;
}

type TimerPhase = 'prep' | 'work' | 'rest' | 'done';

export function CircuitIntervalModal({
  open,
  circuitLabel,
  stations,
  rounds,
  workSec,
  restSec,
  onClose,
  onCompleteCircuit,
}: CircuitIntervalModalProps) {
  const [phase, setPhase] = useState<TimerPhase>('prep');
  const [roundIdx, setRoundIdx] = useState(0);
  const [stationIdx, setStationIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(5);
  const [paused, setPaused] = useState(false);
  const phaseRef = useRef<TimerPhase>('prep');
  phaseRef.current = phase;
  const roundRef = useRef(0);
  roundRef.current = roundIdx;
  const stationRef = useRef(0);
  stationRef.current = stationIdx;

  useEffect(() => {
    if (!open) return;
    unlockAudio();
    void requestWakeLock();
    setPhase('prep');
    setRoundIdx(0);
    setStationIdx(0);
    setSecondsLeft(5);
    setPaused(false);
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
      void releaseWakeLock();
    };
  }, [open]);

  function advanceFromPhase(currentPhase: TimerPhase, curRound: number, curStation: number) {
    if (currentPhase === 'prep') {
      playTickBeep(true);
      setPhase('work');
      setSecondsLeft(workSec);
      return;
    }

    if (currentPhase === 'work') {
      const isVeryLast = curRound >= rounds - 1 && curStation >= stations.length - 1;
      if (isVeryLast) {
        playFinishChime();
        setPhase('done');
        setSecondsLeft(0);
        return;
      }
      playTickBeep(false);
      setPhase('rest');
      setSecondsLeft(restSec);
      return;
    }

    if (currentPhase === 'rest') {
      const nextStation = curStation + 1;
      if (nextStation < stations.length) {
        setStationIdx(nextStation);
      } else {
        setRoundIdx(curRound + 1);
        setStationIdx(0);
      }
      playTickBeep(true);
      setPhase('work');
      setSecondsLeft(workSec);
    }
  }

  useEffect(() => {
    if (!open || paused || phase === 'done' || stations.length === 0) return;

    const intervalId = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          return 0;
        }
        if (prev <= 4) {
          playTickBeep(false);
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [open, paused, phase, stations.length]);

  useEffect(() => {
    if (!open || paused || phase === 'done' || stations.length === 0) return;
    if (secondsLeft === 0) {
      advanceFromPhase(phaseRef.current, roundRef.current, stationRef.current);
    }
  }, [secondsLeft, open, paused, phase, stations.length]);

  if (!open || stations.length === 0) return null;

  const currentStation = stations[stationIdx] ?? stations[0];
  const nextIsSameRound = stationIdx + 1 < stations.length;
  const nextStation = nextIsSameRound
    ? stations[stationIdx + 1]
    : roundIdx + 1 < rounds
      ? stations[0]
      : null;

  const totalSteps = stations.length * rounds;
  const currentStepNumber = roundIdx * stations.length + stationIdx + 1;
  const progressPct = phase === 'done' ? 100 : Math.round(((currentStepNumber - 1) / totalSteps) * 100);

  const phaseColor =
    phase === 'work'
      ? 'var(--accent)'
      : phase === 'rest'
        ? 'var(--skill)'
        : phase === 'done'
          ? 'var(--ok)'
          : 'var(--warn)';

  const phaseLabel =
    phase === 'prep'
      ? 'PRÉPARE-TOI'
      : phase === 'work'
        ? 'EFFORT'
        : phase === 'rest'
          ? 'RÉCUP'
          : 'CIRCUIT TERMINÉ';

  return (
    <div
      id="circuit-interval-modal"
      role="dialog"
      aria-modal="true"
      aria-label={circuitLabel}
      className="fixed inset-0 z-50 flex flex-col justify-between p-5"
      style={{
        backgroundColor: 'var(--bg)',
        paddingTop: 'max(20px, env(safe-area-inset-top))',
        paddingBottom: 'max(24px, env(safe-area-inset-bottom))',
      }}
    >
      {/* Top header */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <Badge tone={phase === 'work' ? 'accent' : phase === 'rest' ? 'skill' : phase === 'done' ? 'ok' : 'warn'}>
              {circuitLabel}
            </Badge>
            <p className="font-mono-num mt-1 text-xs font-bold" style={{ color: 'var(--muted)' }}>
              Station {stationIdx + 1}/{stations.length} · Tour {roundIdx + 1}/{rounds}
            </p>
          </div>
          <button
            id="circuit-modal-close-btn"
            type="button"
            onClick={onClose}
            aria-label="Fermer le chrono circuit"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--ink)',
            }}
          >
            <X size={20} />
          </button>
        </div>

        <div
          className="h-2 w-full overflow-hidden rounded-full"
          style={{ backgroundColor: 'var(--surface-muted)' }}
        >
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${progressPct}%`, backgroundColor: phaseColor }}
          />
        </div>
      </div>

      {/* Center countdown display */}
      <div className="flex flex-col items-center text-center">
        <p className="text-xs font-extrabold uppercase tracking-[0.18em]" style={{ color: phaseColor }}>
          {phaseLabel}
        </p>

        <div
          className="font-mono-num my-4 flex h-44 w-44 items-center justify-center rounded-full border-[6px] text-6xl font-extrabold"
          style={{
            borderColor: phaseColor,
            backgroundColor: 'var(--surface)',
            color: 'var(--ink)',
          }}
        >
          {phase === 'done' ? <Check size={64} style={{ color: 'var(--ok)' }} /> : `${secondsLeft}`}
        </div>

        {phase === 'done' ? (
          <div className="space-y-1">
            <h2 className="text-2xl font-extrabold" style={{ color: 'var(--ink)' }}>
              Bravo, circuit validé !
            </h2>
            <p className="text-sm" style={{ color: 'var(--muted)' }}>
              {rounds} tours × {stations.length} stations ({workSec}s / {restSec}s) terminés.
            </p>
          </div>
        ) : (
          <div className="max-w-sm space-y-1.5">
            <h2 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--ink)' }}>
              {currentStation.exercise.name}
            </h2>
            <p className="text-xs font-medium leading-snug" style={{ color: 'var(--muted)' }}>
              {currentStation.exercise.coachingTips[0] ?? currentStation.cue}
            </p>
          </div>
        )}

        {nextStation && phase !== 'done' ? (
          <div
            className="mt-5 rounded-2xl border px-4 py-2 text-xs font-bold"
            style={{
              backgroundColor: 'var(--surface-elevated)',
              borderColor: 'var(--border)',
              color: 'var(--ink-secondary)',
            }}
          >
            Ensuite : <span style={{ color: 'var(--skill)' }}>{nextStation.exercise.shortName}</span>
            {!nextIsSameRound ? ` (Tour ${roundIdx + 2})` : ''}
          </div>
        ) : null}
      </div>

      {/* Bottom controls */}
      <div className="space-y-2.5">
        {phase === 'done' ? (
          <Button
            id="circuit-modal-validate-btn"
            variant="primary"
            size="lg"
            fullWidth
            onClick={() => {
              onCompleteCircuit(stations.map((s) => s.blockIndex));
              onClose();
            }}
          >
            <Check size={18} />
            Valider les séries du circuit
          </Button>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            <Button
              id="circuit-modal-pause-btn"
              variant="secondary"
              size="lg"
              onClick={() => {
                unlockAudio();
                setPaused((p) => !p);
              }}
            >
              {paused ? <Play size={18} /> : <Pause size={18} />}
              {paused ? 'Reprendre' : 'Pause'}
            </Button>
            <Button
              id="circuit-modal-skip-btn"
              variant="skill"
              size="lg"
              onClick={() => {
                unlockAudio();
                advanceFromPhase(phase, roundIdx, stationIdx);
              }}
            >
              <SkipForward size={18} />
              Passer
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
