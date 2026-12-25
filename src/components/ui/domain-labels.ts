import type {
  BonusModule,
  ClimbingDominantStyle,
  ReadinessMode,
  SessionFeedback,
  SessionType,
  TempoOrPauseTag,
  TendonZone,
  TrafficLight,
  TrainingBlock,
} from '../../domain/schemas.js';

export const BLOCK_LABELS: Record<
  TrainingBlock,
  { label: string; shortLabel: string; focus: string }
> = {
  planche_hspu: {
    label: 'Bloc 1 : Planche & HSPU',
    shortLabel: 'Planche/HSPU',
    focus: 'Priorité bras tendus, équilibre HS frais et progression HSPU libre.',
  },
  streetlifting: {
    label: 'Bloc 2 : Streetlifting',
    shortLabel: 'Streetlifting',
    focus: 'Cycle force sur tractions et dips lestés stricts (+2,5 kg) avec maintien skill.',
  },
  balanced: {
    label: 'Bloc 3 : Équilibré',
    shortLabel: 'Équilibré',
    focus: 'Double progression propre entre statiques, MU strict et lesté.',
  },
  peak_test: {
    label: 'Bloc 4 : Pic / Test 1RM',
    shortLabel: 'Pic / Test',
    focus: 'Volume affûté, récupération haute et validation de records stricts.',
  },
};

export const SESSION_TYPE_LABELS: Record<
  SessionType,
  { label: string; shortLabel: string; colorVar: string }
> = {
  pull_force_mu: {
    label: 'Pull Force & MU',
    shortLabel: 'Pull / MU',
    colorVar: 'var(--accent)',
  },
  push_1_planche_hspu: {
    label: 'Push #1 Planche + HSPU',
    shortLabel: 'Push #1',
    colorVar: 'var(--skill)',
  },
  push_2_planche_dips: {
    label: 'Push #2 Planche + Dips',
    shortLabel: 'Push #2',
    colorVar: 'var(--skill)',
  },
  bonus_6: {
    label: 'Bonus #6',
    shortLabel: 'Bonus #6',
    colorVar: 'var(--ok)',
  },
  climbing: {
    label: 'Escalade (bloc)',
    shortLabel: 'Bloc',
    colorVar: 'var(--warn)',
  },
  rest: {
    label: 'Repos',
    shortLabel: 'Repos',
    colorVar: 'var(--muted)',
  },
};

export const TENDON_ZONE_LABELS: Record<TendonZone, { label: string; shortLabel: string }> = {
  anterior_shoulders: { label: 'Épaules antérieures', shortLabel: 'Épaules' },
  elbows_biceps: { label: 'Coudes / biceps', shortLabel: 'Coudes' },
  wrists: { label: 'Poignets', shortLabel: 'Poignets' },
  fingers_forearms: { label: 'Doigts / avant-bras', shortLabel: 'Doigts' },
};

export const READINESS_LABELS: Record<
  ReadinessMode,
  { label: string; description: string; tone: 'ok' | 'warn' | 'danger' | 'accent' }
> = {
  full_send: {
    label: 'Full Send',
    description: 'Voyants au vert : charge et qualité maximales dans le cadre RPE ≤ 8,5.',
    tone: 'ok',
  },
  standard: {
    label: 'Standard',
    description: 'Séance calibrée avec échauffement articulaire attentif.',
    tone: 'warn',
  },
  protection: {
    label: 'Protection',
    description: 'Volume et intensité ajustés pour préserver tes tendons.',
    tone: 'danger',
  },
};

export const BONUS_MODULE_LABELS: Record<
  BonusModule,
  { code: 'A' | 'B' | 'C'; title: string; subtitle: string; details: string }
> = {
  A_hs_mobility_compression: {
    code: 'A',
    title: 'Skill HS + Mobilité Straddle + Compression',
    subtitle: 'Coût tendineux très faible',
    details: 'Équilibre HS au sol, ouverture pancake/straddle et compression L-sit + Front Lever contrôlé.',
  },
  B_dips_volume_clean: {
    code: 'B',
    title: 'Rappel Dips volume propre',
    subtitle: 'Renfort poussée verticale',
    details: 'Séries propres loin de l’échec (RPE ≤ 7,5), contrôle complet + Front Lever contrôlé.',
  },
  C_mu_explosive_prehab: {
    code: 'C',
    title: 'Explosivité MU + Préhab',
    subtitle: 'Vitesse de tirage & coiffe',
    details: 'Tractions explosives basses reps, transitions propres, préhab coiffe/coudes + Front Lever contrôlé.',
  },
};

export const TEMPO_LABELS: Record<TempoOrPauseTag, string> = {
  standard: 'Tempo fluide',
  pause_bottom_1s: 'Pause basse 1 s',
  pause_top_1s: 'Pause haute 1 s',
  eccentric_3s: 'Descente 3 s',
  controlled_explosive: 'Explosif contrôlé',
  strict_iso: 'Isométrie stricte',
};

export const CLIMBING_STYLE_LABELS: Record<ClimbingDominantStyle, string> = {
  overhang_physical: 'Physique / Dévers',
  slab_technical: 'Technique / Dalle',
  mixed: 'Mixte',
};

export const FEEDBACK_LABELS: Record<SessionFeedback, string> = {
  too_easy: 'Trop facile',
  calibrated: 'Calibré',
  too_hard: 'Trop dur',
};

export const TRAFFIC_LIGHT_LABELS: Record<TrafficLight, string> = {
  green: 'Vert',
  yellow: 'Jaune',
  red: 'Rouge',
};

export const SECTION_LABELS: Record<
  'warmup' | 'handstand_fresh' | 'main' | 'bonus_fl' | 'accessory_core_prehab',
  { title: string; subtitle: string }
> = {
  warmup: {
    title: 'Échauffement articulaire',
    subtitle: 'Poignets, coudes & épaules avant toute mise en tension',
  },
  handstand_fresh: {
    title: 'HS technique frais (10–15 min)',
    subtitle: 'Équilibre pur sans fatigue préalable',
  },
  main: {
    title: 'Bloc principal',
    subtitle: 'Mouvements clés — Rep Clean & RPE ≤ 8,5',
  },
  bonus_fl: {
    title: 'Bonus Front Lever contrôlé',
    subtitle: 'Intégré en fin de Pull / Bonus sans compromettre les doigts',
  },
  accessory_core_prehab: {
    title: 'Compression, Mobilité & Préhab',
    subtitle: 'Protection tendineuse et alignement long terme',
  },
};

export function formatWeightKg(value: number): string {
  const formatted = Number.isInteger(value)
    ? value.toString()
    : value.toFixed(1).replace('.', ',');
  return `${formatted} kg`;
}

export function formatDurationSec(seconds: number): string {
  const clamped = Math.max(0, Math.round(seconds));
  const min = Math.floor(clamped / 60);
  const sec = clamped % 60;
  if (min === 0) return `${sec} s`;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}

export function formatClock(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const min = Math.floor(clamped / 60);
  const sec = clamped % 60;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}

export function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'short',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function formatDateTimeFr(iso: string): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16);
  }
}

export function getTrafficLightColor(light: TrafficLight): {
  bg: string;
  fg: string;
  dot: string;
} {
  if (light === 'green') {
    return { bg: 'var(--ok-soft)', fg: 'var(--ok)', dot: 'var(--ok)' };
  }
  if (light === 'yellow') {
    return { bg: 'var(--warn-soft)', fg: 'var(--warn)', dot: 'var(--warn)' };
  }
  return { bg: 'var(--danger-soft)', fg: 'var(--danger)', dot: 'var(--danger)' };
}
