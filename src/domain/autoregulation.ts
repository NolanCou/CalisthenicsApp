import type {
  AthleteProfile,
  ClimbingLog,
  ReadinessMode,
  TendonCheckin,
  TendonZone,
  TrafficLight,
} from './schemas.js';

const HOURS_36_MS = 36 * 60 * 60 * 1000;
const DAYS_28_MS = 28 * 24 * 60 * 60 * 1000;

const TENDON_ZONE_LABELS: Record<TendonZone, string> = {
  anterior_shoulders: 'épaules antérieures',
  elbows_biceps: 'coudes / tendon biceps',
  wrists: 'poignets',
  fingers_forearms: 'poulies de doigts / avant-bras',
};

export interface CheckinModeInput {
  energyScore: number;
  anteriorShoulders: TrafficLight;
  elbowsBiceps: TrafficLight;
  wrists: TrafficLight;
  fingersForearms: TrafficLight;
}

export interface CheckinModeResult {
  computedMode: ReadinessMode;
  adjustmentSummary: string;
  volumeMultiplier: number;
  intensityMultiplier: number;
  shouldProtectPull: boolean;
  suggestedAvoidTendons: TendonZone[];
}

export interface ZoneTrafficSummary {
  current: TrafficLight;
  consecutiveYellowOrRed: number;
  alertTriggered: boolean;
  history: { date: string; state: TrafficLight }[];
}

export interface TendonTrafficLightResult {
  zones: Record<TendonZone, ZoneTrafficSummary>;
  activeAlerts: { zone: TendonZone; message: string }[];
}

export interface DeloadEvaluation {
  shouldRecommendDeload: boolean;
  weeksUntilDue: number;
  message: string;
}

function parseTimestamp(iso: string | undefined): number {
  if (!iso) {
    return Date.now();
  }
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? Date.now() : parsed;
}

export function computeCheckinMode(
  input: CheckinModeInput,
  recentClimbingLogs: ClimbingLog[],
  nowIso?: string,
): CheckinModeResult {
  const nowMs = parseTimestamp(nowIso);
  const zoneStates: Array<[TendonZone, TrafficLight]> = [
    ['anterior_shoulders', input.anteriorShoulders],
    ['elbows_biceps', input.elbowsBiceps],
    ['wrists', input.wrists],
    ['fingers_forearms', input.fingersForearms],
  ];

  const redZones = zoneStates.filter(([, state]) => state === 'red').map(([zone]) => zone);
  const yellowZones = zoneStates.filter(([, state]) => state === 'yellow').map(([zone]) => zone);
  const avoidSet = new Set<TendonZone>([...redZones, ...yellowZones]);

  let hasRecentOverhangImpact = false;
  let hasRecentClimbingRed = false;

  for (const log of recentClimbingLogs) {
    const logMs = Date.parse(log.loggedAt);
    if (Number.isNaN(logMs)) {
      continue;
    }
    const elapsed = nowMs - logMs;
    if (elapsed < 0 || elapsed > HOURS_36_MS) {
      continue;
    }

    const isHighImpactOverhang =
      log.dominantStyle === 'overhang_physical' &&
      (log.intensityRpe >= 7 || log.fingersState !== 'green' || log.elbowsState !== 'green');

    if (isHighImpactOverhang) {
      hasRecentOverhangImpact = true;
      if (log.fingersState !== 'green') {
        avoidSet.add('fingers_forearms');
      }
      if (log.elbowsState !== 'green') {
        avoidSet.add('elbows_biceps');
      }
      if (log.fingersState === 'red' || log.elbowsState === 'red') {
        hasRecentClimbingRed = true;
      }
    }
  }

  const shouldProtectPull = hasRecentOverhangImpact;
  const suggestedAvoidTendons = Array.from(avoidSet);

  if (
    redZones.length > 0 ||
    input.energyScore <= 1 ||
    (yellowZones.length >= 2 && input.energyScore <= 2) ||
    hasRecentClimbingRed
  ) {
    const reasons: string[] = [];
    if (redZones.length > 0) {
      reasons.push(`alerte rouge (${redZones.map((z) => TENDON_ZONE_LABELS[z]).join(', ')})`);
    }
    if (hasRecentClimbingRed) {
      reasons.push('bloc dévers récent avec doigts/coudes au rouge');
    }
    if (input.energyScore <= 1) {
      reasons.push('énergie très basse');
    } else if (yellowZones.length >= 2 && input.energyScore <= 2) {
      reasons.push('plusieurs zones jaunes et énergie basse');
    }

    return {
      computedMode: 'protection',
      adjustmentSummary: `Mode protection activé (${reasons.join(' ; ')}) : volume -25 %, intensité -12 % et variantes douces.`,
      volumeMultiplier: 0.75,
      intensityMultiplier: 0.88,
      shouldProtectPull,
      suggestedAvoidTendons,
    };
  }

  if (
    redZones.length === 0 &&
    yellowZones.length === 0 &&
    input.energyScore >= 4 &&
    !shouldProtectPull
  ) {
    return {
      computedMode: 'full_send',
      adjustmentSummary: 'Tous les voyants verts et énergie élevée — séance complète autorisée à RPE ≤ 8,5.',
      volumeMultiplier: 1.0,
      intensityMultiplier: 1.0,
      shouldProtectPull: false,
      suggestedAvoidTendons: [],
    };
  }

  const standardNotes: string[] = [];
  if (shouldProtectPull) {
    standardNotes.push('bloc dévers récent (< 36 h) : tirage lourd protégé');
  }
  if (yellowZones.length > 0) {
    standardNotes.push(`vigilance ${yellowZones.map((z) => TENDON_ZONE_LABELS[z]).join(', ')}`);
  }
  if (input.energyScore <= 3) {
    standardNotes.push('énergie modérée');
  }

  return {
    computedMode: 'standard',
    adjustmentSummary:
      standardNotes.length > 0
        ? `Mode standard calibré (${standardNotes.join(' ; ')}) : exécution stricte et marge technique.`
        : 'Mode standard calibré : volume nominal et qualité stricte.',
    volumeMultiplier: shouldProtectPull ? 0.9 : 1.0,
    intensityMultiplier: shouldProtectPull ? 0.93 : 0.97,
    shouldProtectPull,
    suggestedAvoidTendons,
  };
}

