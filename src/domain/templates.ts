import { createDefaultTrainingCycle } from './cycle.js';
import {
  WorkoutTemplateSchema,
  type Exercise,
  type ParsedWorkoutLogResult,
  type TrainingManagerConfig,
  type WorkoutTemplate,
  type WorkoutTemplateBlock,
} from './schemas.js';
import type { TrainableSessionType } from './workout-generator.js';

/**
 * Default focus pool: ONLY Nolan's actual routine exercises + essential warmups
 * + his 9 abs complements + Bonus Front Lever (32 exercises active, rest in reserve).
 */
export const DEFAULT_ACTIVE_EXERCISE_IDS: readonly string[] = [
  // Warmups (4)
  'warmup-wrist-prep',
  'warmup-scap-cars-band',
  'warmup-thoracic-shoulder-opener',
  'warmup-elbow-bicep-glide',
  // Pull Force & Muscle-Up (7)
  'strict-muscle-up',
  'weighted-pullup',
  'band-one-arm-pullup',
  'archer-pullup',
  'mu-explosive-high-pull',
  'bw-pullup-volume',
  'active-dead-hang',
  // Push #1 — HS, Planche & HSPU (6)
  'hs-chest-to-wall-line',
  'hs-back-to-wall',
  'adv-tuck-planche',
  'elevated-pike-pushup',
  'chest-to-wall-hspu',
  'wall-toe-planche-lean',
  // SP & Lesté (5)
  'freestanding-handstand',
  'hs-tuck-hold',
  'tuck-planche-pushup',
  'tuck-planche-hold',
  'weighted-dip',
  // Bonus Front Lever (1)
  'fl-tuck-hold-bonus',
  // Abdos (9)
  'abs-lsit-floor',
  'abs-dragon-flag',
  'abs-bar-lsit',
  'abs-leg-raises',
  'abs-side-plank-left',
  'abs-side-plank-right',
  'abs-front-plank',
  'abs-russian-twists',
  'abs-boat-hold',
];

export const ABS_FEELING_TEMPLATE_ID = 'tpl-abs-feeling';
export const ABS_CIRCUIT_TEMPLATE_ID = 'tpl-abs-circuit';

