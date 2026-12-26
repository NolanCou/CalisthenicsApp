import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Film,
  RefreshCw,
  Scissors,
  ShieldCheck,
  Upload,
  Video,
  XCircle,
} from 'lucide-react';
import { extractVideoKeyframes } from '../../lib/video-keyframes.ts';
import { saveFormVideoClip, updateFormVideoAnalysis } from '../../lib/form-video-vault.ts';
import {
  AiVideoAnalysisResultSchema,
  type AiHistoryEntry,
  type AiProposedAction,
  type AiVideoAnalysisResult,
  type Exercise,
} from '../../domain/schemas.js';
import { Badge, Button, Card, NumericInput, SectionHeader, Sheet } from '../ui/Primitives.tsx';
import { ExerciseSearchPicker } from '../ui/ExerciseSearchPicker.tsx';
import { ActionProposalDiffCard } from './ActionProposalDiffCard.tsx';

interface VideoAnalyzerPanelProps {
  catalog: Exercise[];
  activeExerciseIds?: string[];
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

const VIDEO_QUICK_PICK_IDS = [
  'weighted-dip',
  'weighted-pullup',
  'strict-muscle-up',
  'adv-tuck-planche',
  'freestanding-handstand',
  'chest-to-wall-hspu',
];

export function VideoAnalyzerPanel({
  catalog,
  activeExerciseIds,
  preselectedExerciseId,
  isAuthenticated,
  getIdToken,
  onRecordEntry,
  onApplyActions,
  onUndoActions,
  onNavigateFormLab,
}: VideoAnalyzerPanelProps) {
  const analyzable = useMemo(
    () => catalog.filter((e) => e.category !== 'warmup_mobility' && e.category !== 'prehab'),
    [catalog],
  );
  const [exerciseId, setExerciseId] = useState(
    preselectedExerciseId && analyzable.some((e) => e.id === preselectedExerciseId)
      ? preselectedExerciseId
      : 'weighted-dip',
  );
  const [loadValue, setLoadValue] = useState<number | undefined>(undefined);
  const [repsValue, setRepsValue] = useState<number | undefined>(undefined);
  const [athleteNotes, setAthleteNotes] = useState('');
  const [showCriteria, setShowCriteria] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [trimOpen, setTrimOpen] = useState(false);
  const [trimStartSec, setTrimStartSec] = useState<number | undefined>(0);
  const [trimEndSec, setTrimEndSec] = useState<number | undefined>(undefined);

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
  const [extractProgressPct, setExtractProgressPct] = useState(0);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzingSec, setAnalyzingSec] = useState(0);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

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

