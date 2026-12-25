import type {
  BonusModule,
  ClimbingLog,
  ScheduleDaySlot,
  WeeklySchedule,
} from './schemas.js';

const DAY_LABELS: readonly ScheduleDaySlot['dayLabel'][] = [
  'Lun',
  'Mar',
  'Mer',
  'Jeu',
  'Ven',
  'Sam',
  'Dim',
];

function cyclicDistance(dayA: number, dayB: number): number {
  const forward = (dayA - dayB + 7) % 7;
  const backward = (dayB - dayA + 7) % 7;
  return Math.min(forward, backward);
}

function defaultRationaleForSession(
  sessionType: ScheduleDaySlot['sessionType'],
  unavailable: boolean,
): string {
  if (unavailable) {
    return 'Journée indisponible — repos forcé.';
  }
  switch (sessionType) {
    case 'push_1_planche_hspu':
      return 'Push #1 (Planche force + HSPU) espacé du Push #2.';
    case 'push_2_planche_dips':
      return 'Push #2 (Planche dynamique + Dips lestés) espacé ≥ 48 h du Push #1.';
    case 'pull_force_mu':
      return 'Pull Force & MU placé à distance du bloc escalade.';
    case 'climbing':
      return 'Séance de bloc escalade — zéro lesté le jour même.';
    case 'bonus_6':
      return 'Bonus #6 optionnel (Front Lever contrôlé + module).';
    case 'rest':
      return 'Repos complet pour la récupération tendineuse.';
  }
}

