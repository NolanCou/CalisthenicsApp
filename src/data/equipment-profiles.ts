import type { EquipmentItem, EquipmentPresetType } from '../domain/schemas.js';

export { createDefaultEquipmentProfiles } from '../domain/seed-defaults.js';

export const ALL_EQUIPMENT_ITEMS: EquipmentItem[] = [
  'pullup_bar',
  'dip_bars',
  'low_parallettes',
  'dip_belt_plates',
  'free_wall',
  'resistance_bands',
  'gym_rings',
  'floor_only',
  'elevated_surface',
  'yoga_block_pads',
];

export const EQUIPMENT_LABELS: Record<
  EquipmentItem,
  { label: string; shortLabel: string; description: string }
> = {
  pullup_bar: {
    label: 'Barre de traction fixe',
    shortLabel: 'Barre fixe',
    description: 'Barre haute rigide pour tractions, muscle-ups, suspentes et front lever.',
  },
  dip_bars: {
    label: 'Barres parallèles hautes (Dips)',
    shortLabel: 'Barres dips',
    description: 'Barres hautes stables pour dips stricts et dips lestés.',
  },
  low_parallettes: {
    label: 'Parallettes basses',
    shortLabel: 'Parallettes',
    description: 'Poignées neutres basses pour planche, presses et soulagement des poignets.',
  },
  dip_belt_plates: {
    label: 'Ceinture de lest & disques (2,5 kg)',
    shortLabel: 'Ceinture / lest',
    description: 'Ceinture avec chaîne et disques fractionnés à partir de 2,5 kg.',
  },
  free_wall: {
    label: 'Mur libre',
    shortLabel: 'Mur libre',
    description: 'Surface murale dégagée pour handstand ventre au mur, HSPU et repères planche.',
  },
  resistance_bands: {
    label: 'Élastiques de résistance',
    shortLabel: 'Élastiques',
    description: 'Bandes élastiques pour délestage propre (planche, MU) et préhab épaules.',
  },
  gym_rings: {
    label: 'Anneaux de gymnastique',
    shortLabel: 'Anneaux',
    description: 'Anneaux suspendus réglables (dips RTO, variantes tirage et stabilité).',
  },
  floor_only: {
    label: 'Sol libre',
    shortLabel: 'Sol',
    description: 'Espace au sol plat pour mobilités, handstand libre, PPPU, compression et pompes.',
  },
  elevated_surface: {
    label: 'Surface surélevée (box / canapé / marche)',
    shortLabel: 'Support haut',
    description: 'Hauteur stable type box, banc, canapé ou marche pour pike push-ups et mobilités.',
  },
  yoga_block_pads: {
    label: 'Blocs yoga / coussins d’amplitude',
    shortLabel: 'Coussins / blocs',
    description: 'Cales de hauteur mesurable en cm pour standardiser la profondeur en HSPU.',
  },
};

export const PRESET_EQUIPMENT_LABELS: Record<
  EquipmentPresetType,
  { label: string; shortLabel: string; description: string }
> = {
  street_gym: {
    label: 'Salle Streetlifting',
    shortLabel: 'Salle Street',
    description: 'Configuration complète : barres, parallettes, mur libre, ceinture/disques et élastiques.',
  },
  park: {
    label: 'Parc extérieur',
    shortLabel: 'Parc',
    description: 'Barres fixes, barres à dips, parallettes, élastiques et support type banc.',
  },
  home: {
    label: 'Maison',
    shortLabel: 'Maison',
    description: 'Parallettes basses, mur libre, élastiques, blocs yoga et mobilier stable.',
  },
  vacation_bar_only: {
    label: 'Vacances — Barre seule',
    shortLabel: 'Vac. barre',
    description: 'Mode voyage avec une barre de traction simple, le sol et un support surélevé.',
  },
  vacation_none: {
    label: 'Vacances — Aucun matériel',
    shortLabel: 'Vac. sans mat.',
    description: 'Mode minimaliste au sol avec support type banc ou canapé uniquement.',
  },
  custom: {
    label: 'Profil personnalisé',
    shortLabel: 'Perso',
    description: 'Sélection manuelle adaptée à ton lieu d’entraînement actuel.',
  },
};
