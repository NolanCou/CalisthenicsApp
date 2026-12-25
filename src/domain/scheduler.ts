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

export interface ScheduleReplanChange {
  dayIndex: number;
  dayLabel: ScheduleDaySlot['dayLabel'];
  from: ScheduleDaySlot['sessionType'];
  to: ScheduleDaySlot['sessionType'];
}

export interface ReplanWeekParams {
  schedule: WeeklySchedule;
  dayIndex: number;
  newSessionType: ScheduleDaySlot['sessionType'];
  bonusEnabled: boolean;
  bonusModule: BonusModule;
  recentClimbingLogs: ClimbingLog[];
}

export function replanWeekAfterDayOverride(params: ReplanWeekParams): {
  schedule: WeeklySchedule;
  changes: ScheduleReplanChange[];
} {
  const {
    schedule,
    dayIndex,
    newSessionType,
    bonusEnabled,
    bonusModule,
    recentClimbingLogs,
  } = params;

  if (dayIndex < 0 || dayIndex > 6) {
    return { schedule, changes: [] };
  }

  const nextDays: ScheduleDaySlot[] = schedule.days.map((day) => ({ ...day }));
  const targetSlot = nextDays.find((day) => day.dayIndex === dayIndex);
  if (!targetSlot) {
    return { schedule, changes: [] };
  }

  // Lock the overridden day to the user's chosen session.
  targetSlot.sessionType = newSessionType;
  targetSlot.lockedByUser = true;
  targetSlot.unavailable = false;
  if (newSessionType === 'bonus_6') {
    targetSlot.bonusModule = bonusModule;
  } else {
    delete targetSlot.bonusModule;
  }
  targetSlot.rationale =
    newSessionType === 'rest'
      ? 'Repos choisi manuellement — semaine rééquilibrée.'
      : 'Séance choisie manuellement — reste de la semaine adapté.';

  // Past days (0..dayIndex-1) stay intact; future locked climbing/unavailable days stay intact.
  const lockedSessionTypes = new Set<ScheduleDaySlot['sessionType']>();
  const climbingSet = new Set<number>();
  const futureOpenDays: number[] = [];

  for (const slot of nextDays) {
    if (slot.sessionType === 'climbing') {
      climbingSet.add(slot.dayIndex);
    }
    if (slot.dayIndex <= dayIndex) {
      lockedSessionTypes.add(slot.sessionType);
    } else if (slot.sessionType === 'climbing' || slot.unavailable) {
      lockedSessionTypes.add(slot.sessionType);
    } else {
      futureOpenDays.push(slot.dayIndex);
    }
  }

  // Determine which core sessions still need to be placed in future open days.
  const coreOrder: ScheduleDaySlot['sessionType'][] = [
    'push_1_planche_hspu',
    'pull_force_mu',
    'push_2_planche_dips',
  ];
  const remainingToPlace = coreOrder.filter((type) => !lockedSessionTypes.has(type));
  const shouldPlaceBonus = bonusEnabled && !lockedSessionTypes.has('bonus_6');

  // Clear future open days first before optimal reassignment.
  const assigned = new Map<number, ScheduleDaySlot['sessionType']>();
  for (const slot of nextDays) {
    if (!futureOpenDays.includes(slot.dayIndex)) {
      assigned.set(slot.dayIndex, slot.sessionType);
    }
  }

  const fixedPushDays = (type: ScheduleDaySlot['sessionType']) =>
    nextDays
      .filter((slot) => !futureOpenDays.includes(slot.dayIndex) && slot.sessionType === type)
      .map((slot) => slot.dayIndex);

  let bestAssignment = new Map<number, ScheduleDaySlot['sessionType']>();
  let bestScore = Number.POSITIVE_INFINITY;

  const permute = (
    idx: number,
    usedOpen: Set<number>,
    current: Map<number, ScheduleDaySlot['sessionType']>,
  ) => {
    if (idx === remainingToPlace.length) {
      let score = 0;
      const push1Days = [
        ...fixedPushDays('push_1_planche_hspu'),
        ...Array.from(current.entries())
          .filter(([, t]) => t === 'push_1_planche_hspu')
          .map(([d]) => d),
      ];
      const push2Days = [
        ...fixedPushDays('push_2_planche_dips'),
        ...Array.from(current.entries())
          .filter(([, t]) => t === 'push_2_planche_dips')
          .map(([d]) => d),
      ];
      const pullDays = [
        ...fixedPushDays('pull_force_mu'),
        ...Array.from(current.entries())
          .filter(([, t]) => t === 'pull_force_mu')
          .map(([d]) => d),
      ];

      for (const p1 of push1Days) {
        for (const p2 of push2Days) {
          const dist = cyclicDistance(p1, p2);
          if (dist < 2) score += 1000;
          else if (dist === 2) score += 12;
        }
      }

      for (const pull of pullDays) {
        if (climbingSet.has((pull + 6) % 7)) score += 800;
        if (climbingSet.has((pull + 1) % 7)) score += 35;
      }

      // Slight preference for spreading sessions cleanly across available days.
      const scheduledDays = Array.from(current.keys()).sort((a, b) => a - b);
      for (let i = 1; i < scheduledDays.length; i += 1) {
        if (scheduledDays[i] - scheduledDays[i - 1] === 1) {
          score += 6;
        }
      }
      // Prefer placing unscheduled core sessions slightly earlier than Sunday.
      for (const d of scheduledDays) {
        score += d * 0.25;
      }

      if (score < bestScore) {
        bestScore = score;
        bestAssignment = new Map(current);
      }
      return;
    }

    const sessionType = remainingToPlace[idx];
    if (usedOpen.size === futureOpenDays.length) {
      // No more open slots available; leave remaining unplaced cleanly.
      permute(remainingToPlace.length, usedOpen, current);
      return;
    }
    for (const openIdx of futureOpenDays) {
      if (usedOpen.has(openIdx)) continue;
      usedOpen.add(openIdx);
      current.set(openIdx, sessionType);
      permute(idx + 1, usedOpen, current);
      current.delete(openIdx);
      usedOpen.delete(openIdx);
    }
  };

  permute(0, new Set<number>(), new Map());

  for (const openIdx of futureOpenDays) {
    const slot = nextDays.find((day) => day.dayIndex === openIdx);
    if (!slot) continue;
    const assignedType = bestAssignment.get(openIdx) ?? 'rest';
    slot.sessionType = assignedType;
    slot.lockedByUser = false;
    delete slot.bonusModule;
    slot.rationale =
      assignedType === 'rest'
        ? 'Repos placé automatiquement après ton ajustement.'
        : 'Replacé automatiquement pour préserver ta récupération.';
    assigned.set(openIdx, assignedType);
  }

  // Place Bonus #6 on the best remaining rest day if enabled and ≥ 1 rest day remains.
  if (shouldPlaceBonus) {
    const restCandidates = futureOpenDays.filter((idx) => assigned.get(idx) === 'rest');
    const totalRestAllDays = nextDays.filter((day) => day.sessionType === 'rest').length;
    if (restCandidates.length > 0 && totalRestAllDays - 1 >= 1) {
      const sorted = [...restCandidates].sort((a, b) => {
        const scoreDay = (d: number) => {
          let p = 0;
          if (climbingSet.has((d + 6) % 7)) p += 15;
          if (assigned.get((d + 6) % 7) === 'pull_force_mu') p += 8;
          return p - d * 0.2;
        };
        return scoreDay(a) - scoreDay(b);
      });
      const bonusSlot = nextDays.find((day) => day.dayIndex === sorted[0]);
      if (bonusSlot) {
        bonusSlot.sessionType = 'bonus_6';
        bonusSlot.bonusModule = bonusModule;
        bonusSlot.rationale = defaultRationaleForSession('bonus_6', false);
      }
    }
  }

  const changes: ScheduleReplanChange[] = [];
  for (let i = 0; i < 7; i += 1) {
    const before = schedule.days[i];
    const after = nextDays[i];
    if (before && after && before.sessionType !== after.sessionType) {
      changes.push({
        dayIndex: after.dayIndex,
        dayLabel: after.dayLabel,
        from: before.sessionType,
        to: after.sessionType,
      });
    }
  }

  const warnings = validateWeeklySchedule(nextDays, recentClimbingLogs);
  return {
    schedule: {
      ...schedule,
      days: nextDays,
      warnings,
      updatedAt: new Date().toISOString(),
    },
    changes,
  };
}

