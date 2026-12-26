import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Ban,
  CheckCircle2,
  ExternalLink,
  Film,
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
import { listFormVideoRecords, type FormVideoRecord } from '../../lib/form-video-vault.ts';
import { Badge, Button, SegmentedTabs, Sheet } from '../ui/Primitives.tsx';
import { TENDON_ZONE_LABELS, formatShortDate } from '../ui/domain-labels.ts';
import { ExerciseDiagram } from './ExerciseDiagram.tsx';

export type ExerciseSheetTab = 'guide' | 'actions';

interface ExerciseSheetProps {
  open: boolean;
  exercise: Exercise | null;
  catalog: Exercise[];
  activeEquipment: EquipmentProfile;
  preferences: ExercisePreference[];
  preference: ExercisePreference | undefined;
  initialTab?: ExerciseSheetTab;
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

const VERDICT_BADGE: Record<FormVideoRecord['verdict'], { label: string; tone: 'ok' | 'warn' | 'danger' }> = {
  clean: { label: 'CLEAN', tone: 'ok' },
  self_clean: { label: 'Propre', tone: 'ok' },
  borderline: { label: 'LIMITE', tone: 'warn' },
  self_review: { label: 'À revoir', tone: 'warn' },
  no_rep: { label: 'NO-REP', tone: 'danger' },
};

export function ExerciseSheet({
  open,
  exercise,
  catalog,
  activeEquipment,
  preferences,
  preference,
  initialTab = 'guide',
  onClose,
  onSetPreference,
  onSwapToday,
  onRemoveToday,
  onAnalyzeVideo,
}: ExerciseSheetProps) {
  const [tab, setTab] = useState<ExerciseSheetTab>(initialTab);
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});
  const [recentClips, setRecentClips] = useState<FormVideoRecord[]>([]);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setCheckedItems({});
    }
  }, [open, initialTab, exercise?.id]);

  useEffect(() => {
    let active = true;
    if (!open || !exercise) return;
    void listFormVideoRecords(exercise.id).then((records) => {
      if (active) setRecentClips(records.slice(0, 4));
    });
    return () => {
      active = false;
    };
  }, [open, exercise]);

  const alternatives = useMemo(() => {
    if (!exercise) return [];
    return getAlternativeExercises(exercise.id, catalog, activeEquipment, preferences).slice(0, 8);
  }, [exercise, catalog, activeEquipment, preferences]);

  if (!exercise) return null;

  const isPinned = preference?.status === 'pinned';
  const isExcluded = preference?.status === 'excluded';
  const riskMeta = RISK_META[exercise.tendonRiskLevel];
  const demoSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    exercise.videoSearchQuery ?? `${exercise.standardName ?? exercise.name} calisthenics technique tutorial`,
  )}`;

  return (
    <Sheet
      id="exercise-detail-sheet"
      open={open}
      onClose={onClose}
      title={exercise.name}
      subtitle={`${exercise.defaultSets} séries × ${exercise.repRangeMin}–${exercise.repRangeMax}${
        exercise.metricType === 'isometric_sec' ? ' s' : ' reps'
      } • Repos ${exercise.defaultRestSec} s`}
    >
      <div className="space-y-4">
        <SegmentedTabs
          idPrefix="exercise-sheet-tab"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'guide', label: 'Schéma & Rep Clean' },
            {
              value: 'actions',
              label: 'Vidéos & Options',
              badge: recentClips.length > 0 ? String(recentClips.length) : undefined,
            },
          ]}
        />

        {tab === 'guide' ? (
          <div className="space-y-4">
            {exercise.standardName ? (
              <p className="text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
                Nom standard : <span style={{ color: 'var(--ink-secondary)' }}>{exercise.standardName}</span>
              </p>
            ) : null}

            <ExerciseDiagram exercise={exercise} />

            <a
              id="exercise-sheet-guide-demo-link"
              href={demoSearchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border px-4 text-xs font-bold"
              style={{
                backgroundColor: 'var(--surface-elevated)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            >
              <ExternalLink size={15} style={{ color: 'var(--skill)' }} />
              Voir une démo vidéo (YouTube)
            </a>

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
                Checklist « Rep Clean » (coche pour vérifier)
              </h4>
              <ul className="space-y-2">
                {exercise.cleanRepChecklist.map((item, idx) => {
                  const checked = Boolean(checkedItems[idx]);
                  return (
                    <li key={idx}>
                      <button
                        type="button"
                        aria-pressed={checked}
                        onClick={() =>
                          setCheckedItems((prev) => ({ ...prev, [idx]: !prev[idx] }))
                        }
                        className="flex min-h-[48px] w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs leading-snug transition-colors"
                        style={{
                          backgroundColor: checked ? 'var(--ok-soft)' : 'var(--surface-elevated)',
                          borderColor: checked ? 'var(--ok)' : 'var(--border)',
                          color: checked ? 'var(--ink)' : 'var(--ink-secondary)',
                        }}
                      >
                        <CheckCircle2
                          size={16}
                          className="mt-0.5 shrink-0"
                          style={{ color: checked ? 'var(--ok)' : 'var(--muted)' }}
                        />
                        <span>{item}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div>
              <h4 className="mb-2 text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                Conseils d’exécution
              </h4>
              <ul className="space-y-1.5">
                {exercise.coachingTips.map((tip, idx) => (
                  <li key={idx} className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                    • {tip}
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h4 className="mb-1.5 text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                Muscles principaux
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {exercise.primaryMuscles.map((muscle) => (
                  <Badge key={muscle} tone="neutral">
                    {muscle}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Saved local clips for this exercise */}
            {recentClips.length > 0 ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--skill)' }}>
                    Tes clips récents sur cet exercice
                  </h4>
                  <Badge tone="skill">
                    <Film size={12} />
                    {recentClips.length}
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {recentClips.map((clip) => {
                    const meta = VERDICT_BADGE[clip.verdict];
                    return (
                      <div
                        key={clip.id}
                        className="overflow-hidden rounded-xl border"
                        style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border)' }}
                      >
                        {clip.previewDataUrls[0] ? (
                          <img
                            src={clip.previewDataUrls[0]}
                            alt={`Aperçu ${exercise.shortName}`}
                            className="h-20 w-full object-cover"
                          />
                        ) : null}
                        <div className="flex items-center justify-between gap-1 px-2 py-1.5">
                          <span className="text-[10px] font-semibold" style={{ color: 'var(--muted)' }}>
                            {formatShortDate(clip.capturedAt)}
                          </span>
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <div className="space-y-2">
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
                Analyser ma vidéo IA
              </Button>

              <a
                id="exercise-sheet-demo-link"
                href={demoSearchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border px-4 text-sm font-bold"
                style={{
                  backgroundColor: 'var(--surface-elevated)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              >
                <ExternalLink size={16} style={{ color: 'var(--skill)' }} />
                Voir une démo vidéo (YouTube)
              </a>
            </div>

            {/* Instant inline swap section */}
            <div
              className="space-y-2 rounded-2xl border p-3"
              style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold" style={{ color: 'var(--ink)' }}>
                  Remplacer aujourd’hui ({activeEquipment.name})
                </p>
                <ArrowLeftRight size={14} style={{ color: 'var(--accent)' }} />
              </div>
              {alternatives.length === 0 ? (
                <p className="text-xs" style={{ color: 'var(--muted)' }}>
                  Aucune alternative compatible trouvée pour ce matériel.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {alternatives.map((alt) => (
                    <button
                      key={alt.id}
                      id={`exercise-swap-option-${alt.id}`}
                      type="button"
                      onClick={() => {
                        onSwapToday(exercise.id, alt.id);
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
                          {alt.metricType === 'isometric_sec'
                            ? 'Isométrie'
                            : alt.metricType === 'weighted_reps'
                              ? 'Lesté'
                              : 'Poids du corps'}
                        </p>
                      </div>
                      <ArrowLeftRight size={15} style={{ color: 'var(--accent)' }} className="shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>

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
              {onRemoveToday ? (
                <Button
                  id="exercise-sheet-remove-today-btn"
                  variant="ghost"
                  onClick={() => {
                    onRemoveToday(exercise.id);
                    onClose();
                  }}
                >
                  <Trash2 size={16} />
                  Retirer du jour
                </Button>
              ) : null}
            </div>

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
        )}
      </div>
    </Sheet>
  );
}
