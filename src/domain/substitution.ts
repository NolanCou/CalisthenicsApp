import type {
  EquipmentProfile,
  Exercise,
  ExercisePreference,
  TendonZone,
} from './schemas.js';

export interface ResolvedExerciseResult {
  exercise: Exercise;
  substituted: boolean;
  reason?: string;
  originalExerciseId?: string;
}

const TENDON_RISK_RANK: Record<Exercise['tendonRiskLevel'], number> = {
  low: 0,
  moderate: 1,
  high: 2,
};

export function isExerciseCompatibleWithEquipment(
  exercise: Exercise,
  equipmentProfile: EquipmentProfile,
): boolean {
  const available = new Set(equipmentProfile.availableEquipment);
  return exercise.requiredEquipment.every((item) => available.has(item));
}

function buildPreferenceMap(preferences: ExercisePreference[]): Map<string, ExercisePreference> {
  return new Map(preferences.map((pref) => [pref.exerciseId, pref]));
}

function isSafeForMainContext(candidate: Exercise, original: Exercise): boolean {
  if (original.category === 'front_lever_bonus') {
    return true;
  }
  return candidate.category !== 'front_lever_bonus' && candidate.allowedInMainSessions;
}

function stressesAvoidedTendon(exercise: Exercise, avoidSet: Set<TendonZone>): boolean {
  if (avoidSet.size === 0) {
    return false;
  }
  return exercise.stressedTendons.some((zone) => avoidSet.has(zone));
}

function collectFallbackIdsForProfile(
  exercise: Exercise,
  equipmentProfile: EquipmentProfile,
): string[] {
  const ids: string[] = [];
  const pushUnique = (id: string | undefined) => {
    if (id && id !== exercise.id && !ids.includes(id)) {
      ids.push(id);
    }
  };

  if (equipmentProfile.presetType === 'vacation_none') {
    pushUnique(exercise.noEquipmentAlternativeId);
  } else if (equipmentProfile.presetType === 'vacation_bar_only') {
    pushUnique(exercise.barOnlyAlternativeId);
  }

  for (const fallbackId of exercise.fallbackExerciseIds) {
    pushUnique(fallbackId);
  }
  pushUnique(exercise.noEquipmentAlternativeId);
  pushUnique(exercise.barOnlyAlternativeId);

  return ids;
}

function rankCompatibleCandidates(
  target: Exercise,
  candidates: Exercise[],
  fallbackOrder: string[],
  prefMap: Map<string, ExercisePreference>,
  avoidSet: Set<TendonZone>,
  prioritizeLowTendonStress: boolean,
  activeSet?: Set<string>,
): Exercise[] {
  const fallbackIndex = new Map<string, number>();
  fallbackOrder.forEach((id, idx) => fallbackIndex.set(id, idx));

  return [...candidates].sort((a, b) => {
    const aPinned = prefMap.get(a.id)?.status === 'pinned' ? 0 : 1;
    const bPinned = prefMap.get(b.id)?.status === 'pinned' ? 0 : 1;
    if (aPinned !== bPinned) {
      return aPinned - bPinned;
    }

    if (activeSet && activeSet.size > 0) {
      const aActive = activeSet.has(a.id) ? 0 : 1;
      const bActive = activeSet.has(b.id) ? 0 : 1;
      if (aActive !== bActive) {
        return aActive - bActive;
      }
    }

    if (prioritizeLowTendonStress && avoidSet.size > 0) {
      const aStresses = stressesAvoidedTendon(a, avoidSet) ? 1 : 0;
      const bStresses = stressesAvoidedTendon(b, avoidSet) ? 1 : 0;
      if (aStresses !== bStresses) {
        return aStresses - bStresses;
      }

      const aRisk = TENDON_RISK_RANK[a.tendonRiskLevel];
      const bRisk = TENDON_RISK_RANK[b.tendonRiskLevel];
      if (aRisk !== bRisk) {
        return aRisk - bRisk;
      }
    }

    const aFallbackIdx = fallbackIndex.has(a.id) ? (fallbackIndex.get(a.id) as number) : 999;
    const bFallbackIdx = fallbackIndex.has(b.id) ? (fallbackIndex.get(b.id) as number) : 999;
    if (aFallbackIdx !== bFallbackIdx) {
      return aFallbackIdx - bFallbackIdx;
    }

    const aSameCat = a.category === target.category ? 0 : 1;
    const bSameCat = b.category === target.category ? 0 : 1;
    if (aSameCat !== bSameCat) {
      return aSameCat - bSameCat;
    }

    const aSamePattern = a.movementPattern === target.movementPattern ? 0 : 1;
    const bSamePattern = b.movementPattern === target.movementPattern ? 0 : 1;
    if (aSamePattern !== bSamePattern) {
      return aSamePattern - bSamePattern;
    }

    const aOrderDiff = Math.abs(a.progressionOrder - target.progressionOrder);
    const bOrderDiff = Math.abs(b.progressionOrder - target.progressionOrder);
    return aOrderDiff - bOrderDiff;
  });
}

