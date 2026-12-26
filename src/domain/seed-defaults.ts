import type {
  AthleteProfile,
  BodyweightLog,
  ClimbingLog,
  EquipmentProfile,
  Goal,
  PersonalRecord,
  ScheduleDaySlot,
  TendonCheckin,
  WeeklySchedule,
} from './schemas.js';

export const DEFAULT_OWNER_ID = 'preview-athlete';
export const DEFAULT_NOW_ISO = '2026-12-25T12:00:00.000Z';

export function getMondayIsoDate(reference: Date = new Date()): string {
  const copy = new Date(reference);
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy.toISOString().slice(0, 10);
}

export function createDefaultEquipmentProfiles(ownerId: string = DEFAULT_OWNER_ID): EquipmentProfile[] {
  return [
    {
      id: 'equip-street-gym',
      ownerId,
      name: 'Salle Street (Défaut)',
      presetType: 'street_gym',
      availableEquipment: [
        'pullup_bar',
        'dip_bars',
        'low_parallettes',
        'dip_belt_plates',
        'free_wall',
        'resistance_bands',
        'floor_only',
        'elevated_surface',
        'yoga_block_pads',
      ],
      minPlateIncrementKg: 2.5,
      updatedAt: DEFAULT_NOW_ISO,
    },
    {
      id: 'equip-park',
      ownerId,
      name: 'Parc Street',
      presetType: 'park',
      availableEquipment: [
        'pullup_bar',
        'dip_bars',
        'low_parallettes',
        'resistance_bands',
        'floor_only',
        'elevated_surface',
      ],
      minPlateIncrementKg: 2.5,
      updatedAt: DEFAULT_NOW_ISO,
    },
    {
      id: 'equip-home',
      ownerId,
      name: 'Maison',
      presetType: 'home',
      availableEquipment: [
        'low_parallettes',
        'free_wall',
        'resistance_bands',
        'floor_only',
        'elevated_surface',
        'yoga_block_pads',
      ],
      minPlateIncrementKg: 2.5,
      updatedAt: DEFAULT_NOW_ISO,
    },
    {
      id: 'equip-vacation-bar',
      ownerId,
      name: 'Vacances — Barre seule',
      presetType: 'vacation_bar_only',
      availableEquipment: ['pullup_bar', 'floor_only', 'elevated_surface'],
      minPlateIncrementKg: 2.5,
      updatedAt: DEFAULT_NOW_ISO,
    },
    {
      id: 'equip-vacation-none',
      ownerId,
      name: 'Vacances — Aucun matériel',
      presetType: 'vacation_none',
      availableEquipment: ['floor_only', 'elevated_surface'],
      minPlateIncrementKg: 2.5,
      updatedAt: DEFAULT_NOW_ISO,
    },
  ];
}

export function createDefaultAthleteProfile(ownerId: string = DEFAULT_OWNER_ID): AthleteProfile {
  return {
    id: ownerId,
    ownerId,
    displayName: 'Nolan',
    sex: 'male',
    age: 23,
    heightCm: 176,
    currentWeightKg: 67.5,
    activeBlock: 'planche_hspu',
    activeEquipmentProfileId: 'equip-street-gym',
    goalMode: 'realistic',
    bonusSessionEnabled: false,
    bonusModule: 'A_hs_mobility_compression',
    weeksSinceDeload: 0,
    deloadIntervalWeeks: 5,
    deloadActive: false,
    deloadSnoozedWeeks: 0,
    climbingFingerSensitivityNote:
      'Sensibilité tendineuse historique aux poulies de doigts : surveiller après séances de bloc en dévers et éviter tout lesté lourd le lendemain.',
    updatedAt: DEFAULT_NOW_ISO,
  };
}

