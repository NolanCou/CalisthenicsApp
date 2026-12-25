import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Film, Upload, Video, XCircle } from 'lucide-react';
import { extractVideoKeyframes } from '../../lib/video-keyframes.ts';
import {
  AiVideoAnalysisResultSchema,
  type AiHistoryEntry,
  type AiProposedAction,
  type AiVideoAnalysisResult,
  type Exercise,
} from '../../domain/schemas.js';
import { Badge, Button, Card, SectionHeader } from '../ui/Primitives.tsx';
import { ActionProposalDiffCard } from './ActionProposalDiffCard.tsx';

interface VideoAnalyzerPanelProps {
  catalog: Exercise[];
  preselectedExerciseId: string | null;
  isAuthenticated: boolean;
  getIdToken: () => Promise<string | null>;
  onRecordEntry: (entry: {
    kind: 'video';
    title: string;
    promptOrMeta: string;
    structuredResultJson: string;
    proposedActions: AiProposedAction[];
  }) => Promise<AiHistoryEntry | null>;
  onApplyActions: (historyId: string, actions: AiProposedAction[]) => Promise<void>;
  onUndoActions: (historyId: string) => Promise<void>;
}

const VERDICT_META: Record<
  AiVideoAnalysisResult['verdict'],
  { label: string; tone: 'ok' | 'danger' | 'warn' }
> = {
  clean: { label: 'CLEAN', tone: 'ok' },
  no_rep: { label: 'NO-REP', tone: 'danger' },
  borderline: { label: 'LIMITE', tone: 'warn' },
};