export function createDefaultWorkoutTemplates(
  nowIso: string = new Date().toISOString(),
): WorkoutTemplate[] {
  return [
    {
      id: 'tpl-pull-force',
      name: 'Pull Force & Muscle-Up',
      shortName: 'Pull & MU',
      category: 'main',
      baseSessionType: 'pull_force_mu',
      description:
        'Muscle-Up frais, tractions lestées top set, circuit force 3 tours (1m30) et finisher pyramide / suspensions.',
      durationMin: 80,
      isDefault: true,
      blocks: [
        { exerciseId: 'warmup-wrist-prep', section: 'warmup', sets: 2, repsOrSec: 30, restSec: 20 },
        { exerciseId: 'warmup-scap-cars-band', section: 'warmup', sets: 2, repsOrSec: 12, restSec: 25 },
        { exerciseId: 'warmup-elbow-bicep-glide', section: 'warmup', sets: 2, repsOrSec: 12, restSec: 20 },
        {
          exerciseId: 'strict-muscle-up',
          section: 'main',
          sets: 4,
          repsOrSec: 2,
          restSec: 180,
          cue: 'Muscle-Up frais et symétrique, jamais à l’échec.',
        },
        {
          exerciseId: 'weighted-pullup',
          section: 'main',
          sets: 4,
          repsOrSec: 3,
          restSec: 210,
          loadPercent1RM: 85,
          cue: 'Montée progressive → Top Set (1–3 reps ~85–90 %) puis back-off strict.',
        },
        {
          exerciseId: 'band-one-arm-pullup',
          section: 'main',
          sets: 3,
          repsOrSec: 4,
          restSec: 90,
          circuitGroupId: 'circuit-pull-force',
          circuitLabel: 'Circuit Force Pull',
          circuitRounds: 3,
          circuitMode: 'rounds',
          circuitRestSec: 90,
          cue: 'Station A du circuit — 1 bras + élastique (épargne coudes/épaules).',
        },
        {
          exerciseId: 'archer-pullup',
          section: 'main',
          sets: 3,
          repsOrSec: 6,
          restSec: 90,
          circuitGroupId: 'circuit-pull-force',
          circuitLabel: 'Circuit Force Pull',
          circuitRounds: 3,
          circuitMode: 'rounds',
          circuitRestSec: 90,
          cue: 'Station B du circuit — traction archée contrôlée.',
        },
        {
          exerciseId: 'mu-explosive-high-pull',
          section: 'main',
          sets: 3,
          repsOrSec: 3,
          restSec: 90,
          circuitGroupId: 'circuit-pull-force',
          circuitLabel: 'Circuit Force Pull',
          circuitRounds: 3,
          circuitMode: 'rounds',
          circuitRestSec: 90,
          cue: 'Station C du circuit — tirage haut explosif poitrine.',
        },
        {
          exerciseId: 'abs-bar-lsit',
          section: 'main',
          sets: 3,
          repsOrSec: 20,
          restSec: 90,
          circuitGroupId: 'circuit-pull-force',
          circuitLabel: 'Circuit Force Pull',
          circuitRounds: 3,
          circuitMode: 'rounds',
          circuitRestSec: 90,
          cue: 'Station D du circuit — remplace le FL hors Bonus #6.',
        },
        {
          exerciseId: 'bw-pullup-volume',
          section: 'accessory_core_prehab',
          sets: 2,
          repsOrSec: 8,
          restSec: 90,
          cue: 'Finisher pyramide / volume propre (sans kipping).',
        },
        {
          exerciseId: 'active-dead-hang',
          section: 'accessory_core_prehab',
          sets: 2,
          repsOrSec: 40,
          restSec: 60,
          cue: 'Finisher suspensions actives / décompression épaules.',
        },
      ],
      updatedAt: nowIso,
    },
    {
      id: 'tpl-push-1',
      name: 'Push #1 — HS, Planche & HSPU',
      shortName: 'Push #1',
      category: 'main',
      baseSessionType: 'push_1_planche_hspu',
      description:
        'Travail handstand mur frais puis circuit 3 tours : HS → Adv Tuck → Pike PU → Planche Lean → Chest-to-Wall HSPU.',
      durationMin: 80,
      isDefault: true,
      blocks: [
        { exerciseId: 'warmup-wrist-prep', section: 'warmup', sets: 2, repsOrSec: 30, restSec: 20 },
        { exerciseId: 'warmup-scap-cars-band', section: 'warmup', sets: 2, repsOrSec: 12, restSec: 25 },
        { exerciseId: 'warmup-thoracic-shoulder-opener', section: 'warmup', sets: 2, repsOrSec: 30, restSec: 20 },
        {
          exerciseId: 'hs-chest-to-wall-line',
          section: 'handstand_fresh',
          sets: 3,
          repsOrSec: 30,
          restSec: 90,
          cue: 'Mise en place technique handstand frais contre le mur.',
        },
        {
          exerciseId: 'hs-back-to-wall',
          section: 'main',
          sets: 3,
          repsOrSec: 25,
          restSec: 120,
          circuitGroupId: 'circuit-push-1',
          circuitLabel: 'Circuit Push',
          circuitRounds: 3,
          circuitMode: 'rounds',
          circuitRestSec: 120,
          cue: 'Station A — alignement HS dos au mur.',
        },
        {
          exerciseId: 'adv-tuck-planche',
          section: 'main',
          sets: 3,
          repsOrSec: 5,
          restSec: 120,
          adaptiveVariant: true,
          progressionFamily: 'planche_iso',
          circuitGroupId: 'circuit-push-1',
          circuitLabel: 'Circuit Push',
          circuitRounds: 3,
          circuitMode: 'rounds',
          circuitRestSec: 120,
          cue: 'Station B — hold Adv Tuck propre, coudes verrouillés 180°.',
        },
        {
          exerciseId: 'elevated-pike-pushup',
          section: 'main',
          sets: 3,
          repsOrSec: 6,
          restSec: 120,
          circuitGroupId: 'circuit-push-1',
          circuitLabel: 'Circuit Push',
          circuitRounds: 3,
          circuitMode: 'rounds',
          circuitRestSec: 120,
          cue: 'Station C — Pike Push-Ups strictes en avant des mains.',
        },
        {
          exerciseId: 'wall-toe-planche-lean',
          section: 'main',
          sets: 3,
          repsOrSec: 12,
          restSec: 120,
          circuitGroupId: 'circuit-push-1',
          circuitLabel: 'Circuit Push',
          circuitRounds: 3,
          circuitMode: 'rounds',
          circuitRestSec: 120,
          cue: 'Station D — 2e stimulus Planche du tour (Planche Lean).',
        },
        {
          exerciseId: 'chest-to-wall-hspu',
          section: 'main',
          sets: 3,
          repsOrSec: 4,
          restSec: 120,
          adaptiveVariant: true,
          progressionFamily: 'hspu',
          circuitGroupId: 'circuit-push-1',
          circuitLabel: 'Circuit Push',
          circuitRounds: 3,
          circuitMode: 'rounds',
          circuitRestSec: 120,
          cue: 'Station E — Chest-to-Wall HSPU strictes.',
        },
      ],
      updatedAt: nowIso,
    },
    {
      id: 'tpl-push-2-sp',
      name: 'Push #2 — SP & Dips lestés',
      shortName: 'Push #2',
      category: 'main',
      baseSessionType: 'push_2_planche_dips',
      description:
        'Bloc SP (HS dos/ventre/libre + Tuck HS + Tuck Planche PU/hold) suivi de Dips lestés montée → Top Set.',
      durationMin: 80,
      isDefault: true,
      blocks: [
        { exerciseId: 'warmup-wrist-prep', section: 'warmup', sets: 2, repsOrSec: 30, restSec: 20 },
        { exerciseId: 'warmup-scap-cars-band', section: 'warmup', sets: 2, repsOrSec: 12, restSec: 25 },
        {
          exerciseId: 'hs-back-to-wall',
          section: 'handstand_fresh',
          sets: 3,
          repsOrSec: 30,
          restSec: 75,
          cue: 'Bloc SP — volume HS dos au mur propre.',
        },
        {
          exerciseId: 'hs-chest-to-wall-line',
          section: 'handstand_fresh',
          sets: 2,
          repsOrSec: 25,
          restSec: 90,
          cue: 'Bloc SP — quelques passages ventre contre le mur.',
        },
        {
          exerciseId: 'freestanding-handstand',
          section: 'handstand_fresh',
          sets: 5,
          repsOrSec: 5,
          restSec: 60,
          cue: 'Bloc SP — essais HS libre (qualité maximale).',
        },
        {
          exerciseId: 'hs-tuck-hold',
          section: 'handstand_fresh',
          sets: 3,
          repsOrSec: 10,
          restSec: 75,
          cue: 'Bloc SP — équilibre Tuck Handstand.',
        },
        {
          exerciseId: 'tuck-planche-pushup',
          section: 'main',
          sets: 3,
          repsOrSec: 4,
          restSec: 150,
          adaptiveVariant: true,
          progressionFamily: 'planche_dynamic',
          cue: 'Fin de bloc SP — Tuck Planche Push-Ups contrôlées.',
        },
        {
          exerciseId: 'tuck-planche-hold',
          section: 'main',
          sets: 3,
          repsOrSec: 10,
          restSec: 120,
          cue: 'Fin de bloc SP — hold Tuck propre bras tendus.',
        },
        {
          exerciseId: 'weighted-dip',
          section: 'main',
          sets: 4,
          repsOrSec: 3,
          restSec: 210,
          loadPercent1RM: 85,
          cue: 'Montée progressive → Top Set strict (1–3 reps ~85–90 %) + back-off.',
        },
      ],
      updatedAt: nowIso,
    },
    {
      id: 'tpl-weighted-topset',
      name: 'Lesté — Tractions & Dips (Top Set)',
      shortName: 'Lesté Top Set',
      category: 'main',
      baseSessionType: 'push_2_planche_dips',
      description:
        'Séance pure streetlifting : échauffements complets, montée progressive et top sets tractions + dips lestés.',
      durationMin: 60,
      isDefault: true,
      blocks: [
        { exerciseId: 'warmup-wrist-prep', section: 'warmup', sets: 2, repsOrSec: 30, restSec: 20 },
        { exerciseId: 'warmup-scap-cars-band', section: 'warmup', sets: 2, repsOrSec: 12, restSec: 25 },
        { exerciseId: 'warmup-elbow-bicep-glide', section: 'warmup', sets: 2, repsOrSec: 12, restSec: 20 },
        {
          exerciseId: 'weighted-pullup',
          section: 'main',
          sets: 5,
          repsOrSec: 3,
          restSec: 210,
          loadPercent1RM: 90,
          cue: 'Montée progressive → Top Set (1 rep max ou 2–3 reps à ~90 %).',
        },
        {
          exerciseId: 'weighted-dip',
          section: 'main',
          sets: 5,
          repsOrSec: 3,
          restSec: 210,
          loadPercent1RM: 90,
          cue: 'Montée progressive → Top Set strict (1–3 reps à ~90 %).',
        },
        {
          exerciseId: 'active-dead-hang',
          section: 'accessory_core_prehab',
          sets: 2,
          repsOrSec: 40,
          restSec: 60,
          cue: 'Décompression de fin de séance.',
        },
      ],
      updatedAt: nowIso,
    },
    {
      id: 'tpl-bonus-fl',
      name: 'Bonus #6 — Front Lever & Skill',
      shortName: 'Bonus #6',
      category: 'bonus',
      baseSessionType: 'bonus_6',
      description:
        'Séance optionnelle à faible coût tendineux : Front Lever contrôlé, Handstand libre et L-Sit.',
      durationMin: 45,
      isDefault: true,
      blocks: [
        { exerciseId: 'warmup-wrist-prep', section: 'warmup', sets: 2, repsOrSec: 30, restSec: 20 },
        { exerciseId: 'warmup-scap-cars-band', section: 'warmup', sets: 2, repsOrSec: 12, restSec: 25 },
        {
          exerciseId: 'fl-tuck-hold-bonus',
          section: 'bonus_fl',
          sets: 4,
          repsOrSec: 10,
          restSec: 120,
          adaptiveVariant: true,
          progressionFamily: 'front_lever',
          cue: 'Front Lever propre (jamais à l’échec, réservé au Bonus #6).',
        },
        {
          exerciseId: 'freestanding-handstand',
          section: 'handstand_fresh',
          sets: 4,
          repsOrSec: 8,
          restSec: 60,
          cue: 'Équilibre libre sans fatigue.',
        },
        {
          exerciseId: 'abs-lsit-floor',
          section: 'accessory_core_prehab',
          sets: 3,
          repsOrSec: 20,
          restSec: 60,
        },
      ],
      updatedAt: nowIso,
    },
    {
      id: ABS_CIRCUIT_TEMPLATE_ID,
      name: 'Abdos — Circuit 30s / 10s',
      shortName: 'Abdos 30/10',
      category: 'abs',
      baseSessionType: 'bonus_6',
      description:
        'Circuit gainage 30s effort / 10s récup dans l’ordre : L-Sit, montées de jambes, planches gauche/droite/face, russian twists, bateau.',
      durationMin: 15,
      isDefault: true,
      blocks: [
        {
          exerciseId: 'abs-lsit-floor',
          section: 'accessory_core_prehab',
          sets: 2,
          repsOrSec: 30,
          restSec: 10,
          circuitGroupId: 'circuit-abs-30-10',
          circuitLabel: 'Circuit Abdos 30s/10s',
          circuitRounds: 2,
          circuitMode: 'interval_30_10',
          circuitWorkSec: 30,
          circuitRestSec: 10,
          cue: 'Station 1/7 — L-Sit (30s / 10s récup).',
        },
        {
          exerciseId: 'abs-leg-raises',
          section: 'accessory_core_prehab',
          sets: 2,
          repsOrSec: 15,
          restSec: 10,
          circuitGroupId: 'circuit-abs-30-10',
          circuitLabel: 'Circuit Abdos 30s/10s',
          circuitRounds: 2,
          circuitMode: 'interval_30_10',
          circuitWorkSec: 30,
          circuitRestSec: 10,
          cue: 'Station 2/7 — Montées de jambes strictes (30s / 10s).',
        },
        {
          exerciseId: 'abs-side-plank-left',
          section: 'accessory_core_prehab',
          sets: 2,
          repsOrSec: 30,
          restSec: 10,
          circuitGroupId: 'circuit-abs-30-10',
          circuitLabel: 'Circuit Abdos 30s/10s',
          circuitRounds: 2,
          circuitMode: 'interval_30_10',
          circuitWorkSec: 30,
          circuitRestSec: 10,
          cue: 'Station 3/7 — Planche côté gauche (gainage abdos).',
        },
        {
          exerciseId: 'abs-side-plank-right',
          section: 'accessory_core_prehab',
          sets: 2,
          repsOrSec: 30,
          restSec: 10,
          circuitGroupId: 'circuit-abs-30-10',
          circuitLabel: 'Circuit Abdos 30s/10s',
          circuitRounds: 2,
          circuitMode: 'interval_30_10',
          circuitWorkSec: 30,
          circuitRestSec: 10,
          cue: 'Station 4/7 — Planche côté droit (gainage abdos).',
        },
        {
          exerciseId: 'abs-front-plank',
          section: 'accessory_core_prehab',
          sets: 2,
          repsOrSec: 30,
          restSec: 10,
          circuitGroupId: 'circuit-abs-30-10',
          circuitLabel: 'Circuit Abdos 30s/10s',
          circuitRounds: 2,
          circuitMode: 'interval_30_10',
          circuitWorkSec: 30,
          circuitRestSec: 10,
          cue: 'Station 5/7 — Planche de face hollow (gainage abdos).',
        },
        {
          exerciseId: 'abs-russian-twists',
          section: 'accessory_core_prehab',
          sets: 2,
          repsOrSec: 20,
          restSec: 10,
          circuitGroupId: 'circuit-abs-30-10',
          circuitLabel: 'Circuit Abdos 30s/10s',
          circuitRounds: 2,
          circuitMode: 'interval_30_10',
          circuitWorkSec: 30,
          circuitRestSec: 10,
          cue: 'Station 6/7 — Russian Twists contrôlés.',
        },
        {
          exerciseId: 'abs-boat-hold',
          section: 'accessory_core_prehab',
          sets: 2,
          repsOrSec: 30,
          restSec: 10,
          circuitGroupId: 'circuit-abs-30-10',
          circuitLabel: 'Circuit Abdos 30s/10s',
          circuitRounds: 2,
          circuitMode: 'interval_30_10',
          circuitWorkSec: 30,
          circuitRestSec: 10,
          cue: 'Station 7/7 — Bateau (Boat Hold) poitrine haute.',
        },
      ],
      updatedAt: nowIso,
    },
    {
      id: ABS_FEELING_TEMPLATE_ID,
      name: 'Abdos — Force au feeling',
      shortName: 'Abdos Feeling',
      category: 'abs',
      baseSessionType: 'bonus_6',
      description:
        'Complément court au feeling après escalade ou séance : L-Sit, Dragon Flag et L-Sit sur barre haute ou parallèles.',
      durationMin: 15,
      isDefault: true,
      blocks: [
        {
          exerciseId: 'abs-lsit-floor',
          section: 'accessory_core_prehab',
          sets: 3,
          repsOrSec: 20,
          restSec: 60,
          cue: 'Au feeling : stoppe dès que la ligne se dégrade.',
        },
        {
          exerciseId: 'abs-dragon-flag',
          section: 'accessory_core_prehab',
          sets: 3,
          repsOrSec: 6,
          restSec: 90,
          cue: 'Descente stricte corps droit sur les omoplates.',
        },
        {
          exerciseId: 'abs-bar-lsit',
          section: 'accessory_core_prehab',
          sets: 3,
          repsOrSec: 20,
          restSec: 60,
          cue: 'Barre haute ou barres parallèles selon tes avant-bras.',
        },
      ],
      updatedAt: nowIso,
    },
    {
      id: 'tpl-front-lever-free',
      name: 'Front Lever — Séance dédiée',
      shortName: 'Front Lever',
      category: 'skill',
      baseSessionType: 'bonus_6',
      description:
        'Séance libre dédiée au Front Lever propre hors séances principales, complétée par suspension et Dragon Flag.',
      durationMin: 30,
      isDefault: true,
      blocks: [
        { exerciseId: 'warmup-scap-cars-band', section: 'warmup', sets: 2, repsOrSec: 12, restSec: 25 },
        {
          exerciseId: 'fl-tuck-hold-bonus',
          section: 'bonus_fl',
          sets: 5,
          repsOrSec: 10,
          restSec: 120,
          cue: 'Qualité stricte, bras tendus 180°, épaules abaissées.',
        },
        {
          exerciseId: 'active-dead-hang',
          section: 'accessory_core_prehab',
          sets: 3,
          repsOrSec: 35,
          restSec: 60,
        },
        {
          exerciseId: 'abs-dragon-flag',
          section: 'accessory_core_prehab',
          sets: 3,
          repsOrSec: 5,
          restSec: 90,
        },
      ],
      updatedAt: nowIso,
    },
    {
      id: 'tpl-handstand-free',
      name: 'Équilibre au sol — Handstand',
      shortName: 'Équilibre HS',
      category: 'skill',
      baseSessionType: 'bonus_6',
      description:
        'Séance dédiée à l’équilibre : poignets, ouverture thoracique, mur dos/ventre, HS libre et Tuck HS.',
      durationMin: 35,
      isDefault: true,
      blocks: [
        { exerciseId: 'warmup-wrist-prep', section: 'warmup', sets: 2, repsOrSec: 30, restSec: 20 },
        { exerciseId: 'warmup-thoracic-shoulder-opener', section: 'warmup', sets: 2, repsOrSec: 30, restSec: 20 },
        { exerciseId: 'hs-back-to-wall', section: 'handstand_fresh', sets: 3, repsOrSec: 30, restSec: 75 },
        { exerciseId: 'hs-chest-to-wall-line', section: 'handstand_fresh', sets: 3, repsOrSec: 30, restSec: 90 },
        { exerciseId: 'freestanding-handstand', section: 'handstand_fresh', sets: 6, repsOrSec: 5, restSec: 60 },
        { exerciseId: 'hs-tuck-hold', section: 'handstand_fresh', sets: 3, repsOrSec: 10, restSec: 75 },
      ],
      updatedAt: nowIso,
    },
    {
      id: 'tpl-free-explore',
      name: 'Exploration / Test libre',
      shortName: 'Libre / Test',
      category: 'explore',
      baseSessionType: 'bonus_6',
      description:
        'Base légère pour tester un nouvel exercice, une figure ou improviser librement ta séance.',
      durationMin: 30,
      isDefault: true,
      blocks: [
        { exerciseId: 'warmup-wrist-prep', section: 'warmup', sets: 2, repsOrSec: 30, restSec: 20 },
        {
          exerciseId: 'freestanding-handstand',
          section: 'handstand_fresh',
          sets: 3,
          repsOrSec: 5,
          restSec: 60,
          cue: 'Ajoute les exercices que tu veux tester avec le bouton + Exo.',
        },
      ],
      updatedAt: nowIso,
    },
  ];
}