export function createDefaultGoals(ownerId: string = DEFAULT_OWNER_ID): Goal[] {
  return [
    {
      id: 'goal-hspu',
      ownerId,
      category: 'hspu',
      title: 'Handstand & HSPU libres au sol',
      priority: 'high',
      unit: 'sec',
      baselineValue: 2,
      baselineLabel: 'HS libre propre ~1,5–2 s (épaules ouvertes)',
      currentValue: 2,
      currentLabel: 'HS libre propre ~1,5–2 s',
      target6mRealistic: 20,
      target6mRealisticLabel: 'HS libre propre 15–30 s consistants',
      target1yRealistic: 35,
      target1yRealisticLabel: 'HSPUs libres au sol (full ROM ensuite)',
      target6mStretch: 30,
      target6mStretchLabel: 'HS libre 30 s + premières négatives lentes',
      target1yStretch: 45,
      target1yStretchLabel: '3–5 HSPU libres au sol propres',
      updatedAt: DEFAULT_NOW_ISO,
    },
    {
      id: 'goal-planche',
      ownerId,
      category: 'planche',
      title: 'Planche (bras tendus)',
      priority: 'high',
      unit: 'sec',
      baselineValue: 3.5,
      baselineLabel: 'Tuck propre + début Adv Tuck (~3,5–4 s)',
      currentValue: 3.5,
      currentLabel: 'Tuck propre / Adv Tuck ~3,5 s',
      target6mRealistic: 8,
      target6mRealisticLabel: 'Advanced Tuck 8 s propre',
      target1yRealistic: 13,
      target1yRealisticLabel: 'Super Advanced Tuck 5 s propre',
      target6mStretch: 10,
      target6mStretchLabel: 'Advanced Tuck 10 s verrouillé',
      target1yStretch: 16,
      target1yStretchLabel: 'Straddle Planche 3 s propre',
      updatedAt: DEFAULT_NOW_ISO,
    },
    {
      id: 'goal-muscle-up',
      ownerId,
      category: 'muscle_up',
      title: 'Muscle-Up strict & lesté',
      priority: 'medium',
      unit: 'reps',
      baselineValue: 0,
      baselineLabel: '2 reps symétriques avec gros kipping (0 strict)',
      currentValue: 0,
      currentLabel: '2 MU kippés symétriques',
      target6mRealistic: 3,
      target6mRealisticLabel: 'Muscle-Ups stricts enchaînés (sans kip)',
      target1yRealistic: 10,
      target1yRealisticLabel: '1 rep Muscle-Up strict à +10 kg',
      target6mStretch: 5,
      target6mStretchLabel: '4–5 MU stricts propres enchaînés',
      target1yStretch: 12.5,
      target1yStretchLabel: '1 rep Muscle-Up à +12,5 kg',
      updatedAt: DEFAULT_NOW_ISO,
    },
    {
      id: 'goal-weighted-pullup',
      ownerId,
      category: 'weighted_pullup',
      title: 'Tractions lestées strictes',
      priority: 'medium',
      unit: 'kg',
      baselineValue: 37.5,
      baselineLabel: '40 kg échoué à 3–5 cm → 1RM strict ~37,5 kg',
      currentValue: 37.5,
      currentLabel: '37,5 kg 1RM strict estimé',
      target6mRealistic: 47.5,
      target6mRealisticLabel: '47,5–50 kg strict',
      target1yRealistic: 55,
      target1yRealisticLabel: '55 kg strict',
      target6mStretch: 50,
      target6mStretchLabel: '50 kg strict',
      target1yStretch: 60,
      target1yStretchLabel: '60 kg strict',
      updatedAt: DEFAULT_NOW_ISO,
    },
    {
      id: 'goal-weighted-dip',
      ownerId,
      category: 'weighted_dip',
      title: 'Dips lestés stricts',
      priority: 'medium',
      unit: 'kg',
      baselineValue: 47.5,
      baselineLabel: '60 kg partiel/kippé → 1RM strict ~47,5–50 kg',
      currentValue: 47.5,
      currentLabel: '47,5–50 kg 1RM strict estimé',
      target6mRealistic: 62.5,
      target6mRealisticLabel: '62,5–65 kg strict',
      target1yRealistic: 75,
      target1yRealisticLabel: '75 kg strict',
      target6mStretch: 75,
      target6mStretchLabel: '75 kg strict',
      target1yStretch: 90,
      target1yStretchLabel: '90 kg strict',
      updatedAt: DEFAULT_NOW_ISO,
    },
  ];
}

