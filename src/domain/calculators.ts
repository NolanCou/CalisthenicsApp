export const STANDARD_PLATES_KG = [20, 15, 10, 5, 2.5] as const;

export interface PlateCount {
  weightKg: number;
  count: number;
}

export interface PlateLoadout {
  targetKg: number;
  achievedKg: number;
  remainderKg: number;
  plates: PlateCount[];
}

export interface WarmupSetPrescription {
  label: string;
  loadKg: number;
  reps: number;
  percent: number;
}

export interface EstimatedStrict1RM {
  total1RmKg: number;
  added1RmKg: number;
  percentOfBodyweight: number;
}

function roundToPrecision(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function roundToIncrement(value: number, increment: number = 2.5): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  if (!Number.isFinite(increment) || increment <= 0) {
    return roundToPrecision(value, 3);
  }
  const rounded = Math.round(value / increment) * increment;
  return roundToPrecision(rounded, 3);
}

export function calculatePlateLoadout(
  targetAddedKg: number,
  minIncrementKg: number = 2.5,
): PlateLoadout {
  const safeTarget = Number.isFinite(targetAddedKg) ? Math.max(0, targetAddedKg) : 0;
  if (safeTarget === 0) {
    return {
      targetKg: 0,
      achievedKg: 0,
      remainderKg: 0,
      plates: [],
    };
  }

  const safeMinIncrement =
    Number.isFinite(minIncrementKg) && minIncrementKg > 0 ? minIncrementKg : 2.5;

  const candidateSet = new Set<number>();
  for (const plate of STANDARD_PLATES_KG) {
    if (plate >= safeMinIncrement) {
      candidateSet.add(plate);
    }
  }
  if (safeMinIncrement < STANDARD_PLATES_KG[STANDARD_PLATES_KG.length - 1]) {
    candidateSet.add(roundToPrecision(safeMinIncrement, 3));
  }
  const denominations = Array.from(candidateSet).sort((a, b) => b - a);

  // Use integer milligrams to avoid IEEE-754 floating-point drift during subtraction.
  let remainingMg = Math.round(safeTarget * 1000);
  const plates: PlateCount[] = [];

  for (const weightKg of denominations) {
    const plateMg = Math.round(weightKg * 1000);
    if (plateMg <= 0 || remainingMg < plateMg) {
      continue;
    }
    const count = Math.floor(remainingMg / plateMg);
    if (count > 0) {
      plates.push({ weightKg, count });
      remainingMg -= count * plateMg;
    }
  }

  const achievedKg = roundToPrecision((Math.round(safeTarget * 1000) - remainingMg) / 1000, 3);
  const targetKg = roundToPrecision(safeTarget, 3);
  const remainderKg = roundToPrecision(Math.max(0, remainingMg / 1000), 3);

  return {
    targetKg,
    achievedKg,
    remainderKg,
    plates,
  };
}

export function generateWarmupSets(
  workingLoadKg: number,
  minIncrementKg: number = 2.5,
): WarmupSetPrescription[] {
  const safeWorkingLoad = Number.isFinite(workingLoadKg) ? Math.max(0, workingLoadKg) : 0;
  const baseSet: WarmupSetPrescription = {
    label: 'PDC',
    loadKg: 0,
    reps: 6,
    percent: 0,
  };

  if (safeWorkingLoad === 0) {
    return [baseSet];
  }

  const steps: Array<{ label: string; ratio: number; percent: number; reps: number }> = [
    { label: '40%', ratio: 0.4, percent: 40, reps: 5 },
    { label: '70%', ratio: 0.7, percent: 70, reps: 3 },
    { label: '85%', ratio: 0.85, percent: 85, reps: 2 },
  ];

  const result: WarmupSetPrescription[] = [baseSet];
  const seenLoads = new Set<number>([0]);

  for (const step of steps) {
    const loadKg = roundToIncrement(safeWorkingLoad * step.ratio, minIncrementKg);
    if (loadKg <= 0 || loadKg >= safeWorkingLoad || seenLoads.has(loadKg)) {
      continue;
    }
    seenLoads.add(loadKg);
    result.push({
      label: step.label,
      loadKg,
      reps: step.reps,
      percent: step.percent,
    });
  }

  return result;
}

export function calculateRelativeStrengthPercent(
  bodyweightKg: number,
  addedLoadKg: number,
): number {
  if (!Number.isFinite(bodyweightKg) || bodyweightKg <= 0) {
    return 0;
  }
  const safeAdded = Number.isFinite(addedLoadKg) ? Math.max(0, addedLoadKg) : 0;
  return roundToPrecision(((bodyweightKg + safeAdded) / bodyweightKg) * 100, 1);
}

export function estimateStrict1RM(
  bodyweightKg: number,
  addedLoadKg: number,
  reps: number,
): EstimatedStrict1RM {
  const safeBw = Number.isFinite(bodyweightKg) ? Math.max(0, bodyweightKg) : 0;
  const safeAdded = Number.isFinite(addedLoadKg) ? Math.max(0, addedLoadKg) : 0;
  const safeReps = Number.isFinite(reps) ? Math.max(1, reps) : 1;
  const totalLoad = safeBw + safeAdded;

  if (safeReps <= 1) {
    const total1RmKg = roundToPrecision(totalLoad, 1);
    const added1RmKg = Math.max(0, roundToPrecision(safeAdded, 1));
    return {
      total1RmKg,
      added1RmKg,
      percentOfBodyweight: safeBw > 0 ? roundToPrecision((total1RmKg / safeBw) * 100, 1) : 0,
    };
  }

  const epley = totalLoad * (1 + safeReps / 30);
  const brzycki = safeReps < 37 ? totalLoad * (36 / (37 - safeReps)) : epley;
  const blended = (epley + brzycki) / 2;
  const total1RmKg = roundToPrecision(blended, 1);
  const added1RmKg = Math.max(0, roundToPrecision(blended - safeBw, 1));
  const percentOfBodyweight = safeBw > 0 ? roundToPrecision((total1RmKg / safeBw) * 100, 1) : 0;

  return {
    total1RmKg,
    added1RmKg,
    percentOfBodyweight,
  };
}

export interface AdaptiveVideoFramePlan {
  targetFrames: number;
  maxEdgePx: number;
  jpegQuality: number;
  approxFps: number;
}

export function computeAdaptiveVideoFramePlan(durationSec: number): AdaptiveVideoFramePlan {
  const d = Math.max(0.5, Number.isFinite(durationSec) ? durationSec : 8);

  let targetFrames: number;
  if (d <= 5) {
    targetFrames = Math.min(14, Math.max(10, Math.round(d * 2.4)));
  } else if (d <= 15) {
    targetFrames = Math.min(24, Math.max(14, Math.round(12 + (d - 5) * 1.2)));
  } else {
    targetFrames = Math.min(36, Math.max(24, Math.round(24 + (d - 15) * 0.6)));
  }

  let maxEdgePx: number;
  let jpegQuality: number;
  if (targetFrames <= 16) {
    maxEdgePx = 800;
    jpegQuality = 0.76;
  } else if (targetFrames <= 24) {
    maxEdgePx = 720;
    jpegQuality = 0.72;
  } else {
    maxEdgePx = 640;
    jpegQuality = 0.68;
  }

  return {
    targetFrames,
    maxEdgePx,
    jpegQuality,
    approxFps: Number((targetFrames / d).toFixed(2)),
  };
}