  useEffect(() => {
    if (!analyzing) {
      setAnalyzingSec(0);
      return;
    }
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setAnalyzingSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [analyzing]);

  const selectedExercise = analyzable.find((e) => e.id === exerciseId) ?? analyzable[0];

  function handleOpenFormLab() {
    if (onNavigateFormLab) {
      onNavigateFormLab();
    } else if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('apex:open-form-lab'));
    }
  }

  async function runKeyframeExtraction(
    file: File,
    opts?: { startSec?: number; endSec?: number; saveClip?: boolean },
  ) {
    setError(null);
    setResult(null);
    setHistoryEntry(null);
    setApplied(false);
    setUndone(false);
    setLightboxIdx(null);
    setExtracting(true);
    setExtractProgressPct(0);

    try {
      const extracted = await extractVideoKeyframes(file, {
        startSec: opts?.startSec,
        endSec: opts?.endSec,
        motionAware: true,
        onProgress: (pct) => setExtractProgressPct(pct),
      });
      if (extracted.frames.length === 0) {
        setError('Aucune image clé extraite depuis cette vidéo.');
        return;
      }
      setFrames(extracted.frames);
      setPreviewUrls(extracted.previewDataUrls);
      setClipDurationSec(extracted.durationSec);
      setApproxFps(extracted.framePlan.approxFps);
      if (opts?.startSec === undefined) {
        setTrimStartSec(0);
      }
      if (opts?.endSec === undefined) {
        setTrimEndSec(Number(extracted.durationSec.toFixed(1)));
      }

      if (opts?.saveClip && selectedExercise) {
        const clipId = `clip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const ok = await saveFormVideoClip(
          {
            id: clipId,
            exerciseId: selectedExercise.id,
            exerciseName: selectedExercise.shortName,
            capturedAt: new Date().toISOString(),
            fileName: file.name,
            durationSec: extracted.durationSec || 5,
            loadKg: loadValue,
            repsOrSec: repsValue,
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

  async function handleFileChange(file: File | null) {
    if (!file) return;
    setSelectedFile(file);
    setFileName(file.name);
    setSavedClipId(null);
    setSavedLocalNotice(false);
    setClipDurationSec(null);
    setApproxFps(null);
    setTrimOpen(false);
    await runKeyframeExtraction(file, { saveClip: true });
  }

  async function handleReExtractTrimmed() {
    if (!selectedFile || clipDurationSec === null) return;
    const start = Math.max(0, Math.min(Math.max(0, clipDurationSec - 0.5), trimStartSec ?? 0));
    const end = Math.max(
      Math.min(clipDurationSec, start + 0.5),
      Math.min(clipDurationSec, trimEndSec ?? clipDurationSec),
    );
    await runKeyframeExtraction(selectedFile, { startSec: start, endSec: end, saveClip: false });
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
    const timeoutTimer = window.setTimeout(() => controller.abort(), 75_000);
    try {
      const token = await getIdToken();
      if (!token) {
        setError('Session expirée. Reconnecte-toi.');
        return;
      }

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
          ...(loadValue !== undefined ? { loadKg: loadValue } : {}),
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
          setError('L’analyse a pris trop de temps. Relance en 1 tap ou cadre un extrait plus court.');
        } else if (res.status === 413) {
          setError('La vidéo contient trop de données. Cadre l’extrait autour de la répétition et réessaie.');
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
          loadKg: loadValue,
          repsOrSec: repsValue,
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
        setError('L’analyse vidéo a dépassé le délai. Relance en 1 tap ou cadre un extrait plus court.');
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
          subtitle="Extraction intelligente des images clés (mouvement + points d’inflexion)."
          action={<Video size={20} style={{ color: 'var(--skill)' }} />}
        />

        <div className="space-y-3">
          <ExerciseSearchPicker
            id="video-exercise-picker"
            label="Exercice filmé"
            exercises={analyzable}
            activeExerciseIds={activeExerciseIds}
            quickPickIds={VIDEO_QUICK_PICK_IDS}
            value={exerciseId}
            onChange={setExerciseId}
          />

          {selectedExercise ? (
            <div
              id="video-criteria-card"
              className="rounded-xl border"
              style={{
                backgroundColor: 'var(--surface-muted)',
                borderColor: 'var(--border)',
              }}
            >
              <button
                id="video-criteria-toggle-btn"
                type="button"
                aria-expanded={showCriteria}
                onClick={() => setShowCriteria((v) => !v)}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3 text-left text-xs font-bold"
                style={{ color: 'var(--ink-secondary)' }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck size={14} style={{ color: 'var(--ok)' }} />
                  Critères officiels vérifiés ({selectedExercise.cleanRepChecklist.length})
                </span>
                {showCriteria ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>
              {showCriteria ? (
                <ul className="space-y-1 border-t px-3 py-2.5 text-[11px] leading-snug" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
                  {selectedExercise.cleanRepChecklist.map((c, idx) => (
                    <li key={idx}>• {c}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="video-load-input"
                className="mb-1 block text-[11px] font-bold"
                style={{ color: 'var(--muted)' }}
              >
                Charge (kg, opt.)
              </label>
              <NumericInput
                id="video-load-input"
                value={loadValue}
                min={0}
                max={200}
                step={0.5}
                allowDecimal
                allowEmpty
                placeholder="ex: 30"
                ariaLabel="Charge additionnelle en kg"
                onChange={setLoadValue}
                className="font-mono-num min-h-[48px] w-full rounded-xl border px-3 text-sm font-bold"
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
              <NumericInput
                id="video-reps-input"
                value={repsValue}
                min={0}
                max={300}
                allowEmpty
                placeholder="ex: 5"
                ariaLabel="Nombre de répétitions ou durée en secondes"
                onChange={setRepsValue}
                className="font-mono-num min-h-[48px] w-full rounded-xl border px-3 text-sm font-bold"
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
              placeholder="ex : vérifier l’angle 90° aux dips, absence de kip..."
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
            className="flex min-h-[82px] w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed p-4 text-center"
            style={{
              backgroundColor: 'var(--surface-muted)',
              borderColor: frames.length > 0 ? 'var(--skill)' : 'var(--border-strong)',
              color: 'var(--ink-secondary)',
            }}
          >
            {extracting ? (
              <div className="w-full max-w-[240px] space-y-2">
                <span className="block text-xs font-bold" style={{ color: 'var(--skill)' }}>
                  Extraction adaptative... {extractProgressPct} %
                </span>
                <div
                  className="h-2 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--surface-elevated)' }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-150"
                    style={{
                      width: `${extractProgressPct}%`,
                      backgroundColor: 'var(--skill)',
                    }}
                  />
                </div>
              </div>
            ) : (
              <>
                <Upload size={20} style={{ color: 'var(--skill)' }} />
                <span className="text-xs font-extrabold">
                  {fileName ? `Clip chargé : ${fileName}` : 'Choisir une vidéo (.MOV / .MP4)'}
                </span>
                <span className="text-[11px]" style={{ color: 'var(--muted)' }}>
                  Ciblage auto des mouvements rapides &amp; points bas/hauts (12 à 36 images)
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

          {selectedFile && clipDurationSec !== null && clipDurationSec >= 5 ? (
            <div
              className="rounded-xl border"
              style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}
            >
              <button
                id="video-trim-toggle-btn"
                type="button"
                aria-expanded={trimOpen}
                onClick={() => setTrimOpen((v) => !v)}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3 text-xs font-bold"
                style={{ color: 'var(--ink-secondary)' }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Scissors size={14} style={{ color: 'var(--accent)' }} />
                  Cadrer l’extrait ({clipDurationSec.toFixed(1)} s)
                </span>
                {trimOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>
              {trimOpen ? (
                <div className="space-y-2.5 border-t p-3" style={{ borderColor: 'var(--border)' }}>
                  <p className="text-[11px] leading-snug" style={{ color: 'var(--muted)' }}>
                    Concentre toutes les images clés sur l’effort utile (sans la mise en place).
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="video-trim-start" className="mb-1 block text-[10px] font-bold" style={{ color: 'var(--muted)' }}>
                        Début (s)
                      </label>
                      <NumericInput
                        id="video-trim-start"
                        value={trimStartSec}
                        min={0}
                        max={Math.max(0, Number((clipDurationSec - 0.5).toFixed(1)))}
                        step={0.5}
                        allowDecimal
                        fallback={0}
                        ariaLabel="Début de l’extrait en secondes"
                        onChange={setTrimStartSec}
                        className="font-mono-num min-h-[48px] w-full rounded-xl border px-3 text-sm font-bold"
                        style={{
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                          color: 'var(--ink)',
                        }}
                      />
                    </div>
                    <div>
                      <label htmlFor="video-trim-end" className="mb-1 block text-[10px] font-bold" style={{ color: 'var(--muted)' }}>
                        Fin (s)
                      </label>
                      <NumericInput
                        id="video-trim-end"
                        value={trimEndSec}
                        min={0.5}
                        max={Number(clipDurationSec.toFixed(1))}
                        step={0.5}
                        allowDecimal
                        fallback={Number(clipDurationSec.toFixed(1))}
                        ariaLabel="Fin de l’extrait en secondes"
                        onChange={setTrimEndSec}
                        className="font-mono-num min-h-[48px] w-full rounded-xl border px-3 text-sm font-bold"
                        style={{
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                          color: 'var(--ink)',
                        }}
                      />
                    </div>
                  </div>
                  <Button
                    id="video-trim-apply-btn"
                    variant="secondary"
                    fullWidth
                    disabled={extracting || analyzing}
                    onClick={() => void handleReExtractTrimmed()}
                  >
                    <Scissors size={14} />
                    Re-découper cet extrait
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}

          {previewUrls.length > 0 ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--muted)' }}>
                  <Film size={14} />
                  {clipDurationSec !== null
                    ? `${clipDurationSec.toFixed(1)} s · ${previewUrls.length} images${approxFps ? ` (~${approxFps} img/s)` : ''}`
                    : `${previewUrls.length} images extraites`}
                </span>
                {savedLocalNotice ? (
                  <Badge tone="ok">Sauvegardé</Badge>
                ) : null}
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                {previewUrls.map((src, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Agrandir image clé ${idx + 1}`}
                    onClick={() => setLightboxIdx(idx)}
                    className="relative h-24 w-16 shrink-0 overflow-hidden rounded-xl border text-left"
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
                  </button>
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
            {analyzing
              ? `Analyse biomécanique · ${analyzingSec}s...`
              : 'Analyser la vidéo'}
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
              className="space-y-2.5 rounded-xl border px-3 py-2.5 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--danger-soft)',
                borderColor: 'var(--danger)',
                color: 'var(--danger)',
              }}
            >
              <div className="flex items-start gap-2">
                <AlertCircle size={15} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
              {frames.length > 0 && !analyzing ? (
                <Button
                  id="video-retry-btn"
                  variant="secondary"
                  fullWidth
                  onClick={() => void handleAnalyze()}
                >
                  <RefreshCw size={14} />
                  Réessayer l’analyse
                </Button>
              ) : null}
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

      <Sheet
        id="video-frame-lightbox"
        open={lightboxIdx !== null && Boolean(previewUrls[lightboxIdx])}
        onClose={() => setLightboxIdx(null)}
        title={
          lightboxIdx !== null
            ? `Frame #${lightboxIdx + 1} · ${(frames[lightboxIdx]?.timestampSec ?? 0).toFixed(2)} s`
            : 'Image clé'
        }
        subtitle={`Image ${lightboxIdx !== null ? lightboxIdx + 1 : 0} sur ${previewUrls.length}`}
      >
        {lightboxIdx !== null && previewUrls[lightboxIdx] ? (
          <div className="space-y-3">
            <img
              src={previewUrls[lightboxIdx]}
              alt={`Image clé agrandie #${lightboxIdx + 1}`}
              className="max-h-[60dvh] w-full rounded-2xl border bg-black object-contain"
              style={{ borderColor: 'var(--border)' }}
            />
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                disabled={lightboxIdx <= 0}
                onClick={() => setLightboxIdx((i) => (i !== null && i > 0 ? i - 1 : 0))}
              >
                <ChevronLeft size={16} />
                Précédente
              </Button>
              <Button
                variant="secondary"
                disabled={lightboxIdx >= previewUrls.length - 1}
                onClick={() =>
                  setLightboxIdx((i) =>
                    i !== null && i < previewUrls.length - 1 ? i + 1 : i,
                  )
                }
              >
                Suivante
                <ChevronRight size={16} />
              </Button>
            </div>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
