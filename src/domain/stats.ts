import type {
  AiHistoryEntry,
  AiVideoAnalysisResult,
  ClimbingLog,
  Exercise,
  PersonalRecord,
  TendonCheckin,
  WorkoutSession,
} from './schemas.js';

export interface TopExerciseStat {
  exerciseId: string;
  name: string;
  setsCount: number;
  sessionsCount: number;
}

export interface FunEquivalentStat {
  id: string;
  label: string;
  valueText: string;
  detail: string;
}

export interface MilestoneBadgeStat {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  progressPercent: number;
  currentLabel: string;
  targetLabel: string;
}

export interface LifetimeStatsResult {
  totalTrainingHours: number;
  streetHours: number;
  climbingHours: number;
  avgSessionDurationMin: number;
  totalSessionsCount: number;
  streetSessionsCount: number;
  climbingSessionsCount: number;
  totalWorkingSets: number;
  cleanSetsCount: number;
  cleanRatePercent: number;
  totalRepsCompleted: number;
  totalIsometricSeconds: number;
  totalAddedTonnageKg: number;
  uniqueExercisesPracticed: number;
  topExercises: TopExerciseStat[];
  weeklyStreakCount: number;
  activeDaysLast30: number;
  distribution: {
    pushSessions: number;
    pullSessions: number;
    bonusSessions: number;
    climbingSessions: number;
  };
  formChecksCount: number;
  cleanVerdictsCount: number;
  avgFormScore: number;
  funEquivalents: FunEquivalentStat[];
  milestones: MilestoneBadgeStat[];
}

