const RECORDER_MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/mp4;codecs=mp4a.40.2',
  'audio/ogg;codecs=opus',
] as const;

export type SupportedAudioMime =
  | 'audio/mp4'
  | 'audio/m4a'
  | 'audio/webm'
  | 'audio/ogg'
  | 'audio/wav'
  | 'audio/aac'
  | 'audio/mpeg'
  | 'audio/mp3'
  | 'audio/flac';

const ALLOWED_AUDIO_MIMES = new Set<SupportedAudioMime>([
  'audio/mp4',
  'audio/m4a',
  'audio/webm',
  'audio/ogg',
  'audio/wav',
  'audio/aac',
  'audio/mpeg',
  'audio/mp3',
  'audio/flac',
]);

export function isAudioRecordingSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    typeof window.MediaRecorder !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

export function pickBestRecorderMimeType(): string | undefined {
  if (typeof window === 'undefined' || typeof window.MediaRecorder === 'undefined') {
    return undefined;
  }
  if (typeof window.MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  for (const candidate of RECORDER_MIME_CANDIDATES) {
    try {
      if (window.MediaRecorder.isTypeSupported(candidate)) {
        return candidate;
      }
    } catch {
      // Ignore browser quirks on isTypeSupported.
    }
  }
  return undefined;
}

function isLikelyAppleSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|Edg|OPR|Android/i.test(ua);
  return isIos || isSafari;
}

export function normalizeAudioMimeType(rawMime: string): SupportedAudioMime {
  const base = rawMime.split(';')[0]?.trim().toLowerCase() ?? '';
  if (base === 'audio/x-m4a') {
    return 'audio/m4a';
  }
  if (ALLOWED_AUDIO_MIMES.has(base as SupportedAudioMime)) {
    return base as SupportedAudioMime;
  }
  return isLikelyAppleSafari() ? 'audio/mp4' : 'audio/webm';
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx >= 0) {
        resolve(result.slice(commaIdx + 1));
      } else {
        resolve(result);
      }
    };
    reader.onerror = () => {
      reject(new Error('Impossible de lire l’enregistrement audio.'));
    };
    reader.readAsDataURL(blob);
  });
}

export function describeMicrophoneError(error: unknown): string {
  const name =
    typeof error === 'object' && error !== null && 'name' in error
      ? String((error as { name: unknown }).name)
      : '';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return 'Accès au micro refusé. Autorise le micro dans Réglages iPhone / Safari → Micro, ou utilise le micro du clavier iPhone.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'Aucun micro détecté sur cet appareil. Tu peux écrire ou utiliser le micro du clavier.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Le micro est déjà utilisé par une autre application. Ferme-la puis réessaie.';
  }
  if (name === 'OverconstrainedError') {
    return 'Format audio non supporté par ce micro. Réessaie ou utilise le micro du clavier.';
  }
  return 'Impossible de démarrer l’enregistrement audio. Vérifie l’autorisation du micro ou utilise le micro du clavier iPhone.';
}