export function validateWeeklySchedule(
  days: ScheduleDaySlot[],
  recentClimbingLogs: ClimbingLog[],
): string[] {
  const warnings: string[] = [];
  const byIndex = new Map<number, ScheduleDaySlot>(days.map((day) => [day.dayIndex, day]));

  const restDays = days.filter((day) => day.sessionType === 'rest');
  if (restDays.length < 1) {
    warnings.push(
      'Aucun jour de repos complet prévu : garde au moins 1 jour off pour les tendons.',
    );
  }

  const push1Days = days.filter((day) => day.sessionType === 'push_1_planche_hspu');
  const push2Days = days.filter((day) => day.sessionType === 'push_2_planche_dips');
  for (const p1 of push1Days) {
    for (const p2 of push2Days) {
      if (cyclicDistance(p1.dayIndex, p2.dayIndex) < 2) {
        warnings.push(
          `Push #1 (${p1.dayLabel}) et Push #2 (${p2.dayLabel}) sont consécutifs : espace-les de 48–72 h.`,
        );
      }
    }
  }

  for (let i = 0; i < 7; i += 1) {
    const slot = byIndex.get(i);
    const prevSlot = byIndex.get((i + 6) % 7);
    if (slot?.sessionType === 'pull_force_mu' && prevSlot?.sessionType === 'climbing') {
      warnings.push(
        `Pull Force & MU (${slot.dayLabel}) placé le lendemain du bloc (${prevSlot.dayLabel}) : risque sur poulies de doigts et coudes.`,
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

export interface GenerateWeeklyScheduleParams {
  weekStartDate: string;
  climbingDayIndices: number[];
  unavailableDayIndices: number[];
  bonusEnabled: boolean;
  bonusModule: BonusModule;
  recentClimbingLogs: ClimbingLog[];
  existingDays?: ScheduleDaySlot[];
  ownerId: string;
}

export function generateWeeklySchedule(params: GenerateWeeklyScheduleParams): WeeklySchedule {
  const {
    weekStartDate,
    climbingDayIndices,
    unavailableDayIndices,
    bonusEnabled,
    bonusModule,
    recentClimbingLogs,
    ownerId,
  } = params;

  const validClimbing = climbingDayIndices.filter((idx) => idx >= 0 && idx <= 6);
  const climbingSet = new Set<number>(validClimbing);

  const unavailableSet = new Set<number>(
    unavailableDayIndices.filter((idx) => idx >= 0 && idx <= 6 && !climbingSet.has(idx)),
  );

  const openDays: number[] = [];
  for (let i = 0; i < 7; i += 1) {
    if (!climbingSet.has(i) && !unavailableSet.has(i)) {
      openDays.push(i);
    }
  }

  let bestPlacement: { p1: number; pull: number; p2: number; score: number } | null = null;

  if (openDays.length >= 3) {
    for (const p1 of openDays) {
      for (const pull of openDays) {
        if (pull === p1) continue;
        for (const p2 of openDays) {
          if (p2 === p1 || p2 === pull) continue;

          let penalty = 0;
          const pushGap = cyclicDistance(p1, p2);
          if (pushGap < 2) {
            penalty += 1000;
          } else if (pushGap === 2) {
            penalty += 12;
          }

          const pullAfterClimb = climbingSet.has((pull + 6) % 7);
          if (pullAfterClimb) {
            penalty += 800;
          }

          const pullBeforeClimb = climbingSet.has((pull + 1) % 7);
          if (pullBeforeClimb) {
            penalty += 35;
          }

          if (p1 > p2) {
            penalty += 8;
          }

          // Slightly prefer placing Push #1 early in the week for fresh CNS quality.
          penalty += p1 * 0.5;
          // Prefer a slight buffer between Push #1 and Pull if possible when spacing allows.
          if (cyclicDistance(p1, pull) === 1 && p1 < pull) {
            penalty += 0.2;
          }

          if (bestPlacement === null || penalty < bestPlacement.score) {
            bestPlacement = { p1, pull, p2, score: penalty };
          }
        }
      }
    }
  }

  const assigned = new Map<number, ScheduleDaySlot['sessionType']>();
  for (const idx of climbingSet) {
    assigned.set(idx, 'climbing');
  }
  for (const idx of unavailableSet) {
    assigned.set(idx, 'rest');
  }

  if (bestPlacement) {
    assigned.set(bestPlacement.p1, 'push_1_planche_hspu');
    assigned.set(bestPlacement.pull, 'pull_force_mu');
    assigned.set(bestPlacement.p2, 'push_2_planche_dips');
  } else {
    const fallbackOrder: ScheduleDaySlot['sessionType'][] = [
      'push_1_planche_hspu',
      'pull_force_mu',
      'push_2_planche_dips',
    ];
    openDays.forEach((dayIdx, idx) => {
      if (idx < fallbackOrder.length) {
        assigned.set(dayIdx, fallbackOrder[idx]);
      }
    });
  }

  const remainingOpen = openDays.filter((dayIdx) => !assigned.has(dayIdx));
  let bonusDayIndex: number | null = null;

  // Guarantee at least 1 rest day overall (including unavailable days as rest).
  const totalRestIfBonusPlaced = remainingOpen.length - 1 + unavailableSet.size;
  if (bonusEnabled && remainingOpen.length > 0 && totalRestIfBonusPlaced >= 1) {
    const scoredBonus = [...remainingOpen].sort((a, b) => {
      const scoreDay = (idx: number) => {
        let penalty = 0;
        if (climbingSet.has((idx + 6) % 7)) penalty += 15;
        if (assigned.get((idx + 6) % 7) === 'pull_force_mu') penalty += 8;
        if (assigned.get((idx + 1) % 7) === 'pull_force_mu') penalty += 5;
        // Prefer end-of-week slot (e.g. Dim) for clean complementary Bonus #6.
        return penalty - idx * 0.2;
      };
      return scoreDay(a) - scoreDay(b);
    });
    bonusDayIndex = scoredBonus[0];
    assigned.set(bonusDayIndex, 'bonus_6');
  }

  const days: ScheduleDaySlot[] = [];
  for (let i = 0; i < 7; i += 1) {
    const unavailable = unavailableSet.has(i);
    const sessionType: ScheduleDaySlot['sessionType'] = assigned.get(i) ?? 'rest';
    const isClimbing = sessionType === 'climbing';
    const slot: ScheduleDaySlot = {
      dayIndex: i,
      dayLabel: DAY_LABELS[i],
      sessionType,
      lockedByUser: isClimbing,
      unavailable,
      ...(sessionType === 'bonus_6' ? { bonusModule } : {}),
      rationale: defaultRationaleForSession(sessionType, unavailable),
    };
    days.push(slot);
  }

  const warnings = validateWeeklySchedule(days, recentClimbingLogs);

  return {
    id: `week-${weekStartDate}`,
    ownerId,
    weekStartDate,
    days,
    warnings,
    updatedAt: new Date().toISOString(),
  };
}

export function swapScheduleDays(
  schedule: WeeklySchedule,
  dayIndexA: number,
  dayIndexB: number,
): WeeklySchedule {
  if (
    dayIndexA === dayIndexB ||
    dayIndexA < 0 ||
    dayIndexA > 6 ||
    dayIndexB < 0 ||
    dayIndexB > 6
  ) {
    return {
      ...schedule,
      warnings: validateWeeklySchedule(schedule.days, []),
    };
  }

  const copy = schedule.days.map((day) => ({ ...day }));
  const posA = copy.findIndex((day) => day.dayIndex === dayIndexA);
  const posB = copy.findIndex((day) => day.dayIndex === dayIndexB);
  if (posA === -1 || posB === -1) {
    return schedule;
  }

  const slotA = copy[posA];
  const slotB = copy[posB];

  copy[posA] = {
    dayIndex: slotA.dayIndex,
    dayLabel: slotA.dayLabel,
    sessionType: slotB.sessionType,
    lockedByUser: slotB.lockedByUser,
    unavailable: slotB.unavailable,
    ...(slotB.bonusModule ? { bonusModule: slotB.bonusModule } : {}),
    rationale: defaultRationaleForSession(slotB.sessionType, slotB.unavailable),
  };

  copy[posB] = {
    dayIndex: slotB.dayIndex,
    dayLabel: slotB.dayLabel,
    sessionType: slotA.sessionType,
    lockedByUser: slotA.lockedByUser,
    unavailable: slotA.unavailable,
    ...(slotA.bonusModule ? { bonusModule: slotA.bonusModule } : {}),
    rationale: defaultRationaleForSession(slotA.sessionType, slotA.unavailable),
  };

  const warnings = validateWeeklySchedule(copy, []);
  return {
    ...schedule,
    days: copy,
    warnings,
    updatedAt: new Date().toISOString(),
  };
}
