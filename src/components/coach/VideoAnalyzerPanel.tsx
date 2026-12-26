import { useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, Film, Upload, Video, XCircle } from 'lucide-react';
import { extractVideoKeyframes } from '../../lib/video-keyframes.ts';
import { saveFormVideoClip, updateFormVideoAnalysis } from '../../lib/form-video-vault.ts';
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
  onNavigateFormLab?: () => void;
}

const VERDICT_META: Record<
  AiVideoAnalysisResult['verdict'],
  { label: string; tone: 'ok' | 'danger' | 'warn'; score: number }
> = {
  clean: { label: 'CLEAN', tone: 'ok', score: 92 },
  no_rep: { label: 'NO-REP', tone: 'danger', score: 45 },
  borderline: { label: 'LIMITE', tone: 'warn', score: 70 },
};

export function VideoAnalyzerPanel({
  catalog,
  preselectedExerciseId,
  isAuthenticated,
  getIdToken,
  onRecordEntry,
  onApplyActions,
  onUndoActions,
  onNavigateFormLab,
}: VideoAnalyzerPanelProps) {
  const analyzable = catalog.filter(
    (e) => e.category !== 'warmup_mobility' && e.category !== 'prehab',
  );
  const [exerciseId, setExerciseId] = useState(
    preselectedExerciseId && analyzable.some((e) => e.id === preselectedExerciseId)
      ? preselectedExerciseId
      : 'adv-tuck-planche',
  );
  const [loadInput, setLoadInput] = useState('');
  const [repsInput, setRepsInput] = useState('');
  const [athleteNotes, setAthleteNotes] = useState('');
  const [frames, setFrames] = useState<
    Array<{ timestampSec: number; mimeType: 'image/jpeg'; base64Data: string }>
  >([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);
  const [clipDurationSec, setClipDurationSec] = useState<number | null>(null);
  const [approxFps, setApproxFps] = useState<number | null>(null);
  const [savedClipId, setSavedClipId] = useState<string | null>(null);
  const [savedLocalNotice, setSavedLocalNotice] = useState(false);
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

  function parseOptionalNumber(raw: string): number | undefined {
    if (raw.trim() === '') return undefined;
    const val = Number(raw.replace(',', '.'));
    return Number.isFinite(val) && val >= 0 ? val : undefined;
  }

  function handleOpenFormLab() {
    if (onNavigateFormLab) {
      onNavigateFormLab();
    } else if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('apex:open-form-lab'));
    }
  }

  async function handleFileChange(file: File | null) {
    if (!file) return;
    setError(null);
    setResult(null);
    setHistoryEntry(null);
    setApplied(false);
    setUndone(false);
    setSavedClipId(null);
    setSavedLocalNotice(false);
    setClipDurationSec(null);
    setApproxFps(null);
    setFileName(file.name);
    setExtracting(true);
    try {
      const extracted = await extractVideoKeyframes(file);
      if (extracted.frames.length === 0) {
        setError('Aucune image clé extraite depuis cette vidéo.');
        return;
      }
      setFrames(extracted.frames);
      setPreviewUrls(extracted.previewDataUrls);
      setClipDurationSec(extracted.durationSec);
      setApproxFps(extracted.framePlan.approxFps);

      if (selectedExercise) {
        const clipId = `clip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const ok = await saveFormVideoClip(
          {
            id: clipId,
            exerciseId: selectedExercise.id,
            exerciseName: selectedExercise.shortName,
            capturedAt: new Date().toISOString(),
            fileName: file.name,
            durationSec: extracted.durationSec || 5,
            loadKg: parseOptionalNumber(loadInput),
            repsOrSec: parseOptionalNumber(repsInput),
            verdict: 'self_review',
            formScore: 65,
            previewDataUrls: extracted.previewDataUrls.slice(0, 8),
            hasVideoBlob: true,
          },
          file,
        );
        if (ok) {
          setSavedClipId(clipId);
          setSavedLocalNotice(true);
        }
      }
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
    const controller = new AbortController();
    const timeoutTimer = window.setTimeout(() => controller.abort(), 95_000);
    try {
      const token = await getIdToken();
      if (!token) {
        setError('Session expirée. Reconnecte-toi.');
        return;
      }

      const loadKg = parseOptionalNumber(loadInput);
      const repsOrSec = parseOptionalNumber(repsInput);

      const res = await fetch('/api/ai/analyze-video', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          exerciseId: selectedExercise.id,
          exerciseName: selectedExercise.name,
          cleanRepChecklist: selectedExercise.cleanRepChecklist,
          ...(athleteNotes.trim() ? { athleteNotes: athleteNotes.trim() } : {}),
          ...(loadKg !== undefined ? { loadKg } : {}),
          frames,
        }),
      });

      const rawText = await res.text();
      let payload: ({ error?: string } & Record<string, unknown>) | null = null;
      try {
        payload = rawText ? (JSON.parse(rawText) as { error?: string } & Record<string, unknown>) : null;
      } catch {
        payload = null;
      }
      if (!res.ok) {
        if (res.status === 504) {
          setError('L’analyse a pris trop de temps. Essaie un clip légèrement plus court ou relance.');
        } else if (res.status === 413) {
          setError('La vidéo contient trop de données. Coupe le clip autour de la répétition et réessaie.');
        } else {
          setError(payload?.error || 'Analyse vidéo impossible pour le moment. Réessaie dans quelques secondes.');
        }
        return;
      }
      if (!payload) {
        setError('Réponse vide du service d’analyse. Réessaie.');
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

      const checklistPassed = parsed.data.checklistFindings.filter((item) => item.passed).length;
      const checklistTotal = parsed.data.checklistFindings.length;
      const formScore = VERDICT_META[parsed.data.verdict].score;

      if (savedClipId) {
        await updateFormVideoAnalysis(savedClipId, {
          verdict: parsed.data.verdict,
          formScore,
          checklistPassed,
          checklistTotal,
          technicalPoints: parsed.data.technicalPoints,
          aiHistoryId: saved?.id,
        });
      } else {
        const clipId = `clip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const ok = await saveFormVideoClip({
          id: clipId,
          exerciseId: selectedExercise.id,
          exerciseName: selectedExercise.shortName,
          capturedAt: new Date().toISOString(),
          fileName: fileName ?? 'clip-analyse.mp4',
          durationSec: Math.max(1, frames[frames.length - 1]?.timestampSec ?? 5),
          loadKg,
          repsOrSec,
          verdict: parsed.data.verdict,
          formScore,
          checklistPassed,
          checklistTotal,
          technicalPoints: parsed.data.technicalPoints,
          aiHistoryId: saved?.id,
          previewDataUrls: previewUrls.slice(0, 8),
          hasVideoBlob: false,
        });
        if (ok) {
          setSavedClipId(clipId);
          setSavedLocalNotice(true);
        }
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setError('L’analyse vidéo a dépassé 95 secondes. Essaie un clip légèrement plus court ou relance.');
      } else {
        setError('Erreur réseau lors de l’analyse vidéo. Vérifie ta connexion et réessaie.');
      }
    } finally {
      window.clearTimeout(timeoutTimer);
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

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="video-load-input"
                className="mb-1 block text-[11px] font-bold"
                style={{ color: 'var(--muted)' }}
              >
                Charge (kg, opt.)
              </label>
              <input
                id="video-load-input"
                type="number"
                step="0.5"
                min="0"
                placeholder="ex: 30"
                value={loadInput}
                onChange={(e) => setLoadInput(e.target.value)}
                className="font-mono-num min-h-[48px] w-full rounded-xl border px-3 text-sm"
                style={{
                  backgroundColor: 'var(--surface-muted)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              />
            </div>
            <div>
              <label
                htmlFor="video-reps-input"
                className="mb-1 block text-[11px] font-bold"
                style={{ color: 'var(--muted)' }}
              >
                Reps / Durée (s, opt.)
              </label>
              <input
                id="video-reps-input"
                type="number"
                step="1"
                min="0"
                placeholder="ex: 5"
                value={repsInput}
                onChange={(e) => setRepsInput(e.target.value)}
                className="font-mono-num min-h-[48px] w-full rounded-xl border px-3 text-sm"
                style={{
                  backgroundColor: 'var(--surface-muted)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="video-notes-input"
              className="mb-1 block text-[11px] font-bold"
              style={{ color: 'var(--muted)' }}
            >
              Point à vérifier (opt.)
            </label>
            <input
              id="video-notes-input"
              type="text"
              value={athleteNotes}
              onChange={(e) => setAthleteNotes(e.target.value)}
              placeholder="ex : vérifier si le menton passe la barre, absence de kip..."
              className="min-h-[48px] w-full rounded-xl border px-3 text-xs"
              style={{
                backgroundColor: 'var(--surface-muted)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            />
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
                  Nombre d’images adapté automatiquement à la durée (10 à 36)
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
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--muted)' }}>
                  <Film size={14} />
                  {clipDurationSec !== null
                    ? `Clip de ${clipDurationSec.toFixed(1)} s · ${previewUrls.length} images clés${approxFps ? ` (~${approxFps} img/s)` : ''}`
                    : `${previewUrls.length} images extraites`}
                </span>
                {savedLocalNotice ? (
                  <Badge tone="ok">Sauvegardé sur cet appareil</Badge>
                ) : null}
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                {previewUrls.map((src, idx) => (
                  <div
                    key={idx}
                    className="relative h-24 w-16 shrink-0 overflow-hidden rounded-xl border"
                    style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-elevated)' }}
                  >
                    <img
                      src={src}
                      alt={`Image clé #${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                    <span
                      className="font-mono-num absolute right-0 bottom-0 left-0 px-1 py-0.5 text-center text-[9px] font-bold"
                      style={{ backgroundColor: 'rgba(11, 13, 16, 0.78)', color: '#f3f5f8' }}
                    >
                      #{idx + 1} · {(frames[idx]?.timestampSec ?? 0).toFixed(1)}s
                    </span>
                  </div>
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

          <Button
            id="video-open-form-lab-btn"
            variant="secondary"
            fullWidth
            onClick={handleOpenFormLab}
          >
            <span>Comparer avec mes anciennes vidéos</span>
            <ArrowRight size={16} />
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
