import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Mic,
  MicOff,
  Mountain,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  ClimbingDominantStyle,
  Exercise,
  ParsedWorkoutLogResult,
  SessionFeedback,
  TrafficLight,
  TrainingBlock,
  WorkoutSession,
  WorkoutTemplate,
} from '../../domain/schemas.js';
import { buildCompletedSessionFromAiLog } from '../../domain/workout-generator.js';
import { Badge, Button, NumericInput, Sheet } from '../ui/Primitives.tsx';
import {
  CLIMBING_STYLE_LABELS,
  FEEDBACK_LABELS,
  formatWeightKg,
} from '../ui/domain-labels.ts';

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export interface AiWorkoutLogClimbingEntry {
  durationMin: number;
  intensityRpe: number;
  dominantStyle: ClimbingDominantStyle;
  fingersState: TrafficLight;
  elbowsState: TrafficLight;
  notes?: string;
}

interface AiWorkoutLogSheetProps {
  open: boolean;
  onClose: () => void;
  templates: WorkoutTemplate[];
  catalog: Exercise[];
  launchedTemplateId?: string;
  launchedSessionTitle?: string;
  durationMinHint?: number;
  ownerId: string;
  equipmentProfileId: string;
  activeBlock: TrainingBlock;
  getIdToken: () => Promise<string | null>;
  aiKeyConfigured: boolean;
  onSaveWorkoutSession: (
    session: WorkoutSession,
    feedback: SessionFeedback,
    notes?: string,
  ) => Promise<boolean>;
  onApplyToDraft?: (
    session: WorkoutSession,
    feedback: SessionFeedback,
    notes?: string,
  ) => void;
  onSaveClimbingLog: (entry: AiWorkoutLogClimbingEntry) => Promise<boolean>;
  onOpenCoachTab: () => void;
}

const EXAMPLE_PROMPTS = [
  'Finalement j’ai fait Pull : 4×2 MU propres, tractions lestées 4×4 à 32,5 kg RPE 8,5, 2×8 PDC et suspension 2×40s. Durée 75 min.',
  'Séance Push rapide (55 min) : HS mur 3×25s, Adv Tuck 4×5s clean, Pike PU 3×6, Planche Lean 3×15s, plutôt bien calibrée.',
  'Pas de street aujourd’hui, escalade bloc 1h45 en dévers, intensité 8/10, doigts un peu fatigués mais coudes ok.',
] as const;

