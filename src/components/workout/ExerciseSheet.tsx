import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Ban,
  CheckCircle2,
  MapPin,
  Pin,
  ShieldAlert,
  Trash2,
  Video,
} from 'lucide-react';
import { getAlternativeExercises } from '../../domain/index.js';
import type {
  EquipmentProfile,
  Exercise,
  ExercisePreference,
  ExercisePreferenceStatus,
} from '../../domain/schemas.js';
import { Badge, Button, Sheet } from '../ui/Primitives.tsx';
import { TENDON_ZONE_LABELS } from '../ui/domain-labels.ts';

interface ExerciseSheetProps {
  open: boolean;
  exercise: Exercise | null;
  catalog: Exercise[];
  activeEquipment: EquipmentProfile;
  preferences: ExercisePreference[];
  preference: ExercisePreference | undefined;
  onClose: () => void;
  onSetPreference: (exerciseId: string, status: ExercisePreferenceStatus) => Promise<void> | void;
  onSwapToday: (fromExerciseId: string, toExerciseId: string) => void;
  onRemoveToday?: (exerciseId: string) => void;
  onAnalyzeVideo: (exerciseId: string) => void;
}

const RISK_META: Record<
  Exercise['tendonRiskLevel'],
  { label: string; tone: 'ok' | 'warn' | 'danger' }
> = {
  low: { label: 'Risque tendineux faible', tone: 'ok' },
  moderate: { label: 'Risque tendineux modéré', tone: 'warn' },
  high: { label: 'Risque tendineux élevé', tone: 'danger' },
};

export function ExerciseSheet({
  open,
  exercise,
  catalog,
  activeEquipment,
  preferences,
  preference,
  onClose,
  onSetPreference,
  onSwapToday,
  onRemoveToday,
  onAnalyzeVideo,
}: ExerciseSheetProps) {
  const [showAlternatives, setShowAlternatives] = useState(false);

  const alternatives = useMemo(() => {
    if (!exercise) return [];
    return getAlternativeExercises(exercise.id, catalog, activeEquipment, preferences).slice(0, 6);
  }, [exercise, catalog, activeEquipment, preferences]);

  if (!exercise) return null;

  const isPinned = preference?.status === 'pinned';
  const isExcluded = preference?.status === 'excluded';
  const riskMeta = RISK_META[exercise.tendonRiskLevel];

  return (
    <Sheet
      id="exercise-detail-sheet"
      open={open}
      onClose={() => {
        setShowAlternatives(false);
        onClose();
      }}
      title={exercise.name}
      subtitle={`${exercise.defaultSets} séries × ${exercise.repRangeMin}–${exercise.repRangeMax}${
        exercise.metricType === 'isometric_sec' ? ' s' : ' reps'
      } • Repos ${exercise.defaultRestSec} s`}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={riskMeta.tone}>
            <ShieldAlert size={12} />
            {riskMeta.label}
          </Badge>
          {exercise.stressedTendons.map((zone) => (
            <Badge key={zone} tone="neutral">
              {TENDON_ZONE_LABELS[zone].shortLabel}
            </Badge>
          ))}
          {isPinned ? <Badge tone="accent">Épinglé</Badge> : null}
          {isExcluded ? <Badge tone="danger">Exclu</Badge> : null}
        </div>

        {exercise.setupCueNoFloorTape ? (
          <div
            className="flex items-start gap-2.5 rounded-2xl border p-3"
            style={{
              backgroundColor: 'var(--skill-soft)',
              borderColor: 'var(--skill)',
              color: 'var(--ink)',
            }}
          >
            <MapPin size={17} className="mt-0.5 shrink-0" style={{ color: 'var(--skill)' }} />
            <div>
              <p className="text-xs font-extrabold" style={{ color: 'var(--skill)' }}>
                Repère d’installation sans marquage au sol
              </p>
              <p className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                {exercise.setupCueNoFloorTape}
              </p>
            </div>
          </div>
        ) : null}

        <div>
          <h4 className="mb-2 text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
            Checklist « Rep Clean »
          </h4>
          <ul className="space-y-2">
            {exercise.cleanRepChecklist.map((item, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs leading-snug"
                style={{
                  backgroundColor: 'var(--surface-elevated)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink-secondary)',
                }}
              >
                <CheckCircle2 size={15} className="mt-0.5 shrink-0" style={{ color: 'var(--ok)' }} />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="mb-2 text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
            Conseils clés
          </h4>
          <ul className="space-y-1.5">
            {exercise.coachingTips.map((tip, idx) => (
              <li key={idx} className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                • {tip}
              </li>
            ))}
          </ul>
        </div>

        <Button
          id="exercise-sheet-video-btn"
          variant="primary"
          fullWidth
          size="lg"
          onClick={() => {
            onAnalyzeVideo(exercise.id);
            onClose();
          }}
        >
          <Video size={18} />
          Analyser une vidéo IA
        </Button>

        <div className="grid grid-cols-2 gap-2">
          <Button
            id="exercise-sheet-pin-btn"
            variant={isPinned ? 'skill' : 'secondary'}
            onClick={() =>
              void onSetPreference(exercise.id, isPinned ? 'neutral' : 'pinned')
            }
          >
            <Pin size={16} />
            {isPinned ? 'Désépingler' : 'Épingler'}
          </Button>
          <Button
            id="exercise-sheet-swap-btn"
            variant="secondary"
            onClick={() => setShowAlternatives((prev) => !prev)}
          >
            <ArrowLeftRight size={16} />
            Swap aujourd’hui
          </Button>
        </div>

        {showAlternatives ? (
          <div
            className="space-y-2 rounded-2xl border p-3"
            style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}
          >
            <p className="text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
              Variantes compatibles ({activeEquipment.name})
            </p>
            {alternatives.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                Aucune alternative compatible trouvée pour ce matériel.
              </p>
            ) : (
              alternatives.map((alt) => (
                <button
                  key={alt.id}
                  id={`exercise-swap-option-${alt.id}`}
                  type="button"
                  onClick={() => {
                    onSwapToday(exercise.id, alt.id);
                    setShowAlternatives(false);
                    onClose();
                  }}
                  className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold">{alt.name}</p>
                    <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
                      {alt.metricType === 'isometric_sec' ? 'Isométrie' : alt.metricType === 'weighted_reps' ? 'Lesté' : 'Poids du corps'}
                    </p>
                  </div>
                  <ArrowLeftRight size={15} style={{ color: 'var(--accent)' }} className="shrink-0" />
                </button>
              ))
            )}
          </div>
        ) : null}

        {onRemoveToday ? (
          <Button
            id="exercise-sheet-remove-today-btn"
            variant="ghost"
            fullWidth
            onClick={() => {
              onRemoveToday(exercise.id);
              setShowAlternatives(false);
              onClose();
            }}
          >
            <Trash2 size={16} />
            Retirer de cette séance
          </Button>
        ) : null}

        <Button
          id="exercise-sheet-exclude-btn"
          variant={isExcluded ? 'secondary' : 'danger'}
          fullWidth
          onClick={() => {
            void onSetPreference(exercise.id, isExcluded ? 'neutral' : 'excluded');
            onClose();
          }}
        >
          <Ban size={16} />
          {isExcluded ? 'Réintégrer l’exercice' : 'Exclure définitivement'}
        </Button>
      </div>
    </Sheet>
  );
}