function getCheckinStateForZone(checkin: TendonCheckin, zone: TendonZone): TrafficLight {
  switch (zone) {
    case 'anterior_shoulders':
      return checkin.anteriorShoulders;
    case 'elbows_biceps':
      return checkin.elbowsBiceps;
    case 'wrists':
      return checkin.wrists;
    case 'fingers_forearms':
      return checkin.fingersForearms;
  }
}

export function deduplicateByCalendarDay<T extends { loggedAt: string }>(items: T[]): T[] {
  const byDay = new Map<string, T>();
  for (const item of items) {
    const dayKey = item.loggedAt.slice(0, 10);
    const existing = byDay.get(dayKey);
    if (!existing) {
      byDay.set(dayKey, item);
    } else {
      const existingMs = Date.parse(existing.loggedAt);
      const itemMs = Date.parse(item.loggedAt);
      if (
        (Number.isNaN(existingMs) && !Number.isNaN(itemMs)) ||
        (!Number.isNaN(itemMs) && itemMs >= existingMs)
      ) {
        byDay.set(dayKey, item);
      }
    }
  }
  return Array.from(byDay.values());
}

export function computeTendonTrafficLight(
  checkins: TendonCheckin[],
  climbingLogs: ClimbingLog[],
  nowIso?: string,
): TendonTrafficLightResult {
  const nowMs = parseTimestamp(nowIso);
  const cutoffMs = nowMs - DAYS_28_MS;

  const allZones: TendonZone[] = [
    'anterior_shoulders',
    'elbows_biceps',
    'wrists',
    'fingers_forearms',
  ];

  const validCheckins = deduplicateByCalendarDay(
    checkins.filter((checkin) => {
      const ms = Date.parse(checkin.loggedAt);
      return !Number.isNaN(ms) && ms >= cutoffMs && ms <= nowMs;
    }),
  );

  const validClimbingLogs = deduplicateByCalendarDay(
    climbingLogs.filter((log) => {
      const ms = Date.parse(log.loggedAt);
      return !Number.isNaN(ms) && ms >= cutoffMs && ms <= nowMs;
    }),
  );

  const zones = {} as Record<TendonZone, ZoneTrafficSummary>;
  const activeAlerts: { zone: TendonZone; message: string }[] = [];

  for (const zone of allZones) {
    const events: Array<{ date: string; ms: number; state: TrafficLight }> = [];

    for (const checkin of validCheckins) {
      events.push({
        date: checkin.loggedAt,
        ms: Date.parse(checkin.loggedAt),
        state: getCheckinStateForZone(checkin, zone),
      });
    }

    if (zone === 'fingers_forearms') {
      for (const log of validClimbingLogs) {
        events.push({
          date: log.loggedAt,
          ms: Date.parse(log.loggedAt),
          state: log.fingersState,
        });
      }
    } else if (zone === 'elbows_biceps') {
      for (const log of validClimbingLogs) {
        events.push({
          date: log.loggedAt,
          ms: Date.parse(log.loggedAt),
          state: log.elbowsState,
        });
      }
    }

    events.sort((a, b) => a.ms - b.ms);

    const history = events.map((event) => ({
      date: event.date,
      state: event.state,
    }));

    const current: TrafficLight = history.length > 0 ? history[history.length - 1].state : 'green';
    let consecutiveYellowOrRed = 0;
    for (let index = history.length - 1; index >= 0; index -= 1) {
      const state = history[index].state;
      if (state === 'yellow' || state === 'red') {
        consecutiveYellowOrRed += 1;
      } else {
        break;
      }
    }

    const alertTriggered = consecutiveYellowOrRed >= 3;
    zones[zone] = {
      current,
      consecutiveYellowOrRed,
      alertTriggered,
      history,
    };

    if (alertTriggered) {
      activeAlerts.push({
        zone,
        message: `Alerte préventive ${TENDON_ZONE_LABELS[zone]} : ${consecutiveYellowOrRed} expositions consécutives au jaune/rouge. Passer en protection ou décharger.`,
      });
    }
  }

  return { zones, activeAlerts };
}

export function evaluateDeloadStatus(profile: AthleteProfile): DeloadEvaluation {
  if (profile.deloadActive) {
    return {
      shouldRecommendDeload: false,
      weeksUntilDue: 0,
      message: 'Semaine de décharge active : volume réduit (~40 %) et intensité allégée (~15 %).',
    };
  }

  const targetInterval = profile.deloadIntervalWeeks + profile.deloadSnoozedWeeks;
  const weeksUntilDue = Math.max(0, targetInterval - profile.weeksSinceDeload);
  const shouldRecommendDeload = profile.weeksSinceDeload >= targetInterval;

  if (shouldRecommendDeload) {
    return {
      shouldRecommendDeload: true,
      weeksUntilDue: 0,
      message: `Décharge recommandée (${profile.weeksSinceDeload} semaines cumulées sans récupération allégée) : réduis le volume de 40 % cette semaine.`,
    };
  }

  return {
    shouldRecommendDeload: false,
    weeksUntilDue,
    message: `Cycle en cours — prochaine décharge suggérée dans ${weeksUntilDue} semaine${weeksUntilDue > 1 ? 's' : ''}.`,
  };
}
