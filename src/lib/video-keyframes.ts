import {
  computeAdaptiveVideoFramePlan,
  selectMotionRefinementTimestamps,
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
  startSec?: number;
  endSec?: number;
  motionAware?: boolean;
  onProgress?: (percent: number) => void;
}

const SUPPORTED_VIDEO_EXTENSION_RE = /\.(mov|mp4|m4v|webm|quicktime)$/i;
const MOTION_GRID_SIZE = 24;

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

function buildTimestampsInWindow(
  windowStart: number,
  windowEnd: number,
  frameCount: number,
): number[] {
  const spanRaw = Math.max(0.1, windowEnd - windowStart);
  const pad = spanRaw > 1.2 ? Math.min(0.15, spanRaw * 0.03) : 0;
  const startSec = windowStart + pad;
  const endSec = Math.max(startSec + 0.05, windowEnd - pad);
  const span = Math.max(0.01, endSec - startSec);
  if (frameCount <= 1) {
    return [Number(startSec.toFixed(2))];
  }
  return Array.from({ length: frameCount }, (_, index) => {
    const ratio = index / (frameCount - 1);
    return Number((startSec + span * ratio).toFixed(2));
  });
}

function computeLuminanceGrid(
  motionCtx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
): Uint8Array {
  motionCtx.drawImage(sourceCanvas, 0, 0, MOTION_GRID_SIZE, MOTION_GRID_SIZE);
  const { data } = motionCtx.getImageData(0, 0, MOTION_GRID_SIZE, MOTION_GRID_SIZE);
  const lum = new Uint8Array(MOTION_GRID_SIZE * MOTION_GRID_SIZE);
  for (let i = 0; i < lum.length; i += 1) {
    const p = i * 4;
    lum[i] = Math.round(data[p] * 0.299 + data[p + 1] * 0.587 + data[p + 2] * 0.114);
  }
  return lum;
}

function computeMeanAbsDiff(a: Uint8Array, b: Uint8Array): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let sum = 0;
  for (let i = 0; i < len; i += 1) {
    sum += Math.abs(a[i] - b[i]);
  }
  return sum / len;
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

    const windowStart = Math.max(0, Math.min(Math.max(0, rawDuration - 0.5), options.startSec ?? 0));
    const windowEnd = Math.max(
      Math.min(rawDuration, windowStart + 0.5),
      Math.min(rawDuration, options.endSec ?? rawDuration),
    );
    const effectiveSpan = Math.max(0.5, windowEnd - windowStart);

    const adaptivePlan = computeAdaptiveVideoFramePlan(effectiveSpan);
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

    const useMotionAware = (options.motionAware ?? true) && frameCount >= 14;
    const motionCanvas = useMotionAware ? document.createElement('canvas') : null;
    if (motionCanvas) {
      motionCanvas.width = MOTION_GRID_SIZE;
      motionCanvas.height = MOTION_GRID_SIZE;
    }
    const motionCtx = motionCanvas?.getContext('2d', { willReadFrequently: true }) ?? null;

    const captureAt = async (
      requestedTime: number,
    ): Promise<{ timestampSec: number; dataUrl: string; base64Data: string }> => {
      const targetTime = Math.min(Math.max(0, rawDuration - 0.02), requestedTime);
      if (Math.abs(video.currentTime - targetTime) > 0.015) {
        const seekDone = waitForEvent(video, 'seeked', 10000);
        video.currentTime = targetTime;
        await seekDone;
      }
      ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
      const dataUrl = canvas.toDataURL('image/jpeg', jpegQuality);
      return {
        timestampSec: targetTime,
        dataUrl,
        base64Data: dataUrl.replace(/^data:image\/jpeg;base64,/, ''),
      };
    };

    const collected: Array<{ timestampSec: number; dataUrl: string; base64Data: string }> = [];

    if (useMotionAware && motionCtx) {
      const baseCount = Math.max(10, Math.round(frameCount * 0.7));
      const baseTimestamps = buildTimestampsInWindow(windowStart, windowEnd, baseCount);
      const lumGrids: Uint8Array[] = [];
      let completedSteps = 0;

      for (let i = 0; i < baseTimestamps.length; i += 1) {
        const cap = await captureAt(baseTimestamps[i]);
        collected.push(cap);
        lumGrids.push(computeLuminanceGrid(motionCtx, canvas));
        completedSteps += 1;
        options.onProgress?.(Math.min(99, Math.round((completedSteps / frameCount) * 100)));
      }

      const motionEnergies: number[] = [];
      for (let i = 0; i < lumGrids.length - 1; i += 1) {
        motionEnergies.push(computeMeanAbsDiff(lumGrids[i], lumGrids[i + 1]));
      }

      const extraCount = frameCount - baseCount;
      const extraTimestamps = selectMotionRefinementTimestamps(
        baseTimestamps,
        motionEnergies,
        extraCount,
      );

      for (let i = 0; i < extraTimestamps.length; i += 1) {
        const cap = await captureAt(extraTimestamps[i]);
        collected.push(cap);
        completedSteps += 1;
        options.onProgress?.(Math.min(100, Math.round((completedSteps / frameCount) * 100)));
      }
    } else {
      const timestamps = buildTimestampsInWindow(windowStart, windowEnd, frameCount);
      for (let i = 0; i < timestamps.length; i += 1) {
        const cap = await captureAt(timestamps[i]);
        collected.push(cap);
        options.onProgress?.(Math.round(((i + 1) / timestamps.length) * 100));
      }
    }

    collected.sort((a, b) => a.timestampSec - b.timestampSec);
    options.onProgress?.(100);

    const effectivePlan: AdaptiveVideoFramePlan = {
      targetFrames: collected.length,
      maxEdgePx: maxEdge,
      jpegQuality,
      approxFps: Number((collected.length / effectiveSpan).toFixed(2)),
    };

    return {
      frames: collected.map((item) => ({
        timestampSec: item.timestampSec,
        mimeType: 'image/jpeg',
        base64Data: item.base64Data,
      })),
      durationSec: Number(rawDuration.toFixed(2)),
      previewDataUrls: collected.map((item) => item.dataUrl),
      framePlan: effectivePlan,
    };
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}
