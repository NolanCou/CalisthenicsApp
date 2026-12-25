import { useEffect, useState } from 'react';
import { CheckCircle2, Play, RotateCcw, Square } from 'lucide-react';
import {
  playFinishChime,
  playTickBeep,
  releaseWakeLock,
  requestWakeLock,
  unlockAudio,
} from '../../lib/audio-wakelock.ts';
import { Button, Sheet } from '../ui/Primitives.tsx';

type TimerPhase = 'idle' | 'prep' | 'hold' | 'done';

interface IsometricTimerModalProps {
  open: boolean;
  exerciseName: string;
  defaultTargetSec: number;
  onClose: () => void;
  onSaveSeconds: (seconds: number) => void;
}

const TARGET_PRESETS = [4, 6, 8, 10, 12, 15, 20, 30, 45];

export function IsometricTimerModal({
  open,
  exerciseName,
  defaultTargetSec,
  onClose,
  onSaveSeconds,
}: IsometricTimerModalProps) {
  const [prepSec, setPrepSec] = useState<3 | 5>(5);
  const [targetSec, setTargetSec] = useState(defaultTargetSec);
  const [phase, setPhase] = useState<TimerPhase>('idle');
  const [prepRemaining, setPrepRemaining] = useState(5);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (open) {
      setTargetSec(Math.max(2, defaultTargetSec));
      setPhase('idle');
      setElapsedSec(0);
      setPrepRemaining(prepSec);
      void requestWakeLock();
    } else {
      void releaseWakeLock();
    }
    return () => {
      void releaseWakeLock();
    };
  }, [open, defaultTargetSec, prepSec]);

  useEffect(() => {
    if (!open || phase === 'idle' || phase === 'done') return;

    const timerId = window.setInterval(() => {
      if (phase === 'prep') {
        setPrepRemaining((prev) => {
          const next = prev - 1;
          if (next > 0) {
            playTickBeep();
            return next;
          }
          playFinishChime();
          setPhase('hold');
          return 0;
        });
      } else if (phase === 'hold') {
        setElapsedSec((prev) => {
          const next = prev + 1;
          if (next === targetSec) {
            playFinishChime();
          } else {
            playTickBeep();
          }
          return next;
        });
      }
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [open, phase, targetSec]);

  function handleStart() {
    unlockAudio();
    playTickBeep();
    setElapsedSec(0);
    setPrepRemaining(prepSec);
    setPhase('prep');
  }

  function handleStop() {
    setPhase('done');
  }

  function handleReset() {
    setPhase('idle');
    setElapsedSec(0);
    setPrepRemaining(prepSec);
  }

  const reachedTarget = elapsedSec >= targetSec;

  return (
    <Sheet
      id="isometric-timer-modal"
      open={open}
      onClose={onClose}
      title="Chrono isométrique"
      subtitle={exerciseName}
    >
      <div className="space-y-4">
        <div className="flex flex-col items-center justify-center rounded-3xl border py-7"
          style={{
            backgroundColor: 'var(--surface-elevated)',
            borderColor:
              phase === 'hold'
                ? reachedTarget
                  ? 'var(--ok)'
                  : 'var(--skill)'
                : phase === 'prep'
                  ? 'var(--warn)'
                  : 'var(--border)',
          }}
        >
          <span
            className="text-xs font-extrabold uppercase tracking-widest"
            style={{
              color:
                phase === 'prep'
                  ? 'var(--warn)'
                  : phase === 'hold'
                    ? reachedTarget
                      ? 'var(--ok)'
                      : 'var(--skill)'
                    : 'var(--muted)',
            }}
          >
            {phase === 'idle' && 'Prêt à tenir'}
            {phase === 'prep' && 'Préparation'}
            {phase === 'hold' && (reachedTarget ? 'Cible atteinte !' : 'Tiens propre')}
            {phase === 'done' && 'Tenue terminée'}
          </span>

          <div
            className="font-mono-num mt-2 text-6xl font-extrabold tracking-tight"
            style={{ color: 'var(--ink)' }}
          >
            {phase === 'prep' ? `${prepRemaining}s` : `${elapsedSec}s`}
          </div>

          <p className="font-mono-num mt-1.5 text-xs font-semibold" style={{ color: 'var(--muted)' }}>
            Objectif : {targetSec} s • Bip toutes les secondes
          </p>
        </div>

        {phase === 'idle' ? (
          <div className="space-y-3">
            <div>
              <span className="mb-1.5 block text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
                Décompte de mise en place
              </span>
              <div className="grid grid-cols-2 gap-2">
                {([3, 5] as const).map((sec) => {
                  const active = prepSec === sec;
                  return (
                    <button
                      key={sec}
                      id={`iso-prep-${sec}s`}
                      type="button"
                      onClick={() => setPrepSec(sec)}
                      aria-pressed={active}
                      className="font-mono-num min-h-[48px] rounded-xl border text-sm font-bold"
                      style={{
                        backgroundColor: active ? 'var(--skill-soft)' : 'var(--surface-muted)',
                        borderColor: active ? 'var(--skill)' : 'var(--border)',
                        color: active ? 'var(--skill)' : 'var(--muted)',
                      }}
                    >
                      {sec} s
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
                Durée cible
              </span>
              <div className="flex flex-wrap gap-2">
                {TARGET_PRESETS.map((sec) => {
                  const active = targetSec === sec;
                  return (
                    <button
                      key={sec}
                      id={`iso-target-${sec}s`}
                      type="button"
                      onClick={() => setTargetSec(sec)}
                      aria-pressed={active}
                      className="font-mono-num min-h-[48px] min-w-[54px] rounded-xl border px-2.5 text-xs font-bold"
                      style={{
                        backgroundColor: active ? 'var(--accent)' : 'var(--surface-muted)',
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                        color: active ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                      }}
                    >
                      {sec}s
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-2">
          {phase === 'idle' || phase === 'done' ? (
            <Button
              id="iso-start-btn"
              variant="primary"
              size="lg"
              onClick={handleStart}
              fullWidth
            >
              <Play size={18} />
              {phase === 'done' ? 'Relancer' : 'Démarrer'}
            </Button>
          ) : (
            <Button
              id="iso-stop-btn"
              variant="danger"
              size="lg"
              onClick={handleStop}
              fullWidth
            >
              <Square size={18} />
              Stopper
            </Button>
          )}

          <Button
            id="iso-reset-btn"
            variant="secondary"
            size="lg"
            onClick={handleReset}
            fullWidth
          >
            <RotateCcw size={18} />
            Réinitialiser
          </Button>
        </div>

        <Button
          id="iso-save-btn"
          variant="skill"
          size="lg"
          fullWidth
          disabled={elapsedSec <= 0}
          onClick={() => {
            onSaveSeconds(elapsedSec);
            onClose();
          }}
        >
          <CheckCircle2 size={18} />
          Enregistrer {elapsedSec > 0 ? `${elapsedSec} s` : 'la tenue'} dans la série
        </Button>
      </div>
    </Sheet>
  );
}