export function createDefaultTrainingManagerConfig(
  ownerId: string,
  nowIso: string = new Date().toISOString(),
): TrainingManagerConfig {
  return {
    ownerId,
    activeExerciseIds: [...DEFAULT_ACTIVE_EXERCISE_IDS],
    templates: createDefaultWorkoutTemplates(nowIso),
    cycle: createDefaultTrainingCycle(nowIso),
    updatedAt: nowIso,
  };
}

const SESSION_TYPE_DEFAULT_TEMPLATE_ID: Record<TrainableSessionType, string> = {
  pull_force_mu: 'tpl-pull-force',
  push_1_planche_hspu: 'tpl-push-1',
  push_2_planche_dips: 'tpl-push-2-sp',
  bonus_6: 'tpl-bonus-fl',
};

export function resolveTemplateForSessionType(
  sessionType: TrainableSessionType,
  templates: WorkoutTemplate[],
): WorkoutTemplate | undefined {
  const defaultId = SESSION_TYPE_DEFAULT_TEMPLATE_ID[sessionType];
  return (
    templates.find((tpl) => tpl.id === defaultId) ??
    templates.find((tpl) => tpl.baseSessionType === sessionType && tpl.category === 'main') ??
    templates.find((tpl) => tpl.baseSessionType === sessionType)
  );
}