export function VideoAnalyzerPanel({
  catalog,
  preselectedExerciseId,
  isAuthenticated,
  getIdToken,
  onRecordEntry,
  onApplyActions,
  onUndoActions,
}: VideoAnalyzerPanelProps) {
  const analyzable = catalog.filter(
    (e) => e.category !== 'warmup_mobility' && e.category !== 'prehab',
  );
  const [exerciseId, setExerciseId] = useState(
    preselectedExerciseId && analyzable.some((e) => e.id === preselectedExerciseId)
      ? preselectedExerciseId
      : 'adv-tuck-planche',
  );
  const [frames, setFrames] = useState<
    Array<{ timestampSec: number; mimeType: 'image/jpeg'; base64Data: string }>
  >([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AiVideoAnalysisResult | null>(null);
  const [historyEntry, setHistoryEntry] = useState<AiHistoryEntry | null>(null);
  const [applied, setApplied] = useState(false);
  const [undone, setUndone] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  useEffect(() => {
    if (preselectedExerciseId && analyzable.some((e) => e.id === preselectedExerciseId)) {
      setExerciseId(preselectedExerciseId);
    }
  }, [preselectedExerciseId, analyzable]);

  const selectedExercise = analyzable.find((e) => e.id === exerciseId) ?? analyzable[0];

  async function handleFileChange(file: File | null) {
    if (!file) return;
    setError(null);
    setResult(null);
    setHistoryEntry(null);
    setApplied(false);
    setUndone(false);
    setFileName(file.name);
    setExtracting(true);
    try {
      const extracted = await extractVideoKeyframes(file, { targetFrames: 14 });
      if (extracted.frames.length === 0) {
        setError('Aucune image clé extraite depuis cette vidéo.');
        return;
      }
      setFrames(extracted.frames);
      setPreviewUrls(extracted.previewDataUrls);
    } catch {
      setError('Impossible de lire ce fichier vidéo sur cet appareil. Essaie un court clip MP4/MOV.');
    } finally {
      setExtracting(false);
    }
  }

  async function handleAnalyze() {
    if (!selectedExercise || frames.length === 0) return;
    setError(null);

    if (!isAuthenticated) {
      setError('Connecte-toi avec Google pour lancer une analyse vidéo IA.');
      return;
    }

    setAnalyzing(true);
    try {
      const token = await getIdToken();
      if (!token) {
        setError('Session expirée. Reconnecte-toi.');
        return;
      }

      const res = await fetch('/api/ai/analyze-video', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          exerciseId: selectedExercise.id,
          exerciseName: selectedExercise.name,
          cleanRepChecklist: selectedExercise.cleanRepChecklist,
          frames,
        }),
      });

      const payload = (await res.json()) as { error?: string } & Record<string, unknown>;
      if (!res.ok) {
        setError(payload.error || 'Analyse vidéo impossible pour le moment.');
        return;
      }

      const parsed = AiVideoAnalysisResultSchema.safeParse(payload);
      if (!parsed.success) {
        setError('Format d’analyse inattendu. Réessaie.');
        return;
      }

      setResult(parsed.data);
      const saved = await onRecordEntry({
        kind: 'video',
        title: `Analyse vidéo — ${selectedExercise.shortName}`,
        promptOrMeta: `${fileName ?? 'clip'} (${frames.length} images clés)`,
        structuredResultJson: JSON.stringify(parsed.data),
        proposedActions: parsed.data.proposedActions,
      });
      setHistoryEntry(saved);
    } catch {
      setError('Erreur réseau lors de l’analyse vidéo.');
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card id="video-analyzer-card">
        <SectionHeader
          title="Analyse vidéo Rep Clean"
          subtitle="Extraction locale d’images clés depuis tes clips .MOV / .MP4."
          action={<Video size={20} style={{ color: 'var(--skill)' }} />}
        />

        <div className="space-y-3">
          <div>
            <label
              htmlFor="video-exercise-select"
              className="mb-1.5 block text-xs font-bold"
              style={{ color: 'var(--ink-secondary)' }}
            >
              Exercice filmé
            </label>
            <select
              id="video-exercise-select"
              value={exerciseId}
              onChange={(e) => setExerciseId(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border px-3 text-sm"
              style={{
                backgroundColor: 'var(--surface-muted)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            >
              {analyzable.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name}
                </option>
              ))}
            </select>
          </div>

          <label
            htmlFor="video-file-input"
            className="flex min-h-[76px] w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed p-4 text-center"
            style={{
              backgroundColor: 'var(--surface-muted)',
              borderColor: frames.length > 0 ? 'var(--skill)' : 'var(--border-strong)',
              color: 'var(--ink-secondary)',
            }}
          >
            {extracting ? (
              <span className="text-xs font-bold" style={{ color: 'var(--skill)' }}>
                Extraction des images clés en cours...
              </span>
            ) : (
              <>
                <Upload size={20} style={{ color: 'var(--skill)' }} />
                <span className="text-xs font-extrabold">
                  {fileName ? `Clip chargé : ${fileName}` : 'Choisir une vidéo (.MOV / .MP4)'}
                </span>
                <span className="text-[11px]" style={{ color: 'var(--muted)' }}>
                  12 à 16 images extraites directement sur ton téléphone
                </span>
              </>
            )}
            <input
              id="video-file-input"
              type="file"
              accept="video/*"
              className="sr-only"
              onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
            />
          </label>

          {previewUrls.length > 0 ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--muted)' }}>
                  <Film size={14} />
                  {previewUrls.length} images extraites
                </span>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                {previewUrls.map((src, idx) => (
                  <img
                    key={idx}
                    src={src}
                    alt={`Image clé ${idx + 1}`}
                    className="h-20 w-16 shrink-0 rounded-xl border object-cover"
                    style={{ borderColor: 'var(--border)' }}
                  />
                ))}
              </div>
            </div>
          ) : null}

          <Button
            id="video-analyze-submit-btn"
            variant="primary"
            fullWidth
            size="lg"
            disabled={frames.length === 0 || extracting || analyzing}
            onClick={() => void handleAnalyze()}
          >
            <Video size={18} />
            {analyzing ? 'Analyse de la technique...' : 'Analyser la vidéo'}
          </Button>

          {error ? (
            <div
              className="flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--danger-soft)',
                borderColor: 'var(--danger)',
                color: 'var(--danger)',
              }}
            >
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}
        </div>
      </Card>

      {result ? (
        <Card id="video-analysis-result-card">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-extrabold" style={{ color: 'var(--ink)' }}>
              Verdict technique
            </h3>
            <div className="flex items-center gap-2">
              <Badge tone={VERDICT_META[result.verdict].tone}>
                {VERDICT_META[result.verdict].label}
              </Badge>
              <span className="font-mono-num text-xs font-bold" style={{ color: 'var(--muted)' }}>
                {Math.round(result.confidence * 100)} %
              </span>
            </div>
          </div>

          <p className="mb-4 text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
            {result.summary}
          </p>

          <div className="mb-4 space-y-2">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
              Checklist vérifiée
            </h4>
            {result.checklistFindings.map((item, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs"
                style={{
                  backgroundColor: 'var(--surface-muted)',
                  borderColor: 'var(--border)',
                }}
              >
                {item.passed ? (
                  <CheckCircle2 size={15} className="mt-0.5 shrink-0" style={{ color: 'var(--ok)' }} />
                ) : (
                  <XCircle size={15} className="mt-0.5 shrink-0" style={{ color: 'var(--danger)' }} />
                )}
                <div>
                  <p className="font-bold" style={{ color: 'var(--ink)' }}>
                    {item.criterion}
                  </p>
                  <p className="mt-0.5 text-[11px]" style={{ color: 'var(--muted)' }}>
                    {item.observation}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="mb-4">
            <h4 className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
              Points techniques clés
            </h4>
            <ul className="space-y-1 text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
              {result.technicalPoints.map((pt, idx) => (
                <li key={idx}>• {pt}</li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--skill)' }}>
              Correctifs conseillés
            </h4>
            <ul className="space-y-1 text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
              {result.correctiveDrills.map((drill, idx) => (
                <li key={idx}>• {drill}</li>
              ))}
            </ul>
          </div>

          <ActionProposalDiffCard
            idPrefix="video-analysis-actions"
            actions={result.proposedActions}
            applied={applied}
            undone={undone}
            busy={busyAction}
            onApply={async () => {
              if (!historyEntry) return;
              setBusyAction(true);
              try {
                await onApplyActions(historyEntry.id, result.proposedActions);
                setApplied(true);
                setUndone(false);
              } finally {
                setBusyAction(false);
              }
            }}
            onUndo={async () => {
              if (!historyEntry) return;
              setBusyAction(true);
              try {
                await onUndoActions(historyEntry.id);
                setUndone(true);
              } finally {
                setBusyAction(false);
              }
            }}
          />
        </Card>
      ) : null}
    </div>
  );
}
