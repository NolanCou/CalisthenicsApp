import { getMondayIsoDate } from './seed-defaults.js';
import type {
  ClimbingLog,
  CycleSlot,
  SessionType,
  TrainingCycle,
  WeeklySchedule,
  WorkoutTemplate,
} from './schemas.js';

const WEEKDAYS_FR = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'] as const;
const MS_PER_DAY = 86_400_000;

function parseIsoDateUtc(dateIso: string): number {
  const [y, m, d] = dateIso.slice(0, 10).split('-').map((part) => Number(part));
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    const now = new Date();
    return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  }
  return Date.UTC(y, m - 1, d);
}

function formatUtcMsToIsoDate(ms: number): string {
  const dt = new Date(ms);
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function cyclicDistance(a: number, b: number, len: number): number {
  if (len <= 0) return 0;
  const fwd = (a - b + len) % len;
  const bwd = (b - a + len) % len;
  return Math.min(fwd, bwd);
}

function mapSessionTypeToDefaultTemplateId(type: SessionType): string | undefined {
  switch (type) {
    case 'push_1_planche_hspu':
      return 'tpl-push-1';
    case 'pull_force_mu':
      return 'tpl-pull-force';
    case 'push_2_planche_dips':
      return 'tpl-push-2-sp';
    case 'bonus_6':
      return 'tpl-bonus-fl';
    default:
      return undefined;
  }
}

export function createDefaultTrainingCycle(
  nowIso: string = new Date().toISOString(),
  startDate: string = getMondayIsoDate(),
  existingWeekly?: WeeklySchedule,
): TrainingCycle {
  if (existingWeekly && existingWeekly.days.length === 7) {
    const ordered = [...existingWeekly.days].sort((a, b) => a.dayIndex - b.dayIndex);
    const slots: CycleSlot[] = ordered.map((day, idx) => {
      if (day.unavailable) {
        return { id: `day-${idx + 1}`, kind: 'rest', unavailable: true };
      }
      if (day.sessionType === 'climbing') {
        return { id: `day-${idx + 1}`, kind: 'climbing' };
      }
      if (day.sessionType === 'rest') {
        return { id: `day-${idx + 1}`, kind: 'rest' };
      }
      return {
        id: `day-${idx + 1}`,
        kind: 'template',
        templateId: mapSessionTypeToDefaultTemplateId(day.sessionType) ?? 'tpl-bonus-fl',
      };
    });
    return {
      name: 'Cycle 7 jours',
      lengthDays: 7,
      startDate: existingWeekly.weekStartDate || startDate,
      adaptationMode: 'auto',
      slots,
      updatedAt: nowIso,
    };
  }

  return {
    name: 'Cycle 7 jours',
    lengthDays: 7,
    startDate,
    adaptationMode: 'auto',
    slots: [
      { id: 'day-1', kind: 'template', templateId: 'tpl-push-1' },
      { id: 'day-2', kind: 'climbing' },
      { id: 'day-3', kind: 'rest' },
      { id: 'day-4', kind: 'template', templateId: 'tpl-pull-force' },
      { id: 'day-5', kind: 'template', templateId: 'tpl-push-2-sp' },
      { id: 'day-6', kind: 'climbing' },
      { id: 'day-7', kind: 'rest' },
    ],
    updatedAt: nowIso,
  };
}

export function getCycleDayIndexForDate(cycle: TrainingCycle, dateIso: string): number {
  const len = cycle.slots.length;
  if (len === 0) return 0;
  const diffDays = Math.round((parseIsoDateUtc(dateIso) - parseIsoDateUtc(cycle.startDate)) / MS_PER_DAY);
  return ((diffDays % len) + len) % len;
}

export function setTodayCycleDay(
  cycle: TrainingCycle,
  targetDayIndex: number,
  todayIso: string,
  nowIso: string = new Date().toISOString(),
): TrainingCycle {
  const len = cycle.slots.length;
  const clamped = Math.max(0, Math.min(len - 1, Math.floor(targetDayIndex)));
  const startMs = parseIsoDateUtc(todayIso) - clamped * MS_PER_DAY;
  return {
    ...cycle,
    startDate: formatUtcMsToIsoDate(startMs),
    updatedAt: nowIso,
  };
}

export function resizeTrainingCycle(
  cycle: TrainingCycle,
  newLengthDays: number,
  nowIso: string = new Date().toISOString(),
): TrainingCycle {
  const target = Math.max(3, Math.min(28, Math.round(newLengthDays)));
  if (target === cycle.slots.length && target === cycle.lengthDays) {
    return cycle;
  }

  let slots: CycleSlot[];
  if (target < cycle.slots.length) {
    slots = cycle.slots.slice(0, target).map((s) => ({ ...s }));
  } else {
    slots = cycle.slots.map((s) => ({ ...s }));
    while (slots.length < target) {
      slots.push({
        id: `day-${slots.length + 1}-${Date.now().toString(36).slice(-3)}`,
        kind: 'rest',
      });
    }
  }

  return {
    ...cycle,
    name: target === 7 ? 'Cycle 7 jours' : `Cycle ${target} jours`,
    lengthDays: slots.length,
    slots,
    updatedAt: nowIso,
  };
}

export function swapCycleSlots(
  cycle: TrainingCycle,
  idxA: number,
  idxB: number,
  nowIso: string = new Date().toISOString(),
): TrainingCycle {
  const len = cycle.slots.length;
  if (idxA === idxB || idxA < 0 || idxA >= len || idxB < 0 || idxB >= len) {
    return cycle;
  }
  const nextSlots = cycle.slots.map((s) => ({ ...s }));
  const slotA = nextSlots[idxA];
  const slotB = nextSlots[idxB];
  nextSlots[idxA] = {
    id: slotA.id,
    kind: slotB.kind,
    ...(slotB.templateId ? { templateId: slotB.templateId } : {}),
    ...(slotB.unavailable ? { unavailable: slotB.unavailable } : {}),
    ...(slotB.notes ? { notes: slotB.notes } : {}),
  };
  nextSlots[idxB] = {
    id: slotB.id,
    kind: slotA.kind,
    ...(slotA.templateId ? { templateId: slotA.templateId } : {}),
    ...(slotA.unavailable ? { unavailable: slotA.unavailable } : {}),
    ...(slotA.notes ? { notes: slotA.notes } : {}),
  };
  return {
    ...cycle,
    slots: nextSlots,
    updatedAt: nowIso,
  };
}

export function moveCycleSlot(
  cycle: TrainingCycle,
  fromIdx: number,
  toIdx: number,
  nowIso: string = new Date().toISOString(),
): TrainingCycle {
  const len = cycle.slots.length;
  if (
    fromIdx === toIdx ||
    fromIdx < 0 ||
    fromIdx >= len ||
    toIdx < 0 ||
    toIdx >= len
  ) {
    return cycle;
  }
  const nextSlots = cycle.slots.map((s) => ({ ...s }));
  const [moved] = nextSlots.splice(fromIdx, 1);
  nextSlots.splice(toIdx, 0, moved);
  return {
    ...cycle,
    slots: nextSlots,
    updatedAt: nowIso,
  };
}

export function updateCycleSlot(
  cycle: TrainingCycle,
  idx: number,
  patch: Partial<CycleSlot>,
  nowIso: string = new Date().toISOString(),
): TrainingCycle {
  if (idx < 0 || idx >= cycle.slots.length) {
    return cycle;
  }
  const nextSlots = cycle.slots.map((slot, i) => {
    if (i !== idx) return slot;
    const nextKind = patch.kind ?? slot.kind;
    const merged: CycleSlot = {
      id: slot.id,
      kind: nextKind,
      ...(nextKind === 'template' && (patch.templateId ?? slot.templateId)
        ? { templateId: patch.templateId ?? slot.templateId }
        : {}),
      ...(patch.unavailable !== undefined
        ? patch.unavailable
          ? { unavailable: true }
          : {}
        : slot.unavailable && nextKind === 'rest'
          ? { unavailable: true }
          : {}),
      ...(patch.notes !== undefined
        ? patch.notes
          ? { notes: patch.notes }
          : {}
        : slot.notes
          ? { notes: slot.notes }
          : {}),
    };
    return merged;
  });

  return {
    ...cycle,
    slots: nextSlots,
    updatedAt: nowIso,
  };
}

export function removeCycleSlot(
  cycle: TrainingCycle,
  idx: number,
  nowIso: string = new Date().toISOString(),
): TrainingCycle {
  if (cycle.slots.length <= 3 || idx < 0 || idx >= cycle.slots.length) {
    return cycle;
  }
  const nextSlots = cycle.slots.filter((_, i) => i !== idx);
  return {
    ...cycle,
    name: nextSlots.length === 7 ? 'Cycle 7 jours' : `Cycle ${nextSlots.length} jours`,
    lengthDays: nextSlots.length,
    slots: nextSlots,
    updatedAt: nowIso,
  };
}

export function addCycleSlot(
  cycle: TrainingCycle,
  slot?: Partial<CycleSlot>,
  nowIso: string = new Date().toISOString(),
): TrainingCycle {
  if (cycle.slots.length >= 28) {
    return cycle;
  }
  const nextKind = slot?.kind ?? 'rest';
  const newSlot: CycleSlot = {
    id: slot?.id ?? `day-${cycle.slots.length + 1}-${Date.now().toString(36).slice(-3)}`,
    kind: nextKind,
    ...(nextKind === 'template' && slot?.templateId ? { templateId: slot.templateId } : {}),
    ...(slot?.unavailable ? { unavailable: true } : {}),
    ...(slot?.notes ? { notes: slot.notes } : {}),
  };
  const nextSlots = [...cycle.slots, newSlot];
  return {
    ...cycle,
    name: nextSlots.length === 7 ? 'Cycle 7 jours' : `Cycle ${nextSlots.length} jours`,
    lengthDays: nextSlots.length,
    slots: nextSlots,
    updatedAt: nowIso,
  };
}

export function getCycleDayDisplayLabel(
  cycle: TrainingCycle,
  dayIndex: number,
): { badge: string; subtitle: string } {
  const len = cycle.slots.length;
  const startMs = parseIsoDateUtc(cycle.startDate);
  const dt = new Date(startMs + dayIndex * MS_PER_DAY);
  const weekday = WEEKDAYS_FR[dt.getUTCDay()];

  if (len === 7) {
    return { badge: weekday, subtitle: `Jour ${dayIndex + 1}` };
  }
  if (len % 7 === 0) {
    const weekNum = Math.floor(dayIndex / 7) + 1;
    return { badge: `S${weekNum}·${weekday}`, subtitle: `Jour ${dayIndex + 1}/${len}` };
  }
  return { badge: `J${dayIndex + 1}`, subtitle: `Cycle ${len} j` };
}

export function classifyTemplateLoad(
  template: WorkoutTemplate | undefined,
): 'heavy_push' | 'heavy_pull' | 'light' {
  if (!template || template.category !== 'main') {
    return 'light';
  }
  if (
    template.baseSessionType === 'push_1_planche_hspu' ||
    template.baseSessionType === 'push_2_planche_dips'
  ) {
    return 'heavy_push';
  }
  if (template.baseSessionType === 'pull_force_mu') {
    return 'heavy_pull';
  }
  return 'light';
}

export function validateTrainingCycle(
  cycle: TrainingCycle,
  templates: WorkoutTemplate[],
  recentClimbingLogs: ClimbingLog[],
): string[] {
  const warnings: string[] = [];
  const len = cycle.slots.length;
  if (len === 0) return warnings;

  const tplMap = new Map(templates.map((t) => [t.id, t]));
  const minRest = Math.max(1, Math.floor(len / 7));
  const restCount = cycle.slots.filter((s) => s.kind === 'rest' || s.unavailable).length;
  if (restCount < minRest) {
    warnings.push(
      `Peu de repos complet (${restCount}/${minRest} min recommandé sur ${len} j) : garde de la marge pour les tendons.`,
    );
  }

  const heavyPushIndices: number[] = [];
  const heavyPullIndices: number[] = [];
  cycle.slots.forEach((slot, idx) => {
    if (slot.kind !== 'template' || slot.unavailable) return;
    const load = classifyTemplateLoad(slot.templateId ? tplMap.get(slot.templateId) : undefined);
    if (load === 'heavy_push') heavyPushIndices.push(idx);
    if (load === 'heavy_pull') heavyPullIndices.push(idx);
  });

  for (let i = 0; i < heavyPushIndices.length; i += 1) {
    for (let j = i + 1; j < heavyPushIndices.length; j += 1) {
      const a = heavyPushIndices[i];
      const b = heavyPushIndices[j];
      if (cyclicDistance(a, b, len) < 2) {
        const labelA = getCycleDayDisplayLabel(cycle, a).badge;
        const labelB = getCycleDayDisplayLabel(cycle, b).badge;
        warnings.push(
          `Séances Push lourdes consécutives (${labelA} et ${labelB}) : espace-les de 48–72 h.`,
        );
      }
    }
  }

  for (const pullIdx of heavyPullIndices) {
    const prevIdx = (pullIdx - 1 + len) % len;
    const prevSlot = cycle.slots[prevIdx];
    if (prevSlot?.kind === 'climbing' && !prevSlot.unavailable) {
      const pullLabel = getCycleDayDisplayLabel(cycle, pullIdx).badge;
      const climbLabel = getCycleDayDisplayLabel(cycle, prevIdx).badge;
      warnings.push(
        `Pull lourd (${pullLabel}) le lendemain du bloc (${climbLabel}) : risque sur poulies de doigts et coudes.`,
      );
    }
  }

  const hasStrainedClimbing = recentClimbingLogs.some(
    (log) =>
      log.fingersState === 'red' ||
      log.elbowsState === 'red' ||
      (log.dominantStyle === 'overhang_physical' && log.intensityRpe >= 9),
  );
  if (hasStrainedClimbing) {
    warnings.push(
      'Fatigue escalade marquée récemment : garde le tirage lourd et les doigts en vigilance.',
    );
  }

  return Array.from(new Set(warnings)).slice(0, 10);
}

export function optimizeTrainingCycle(
  cycle: TrainingCycle,
  templates: WorkoutTemplate[],
  recentClimbingLogs: ClimbingLog[],
  nowIso: string = new Date().toISOString(),
): TrainingCycle {
  const len = cycle.slots.length;
  const tplMap = new Map(templates.map((t) => [t.id, t]));

  const fixedIndices = new Set<number>();
  const climbingIndices = new Set<number>();
  const openIndices: number[] = [];

  const heavyPushes: CycleSlot[] = [];
  const heavyPulls: CycleSlot[] = [];
  const lightTemplates: CycleSlot[] = [];

  cycle.slots.forEach((slot, idx) => {
    if (slot.kind === 'climbing' || slot.unavailable) {
      fixedIndices.add(idx);
      if (slot.kind === 'climbing' && !slot.unavailable) {
        climbingIndices.add(idx);
      }
      return;
    }
    openIndices.push(idx);
    if (slot.kind === 'template') {
      const load = classifyTemplateLoad(slot.templateId ? tplMap.get(slot.templateId) : undefined);
      if (load === 'heavy_push') heavyPushes.push({ ...slot });
      else if (load === 'heavy_pull') heavyPulls.push({ ...slot });
      else lightTemplates.push({ ...slot });
    }
  });

  const placed = new Map<number, CycleSlot>();
  const usedOpen = new Set<number>();

  const pickBestOpen = (scorer: (idx: number) => number): number | null => {
    let bestIdx: number | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const idx of openIndices) {
      if (usedOpen.has(idx)) continue;
      const score = scorer(idx);
      if (score < bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    }
    return bestIdx;
  };

  // Place heavy Push sessions first, maximizing distance from other heavy pushes.
  for (const slot of heavyPushes) {
    const chosen = pickBestOpen((idx) => {
      let penalty = 0;
      for (const [otherIdx, otherSlot] of placed.entries()) {
        if (
          otherSlot.kind === 'template' &&
          classifyTemplateLoad(otherSlot.templateId ? tplMap.get(otherSlot.templateId) : undefined) ===
            'heavy_push'
        ) {
          const dist = cyclicDistance(idx, otherIdx, len);
          if (dist < 2) penalty += 1000;
          else if (dist === 2) penalty += 15;
          else penalty += Math.max(0, 5 - dist);
        }
      }
      if (climbingIndices.has((idx - 1 + len) % len)) penalty += 2;
      return penalty + idx * 0.05;
    });
    if (chosen !== null) {
      usedOpen.add(chosen);
      placed.set(chosen, slot);
    }
  }

  // Place heavy Pull sessions avoiding day right after climbing and spacing from other pulls.
  const hasStrainedClimbing = recentClimbingLogs.some(
    (log) => log.fingersState === 'red' || log.elbowsState === 'red',
  );
  for (const slot of heavyPulls) {
    const chosen = pickBestOpen((idx) => {
      let penalty = 0;
      if (climbingIndices.has((idx - 1 + len) % len)) {
        penalty += hasStrainedClimbing ? 1500 : 800;
      }
      if (climbingIndices.has((idx + 1) % len)) {
        penalty += 30;
      }
      for (const [otherIdx, otherSlot] of placed.entries()) {
        const dist = cyclicDistance(idx, otherIdx, len);
        if (dist === 1) {
          const load = classifyTemplateLoad(
            otherSlot.templateId ? tplMap.get(otherSlot.templateId) : undefined,
          );
          penalty += load === 'heavy_pull' ? 500 : 8;
        }
      }
      return penalty + idx * 0.05;
    });
    if (chosen !== null) {
      usedOpen.add(chosen);
      placed.set(chosen, slot);
    }
  }

  // Spread lighter/skill/abs/bonus templates across remaining open days.
  for (const slot of lightTemplates) {
    const chosen = pickBestOpen((idx) => {
      let penalty = 0;
      for (const [otherIdx] of placed.entries()) {
        if (cyclicDistance(idx, otherIdx, len) === 1) penalty += 10;
      }
      if (climbingIndices.has((idx - 1 + len) % len)) penalty += 4;
      return penalty - idx * 0.05;
    });
    if (chosen !== null) {
      usedOpen.add(chosen);
      placed.set(chosen, slot);
    }
  }

  const nextSlots: CycleSlot[] = cycle.slots.map((orig, idx) => {
    if (fixedIndices.has(idx)) {
      return { ...orig };
    }
    const assigned = placed.get(idx);
    if (assigned) {
      return {
        ...assigned,
        id: orig.id,
      };
    }
    return {
      id: orig.id,
      kind: 'rest',
    };
  });

  return {
    ...cycle,
    slots: nextSlots,
    updatedAt: nowIso,
  };
}

export interface TodayCycleInfo {
  dayIndex: number;
  slot: CycleSlot;
  template: WorkoutTemplate | undefined;
  sessionType: SessionType;
  label: string;
}

export function resolveTodayFromCycle(
  cycle: TrainingCycle,
  templates: WorkoutTemplate[],
  todayIso: string,
): TodayCycleInfo {
  const dayIndex = getCycleDayIndexForDate(cycle, todayIso);
  const slot = cycle.slots[dayIndex] ?? { id: 'day-1', kind: 'rest' as const };
  if (slot.unavailable) {
    return {
      dayIndex,
      slot,
      template: undefined,
      sessionType: 'rest',
      label: 'Indisponible',
    };
  }
  if (slot.kind === 'climbing') {
    return {
      dayIndex,
      slot,
      template: undefined,
      sessionType: 'climbing',
      label: 'Escalade (bloc)',
    };
  }
  if (slot.kind === 'rest') {
    return {
      dayIndex,
      slot,
      template: undefined,
      sessionType: 'rest',
      label: 'Repos',
    };
  }
  const tpl = slot.templateId ? templates.find((t) => t.id === slot.templateId) : undefined;
  return {
    dayIndex,
    slot,
    template: tpl,
    sessionType: tpl?.baseSessionType ?? 'bonus_6',
    label: tpl?.name ?? 'Séance libre',
  };
}