export interface TemplateCircuitSummary {
  groupId: string;
  label: string;
  rounds: number;
  mode: 'rounds' | 'interval_30_10';
  workSec?: number;
  restSec?: number;
  count: number;
}

export function getTemplateCircuits(blocks: WorkoutTemplateBlock[]): TemplateCircuitSummary[] {
  const byId = new Map<string, TemplateCircuitSummary>();
  for (const blk of blocks) {
    if (!blk.circuitGroupId) continue;
    const existing = byId.get(blk.circuitGroupId);
    if (existing) {
      existing.count += 1;
      continue;
    }
    byId.set(blk.circuitGroupId, {
      groupId: blk.circuitGroupId,
      label: blk.circuitLabel ?? 'Circuit',
      rounds: blk.circuitRounds ?? 3,
      mode: blk.circuitMode ?? 'rounds',
      ...(blk.circuitWorkSec !== undefined ? { workSec: blk.circuitWorkSec } : {}),
      ...(blk.circuitRestSec !== undefined ? { restSec: blk.circuitRestSec } : {}),
      count: 1,
    });
  }
  return Array.from(byId.values());
}

function clearCircuitFields(block: WorkoutTemplateBlock): WorkoutTemplateBlock {
  const next: WorkoutTemplateBlock = { ...block };
  delete next.circuitGroupId;
  delete next.circuitLabel;
  delete next.circuitRounds;
  delete next.circuitMode;
  delete next.circuitWorkSec;
  delete next.circuitRestSec;
  return next;
}