function getIsoWeekKey(dateStr: string): string {
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return 'invalid';
  const copy = new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
  const day = copy.getUTCDay() || 7;
  copy.setUTCDate(copy.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(copy.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((copy.getTime() - yearStart.getTime()) / 86_400_000) + 1) / 7);
  return `${copy.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function estimateSessionDurationMin(session: WorkoutSession): number {
  if (session.durationMin && session.durationMin >= 5 && session.durationMin <= 360) {
    return session.durationMin;
  }
  if (session.startedAt && session.completedAt) {
    const diffMs = new Date(session.completedAt).getTime() - new Date(session.startedAt).getTime();
    const diffMin = Math.round(diffMs / 60_000);
    if (diffMin >= 15 && diffMin <= 210) {
      return diffMin;
    }
  }
  return session.sessionType === 'bonus_6' ? 50 : 75;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function formatSecHuman(totalSec: number): string {
  if (totalSec < 60) return `${totalSec} s`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return secs === 0 ? `${mins} min` : `${mins} min ${secs} s`;
}

function buildMilestone(params: {
  id: string;
  title: string;
  description: string;
  current: number;
  target: number;
  unit: string;
}): MilestoneBadgeStat {
  const { id, title, description, current, target, unit } = params;
  const pct = target > 0 ? Math.max(0, Math.min(100, Math.round((current / target) * 100))) : 0;
  return {
    id,
    title,
    description,
    unlocked: current >= target,
    progressPercent: pct,
    currentLabel: `${round1(current)} ${unit}`.trim(),
    targetLabel: `${target} ${unit}`.trim(),
  };
}

export function computeLifetimeStats(params: {
  sessions: WorkoutSession[];
  climbingLogs: ClimbingLog[];
  tendonCheckins: TendonCheckin[];
  personalRecords: PersonalRecord[];
  aiHistory: AiHistoryEntry[];
  catalog: Exercise[];
  nowIso?: string;
}): LifetimeStatsResult {
  const {
    sessions,
    climbingLogs,
    tendonCheckins,
    personalRecords,
    aiHistory,
    catalog,
    nowIso = new Date().toISOString(),
  } = params;

  const catalogMap = new Map<string, Exercise>(catalog.map((ex) => [ex.id, ex]));
  const completedSessions = sessions.filter((s) => Boolean(s.completedAt));

  let streetMinutes = 0;
  let totalWorkingSets = 0;
  let cleanSetsCount = 0;
  let totalRepsCompleted = 0;
  let totalIsometricSeconds = 0;
  let totalAddedTonnageKg = 0;
  let pullRepsTotal = 0;

  let pushSessions = 0;
  let pullSessions = 0;
  let bonusSessions = 0;

  const exerciseSetsCount = new Map<string, number>();
  const exerciseSessionIds = new Map<string, Set<string>>();
  const activeDayKeys = new Set<string>();
  const activeWeekKeys = new Set<string>();

  const nowMs = new Date(nowIso).getTime();
  const thirtyDaysAgoMs = nowMs - 30 * 86_400_000;

  for (const session of completedSessions) {
    streetMinutes += estimateSessionDurationMin(session);
    const dayKey = (session.completedAt ?? session.scheduledDate).slice(0, 10);
    activeDayKeys.add(dayKey);
    activeWeekKeys.add(getIsoWeekKey(session.completedAt ?? session.scheduledDate));

    if (session.sessionType === 'push_1_planche_hspu' || session.sessionType === 'push_2_planche_dips') {
      pushSessions += 1;
    } else if (session.sessionType === 'pull_force_mu') {
      pullSessions += 1;
    } else if (session.sessionType === 'bonus_6') {
      bonusSessions += 1;
    }

    for (const block of session.exercises) {
      const exercise = catalogMap.get(block.exerciseId);
      const metricType = exercise?.metricType ?? 'bw_reps';
      const isPullExercise =
        exercise?.category === 'weighted_pullup' || exercise?.category === 'muscle_up';

      for (const set of block.sets) {
        if (set.isWarmup || !set.completedAt) continue;
        totalWorkingSets += 1;
        if (set.isClean) cleanSetsCount += 1;

        const repsOrSec = set.actualRepsOrSec ?? set.targetRepsOrSec;
        const loadKg = set.actualLoadKg ?? set.targetLoadKg;

        if (metricType === 'isometric_sec') {
          totalIsometricSeconds += repsOrSec;
        } else {
          totalRepsCompleted += repsOrSec;
          if (isPullExercise) {
            pullRepsTotal += repsOrSec;
          }
          if (loadKg > 0) {
            totalAddedTonnageKg += loadKg * repsOrSec;
          }
        }

        exerciseSetsCount.set(block.exerciseId, (exerciseSetsCount.get(block.exerciseId) ?? 0) + 1);
        const sessSet = exerciseSessionIds.get(block.exerciseId) ?? new Set<string>();
        sessSet.add(session.id);
        exerciseSessionIds.set(block.exerciseId, sessSet);
      }
    }
  }

  let climbingMinutes = 0;
  for (const log of climbingLogs) {
    climbingMinutes += log.durationMin;
    activeDayKeys.add(log.loggedAt.slice(0, 10));
    activeWeekKeys.add(getIsoWeekKey(log.loggedAt));
  }

  // Count active days strictly in the last 30 days
  let activeDaysLast30 = 0;
  for (const key of activeDayKeys) {
    const ms = new Date(`${key}T12:00:00.000Z`).getTime();
    if (!Number.isNaN(ms) && ms >= thirtyDaysAgoMs && ms <= nowMs + 86_400_000) {
      activeDaysLast30 += 1;
    }
  }

  // Calculate consecutive active weeks up to current/previous week
  let weeklyStreakCount = 0;
  if (activeWeekKeys.size > 0) {
    const cursor = new Date(nowMs);
    const currentKey = getIsoWeekKey(cursor.toISOString());
    if (!activeWeekKeys.has(currentKey)) {
      cursor.setUTCDate(cursor.getUTCDate() - 7);
    }
    while (activeWeekKeys.has(getIsoWeekKey(cursor.toISOString())) && weeklyStreakCount < 104) {
      weeklyStreakCount += 1;
      cursor.setUTCDate(cursor.getUTCDate() - 7);
    }
  }

  // Top 5 exercises practiced
  const topExercises: TopExerciseStat[] = Array.from(exerciseSetsCount.entries())
    .map(([exerciseId, setsCount]) => ({
      exerciseId,
      name: catalogMap.get(exerciseId)?.shortName ?? catalogMap.get(exerciseId)?.name ?? exerciseId,
      setsCount,
      sessionsCount: exerciseSessionIds.get(exerciseId)?.size ?? 0,
    }))
    .sort((a, b) => b.setsCount - a.setsCount)
    .slice(0, 5);

  // Video form checks stats from AI history
  const videoEntries = aiHistory.filter((entry) => entry.kind === 'video');
  let cleanVerdictsCount = 0;
  let scoreSum = 0;
  let scoredCount = 0;
  for (const entry of videoEntries) {
    try {
      const parsed = JSON.parse(entry.structuredResultJson) as Partial<AiVideoAnalysisResult>;
      if (parsed.verdict === 'clean') {
        cleanVerdictsCount += 1;
        scoreSum += 92;
        scoredCount += 1;
      } else if (parsed.verdict === 'borderline') {
        scoreSum += 70;
        scoredCount += 1;
      } else if (parsed.verdict === 'no_rep') {
        scoreSum += 45;
        scoredCount += 1;
      }
    } catch {
      // Ignore malformed legacy entry JSON
    }
  }

  const streetHours = round1(streetMinutes / 60);
  const climbingHours = round1(climbingMinutes / 60);
  const totalTrainingHours = round1((streetMinutes + climbingMinutes) / 60);
  const totalSessionsCount = completedSessions.length + climbingLogs.length;
  const avgSessionDurationMin =
    totalSessionsCount > 0 ? Math.round((streetMinutes + climbingMinutes) / totalSessionsCount) : 0;
  const cleanRatePercent =
    totalWorkingSets > 0 ? Math.round((cleanSetsCount / totalWorkingSets) * 100) : 0;
  const avgFormScore = scoredCount > 0 ? Math.round(scoreSum / scoredCount) : 0;

  // Fun, tangible equivalents
  const carsLifted = round1(totalAddedTonnageKg / 1200);
  const pianosLifted = round1(totalAddedTonnageKg / 350);
  const metersPulled = Math.round(pullRepsTotal * 0.65);
  const eiffelPct = round1((metersPulled / 330) * 100);
  const climbingWallsEst = Math.round(climbingHours * 18);

  const funEquivalents: FunEquivalentStat[] = [
    {
      id: 'fun-tonnage',
      label: 'Tonnage lesté cumulé',
      valueText:
        totalAddedTonnageKg >= 1200
          ? `${carsLifted} voiture${carsLifted >= 2 ? 's' : ''}`
          : `${pianosLifted} piano${pianosLifted >= 2 ? 's' : ''} à queue`,
      detail: `${Math.round(totalAddedTonnageKg).toLocaleString('fr-FR')} kg soulevés à la ceinture (hors poids de corps).`,
    },
    {
      id: 'fun-pull-climb',
      label: 'Dénivelé en traction',
      valueText: `${metersPulled} m`,
      detail:
        metersPulled >= 330
          ? `Soit ${round1(metersPulled / 330)}× la tour Eiffel hissée à la force des bras.`
          : `Soit ${eiffelPct} % d’une tour Eiffel (${pullRepsTotal} reps de tirage).`,
    },
    {
      id: 'fun-iso',
      label: 'Gravité défiée (isométrie)',
      valueText: formatSecHuman(totalIsometricSeconds),
      detail: 'Temps cumulé en Planche, Handstand et Front Lever contrôlé.',
    },
    {
      id: 'fun-climbing',
      label: 'Temps sur le mur',
      valueText: `${climbingHours} h`,
      detail: `Environ ${climbingWallsEst} blocs ou voies équivalentes enregistrés.`,
    },
  ];

  // Unlockable milestones & badges
  const strictPrCount = personalRecords.filter((pr) => pr.isStrict).length;
  const milestones: MilestoneBadgeStat[] = [
    buildMilestone({
      id: 'badge-hours-10',
      title: 'Régularité d’acier',
      description: 'Cumuler 10 heures de Street & Escalade.',
      current: totalTrainingHours,
      target: 10,
      unit: 'h',
    }),
    buildMilestone({
      id: 'badge-hours-50',
      title: 'Machine de guerre',
      description: 'Atteindre 50 heures cumulées d’entraînement.',
      current: totalTrainingHours,
      target: 50,
      unit: 'h',
    }),
    buildMilestone({
      id: 'badge-tonnage-5k',
      title: 'Ceinture en feu',
      description: 'Soulever 5 000 kg de lest cumulé.',
      current: Math.round(totalAddedTonnageKg),
      target: 5000,
      unit: 'kg',
    }),
    buildMilestone({
      id: 'badge-iso-300',
      title: 'Zéro gravité',
      description: 'Tenir 300 s (5 min) en isométrie pure.',
      current: totalIsometricSeconds,
      target: 300,
      unit: 's',
    }),
    buildMilestone({
      id: 'badge-checkins-10',
      title: 'Tendons blindés',
      description: 'Réaliser 10 check-ins de vigilance articulaire.',
      current: tendonCheckins.length,
      target: 10,
      unit: 'check-ins',
    }),
    buildMilestone({
      id: 'badge-strict-pr-5',
      title: 'École du Clean',
      description: 'Valider 5 records stricts propres (ou vidéos vérifiées).',
      current: strictPrCount,
      target: 5,
      unit: 'PR stricts',
    }),
  ];

  return {
    totalTrainingHours,
    streetHours,
    climbingHours,
    avgSessionDurationMin,
    totalSessionsCount,
    streetSessionsCount: completedSessions.length,
    climbingSessionsCount: climbingLogs.length,
    totalWorkingSets,
    cleanSetsCount,
    cleanRatePercent,
    totalRepsCompleted,
    totalIsometricSeconds,
    totalAddedTonnageKg: Math.round(totalAddedTonnageKg),
    uniqueExercisesPracticed: exerciseSetsCount.size,
    topExercises,
    weeklyStreakCount,
    activeDaysLast30,
    distribution: {
      pushSessions,
      pullSessions,
      bonusSessions,
      climbingSessions: climbingLogs.length,
    },
    formChecksCount: videoEntries.length,
    cleanVerdictsCount,
    avgFormScore,
    funEquivalents,
    milestones,
  };
}