export function createDefaultPersonalRecords(ownerId: string = DEFAULT_OWNER_ID): PersonalRecord[] {
  return [
    {
      id: 'pr-pullup-base',
      ownerId,
      exerciseId: 'weighted-pullup',
      exerciseName: 'Traction lestée stricte',
      metricType: '1rm_kg',
      value: 37.5,
      unit: 'kg',
      bodyweightAtPr: 67.5,
      isStrict: true,
      aiVideoVerified: false,
      achievedAt: '2026-12-20T10:00:00.000Z',
      notes: 'Base vérifiée (40 kg échoué à 3–5 cm de la barre).',
    },
    {
      id: 'pr-dip-base',
      ownerId,
      exerciseId: 'weighted-dip',
      exerciseName: 'Dip lesté strict',
      metricType: '1rm_kg',
      value: 47.5,
      unit: 'kg',
      bodyweightAtPr: 67.5,
      isStrict: true,
      aiVideoVerified: false,
      achievedAt: '2026-12-20T10:00:00.000Z',
      notes: '1RM strict estimé (épaule sous/au niveau du coude, sans kip).',
    },
    {
      id: 'pr-planche-base',
      ownerId,
      exerciseId: 'adv-tuck-planche',
      exerciseName: 'Planche Tuck / début Adv Tuck',
      metricType: 'hold_sec',
      value: 3.5,
      unit: 'sec',
      bodyweightAtPr: 67.5,
      isStrict: true,
      aiVideoVerified: false,
      achievedAt: '2026-12-20T10:00:00.000Z',
      notes: 'Bras tendus, bonne protraction scapulaire.',
    },
    {
      id: 'pr-hs-base',
      ownerId,
      exerciseId: 'freestanding-handstand',
      exerciseName: 'Handstand libre propre',
      metricType: 'hold_sec',
      value: 2,
      unit: 'sec',
      bodyweightAtPr: 67.5,
      isStrict: true,
      aiVideoVerified: false,
      achievedAt: '2026-12-20T10:00:00.000Z',
      notes: 'Épaules ouvertes, avant suréquilibre.',
    },
    {
      id: 'pr-mu-base',
      ownerId,
      exerciseId: 'strict-muscle-up',
      exerciseName: 'Muscle-Up symétrique (kipping)',
      metricType: 'reps',
      value: 2,
      unit: 'reps',
      bodyweightAtPr: 67.5,
      isStrict: false,
      aiVideoVerified: false,
      achievedAt: '2026-12-20T10:00:00.000Z',
      notes: 'Base de départ : 2 reps symétriques avec kip, échec 3e.',
    },
  ];
}

export function createDefaultBodyweightLogs(ownerId: string = DEFAULT_OWNER_ID): BodyweightLog[] {
  return [
    {
      id: 'bw-base-1',
      ownerId,
      loggedAt: '2026-12-10T08:00:00.000Z',
      weightKg: 67.8,
      notes: 'Mesure à jeun',
    },
    {
      id: 'bw-base-2',
      ownerId,
      loggedAt: '2026-12-17T08:00:00.000Z',
      weightKg: 67.5,
      notes: 'Poids de référence',
    },
  ];
}

export function createDefaultClimbingLogs(_ownerId: string = DEFAULT_OWNER_ID): ClimbingLog[] {
  return [];
}

export function createDefaultTendonCheckins(_ownerId: string = DEFAULT_OWNER_ID): TendonCheckin[] {
  return [];
}

export function createDefaultWeeklySchedule(ownerId: string = DEFAULT_OWNER_ID): WeeklySchedule {
  const days: ScheduleDaySlot[] = [
    {
      dayIndex: 0,
      dayLabel: 'Lun',
      sessionType: 'push_1_planche_hspu',
      lockedByUser: false,
      unavailable: false,
      rationale: 'Push #1 frais en début de semaine (Planche force + HSPU).',
    },
    {
      dayIndex: 1,
      dayLabel: 'Mar',
      sessionType: 'climbing',
      lockedByUser: true,
      unavailable: false,
      rationale: 'Bloc escalade (2 h) — zéro lesté le jour même.',
    },
    {
      dayIndex: 2,
      dayLabel: 'Mer',
      sessionType: 'rest',
      lockedByUser: false,
      unavailable: false,
      rationale: 'Repos complet pour protéger poulies de doigts et coudes après bloc.',
    },
    {
      dayIndex: 3,
      dayLabel: 'Jeu',
      sessionType: 'pull_force_mu',
      lockedByUser: false,
      unavailable: false,
      rationale: 'Pull Force & MU à 48 h du bloc (épaules/doigts frais).',
    },
    {
      dayIndex: 4,
      dayLabel: 'Ven',
      sessionType: 'push_2_planche_dips',
      lockedByUser: false,
      unavailable: false,
      rationale: 'Push #2 à 96 h du Push #1 (Planche dynamique + Dips lestés stricts).',
    },
    {
      dayIndex: 5,
      dayLabel: 'Sam',
      sessionType: 'climbing',
      lockedByUser: true,
      unavailable: false,
      rationale: '2e séance hebdomadaire de bloc escalade.',
    },
    {
      dayIndex: 6,
      dayLabel: 'Dim',
      sessionType: 'rest',
      lockedByUser: false,
      unavailable: false,
      rationale: 'Repos complet (ou Bonus #6 faible coût tendineux si activé).',
    },
  ];
  return {
    id: `week-${getMondayIsoDate()}`,
    ownerId,
    weekStartDate: getMondayIsoDate(),
    days,
    warnings: [],
    updatedAt: DEFAULT_NOW_ISO,
  };
}