function copyCircuitMetaFrom(
  block: WorkoutTemplateBlock,
  source: Pick<
    WorkoutTemplateBlock,
    | 'circuitGroupId'
    | 'circuitLabel'
    | 'circuitRounds'
    | 'circuitMode'
    | 'circuitWorkSec'
    | 'circuitRestSec'
  >,
): WorkoutTemplateBlock {
  const next = clearCircuitFields(block);
  const rounds = source.circuitRounds ?? 3;
  return {
    ...next,
    sets: Math.min(8, Math.max(1, rounds)),
    ...(source.circuitGroupId ? { circuitGroupId: source.circuitGroupId } : {}),
    ...(source.circuitLabel ? { circuitLabel: source.circuitLabel } : {}),
    circuitRounds: rounds,
    circuitMode: source.circuitMode ?? 'rounds',
    ...(source.circuitWorkSec !== undefined ? { circuitWorkSec: source.circuitWorkSec } : {}),
    ...(source.circuitRestSec !== undefined ? { circuitRestSec: source.circuitRestSec } : {}),
  };
}

export function assignBlockToCircuit(
  blocks: WorkoutTemplateBlock[],
  blockIndex: number,
  targetGroupId: string | 'new' | null,
  templateId: string,
): WorkoutTemplateBlock[] {
  if (blockIndex < 0 || blockIndex >= blocks.length) return blocks;
  const targetBlock = blocks[blockIndex];
  if (!targetBlock) return blocks;

  if (targetGroupId === null) {
    return blocks.map((blk, idx) => (idx === blockIndex ? clearCircuitFields(blk) : blk));
  }

  if (targetGroupId === 'new') {
    const existingIds = new Set(blocks.map((b) => b.circuitGroupId).filter(Boolean));
    let n = existingIds.size + 1;
    let groupId = `circuit-${templateId}-${n}`;
    while (existingIds.has(groupId)) {
      n += 1;
      groupId = `circuit-${templateId}-${n}`;
    }
    const label = existingIds.size === 0 ? 'Circuit' : `Circuit ${existingIds.size + 1}`;
    const updated = copyCircuitMetaFrom(targetBlock, {
      circuitGroupId: groupId,
      circuitLabel: label,
      circuitRounds: 3,
      circuitMode: 'rounds',
      circuitRestSec: 90,
    });
    return blocks.map((blk, idx) => (idx === blockIndex ? updated : blk));
  }

  const refStation = blocks.find((b) => b.circuitGroupId === targetGroupId);
  if (!refStation) return blocks;

  const updated = copyCircuitMetaFrom(targetBlock, refStation);
  const withoutTarget = blocks.filter((_, idx) => idx !== blockIndex);

  // Move right after the last station of targetGroupId so circuit stays contiguous.
  let lastGroupIdx = -1;
  withoutTarget.forEach((blk, idx) => {
    if (blk.circuitGroupId === targetGroupId) lastGroupIdx = idx;
  });

  if (lastGroupIdx < 0) {
    return blocks.map((blk, idx) => (idx === blockIndex ? updated : blk));
  }

  const next = [...withoutTarget];
  next.splice(lastGroupIdx + 1, 0, updated);
  return next;
}

