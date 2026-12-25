import { useEffect, useState } from 'react';
import { FastForward, Minus, Plus, Timer, X } from 'lucide-react';
import { playFinishChime, releaseWakeLock, requestWakeLock } from '../../lib/audio-wakelock.ts';
import { formatClock } from '../ui/domain-labels.ts';

interface RestTimerBarProps {
  initialSeconds: number;
  label: string;
  timerKey: number;
  onDismiss: () => void;
}

export function RestTimerBar({
  initialSeconds,
  label,
  timerKey,
  onDismiss,
}: RestTimerBarProps) {
  const [remaining, setRemaining] = useState(initialSeconds);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    setRemaining(initialSeconds);
    setFinished(initialSeconds <= 0);
  }, [initialSeconds, timerKey]);

  useEffect(() => {
    void requestWakeLock();
    return () => {
      void releaseWakeLock();
    };
  }, []);

  useEffect(() => {
    if (remaining <= 0) {
      if (!finished) {
        setFinished(true);
        playFinishChime();
      }
      return;
    }

    const id = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(id);
  }, [remaining, finished]);

  const progress =
    initialSeconds > 0 ? Math.min(100, Math.max(0, ((initialSeconds - remaining) / initialSeconds) * 100)) : 100;

  return (
    <div
      id="rest-timer-bar"
      role="region"
      aria-label="Chronomètre de repos"
      className="fixed right-0 left-0 z-40 mx-auto w-[calc(100%-20px)] max-w-[492px] overflow-hidden rounded-2xl border p-3 shadow-xl"
      style={{
        bottom: 'calc(78px + env(safe-area-inset-bottom))',
        backgroundColor: 'var(--surface-elevated)',
        borderColor: finished ? 'var(--ok)' : 'var(--accent)',
      }}
    >
      <div
        className="mb-2.5 h-1.5 w-full overflow-hidden rounded-full"
        style={{ backgroundColor: 'var(--surface-muted)' }}
      >
        <div
          className="h-full transition-all duration-500"
          style={{
            width: `${progress}%`,
            backgroundColor: finished ? 'var(--ok)' : 'var(--accent)',
          }}
        />
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
            style={{
              backgroundColor: finished ? 'var(--ok-soft)' : 'var(--accent-soft)',
              color: finished ? 'var(--ok)' : 'var(--accent)',
            }}
          >
            <Timer size={18} />
          </div>
          <div className="min-w-0">
            <p className="font-mono-num text-xl leading-none font-extrabold" style={{ color: 'var(--ink)' }}>
              {finished ? 'GO !' : formatClock(remaining)}
            </p>
            <p className="mt-0.5 truncate text-[11px] font-medium" style={{ color: 'var(--muted)' }}>
              {finished ? 'Repos terminé — série suivante' : label}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            id="rest-timer-minus-30"
            type="button"
            aria-label="Retirer 30 secondes"
            onClick={() => {
              setFinished(false);
              setRemaining((prev) => Math.max(0, prev - 30));
            }}
            className="font-mono-num flex h-12 items-center gap-0.5 rounded-xl border px-2.5 text-xs font-bold"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--ink)',
            }}
          >
            <Minus size={13} />
            30
          </button>
          <button
            id="rest-timer-plus-30"
            type="button"
            aria-label="Ajouter 30 secondes"
            onClick={() => {
              setFinished(false);
              setRemaining((prev) => prev + 30);
            }}
            className="font-mono-num flex h-12 items-center gap-0.5 rounded-xl border px-2.5 text-xs font-bold"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--ink)',
            }}
          >
            <Plus size={13} />
            30
          </button>
          <button
            id="rest-timer-skip-btn"
            type="button"
            aria-label="Passer le repos"
            onClick={onDismiss}
            className="flex h-12 items-center gap-1 rounded-xl border px-2.5 text-xs font-bold"
            style={{
              backgroundColor: finished ? 'var(--ok)' : 'var(--surface)',
              borderColor: finished ? 'var(--ok)' : 'var(--border)',
              color: finished ? '#ffffff' : 'var(--muted)',
            }}
          >
            {finished ? <X size={16} /> : <FastForward size={16} />}
          </button>
        </div>
      </div>
    </div>
  );
}