export function getAlternativeExercises(
  exerciseId: string,
  catalog: Exercise[],
  equipmentProfile: EquipmentProfile,
  preferences: ExercisePreference[],
  activeExerciseIds?: string[],
): Exercise[] {
  const target = catalog.find((exercise) => exercise.id === exerciseId);
  if (!target) {
    return [];
  }

  const prefMap = buildPreferenceMap(preferences);
  const fallbackOrder = collectFallbackIdsForProfile(target, equipmentProfile);
  const fallbackSet = new Set(fallbackOrder);
  const activeSet =
    activeExerciseIds && activeExerciseIds.length > 0 ? new Set(activeExerciseIds) : undefined;

  const compatible = catalog.filter(
    (candidate) =>
      candidate.id !== target.id &&
      isExerciseCompatibleWithEquipment(candidate, equipmentProfile) &&
      prefMap.get(candidate.id)?.status !== 'excluded' &&
      isSafeForMainContext(candidate, target) &&
      (fallbackSet.has(candidate.id) ||
        candidate.category === target.category ||
        candidate.movementPattern === target.movementPattern),
  );

  return rankCompatibleCandidates(
    target,
    compatible,
    fallbackOrder,
    prefMap,
    new Set(),
    false,
    activeSet,
  );
}

function findBestFallback(
  target: Exercise,
  original: Exercise,
  catalog: Exercise[],
  equipmentProfile: EquipmentProfile,
  prefMap: Map<string, ExercisePreference>,
  avoidSet: Set<TendonZone>,
  prioritizeLowTendonStress: boolean,
  activeSet?: Set<string>,
): Exercise | undefined {
  const fallbackOrder = collectFallbackIdsForProfile(target, equipmentProfile);
  const fallbackSet = new Set(fallbackOrder);

  const pool = catalog.filter(
    (candidate) =>
      candidate.id !== target.id &&
      isExerciseCompatibleWithEquipment(candidate, equipmentProfile) &&
      isSafeForMainContext(candidate, original) &&
      (fallbackSet.has(candidate.id) ||
        candidate.category === target.category ||
        candidate.movementPattern === target.movementPattern),
  );

  const nonExcluded = pool.filter(
    (candidate) => prefMap.get(candidate.id)?.status !== 'excluded',
  );

  const searchPool = nonExcluded.length > 0 ? nonExcluded : pool;
  if (searchPool.length === 0) {
    return undefined;
  }

  const ranked = rankCompatibleCandidates(
    target,
    searchPool,
    fallbackOrder,
    prefMap,
    avoidSet,
    prioritizeLowTendonStress,
    activeSet,
  );
  return ranked[0];
}