export function updateCircuitGroupMetadata(
  blocks: WorkoutTemplateBlock[],
  groupId: string,
  patch: {
    circuitLabel?: string;
    circuitRounds?: number;
    circuitMode?: 'rounds' | 'interval_30_10';
    circuitWorkSec?: number;
    circuitRestSec?: number;
  },
): WorkoutTemplateBlock[] {
  return blocks.map((blk) => {
    if (blk.circuitGroupId !== groupId) return blk;
    const nextRounds = patch.circuitRounds ?? blk.circuitRounds ?? 3;
    const nextMode = patch.circuitMode ?? blk.circuitMode ?? 'rounds';
    const next: WorkoutTemplateBlock = {
      ...blk,
      sets: Math.min(8, Math.max(1, nextRounds)),
      circuitLabel: patch.circuitLabel ?? blk.circuitLabel ?? 'Circuit',
      circuitRounds: nextRounds,
      circuitMode: nextMode,
    };
    if (nextMode === 'interval_30_10') {
      next.circuitWorkSec = patch.circuitWorkSec ?? blk.circuitWorkSec ?? 30;
      next.circuitRestSec = patch.circuitRestSec ?? blk.circuitRestSec ?? 10;
    } else {
      delete next.circuitWorkSec;
      next.circuitRestSec = patch.circuitRestSec ?? blk.circuitRestSec ?? 90;
    }
    return next;
  });
}