export function AiWorkoutLogSheet({
  open,
  onClose,
  templates,
  catalog,
  launchedTemplateId,
  launchedSessionTitle,
  durationMinHint,
  ownerId,
  equipmentProfileId,
  activeBlock,
  getIdToken,
  aiKeyConfigured,
  onSaveWorkoutSession,
  onApplyToDraft,
  onSaveClimbingLog,
  onOpenCoachTab,
}: AiWorkoutLogSheetProps) {
  const [transcript, setTranscript] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedWorkoutLogResult | null>(null);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const speechSupported = useMemo(() => getSpeechRecognitionCtor() !== null, []);

  useEffect(() => {
    if (!open && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors.
      }
      recognitionRef.current = null;
      setListening(false);
    }
  }, [open]);

  function toggleVoiceDictation() {
    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors.
      }
      setListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.lang = 'fr-FR';
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = (event) => {
        let added = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const item = event.results[i];
          if (item.isFinal && item[0]?.transcript) {
            added += `${item[0].transcript.trim()} `;
          }
        }
        if (added) {
          setTranscript((prev) => `${prev.trim()} ${added}`.trim());
        }
      };
      rec.onerror = () => {
        setListening(false);
      };
      rec.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  }

  async function handleAnalyze() {
    const clean = transcript.trim();
    if (clean.length < 5) {
      setErrorMsg('Écris ou dicte quelques mots sur ce que tu as fait.');
      return;
    }
    setAnalyzing(true);
    setErrorMsg(null);
    try {
      const token = await getIdToken();
      if (!token) {
        setErrorMsg('Connecte-toi d’abord avec Google pour analyser ton résumé.');
        return;
      }
      const res = await fetch('/api/ai/parse-workout-log', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          transcript: clean,
          ...(durationMinHint && durationMinHint >= 1 ? { durationMinHint } : {}),
          ...(launchedTemplateId ? { launchedTemplateId } : {}),
          ...(launchedSessionTitle ? { launchedSessionTitle } : {}),
          templates: templates.slice(0, 30).map((t) => ({
            id: t.id,
            name: t.name,
            shortName: t.shortName,
            baseSessionType: t.baseSessionType,
            exerciseIds: t.blocks.map((b) => b.exerciseId).slice(0, 20),
          })),
        }),
      });
      const data = (await res.json()) as ParsedWorkoutLogResult & { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? 'Impossible d’analyser ce compte-rendu pour le moment.');
        return;
      }
      setParsed(data);
    } catch {
      setErrorMsg('Erreur réseau — vérifie ta connexion et réessaie.');
    } finally {
      setAnalyzing(false);
    }
  }

  function handleRemoveExercise(idx: number) {
    setParsed((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        exercises: prev.exercises.filter((_, i) => i !== idx),
      };
    });
  }

  async function handleSave() {
    if (!parsed) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      if (parsed.kind === 'climbing' && parsed.climbingLog) {
        const ok = await onSaveClimbingLog({
          durationMin: parsed.durationMin,
          intensityRpe: parsed.climbingLog.intensityRpe,
          dominantStyle: parsed.climbingLog.dominantStyle,
          fingersState: parsed.climbingLog.fingersState,
          elbowsState: parsed.climbingLog.elbowsState,
          notes: parsed.climbingLog.notes ?? parsed.summaryNotes,
        });
        if (ok) {
          setParsed(null);
          setTranscript('');
          onClose();
        }
        return;
      }

      if (parsed.exercises.length === 0) {
        setErrorMsg('Aucun exercice détecté — ajoute plus de détails ou réessaie.');
        return;
      }

      const built = buildCompletedSessionFromAiLog(parsed, {
        ownerId,
        scheduledDate: getTodayIsoDate(),
        equipmentProfileId,
        blockSnapshot: activeBlock,
        catalog,
      });
      const ok = await onSaveWorkoutSession(
        built,
        parsed.postFeedback,
        parsed.summaryNotes ?? transcript.trim(),
      );
      if (ok) {
        setParsed(null);
        setTranscript('');
        onClose();
      }
    } catch {
      setErrorMsg('Impossible de construire la séance — vérifie les exercices détectés.');
    } finally {
      setSaving(false);
    }
  }

  function handleLoadIntoDraft() {
    if (!parsed || !onApplyToDraft || parsed.kind !== 'workout' || parsed.exercises.length === 0) {
      return;
    }
    try {
      const built = buildCompletedSessionFromAiLog(parsed, {
        ownerId,
        scheduledDate: getTodayIsoDate(),
        equipmentProfileId,
        blockSnapshot: activeBlock,
        catalog,
      });
      onApplyToDraft(built, parsed.postFeedback, parsed.summaryNotes ?? transcript.trim());
      setParsed(null);
      setTranscript('');
      onClose();
    } catch {
      setErrorMsg('Impossible de charger la séance dans le bilan.');
    }
  }

  return (
    <Sheet
      id="ai-workout-log-sheet"
      open={open}
      onClose={onClose}
      title="Dicter / Logger par IA"
      subtitle="Décris librement ce que tu as vraiment fait : l’IA déduit la séance et enregistre tes séries."
    >
      <div className="space-y-4">
        {!aiKeyConfigured ? (
          <div
            className="space-y-2 rounded-2xl border p-3"
            style={{
              backgroundColor: 'var(--warn-soft)',
              borderColor: 'var(--warn)',
              color: 'var(--warn)',
            }}
          >
            <div className="flex items-start gap-2 text-xs font-semibold leading-snug">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span>Configure d’abord ta clé privée dans l’onglet Coach IA pour activer la dictée structurée.</span>
            </div>
            <Button
              variant="secondary"
              fullWidth
              onClick={() => {
                onClose();
                onOpenCoachTab();
              }}
            >
              Ouvrir l’onglet Coach IA
            </Button>
          </div>
        ) : null}

        {!parsed ? (
          <>
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="ai-log-transcript-input"
                  className="text-xs font-extrabold"
                  style={{ color: 'var(--ink)' }}
                >
                  Ce que tu as fait (dictée vocale iPhone ok)
                </label>
                {speechSupported ? (
                  <button
                    id="ai-log-mic-btn"
                    type="button"
                    aria-pressed={listening}
                    onClick={toggleVoiceDictation}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold"
                    style={{
                      backgroundColor: listening ? 'var(--danger-soft)' : 'var(--skill-soft)',
                      borderColor: listening ? 'var(--danger)' : 'var(--skill)',
                      color: listening ? 'var(--danger)' : 'var(--skill)',
                    }}
                  >
                    {listening ? <MicOff size={14} /> : <Mic size={14} />}
                    {listening ? 'Stop' : 'Dicter'}
                  </button>
                ) : null}
              </div>
              <textarea
                id="ai-log-transcript-input"
                rows={4}
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                placeholder="Ex : finalement j’ai fait Pull, 4×2 muscle-ups propres, tractions lestées 4×4 à 32,5 kg RPE 8,5, sensations top, 75 min..."
                className="w-full rounded-2xl border p-3 text-base leading-relaxed"
                style={{
                  backgroundColor: 'var(--surface-muted)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              />
              <p className="mt-1 text-[11px]" style={{ color: 'var(--muted)' }}>
                Astuce : utilise le micro du clavier iPhone pour dicter rapidement en fin de séance.
              </p>
            </div>

            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                Exemples rapides
              </p>
              <div className="space-y-1.5">
                {EXAMPLE_PROMPTS.map((sample, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setTranscript(sample)}
                    className="min-h-[48px] w-full rounded-xl border px-3 py-2 text-left text-[11px] font-medium leading-snug"
                    style={{
                      backgroundColor: 'var(--surface-elevated)',
                      borderColor: 'var(--border)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    « {sample} »
                  </button>
                ))}
              </div>
            </div>

            {errorMsg ? (
              <div
                className="rounded-xl border px-3 py-2 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--danger-soft)',
                  borderColor: 'var(--danger)',
                  color: 'var(--danger)',
                }}
              >
                {errorMsg}
              </div>
            ) : null}

            <Button
              id="ai-log-analyze-btn"
              variant="primary"
              size="lg"
              fullWidth
              disabled={analyzing || transcript.trim().length < 5}
              onClick={() => void handleAnalyze()}
            >
              <Sparkles size={17} />
              {analyzing ? 'Analyse en cours...' : 'Analyser avec l’IA'}
            </Button>
          </>
        ) : (
          <div className="space-y-3">
            <div
              className="space-y-2 rounded-2xl border p-3"
              style={{
                backgroundColor: 'var(--surface-elevated)',
                borderColor: parsed.differsFromLaunched ? 'var(--warn)' : 'var(--ok)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {parsed.kind === 'climbing' ? (
                    <Mountain size={18} style={{ color: 'var(--warn)' }} />
                  ) : (
                    <CheckCircle2 size={18} style={{ color: 'var(--ok)' }} />
                  )}
                  <h4 className="text-sm font-extrabold" style={{ color: 'var(--ink)' }}>
                    {parsed.inferredTitle}
                  </h4>
                </div>
                {parsed.differsFromLaunched ? (
                  <Badge tone="warn">Séance différente</Badge>
                ) : (
                  <Badge tone="ok">Détectée</Badge>
                )}
              </div>
              <p className="text-xs leading-snug" style={{ color: 'var(--muted)' }}>
                {parsed.detectionNote}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div
                className="rounded-xl border p-2.5"
                style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}
              >
                <label
                  htmlFor="ai-log-duration-input"
                  className="mb-1 block text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--muted)' }}
                >
                  Durée (min)
                </label>
                <NumericInput
                  id="ai-log-duration-input"
                  value={parsed.durationMin}
                  min={5}
                  max={240}
                  fallback={60}
                  onChange={(next) => {
                    if (next === undefined) return;
                    setParsed((prev) => (prev ? { ...prev, durationMin: next } : prev));
                  }}
                  className="font-mono-num min-h-[44px] w-full rounded-lg border px-2.5 text-base font-extrabold"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                />
              </div>

              <div
                className="rounded-xl border p-2.5"
                style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}
              >
                <p className="mb-1 text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                  Ressenti
                </p>
                <div className="grid grid-cols-3 gap-1">
                  {(['too_easy', 'calibrated', 'too_hard'] as SessionFeedback[]).map((opt) => {
                    const active = parsed.postFeedback === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setParsed((prev) => (prev ? { ...prev, postFeedback: opt } : prev))
                        }
                        className="min-h-[44px] rounded-lg border px-1 text-[10px] font-bold leading-tight"
                        style={{
                          backgroundColor: active ? 'var(--accent)' : 'var(--surface)',
                          borderColor: active ? 'var(--accent)' : 'var(--border)',
                          color: active ? 'var(--accent-ink)' : 'var(--muted)',
                        }}
                      >
                        {FEEDBACK_LABELS[opt].split(' ')[0]}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {parsed.kind === 'climbing' && parsed.climbingLog ? (
              <div
                className="space-y-1.5 rounded-2xl border p-3 text-xs"
                style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)', color: 'var(--ink)' }}
              >
                <p className="font-bold">
                  Escalade : {CLIMBING_STYLE_LABELS[parsed.climbingLog.dominantStyle]} · RPE {parsed.climbingLog.intensityRpe}/10
                </p>
                <p style={{ color: 'var(--muted)' }}>
                  Doigts : {parsed.climbingLog.fingersState} · Coudes : {parsed.climbingLog.elbowsState}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                  Exercices détectés ({parsed.exercises.length})
                </p>
                {parsed.exercises.map((ex, idx) => {
                  const sample = ex.sets[0];
                  const allSame = ex.sets.every(
                    (s) =>
                      s.repsOrSec === sample?.repsOrSec &&
                      (s.loadKg ?? 0) === (sample?.loadKg ?? 0),
                  );
                  const cleanCount = ex.sets.filter((s) => s.isClean).length;
                  const summaryText = allSame && sample
                    ? `${ex.sets.length}×${sample.repsOrSec}${sample.loadKg ? ` · +${formatWeightKg(sample.loadKg)}` : ''}`
                    : ex.sets
                        .map((s) => `${s.repsOrSec}${s.loadKg ? `@${s.loadKg}kg` : ''}`)
                        .join(', ');
                  return (
                    <div
                      key={`${ex.exerciseId}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2"
                      style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold" style={{ color: 'var(--ink)' }}>
                          {ex.exerciseName}
                        </p>
                        <p className="font-mono-num text-[11px]" style={{ color: 'var(--muted)' }}>
                          {summaryText} · {cleanCount}/{ex.sets.length} clean
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Retirer ${ex.exerciseName}`}
                        onClick={() => handleRemoveExercise(idx)}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                        style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {errorMsg ? (
              <div
                className="rounded-xl border px-3 py-2 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--danger-soft)',
                  borderColor: 'var(--danger)',
                  color: 'var(--danger)',
                }}
              >
                {errorMsg}
              </div>
            ) : null}

            <div className="space-y-2 pt-1">
              <Button
                id="ai-log-save-btn"
                variant="primary"
                size="lg"
                fullWidth
                disabled={saving}
                onClick={() => void handleSave()}
              >
                <CheckCircle2 size={18} />
                {saving ? 'Enregistrement...' : 'Enregistrer la séance'}
              </Button>

              {onApplyToDraft && parsed.kind === 'workout' ? (
                <Button
                  id="ai-log-load-summary-btn"
                  variant="secondary"
                  fullWidth
                  onClick={handleLoadIntoDraft}
                >
                  Charger dans le bilan
                </Button>
              ) : null}

              <Button
                variant="ghost"
                fullWidth
                onClick={() => {
                  setParsed(null);
                  setErrorMsg(null);
                }}
              >
                Modifier le texte
              </Button>
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}