export function resolveExerciseForEquipment(
  exerciseId: string,
  catalog: Exercise[],
  equipmentProfile: EquipmentProfile,
  preferences: ExercisePreference[],
  sessionSwaps?: Record<string, string>,
  avoidTendons?: TendonZone[],
  activeExerciseIds?: string[],
): ResolvedExerciseResult {
  const byId = new Map(catalog.map((exercise) => [exercise.id, exercise]));
  const original = byId.get(exerciseId) ?? catalog[0];
  if (!original) {
    throw new Error(`Catalogue vide : impossible de résoudre l’exercice "${exerciseId}".`);
  }

  const prefMap = buildPreferenceMap(preferences);
  const avoidSet = new Set<TendonZone>(avoidTendons ?? []);
  const activeSet =
    activeExerciseIds && activeExerciseIds.length > 0 ? new Set(activeExerciseIds) : undefined;

  let current = original;
  let substitutedReason: string | undefined;

  // 1. Explicit per-session swap takes highest priority.
  const sessionSwapId = sessionSwaps?.[original.id];
  if (sessionSwapId) {
    const swapped = byId.get(sessionSwapId);
    if (swapped && isSafeForMainContext(swapped, original)) {
      current = swapped;
      if (current.id !== original.id) {
        substitutedReason = 'Remplacement temporaire pour cette séance.';
      }
    }
  }

  // 2. Permanent user swap or excluded status (unless already replaced for this session).
  const currentPref = prefMap.get(current.id);
  if (!sessionSwapId && currentPref?.permanentSwapExerciseId) {
    const perm = byId.get(currentPref.permanentSwapExerciseId);
    if (
      perm &&
      prefMap.get(perm.id)?.status !== 'excluded' &&
      isSafeForMainContext(perm, original)
    ) {
      current = perm;
      if (current.id !== original.id) {
        substitutedReason = 'Remplacement permanent configuré.';
      }
    }
  } else if (!sessionSwapId && currentPref?.status === 'excluded') {
    const replacement = findBestFallback(
      current,
      original,
      catalog,
      equipmentProfile,
      prefMap,
      avoidSet,
      avoidSet.size > 0,
      activeSet,
    );
    if (replacement) {
      return {
        exercise: replacement,
        substituted: replacement.id !== original.id,
        reason: 'Exercice exclu — remplacé automatiquement.',
        originalExerciseId: original.id,
      };
    }
  }

  // 3. Equipment incompatibility handling (Vacation None / Bar-Only / fallbacks / same category).
  if (!isExerciseCompatibleWithEquipment(current, equipmentProfile)) {
    const fallback = findBestFallback(
      current,
      original,
      catalog,
      equipmentProfile,
      prefMap,
      avoidSet,
      avoidSet.size > 0,
      activeSet,
    );
    if (fallback) {
      const outsidePool = activeSet && !activeSet.has(fallback.id);
      const equipReason =
        equipmentProfile.presetType === 'vacation_none'
          ? 'Mode vacances sans matériel — variante au sol.'
          : equipmentProfile.presetType === 'vacation_bar_only'
            ? 'Mode vacances barre seule — variante compatible.'
            : outsidePool
              ? 'Adapté au matériel disponible (hors pool actif).'
              : 'Adapté au matériel disponible.';
      return {
        exercise: fallback,
        substituted: fallback.id !== original.id,
        reason: equipReason,
        originalExerciseId: original.id,
      };
    }
  }

  // 4. Tendon avoidance: swap to a gentler compatible alternative if available.
  if (
    avoidSet.size > 0 &&
    stressesAvoidedTendon(current, avoidSet) &&
    current.tendonRiskLevel !== 'low'
  ) {
    const fallbackOrder = collectFallbackIdsForProfile(current, equipmentProfile);
    const fallbackSet = new Set(fallbackOrder);
    const gentlerCandidates = catalog.filter((candidate) => {
      if (candidate.id === current.id) {
        return false;
      }
      if (!isExerciseCompatibleWithEquipment(candidate, equipmentProfile)) {
        return false;
      }
      if (prefMap.get(candidate.id)?.status === 'excluded') {
        return false;
      }
      if (!isSafeForMainContext(candidate, original)) {
        return false;
      }
      if (
        !fallbackSet.has(candidate.id) &&
        candidate.category !== current.category &&
        candidate.movementPattern !== current.movementPattern
      ) {
        return false;
      }
      const lowerRisk =
        TENDON_RISK_RANK[candidate.tendonRiskLevel] < TENDON_RISK_RANK[current.tendonRiskLevel];
      const avoidsZone =
        !stressesAvoidedTendon(candidate, avoidSet) &&
        TENDON_RISK_RANK[candidate.tendonRiskLevel] <= TENDON_RISK_RANK[current.tendonRiskLevel];
      return lowerRisk || avoidsZone;
    });

    if (gentlerCandidates.length > 0) {
      const ranked = rankCompatibleCandidates(
        current,
        gentlerCandidates,
        fallbackOrder,
        prefMap,
        avoidSet,
        true,
        activeSet,
      );
      const chosen = ranked[0];
      return {
        exercise: chosen,
        substituted: chosen.id !== original.id,
        reason: 'Adaptation tendineuse — variante plus douce sélectionnée.',
        originalExerciseId: original.id,
      };
    }
  }

  if (current.id !== original.id) {
    return {
      exercise: current,
      substituted: true,
      reason: substitutedReason ?? 'Exercice adapté.',
      originalExerciseId: original.id,
    };
  }

  return {
    exercise: current,
    substituted: false,
  };
}