export function reorderTemplateBlocks(
  blocks: WorkoutTemplateBlock[],
  fromIdx: number,
  toIdx: number,
): WorkoutTemplateBlock[] {
  const len = blocks.length;
  if (fromIdx === toIdx || fromIdx < 0 || fromIdx >= len || toIdx < 0 || toIdx >= len) {
    return blocks;
  }

  const next = blocks.map((b) => ({ ...b }));
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);

  const prevNeighbor = toIdx > 0 ? next[toIdx - 1] : undefined;
  const nextNeighbor = toIdx < next.length - 1 ? next[toIdx + 1] : undefined;

  // If dropped strictly between two stations of the same circuit, join it automatically.
  if (
    prevNeighbor?.circuitGroupId &&
    nextNeighbor?.circuitGroupId &&
    prevNeighbor.circuitGroupId === nextNeighbor.circuitGroupId
  ) {
    next[toIdx] = copyCircuitMetaFrom(moved, prevNeighbor);
    return next;
  }

  // If moved away so neither neighbor shares its circuit while other stations remain elsewhere, detach cleanly.
  if (moved.circuitGroupId) {
    const sharesNeighbor =
      prevNeighbor?.circuitGroupId === moved.circuitGroupId ||
      nextNeighbor?.circuitGroupId === moved.circuitGroupId;
    const otherStationsCount = next.filter(
      (b, idx) => idx !== toIdx && b.circuitGroupId === moved.circuitGroupId,
    ).length;
    if (!sharesNeighbor && otherStationsCount > 0) {
      next[toIdx] = clearCircuitFields(moved);
    }
  }

  return next;
}

export function deriveTemplateShortName(name: string): string {
  const cleaned = name.replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return 'Séance';
  }
  if (cleaned.length <= 24) {
    return cleaned;
  }
  const splitParts = cleaned.split(/\s+(?:—|:|-)\s+/);
  const firstSegment = splitParts[0]?.trim() ?? '';
  if (firstSegment.length >= 3 && firstSegment.length <= 24) {
    return firstSegment;
  }
  const slice = cleaned.slice(0, 23);
  const lastSpace = slice.lastIndexOf(' ');
  const trimmed = lastSpace >= 10 ? slice.slice(0, lastSpace) : slice;
  return `${trimmed.trim()}…`.slice(0, 40);
}

export function healStaleTemplateShortNames(
  templates: WorkoutTemplate[],
  defaults: WorkoutTemplate[] = createDefaultWorkoutTemplates(),
): WorkoutTemplate[] {
  const defaultById = new Map(defaults.map((d) => [d.id, d]));
  return templates.map((tpl) => {
    const def = defaultById.get(tpl.id);
    if (!def) {
      return tpl;
    }
    const nameTrimmed = tpl.name.trim();
    const shortTrimmed = tpl.shortName.trim();
    if (
      nameTrimmed !== def.name.trim() &&
      shortTrimmed === def.shortName.trim() &&
      !nameTrimmed.toLowerCase().startsWith(shortTrimmed.toLowerCase())
    ) {
      return {
        ...tpl,
        shortName: deriveTemplateShortName(nameTrimmed),
      };
    }
    return tpl;
  });
}

function clampTemplateInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function truncateTemplateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1)}…`;
}

export function buildTemplateFromAiLog(
  parsed: ParsedWorkoutLogResult,
  catalog: Exercise[],
  options?: { id?: string; nowIso?: string },
): WorkoutTemplate {
  const nowIso = options?.nowIso ?? new Date().toISOString();
  const catalogMap = new Map(catalog.map((e) => [e.id, e]));
  const templateId = options?.id ?? `tpl-custom-ai-${Date.now().toString(36)}`;

  const blocks: WorkoutTemplateBlock[] = [];
  const nonWarmupCategories: Exercise['category'][] = [];
  let prevCircuitKey: string | null = null;
  let currentCircuitGroupId: string | undefined;
  let circuitCounter = 0;

  for (const entry of parsed.exercises) {
    if (blocks.length >= 16) break;
    const ex = catalogMap.get(entry.exerciseId);
    if (!ex || entry.sets.length === 0) continue;

    const section: WorkoutTemplateBlock['section'] =
      ex.movementPattern === 'warmup'
        ? 'warmup'
        : ex.category === 'handstand_skill'
          ? 'handstand_fresh'
          : ex.category === 'front_lever_bonus'
            ? 'bonus_fl'
            : ex.category === 'compression_core' || ex.category === 'prehab'
              ? 'accessory_core_prehab'
              : 'main';

    if (section !== 'warmup') {
      nonWarmupCategories.push(ex.category);
    }

    const sortedReps = entry.sets
      .map((s) => s.repsOrSec)
      .sort((a, b) => a - b);
    const medianReps = sortedReps[Math.floor(sortedReps.length / 2)] ?? ex.repRangeMin;

    const maxLoad = entry.sets.reduce(
      (max, s) => Math.max(max, s.loadKg ?? 0),
      0,
    );
    const targetLoadKg =
      ex.metricType === 'weighted_reps' && maxLoad > 0
        ? Math.min(200, Math.round(maxLoad * 10) / 10)
        : undefined;

    const rawCircuitLabel = entry.circuitLabel?.trim();
    const normCircuitKey = rawCircuitLabel ? rawCircuitLabel.toLowerCase().replace(/\s+/g, ' ') : null;
    let circuitMeta: Pick<
      WorkoutTemplateBlock,
      'circuitGroupId' | 'circuitLabel' | 'circuitRounds' | 'circuitMode' | 'circuitRestSec'
    > = {};

    if (rawCircuitLabel && normCircuitKey) {
      if (normCircuitKey !== prevCircuitKey) {
        circuitCounter += 1;
        currentCircuitGroupId = `circuit-${templateId}-${circuitCounter}`;
        prevCircuitKey = normCircuitKey;
      }
      circuitMeta = {
        circuitGroupId: currentCircuitGroupId,
        circuitLabel: truncateTemplateText(rawCircuitLabel, 80),
        circuitRounds: clampTemplateInt(entry.sets.length, 1, 6),
        circuitMode: 'rounds',
        circuitRestSec: 90,
      };
    } else {
      prevCircuitKey = null;
      currentCircuitGroupId = undefined;
    }

    blocks.push({
      exerciseId: ex.id,
      section,
      sets: clampTemplateInt(entry.sets.length, 1, 8),
      repsOrSec: clampTemplateInt(medianReps, 1, 300),
      restSec: clampTemplateInt(ex.defaultRestSec, 0, 360),
      ...(targetLoadKg !== undefined ? { targetLoadKg } : {}),
      ...circuitMeta,
    });
  }

  if (blocks.length === 0) {
    throw new Error('Aucun exercice valide pour créer un modèle de séance.');
  }

  const name = truncateTemplateText(
    parsed.inferredTitle.trim() || 'Séance personnalisée',
    100,
  );
  const shortName = deriveTemplateShortName(name);
  const baseSessionType: TrainableSessionType =
    parsed.inferredSessionType === 'pull_force_mu' ||
    parsed.inferredSessionType === 'push_1_planche_hspu' ||
    parsed.inferredSessionType === 'push_2_planche_dips' ||
    parsed.inferredSessionType === 'bonus_6'
      ? parsed.inferredSessionType
      : 'bonus_6';

  const isAbsOnly =
    nonWarmupCategories.length > 0 &&
    nonWarmupCategories.every((cat) => cat === 'compression_core');

  const description = truncateTemplateText(
    parsed.summaryNotes?.trim() || 'Séance ajoutée depuis le journal dicté IA.',
    240,
  );

  return WorkoutTemplateSchema.parse({
    id: templateId,
    name,
    shortName,
    category: isAbsOnly ? 'abs' : 'custom',
    baseSessionType,
    description,
    durationMin: clampTemplateInt(parsed.durationMin, 10, 180),
    isDefault: false,
    blocks,
    updatedAt: nowIso,
  });
}


