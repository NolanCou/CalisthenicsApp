import {
  computeAdaptiveVideoFramePlan,
  type AdaptiveVideoFramePlan,
} from '../domain/calculators.js';

export interface ExtractedKeyframe {
  timestampSec: number;
  mimeType: 'image/jpeg';
  base64Data: string;
}

export interface VideoExtractionResult {
  frames: ExtractedKeyframe[];
  durationSec: number;
  previewDataUrls: string[];
  framePlan: AdaptiveVideoFramePlan;
}

export interface ExtractKeyframesOptions {
  targetFrames?: number;
  maxWidth?: number;
  jpegQuality?: number;
  onProgress?: (percent: number) => void;
}

const SUPPORTED_VIDEO_EXTENSION_RE = /\.(mov|mp4|m4v|webm|quicktime)$/i;

function waitForEvent(
  element: HTMLVideoElement,
  eventName: 'loadedmetadata' | 'seeked' | 'loadeddata',
  timeoutMs = 15000,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      cleanup();
      reject(
        new Error(
          'La lecture de la vidéo a pris trop de temps. Essaie un clip plus court (5 à 35 s).',
        ),
      );
    }, timeoutMs);

    const onSuccess = (): void => {
      cleanup();
      resolve();
    };

    const onError = (): void => {
      cleanup();
      reject(
        new Error(
          'Impossible de décoder cette vidéo sur cet appareil. Essaie un export MP4 ou MOV standard.',
        ),
      );
    };

    const cleanup = (): void => {
      window.clearTimeout(timer);
      element.removeEventListener(eventName, onSuccess);
      element.removeEventListener('error', onError);
    };

    element.addEventListener(eventName, onSuccess, { once: true });
    element.addEventListener('error', onError, { once: true });
  });
}

function buildTimestamps(durationSec: number, frameCount: number): number[] {
  if (durationSec <= 0.1) {
    return Array.from({ length: frameCount }, () => 0);
  }
  const startSec = durationSec > 1.2 ? Math.min(0.25, durationSec * 0.04) : 0;
  const endSec =
    durationSec > 1.2
      ? Math.max(startSec + 0.1, durationSec - Math.min(0.25, durationSec * 0.04))
      : Math.max(0.05, durationSec - 0.02);
  const span = Math.max(0.01, endSec - startSec);
  if (frameCount <= 1) {
    return [Number(startSec.toFixed(2))];
  }
  return Array.from({ length: frameCount }, (_, index) => {
    const ratio = index / (frameCount - 1);
    return Number((startSec + span * ratio).toFixed(2));
  });
}

export async function extractVideoKeyframes(
  file: File,
  options: ExtractKeyframesOptions = {},
): Promise<VideoExtractionResult> {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    throw new Error('L’extraction vidéo nécessite un navigateur actif.');
  }

  const isVideoMime = file.type.startsWith('video/');
  const isVideoExt = SUPPORTED_VIDEO_EXTENSION_RE.test(file.name);
  if (!isVideoMime && !isVideoExt) {
    throw new Error('Sélectionne une vidéo valide (.MOV, .MP4 ou .WebM).');
  }

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', 'true');
  video.preload = 'auto';
  video.src = objectUrl;

  try {
    const metadataReady = waitForEvent(video, 'loadedmetadata', 15000);
    video.load();
    await metadataReady;

    if (video.readyState < 2) {
      await waitForEvent(video, 'loadeddata', 10000).catch(() => undefined);
    }

    const rawDuration = video.duration;
    if (!Number.isFinite(rawDuration) || rawDuration <= 0) {
      throw new Error(
        'Durée vidéo illisible. Réenregistre ou coupe le clip dans Photos puis réessaie.',
      );
    }

    const adaptivePlan = computeAdaptiveVideoFramePlan(rawDuration);
    const frameCount = Math.min(
      36,
      Math.max(8, options.targetFrames ?? adaptivePlan.targetFrames),
    );
    const maxEdge = Math.min(
      1024,
      Math.max(320, options.maxWidth ?? adaptivePlan.maxEdgePx),
    );
    const jpegQuality = Math.min(
      0.88,
      Math.max(0.4, options.jpegQuality ?? adaptivePlan.jpegQuality),
    );
    const effectivePlan: AdaptiveVideoFramePlan = {
      targetFrames: frameCount,
      maxEdgePx: maxEdge,
      jpegQuality,
      approxFps: Number((frameCount / Math.max(0.5, rawDuration)).toFixed(2)),
    };

    const sourceWidth = video.videoWidth || maxEdge;
    const sourceHeight = video.videoHeight || Math.round((maxEdge * 9) / 16);
    const largestSide = Math.max(sourceWidth, sourceHeight);
    const scale = largestSide > maxEdge ? maxEdge / largestSide : 1;
    const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
    const targetHeight = Math.max(1, Math.round(sourceHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Impossible de préparer le canevas d’extraction image.');
    }

    const timestamps = buildTimestamps(rawDuration, frameCount);
    const frames: ExtractedKeyframe[] = [];
    const previewDataUrls: string[] = [];

    for (let i = 0; i < timestamps.length; i += 1) {
      const targetTime = Math.min(
        Math.max(0, rawDuration - 0.02),
        timestamps[i],
      );
      if (Math.abs(video.currentTime - targetTime) > 0.015) {
        const seekDone = waitForEvent(video, 'seeked', 10000);
        video.currentTime = targetTime;
        await seekDone;
      }

      ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
      const dataUrl = canvas.toDataURL('image/jpeg', jpegQuality);
      const base64Data = dataUrl.replace(/^data:image\/jpeg;base64,/, '');

      frames.push({
        timestampSec: targetTime,
        mimeType: 'image/jpeg',
        base64Data,
      });
      previewDataUrls.push(dataUrl);

      options.onProgress?.(Math.round(((i + 1) / timestamps.length) * 100));
    }

    return {
      frames,
      durationSec: Number(rawDuration.toFixed(2)),
      previewDataUrls,
      framePlan: effectivePlan,
    };
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}
