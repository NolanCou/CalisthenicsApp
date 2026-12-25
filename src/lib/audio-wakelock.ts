interface AudioWindow extends Window {
  webkitAudioContext?: typeof AudioContext;
}

let audioContext: AudioContext | null = null;
let wakeLockSentinel: WakeLockSentinel | null = null;

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  if (audioContext) {
    return audioContext;
  }
  const audioWin = window as AudioWindow;
  const AudioCtxCtor = window.AudioContext || audioWin.webkitAudioContext;
  if (!AudioCtxCtor) {
    return null;
  }
  try {
    audioContext = new AudioCtxCtor();
    return audioContext;
  } catch {
    return null;
  }
}

export function unlockAudio(): void {
  const ctx = getOrCreateAudioContext();
  if (!ctx) {
    return;
  }
  try {
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const silentBuffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = silentBuffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // Gracefully ignore audio unlock failures on restricted devices.
  }
}

export function playTickBeep(isHigh = false): void {
  const ctx = getOrCreateAudioContext();
  if (!ctx) {
    return;
  }
  try {
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const now = ctx.currentTime;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = isHigh ? 'triangle' : 'sine';
    oscillator.frequency.setValueAtTime(isHigh ? 920 : 540, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(isHigh ? 0.22 : 0.14, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.16);
  } catch {
    // Audio feedback is optional; ignore playback failures.
  }
}

export function playFinishChime(): void {
  const ctx = getOrCreateAudioContext();
  if (!ctx) {
    return;
  }
  try {
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const now = ctx.currentTime;
    const notes = [659.25, 880, 1046.5];
    notes.forEach((frequency, index) => {
      const startTime = now + index * 0.11;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = 'triangle';
      oscillator.frequency.setValueAtTime(frequency, startTime);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(0.2, startTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.34);

      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(startTime);
      oscillator.stop(startTime + 0.36);
    });
  } catch {
    // Audio feedback is optional; ignore playback failures.
  }
}

export async function requestWakeLock(): Promise<boolean> {
  if (typeof navigator === 'undefined') {
    return false;
  }
  const wakeLock = (navigator as Partial<Navigator>).wakeLock;
  if (!wakeLock) {
    return false;
  }
  if (wakeLockSentinel && !wakeLockSentinel.released) {
    return true;
  }
  try {
    const sentinel = await wakeLock.request('screen');
    wakeLockSentinel = sentinel;
    sentinel.addEventListener('release', () => {
      if (wakeLockSentinel === sentinel) {
        wakeLockSentinel = null;
      }
    });
    return true;
  } catch {
    return false;
  }
}

export async function releaseWakeLock(): Promise<void> {
  if (!wakeLockSentinel) {
    return;
  }
  const current = wakeLockSentinel;
  wakeLockSentinel = null;
  try {
    await current.release();
  } catch {
    // Ignore errors if the browser already released the wake lock.
  }
}

export function isWakeLockSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    'wakeLock' in navigator &&
    Boolean((navigator as Partial<Navigator>).wakeLock)
  );
}
