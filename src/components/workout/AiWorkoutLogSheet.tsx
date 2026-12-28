import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  Mic,
  MicOff,
  Mountain,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  ClimbingDominantStyle,
  Exercise,
  ParsedWorkoutExercise,
  ParsedWorkoutLogResult,
  ParsedWorkoutSet,
  SessionFeedback,
  SessionType,
  TrafficLight,
  TrainingBlock,
  WorkoutSession,
  WorkoutTemplate,
} from '../../domain/schemas.js';
import { buildTemplateFromAiLog } from '../../domain/templates.js';
import { buildCompletedSessionFromAiLog } from '../../domain/workout-generator.js';
import {
  blobToBase64,
  describeMicrophoneError,
  isAudioRecordingSupported,
  normalizeAudioMimeType,
  pickBestRecorderMimeType,
} from '../../lib/audio-recorder.ts';
import { ExerciseSearchPicker } from '../ui/ExerciseSearchPicker.tsx';
import { Badge, Button, NumericInput, Sheet } from '../ui/Primitives.tsx';
import {
  CLIMBING_STYLE_LABELS,
  FEEDBACK_LABELS,
  TRAFFIC_LIGHT_LABELS,
  formatWeightKg,
  getTrafficLightColor,
} from '../ui/domain-labels.ts';

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatSecMmSs(totalSec: number): string {
  const clamped = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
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

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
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

function describeSpeechError(code?: string): string {
  if (code === 'not-allowed' || code === 'service-not-allowed') {
    return 'Autorisation micro refusée. Utilise le micro du clavier iPhone ou autorise le micro dans les réglages.';
  }
  if (code === 'no-speech') {
    return 'Aucune voix détectée. Parle plus près du micro ou réessaie.';
  }
  if (code === 'network') {
    return 'Connexion interrompue pendant la dictée vocale. Réessaie ou écris ton résumé.';
  }
  return 'La dictée vocale a été interrompue. Réessaie ou utilise le micro du clavier iPhone.';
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
  activeExerciseIds: string[];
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
  onOpenInActiveWorkout?: (
    session: WorkoutSession,
    feedback: SessionFeedback,
    notes?: string,
  ) => void;
  onSaveAsTemplate?: (template: WorkoutTemplate) => Promise<boolean>;
  onSaveClimbingLog: (entry: AiWorkoutLogClimbingEntry) => Promise<boolean>;
  onOpenCoachTab: () => void;
}

const EXAMPLE_PROMPTS = [
  'Finalement j’ai fait Pull : 4×2 MU propres, tractions lestées 4×4 à 32,5 kg RPE 8,5, 2×8 PDC et suspension 2×40s. Durée 75 min.',
  'Séance Push rapide (55 min) : HS mur 3×25s, Adv Tuck 4×5s clean, Pike PU 3×6, Planche Lean 3×15s, plutôt bien calibrée.',
  'Pas de street aujourd’hui, escalade bloc 1h45 en dévers, intensité 8/10, doigts un peu fatigués mais coudes ok.',
] as const;

const SESSION_TYPE_CHOICES: Array<{ value: SessionType; label: string }> = [
  { value: 'pull_force_mu', label: 'Pull & MU' },
  { value: 'push_1_planche_hspu', label: 'Push #1' },
  { value: 'push_2_planche_dips', label: 'Push #2' },
  { value: 'bonus_6', label: 'Libre / Bonus' },
];

const QUICK_RPE_OPTIONS: Array<number | undefined> = [
  undefined,
  6,
  7,
  7.5,
  8,
  8.5,
  9,
  9.5,
  10,
];

const MAX_RECORDING_SEC = 120;

export function AiWorkoutLogSheet({
  open,
  onClose,
  templates,
  catalog,
  activeExerciseIds,
  launchedTemplateId,
  launchedSessionTitle,
  durationMinHint,
  ownerId,
  equipmentProfileId,
  activeBlock,
  getIdToken,
  aiKeyConfigured,
  onSaveWorkoutSession,
  onOpenInActiveWorkout,
  onSaveAsTemplate,
  onSaveClimbingLog,
  onOpenCoachTab,
}: AiWorkoutLogSheetProps) {
  const [transcript, setTranscript] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzingSec, setAnalyzingSec] = useState(0);
  const [saving, setSaving] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [templateSavedLabel, setTemplateSavedLabel] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedWorkoutLogResult | null>(null);

  const [expandedExercises, setExpandedExercises] = useState<Record<number, boolean>>({});
  const [showAddExercisePicker, setShowAddExercisePicker] = useState(false);

  const [listening, setListening] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const [interimText, setInterimText] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recorderMimeRef = useRef<string>('audio/webm');
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const discardRecordingRef = useRef(false);
  const analyzeAbortRef = useRef<AbortController | null>(null);

  const recorderSupported = useMemo(() => isAudioRecordingSupported(), []);
  const speechFallbackSupported = useMemo(() => getSpeechRecognitionCtor() !== null, []);
  const voiceAvailable = recorderSupported || speechFallbackSupported;

  const catalogMap = useMemo(() => new Map(catalog.map((e) => [e.id, e])), [catalog]);

  const stopStreamTracks = useCallback(() => {
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track cleanup errors.
        }
      }
      mediaStreamRef.current = null;
    }
  }, []);

  const stopActiveCapture = useCallback(
    (discard: boolean) => {
      discardRecordingRef.current = discard;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          stopStreamTracks();
        }
      } else {
        stopStreamTracks();
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore stop errors.
        }
        recognitionRef.current = null;
      }
      setListening(false);
      setInterimText('');
    },
    [stopStreamTracks],
  );

  // Clean up mic and pending analysis on close or unmount.
  useEffect(() => {
    if (!open) {
      stopActiveCapture(true);
      analyzeAbortRef.current?.abort();
      analyzeAbortRef.current = null;
      setRecordingSec(0);
      setTranscribing(false);
    }
  }, [open, stopActiveCapture]);

  useEffect(() => {
    return () => {
      stopActiveCapture(true);
      analyzeAbortRef.current?.abort();
    };
  }, [stopActiveCapture]);

  // Live recording counter with auto-stop at MAX_RECORDING_SEC.
  useEffect(() => {
    if (!listening || !recorderSupported) {
      setRecordingSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      setRecordingSec((prev) => {
        const next = prev + 1;
        if (next >= MAX_RECORDING_SEC) {
          stopActiveCapture(false);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [listening, recorderSupported, stopActiveCapture]);

  // Live elapsed timer while analyzing.
  useEffect(() => {
    if (!analyzing) {
      setAnalyzingSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      setAnalyzingSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [analyzing]);

  async function transcribeAudioBlob(blob: Blob, rawMime: string) {
    if (blob.size < 200) {
      setErrorMsg('Enregistrement trop court. Parle au moins une seconde puis arrête le micro.');
      return;
    }
    if (blob.size > 6_000_000) {
      setErrorMsg('Enregistrement trop long (max ~2 min). Essaie une dictée plus concise.');
      return;
    }
    setTranscribing(true);
    setErrorMsg(null);
    try {
      const token = await getIdToken();
      if (!token) {
        setErrorMsg('Connecte-toi avec Google pour transcrire ta dictée vocale.');
        return;
      }
      const base64 = await blobToBase64(blob);
      const mimeType = normalizeAudioMimeType(rawMime);
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 45_000);
      try {
        const res = await fetch('/api/ai/transcribe-audio', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            audioBase64: base64,
            mimeType,
            languageHint: 'fr-FR',
          }),
          signal: controller.signal,
        });
        const data = (await res.json()) as { transcript?: string; error?: string };
        if (!res.ok) {
          setErrorMsg(data.error ?? 'Impossible de transcrire cet audio pour le moment.');
          return;
        }
        const cleaned = (data.transcript ?? '').trim();
        if (!cleaned) {
          setErrorMsg('Aucune parole claire détectée dans l’enregistrement. Réessaie plus près du micro.');
          return;
        }
        setTranscript((prev) => (prev.trim() ? `${prev.trim()} ${cleaned}` : cleaned));
      } finally {
        window.clearTimeout(timeoutId);
      }
    } catch (err: unknown) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      setErrorMsg(
        isAbort
          ? 'La transcription a pris trop de temps. Réessaie avec un message plus court.'
          : 'Erreur réseau pendant la transcription. Vérifie ta connexion et réessaie.',
      );
    } finally {
      setTranscribing(false);
    }
  }

  function startSpeechFallback() {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setErrorMsg('Dictée vocale non prise en charge ici. Utilise le micro du clavier iPhone.');
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = 'fr-FR';
      rec.continuous = false;
      rec.interimResults = true;
      rec.onresult = (event) => {
        let finalAdded = '';
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const item = event.results[i];
          const text = item[0]?.transcript?.trim() ?? '';
          if (!text) continue;
          if (item.isFinal) {
            finalAdded += `${text} `;
          } else {
            interim += `${text} `;
          }
        }
        setInterimText(interim.trim());
        if (finalAdded.trim()) {
          setTranscript((prev) => (prev.trim() ? `${prev.trim()} ${finalAdded.trim()}` : finalAdded.trim()));
        }
      };
      rec.onerror = (event) => {
        setListening(false);
        setInterimText('');
        setErrorMsg(describeSpeechError(event.error));
      };
      rec.onend = () => {
        setListening(false);
        setInterimText('');
        recognitionRef.current = null;
      };
      recognitionRef.current = rec;
      setErrorMsg(null);
      setListening(true);
      rec.start();
    } catch (err: unknown) {
      setListening(false);
      setErrorMsg(describeMicrophoneError(err));
    }
  }

  async function toggleVoiceDictation() {
    if (listening) {
      stopActiveCapture(false);
      return;
    }

    if (!recorderSupported) {
      startSpeechFallback();
      return;
    }

    if (!aiKeyConfigured) {
      setErrorMsg(
        'Configure d’abord ta clé privée dans l’onglet Coach IA pour activer la transcription vocale.',
      );
      return;
    }

    setErrorMsg(null);
    discardRecordingRef.current = false;
    audioChunksRef.current = [];

    try {
      // Must be called directly inside user click handler for iOS Safari reliability.
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const preferredMime = pickBestRecorderMimeType();
      let recorder: MediaRecorder;
      try {
        recorder = preferredMime
          ? new MediaRecorder(stream, { mimeType: preferredMime })
          : new MediaRecorder(stream);
      } catch {
        recorder = new MediaRecorder(stream);
      }

      recorderMimeRef.current = recorder.mimeType || preferredMime || 'audio/mp4';
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };
      recorder.onerror = () => {
        stopStreamTracks();
        mediaRecorderRef.current = null;
        setListening(false);
        setErrorMsg('Erreur pendant l’enregistrement audio. Réessaie ou utilise le micro du clavier.');
      };
      recorder.onstop = () => {
        const mime = recorderMimeRef.current;
        const chunks = audioChunksRef.current;
        const shouldDiscard = discardRecordingRef.current;
        audioChunksRef.current = [];
        mediaRecorderRef.current = null;
        stopStreamTracks();
        setListening(false);
        if (shouldDiscard) return;
        const blob = new Blob(chunks, { type: mime });
        void transcribeAudioBlob(blob, mime);
      };

      mediaRecorderRef.current = recorder;
      setRecordingSec(0);
      setListening(true);
      // No timeslice argument: ensures valid MP4 container atom (moov) on iOS Safari.
      recorder.start();
    } catch (err: unknown) {
      stopStreamTracks();
      setListening(false);
      setErrorMsg(describeMicrophoneError(err));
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
    setTemplateSavedLabel(null);
    analyzeAbortRef.current?.abort();
    const controller = new AbortController();
    analyzeAbortRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), 65_000);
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
          activeExerciseIds: activeExerciseIds.slice(0, 120),
          templates: templates.slice(0, 30).map((t) => ({
            id: t.id,
            name: t.name,
            shortName: t.shortName,
            baseSessionType: t.baseSessionType,
            exerciseIds: t.blocks.map((b) => b.exerciseId).slice(0, 20),
          })),
        }),
        signal: controller.signal,
      });
      const data = (await res.json()) as ParsedWorkoutLogResult & { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? 'Impossible d’analyser ce compte-rendu pour le moment.');
        return;
      }
      setParsed(data);
      setExpandedExercises({});
      setShowAddExercisePicker(false);
    } catch (err: unknown) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      setErrorMsg(
        isAbort
          ? 'L’analyse a dépassé le délai autorisé. Réessaie en un tap ou raccourcis légèrement le texte.'
          : 'Erreur réseau — vérifie ta connexion et réessaie.',
      );
    } finally {
      window.clearTimeout(timeoutId);
      if (analyzeAbortRef.current === controller) {
        analyzeAbortRef.current = null;
      }
      setAnalyzing(false);
    }
  }

  function updateParsed(updater: (prev: ParsedWorkoutLogResult) => ParsedWorkoutLogResult) {
    setTemplateSavedLabel(null);
    setParsed((prev) => (prev ? updater(prev) : prev));
  }

  function updateExerciseAt(
    idx: number,
    updater: (ex: ParsedWorkoutExercise) => ParsedWorkoutExercise,
  ) {
    updateParsed((prev) => ({
      ...prev,
      exercises: prev.exercises.map((item, i) => (i === idx ? updater(item) : item)),
    }));
  }

  function handleReplaceExercise(idx: number, nextExerciseId: string) {
    const exMeta = catalogMap.get(nextExerciseId);
    if (!exMeta) return;
    updateExerciseAt(idx, (item) => ({
      ...item,
      exerciseId: exMeta.id,
      exerciseName: exMeta.shortName,
      sets: item.sets.map((s) => ({
        ...s,
        loadKg: exMeta.metricType === 'weighted_reps' ? (s.loadKg ?? 0) : 0,
      })),
    }));
  }

  function handleUpdateSet(
    exIdx: number,
    setIdx: number,
    patch: Partial<ParsedWorkoutSet>,
  ) {
    updateExerciseAt(exIdx, (ex) => ({
      ...ex,
      sets: ex.sets.map((s, i) => (i === setIdx ? { ...s, ...patch } : s)),
    }));
  }

  function handleAddSet(exIdx: number) {
    updateExerciseAt(exIdx, (ex) => {
      if (ex.sets.length >= 12) return ex;
      const ref = ex.sets[ex.sets.length - 1];
      const nextSet: ParsedWorkoutSet = {
        ...(ref?.loadKg !== undefined ? { loadKg: ref.loadKg } : {}),
        repsOrSec: ref?.repsOrSec ?? 5,
        isClean: true,
        ...(ref?.rpe !== undefined ? { rpe: ref.rpe } : {}),
      };
      return { ...ex, sets: [...ex.sets, nextSet] };
    });
  }

  function handleRemoveSet(exIdx: number, setIdx: number) {
    updateExerciseAt(exIdx, (ex) => {
      if (ex.sets.length <= 1) return ex;
      return { ...ex, sets: ex.sets.filter((_, i) => i !== setIdx) };
    });
  }

  function handleRemoveExercise(idx: number) {
    updateParsed((prev) => ({
      ...prev,
      exercises: prev.exercises.filter((_, i) => i !== idx),
    }));
    setExpandedExercises((prev) => {
      const next: Record<number, boolean> = {};
      Object.entries(prev).forEach(([key, val]) => {
        const k = Number(key);
        if (k < idx) next[k] = val;
        if (k > idx) next[k - 1] = val;
      });
      return next;
    });
  }

  function handleAddExercise(exerciseId: string) {
    const exMeta = catalogMap.get(exerciseId);
    if (!exMeta) return;
    const newSets: ParsedWorkoutSet[] = Array.from(
      { length: Math.min(8, Math.max(1, exMeta.defaultSets)) },
      () => ({
        ...(exMeta.metricType === 'weighted_reps' ? { loadKg: 0 } : {}),
        repsOrSec: exMeta.repRangeMin,
        isClean: true,
      }),
    );
    const nextIdx = parsed?.exercises.length ?? 0;
    updateParsed((prev) => ({
      ...prev,
      exercises: [
        ...prev.exercises.slice(0, 15),
        {
          exerciseId: exMeta.id,
          exerciseName: exMeta.shortName,
          sets: newSets,
        },
      ],
    }));
    setExpandedExercises((prev) => ({ ...prev, [nextIdx]: true }));
    setShowAddExercisePicker(false);
  }

  function buildFinalNotes(): string | undefined {
    const raw = parsed?.summaryNotes?.trim() || transcript.trim();
    if (!raw) return undefined;
    return raw.slice(0, 1000);
  }

  async function handleSave() {
    if (!parsed) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      if (parsed.kind === 'climbing' && parsed.climbingLog) {
        const rawNotes = (parsed.climbingLog.notes ?? parsed.summaryNotes ?? '').trim().slice(0, 400);
        const ok = await onSaveClimbingLog({
          durationMin: Math.min(300, Math.max(15, Math.round(parsed.climbingLog.durationMin))),
          intensityRpe: Math.min(10, Math.max(1, Math.round(parsed.climbingLog.intensityRpe))),
          dominantStyle: parsed.climbingLog.dominantStyle,
          fingersState: parsed.climbingLog.fingersState,
          elbowsState: parsed.climbingLog.elbowsState,
          ...(rawNotes ? { notes: rawNotes } : {}),
        });
        if (ok) {
          setParsed(null);
          setTranscript('');
          setTemplateSavedLabel(null);
          onClose();
        } else {
          setErrorMsg('Connecte-toi avec Google pour enregistrer cette séance.');
        }
        return;
      }

      if (parsed.exercises.length === 0) {
        setErrorMsg('Aucun exercice dans la séance — ajoute au moins un exercice.');
        return;
      }

      let built: WorkoutSession;
      try {
        built = buildCompletedSessionFromAiLog(parsed, {
          ownerId,
          scheduledDate: getTodayIsoDate(),
          equipmentProfileId,
          blockSnapshot: activeBlock,
          catalog,
          markCompleted: true,
        });
      } catch (buildErr: unknown) {
        setErrorMsg(
          buildErr instanceof Error
            ? buildErr.message
            : 'Impossible de construire la séance — vérifie les exercices et les séries.',
        );
        return;
      }

      const ok = await onSaveWorkoutSession(built, parsed.postFeedback, buildFinalNotes());
      if (ok) {
        setParsed(null);
        setTranscript('');
        setTemplateSavedLabel(null);
        onClose();
      } else {
        setErrorMsg('Connecte-toi avec Google pour enregistrer cette séance.');
      }
    } catch {
      setErrorMsg('Erreur lors de l’enregistrement — réessaie dans un instant.');
    } finally {
      setSaving(false);
    }
  }

  function handleOpenInActiveWorkout() {
    if (
      !parsed ||
      !onOpenInActiveWorkout ||
      parsed.kind !== 'workout' ||
      parsed.exercises.length === 0
    ) {
      return;
    }
    setErrorMsg(null);
    try {
      const built = buildCompletedSessionFromAiLog(parsed, {
        ownerId,
        scheduledDate: getTodayIsoDate(),
        equipmentProfileId,
        blockSnapshot: activeBlock,
        catalog,
        markCompleted: false,
      });
      onOpenInActiveWorkout(built, parsed.postFeedback, buildFinalNotes());
      setParsed(null);
      setTranscript('');
      setTemplateSavedLabel(null);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossible d’ouvrir la séance pour modification.',
      );
    }
  }

  async function handleSaveAsTemplate() {
    if (!parsed || !onSaveAsTemplate || parsed.kind !== 'workout') return;
    if (parsed.exercises.length === 0) {
      setErrorMsg('Ajoute au moins un exercice avant d’ajouter cette séance au gestionnaire.');
      return;
    }
    setSavingTemplate(true);
    setErrorMsg(null);
    try {
      const tpl = buildTemplateFromAiLog(parsed, catalog);
      const ok = await onSaveAsTemplate(tpl);
      if (ok) {
        setTemplateSavedLabel(`« ${tpl.shortName} » ajoutée au gestionnaire (hors cycle)`);
      } else {
        setErrorMsg('Impossible d’ajouter ce modèle dans le gestionnaire pour le moment.');
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossible de créer le modèle de séance depuis cette détection.',
      );
    } finally {
      setSavingTemplate(false);
    }
  }

  return (
    <Sheet
      id="ai-workout-log-sheet"
      open={open}
      onClose={onClose}
      title="Dicter / Logger par IA"
      subtitle="Décris librement ce que tu as vraiment fait, corrige si besoin, puis enregistre."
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
              <span>
                Configure d’abord ta clé privée dans l’onglet Coach IA pour activer la dictée audio et l’analyse structurée.
              </span>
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
                  Ce que tu as fait
                </label>
                {voiceAvailable ? (
                  <button
                    id="ai-log-mic-btn"
                    type="button"
                    aria-pressed={listening}
                    disabled={transcribing || analyzing}
                    onClick={() => void toggleVoiceDictation()}
                    className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold disabled:opacity-50"
                    style={{
                      backgroundColor: listening ? 'var(--danger-soft)' : 'var(--skill-soft)',
                      borderColor: listening ? 'var(--danger)' : 'var(--skill)',
                      color: listening ? 'var(--danger)' : 'var(--skill)',
                    }}
                  >
                    {listening ? <MicOff size={15} /> : <Mic size={15} />}
                    {listening
                      ? recorderSupported
                        ? `Stop · ${formatSecMmSs(recordingSec)}`
                        : 'Stop'
                      : transcribing
                        ? 'Transcription...'
                        : 'Dicter'}
                  </button>
                ) : null}
              </div>

              {listening ? (
                <p
                  id="ai-log-recording-hint"
                  className="mb-1.5 text-[11px] font-semibold"
                  style={{ color: 'var(--danger)' }}
                >
                  {recorderSupported
                    ? 'Enregistrement audio en cours — touche Stop quand tu as fini (max 2 min).'
                    : interimText
                      ? `En écoute : « ${interimText} »`
                      : 'Parle clairement maintenant…'}
                </p>
              ) : transcribing ? (
                <p
                  id="ai-log-transcribing-hint"
                  className="mb-1.5 text-[11px] font-semibold"
                  style={{ color: 'var(--skill)' }}
                >
                  Transcription en cours...
                </p>
              ) : null}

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
                {recorderSupported
                  ? 'Le bouton Dicter fonctionne aussi sur iPhone (ou utilise le micro du clavier).'
                  : 'Astuce : utilise le micro du clavier iPhone pour dicter rapidement en fin de séance.'}
              </p>
            </div>

            <div className="space-y-1.5">
              <p
                className="text-[10px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--muted)' }}
              >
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
                id="ai-log-error-box"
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
              disabled={analyzing || transcribing || listening || transcript.trim().length < 5}
              onClick={() => void handleAnalyze()}
            >
              <Sparkles size={17} />
              {analyzing
                ? `Analyse en cours… (${analyzingSec}s)`
                : 'Analyser avec l’IA'}
            </Button>
          </>
        ) : (
          <div className="space-y-3">
            {/* Editable header card */}
            <div
              className="space-y-2.5 rounded-2xl border p-3"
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
                  <span
                    className="text-[11px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--muted)' }}
                  >
                    Vérifie et ajuste librement
                  </span>
                </div>
                {parsed.differsFromLaunched ? (
                  <Badge tone="warn">Séance différente</Badge>
                ) : (
                  <Badge tone="ok">Détectée</Badge>
                )}
              </div>

              <div>
                <label
                  htmlFor="ai-log-title-input"
                  className="mb-1 block text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--muted)' }}
                >
                  Titre de la séance
                </label>
                <input
                  id="ai-log-title-input"
                  type="text"
                  maxLength={120}
                  value={parsed.inferredTitle}
                  onChange={(e) =>
                    updateParsed((prev) => ({ ...prev, inferredTitle: e.target.value }))
                  }
                  className="min-h-[48px] w-full rounded-xl border px-3 text-sm font-extrabold"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                />
              </div>

              {parsed.kind === 'workout' ? (
                <div className="grid grid-cols-4 gap-1.5">
                  {SESSION_TYPE_CHOICES.map((opt) => {
                    const active = (parsed.inferredSessionType ?? 'bonus_6') === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          updateParsed((prev) => ({ ...prev, inferredSessionType: opt.value }))
                        }
                        className="min-h-[44px] rounded-xl border px-1.5 text-[10px] font-bold leading-tight"
                        style={{
                          backgroundColor: active ? 'var(--skill-soft)' : 'var(--surface)',
                          borderColor: active ? 'var(--skill)' : 'var(--border)',
                          color: active ? 'var(--skill)' : 'var(--ink-secondary)',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              <p className="text-xs leading-snug" style={{ color: 'var(--muted)' }}>
                {parsed.detectionNote}
              </p>
            </div>

            {/* Duration & Feedback */}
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
                  value={
                    parsed.kind === 'climbing' && parsed.climbingLog
                      ? parsed.climbingLog.durationMin
                      : parsed.durationMin
                  }
                  min={parsed.kind === 'climbing' ? 15 : 5}
                  max={parsed.kind === 'climbing' ? 300 : 240}
                  fallback={parsed.kind === 'climbing' ? 90 : 60}
                  onChange={(next) => {
                    if (next === undefined) return;
                    updateParsed((prev) =>
                      prev.kind === 'climbing' && prev.climbingLog
                        ? {
                            ...prev,
                            durationMin: Math.min(240, next),
                            climbingLog: { ...prev.climbingLog, durationMin: next },
                          }
                        : { ...prev, durationMin: next },
                    );
                  }}
                  className="font-mono-num min-h-[48px] w-full rounded-lg border px-2.5 text-base font-extrabold"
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
                <p
                  className="mb-1 text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--muted)' }}
                >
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
                          updateParsed((prev) => ({ ...prev, postFeedback: opt }))
                        }
                        className="min-h-[48px] rounded-lg border px-1 text-[10px] font-bold leading-tight"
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

            {/* Climbing editable form */}
            {parsed.kind === 'climbing' && parsed.climbingLog ? (
              <div
                className="space-y-3 rounded-2xl border p-3 text-xs"
                style={{
                  backgroundColor: 'var(--surface-muted)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              >
                <div>
                  <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                    Style dominant
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['overhang_physical', 'mixed', 'slab_technical'] as ClimbingDominantStyle[]).map(
                      (styleVal) => {
                        const active = parsed.climbingLog?.dominantStyle === styleVal;
                        return (
                          <button
                            key={styleVal}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              updateParsed((prev) =>
                                prev.climbingLog
                                  ? {
                                      ...prev,
                                      climbingLog: { ...prev.climbingLog, dominantStyle: styleVal },
                                    }
                                  : prev,
                              )
                            }
                            className="min-h-[48px] rounded-xl border px-1.5 text-[11px] font-bold"
                            style={{
                              backgroundColor: active ? 'var(--warn-soft)' : 'var(--surface)',
                              borderColor: active ? 'var(--warn)' : 'var(--border)',
                              color: active ? 'var(--warn)' : 'var(--ink-secondary)',
                            }}
                          >
                            {CLIMBING_STYLE_LABELS[styleVal].split(' ')[0]}
                          </button>
                        );
                      },
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="ai-log-climb-rpe-input"
                    className="mb-1 block text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--muted)' }}
                  >
                    Intensité (RPE 1–10)
                  </label>
                  <NumericInput
                    id="ai-log-climb-rpe-input"
                    value={Math.round(parsed.climbingLog.intensityRpe)}
                    min={1}
                    max={10}
                    fallback={7}
                    onChange={(next) => {
                      if (next === undefined) return;
                      updateParsed((prev) =>
                        prev.climbingLog
                          ? {
                              ...prev,
                              climbingLog: {
                                ...prev.climbingLog,
                                intensityRpe: Math.round(next),
                              },
                            }
                          : prev,
                      );
                    }}
                    className="font-mono-num min-h-[48px] w-full rounded-xl border px-3 text-base font-extrabold"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { key: 'fingersState', label: 'Doigts / poulies' },
                      { key: 'elbowsState', label: 'Coudes' },
                    ] as const
                  ).map(({ key, label }) => (
                    <div key={key}>
                      <p
                        className="mb-1 text-[10px] font-bold uppercase tracking-wider"
                        style={{ color: 'var(--muted)' }}
                      >
                        {label}
                      </p>
                      <div className="grid grid-cols-3 gap-1">
                        {(['green', 'yellow', 'red'] as TrafficLight[]).map((light) => {
                          const active = parsed.climbingLog?.[key] === light;
                          const palette = getTrafficLightColor(light);
                          return (
                            <button
                              key={light}
                              type="button"
                              aria-label={`${label} : ${TRAFFIC_LIGHT_LABELS[light]}`}
                              aria-pressed={active}
                              onClick={() =>
                                updateParsed((prev) =>
                                  prev.climbingLog
                                    ? {
                                        ...prev,
                                        climbingLog: { ...prev.climbingLog, [key]: light },
                                      }
                                    : prev,
                                )
                              }
                              className="min-h-[48px] rounded-xl border text-[10px] font-bold"
                              style={{
                                backgroundColor: active ? palette.bg : 'var(--surface)',
                                borderColor: active ? palette.dot : 'var(--border)',
                                color: active ? palette.fg : 'var(--muted)',
                              }}
                            >
                              {light === 'green' ? 'OK' : light === 'yellow' ? 'Gêne' : 'Stop'}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <label
                    htmlFor="ai-log-climb-notes-input"
                    className="mb-1 block text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--muted)' }}
                  >
                    Notes escalade
                  </label>
                  <textarea
                    id="ai-log-climb-notes-input"
                    rows={2}
                    maxLength={400}
                    value={parsed.climbingLog.notes ?? parsed.summaryNotes ?? ''}
                    onChange={(e) =>
                      updateParsed((prev) =>
                        prev.climbingLog
                          ? {
                              ...prev,
                              summaryNotes: e.target.value,
                              climbingLog: { ...prev.climbingLog, notes: e.target.value },
                            }
                          : prev,
                      )
                    }
                    className="w-full rounded-xl border p-2.5 text-sm leading-snug"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  />
                </div>
              </div>
            ) : (
              /* Workout editable exercises + sets */
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p
                    className="text-[11px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--muted)' }}
                  >
                    Exercices détectés ({parsed.exercises.length})
                  </p>
                  <button
                    id="ai-log-add-exercise-btn"
                    type="button"
                    onClick={() => setShowAddExercisePicker((v) => !v)}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border px-2.5 text-xs font-bold"
                    style={{
                      backgroundColor: 'var(--skill-soft)',
                      borderColor: 'var(--skill)',
                      color: 'var(--skill)',
                    }}
                  >
                    <Plus size={14} />
                    Ajouter un exo
                  </button>
                </div>

                {showAddExercisePicker ? (
                  <div
                    className="space-y-1.5 rounded-2xl border p-2.5"
                    style={{
                      backgroundColor: 'var(--surface-elevated)',
                      borderColor: 'var(--skill)',
                    }}
                  >
                    <ExerciseSearchPicker
                      id="ai-log-new-exercise-picker"
                      label="Choisir l’exercice à ajouter"
                      exercises={catalog}
                      value={activeExerciseIds[0] ?? catalog[0]?.id ?? 'weighted-pullup'}
                      activeExerciseIds={activeExerciseIds}
                      onChange={handleAddExercise}
                    />
                  </div>
                ) : null}

                {parsed.exercises.length === 0 ? (
                  <p
                    className="rounded-xl border border-dashed px-3 py-4 text-center text-xs"
                    style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}
                  >
                    Aucun exercice détecté. Utilise « Ajouter un exo » ou modifie le texte.
                  </p>
                ) : null}

                {parsed.exercises.map((ex, idx) => {
                  const exMeta = catalogMap.get(ex.exerciseId);
                  const isIso = exMeta?.metricType === 'isometric_sec';
                  const showLoad =
                    exMeta?.metricType === 'weighted_reps' ||
                    ex.sets.some((s) => (s.loadKg ?? 0) > 0);
                  const expanded = Boolean(expandedExercises[idx]);

                  const sample = ex.sets[0];
                  const allSame = ex.sets.every(
                    (s) =>
                      s.repsOrSec === sample?.repsOrSec &&
                      (s.loadKg ?? 0) === (sample?.loadKg ?? 0),
                  );
                  const cleanCount = ex.sets.filter((s) => s.isClean).length;
                  const unit = isIso ? 's' : '';
                  const summaryText =
                    allSame && sample
                      ? `${ex.sets.length}×${sample.repsOrSec}${unit}${sample.loadKg ? ` · +${formatWeightKg(sample.loadKg)}` : ''}`
                      : ex.sets
                          .map((s) => `${s.repsOrSec}${unit}${s.loadKg ? `@${s.loadKg}kg` : ''}`)
                          .join(', ');

                  return (
                    <div
                      key={`${ex.exerciseId}-${idx}`}
                      className="overflow-hidden rounded-2xl border"
                      style={{
                        backgroundColor: 'var(--surface-muted)',
                        borderColor: expanded ? 'var(--accent)' : 'var(--border)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 px-3 py-2">
                        <button
                          id={`ai-log-ex-toggle-${idx}`}
                          type="button"
                          aria-expanded={expanded}
                          onClick={() =>
                            setExpandedExercises((prev) => ({
                              ...prev,
                              [idx]: !prev[idx],
                            }))
                          }
                          className="flex min-h-[48px] min-w-0 flex-1 items-center justify-between gap-2 text-left"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p
                                className="truncate text-xs font-extrabold"
                                style={{ color: 'var(--ink)' }}
                              >
                                {ex.exerciseName}
                              </p>
                              {ex.circuitLabel ? (
                                <Badge tone="skill">{ex.circuitLabel}</Badge>
                              ) : null}
                            </div>
                            <p className="font-mono-num text-[11px]" style={{ color: 'var(--muted)' }}>
                              {summaryText} · {cleanCount}/{ex.sets.length} clean
                            </p>
                          </div>
                          <span
                            className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold"
                            style={{ color: 'var(--accent)' }}
                          >
                            {expanded ? 'Fermer' : 'Modifier'}
                            {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                          </span>
                        </button>

                        <button
                          type="button"
                          aria-label={`Retirer ${ex.exerciseName}`}
                          onClick={() => handleRemoveExercise(idx)}
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border"
                          style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>

                      {expanded ? (
                        <div
                          className="space-y-2.5 border-t p-3"
                          style={{
                            borderColor: 'var(--border)',
                            backgroundColor: 'var(--surface-elevated)',
                          }}
                        >
                          <ExerciseSearchPicker
                            id={`ai-log-ex-picker-${idx}`}
                            label="Exercice"
                            exercises={catalog}
                            value={ex.exerciseId}
                            activeExerciseIds={activeExerciseIds}
                            onChange={(nextId) => handleReplaceExercise(idx, nextId)}
                          />

                          <div className="space-y-2">
                            {ex.sets.map((s, sIdx) => (
                              <div
                                key={sIdx}
                                className="space-y-2 rounded-xl border p-2.5"
                                style={{
                                  backgroundColor: 'var(--surface)',
                                  borderColor: 'var(--border)',
                                }}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className="font-mono-num text-xs font-extrabold"
                                    style={{ color: 'var(--ink)' }}
                                  >
                                    S{sIdx + 1}
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      aria-pressed={s.isClean}
                                      onClick={() =>
                                        handleUpdateSet(idx, sIdx, { isClean: !s.isClean })
                                      }
                                      className="min-h-[44px] rounded-lg border px-2.5 text-[11px] font-bold"
                                      style={{
                                        backgroundColor: s.isClean
                                          ? 'var(--ok-soft)'
                                          : 'var(--danger-soft)',
                                        borderColor: s.isClean ? 'var(--ok)' : 'var(--danger)',
                                        color: s.isClean ? 'var(--ok)' : 'var(--danger)',
                                      }}
                                    >
                                      {s.isClean ? 'Clean' : 'No-rep'}
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`Supprimer série S${sIdx + 1}`}
                                      disabled={ex.sets.length <= 1}
                                      onClick={() => handleRemoveSet(idx, sIdx)}
                                      className="flex h-11 w-11 items-center justify-center rounded-lg border disabled:opacity-35"
                                      style={{
                                        borderColor: 'var(--border)',
                                        color: 'var(--danger)',
                                      }}
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </div>
                                </div>

                                <div
                                  className={`grid gap-2 ${showLoad ? 'grid-cols-2' : 'grid-cols-1'}`}
                                >
                                  {showLoad ? (
                                    <label className="space-y-1">
                                      <span
                                        className="block text-[10px] font-bold uppercase tracking-wider"
                                        style={{ color: 'var(--muted)' }}
                                      >
                                        Lest (kg)
                                      </span>
                                      <NumericInput
                                        value={s.loadKg ?? 0}
                                        min={0}
                                        max={200}
                                        allowDecimal
                                        fallback={0}
                                        ariaLabel={`Lest série ${sIdx + 1}`}
                                        onChange={(next) => {
                                          if (next !== undefined) {
                                            handleUpdateSet(idx, sIdx, { loadKg: next });
                                          }
                                        }}
                                        className="font-mono-num min-h-[48px] w-full rounded-lg border px-2 text-center text-base font-extrabold"
                                        style={{
                                          backgroundColor: 'var(--surface-muted)',
                                          borderColor: 'var(--border)',
                                          color: 'var(--ink)',
                                        }}
                                      />
                                    </label>
                                  ) : null}

                                  <label className="space-y-1">
                                    <span
                                      className="block text-[10px] font-bold uppercase tracking-wider"
                                      style={{ color: 'var(--muted)' }}
                                    >
                                      {isIso ? 'Secondes' : 'Reps'}
                                    </span>
                                    <NumericInput
                                      value={s.repsOrSec}
                                      min={1}
                                      max={300}
                                      fallback={1}
                                      ariaLabel={`${isIso ? 'Secondes' : 'Reps'} série ${sIdx + 1}`}
                                      onChange={(next) => {
                                        if (next !== undefined) {
                                          handleUpdateSet(idx, sIdx, {
                                            repsOrSec: Math.round(next),
                                          });
                                        }
                                      }}
                                      className="font-mono-num min-h-[48px] w-full rounded-lg border px-2 text-center text-base font-extrabold"
                                      style={{
                                        backgroundColor: 'var(--surface-muted)',
                                        borderColor: 'var(--border)',
                                        color: 'var(--ink)',
                                      }}
                                    />
                                  </label>
                                </div>

                                <div className="flex items-center gap-1 overflow-x-auto pb-0.5 no-scrollbar">
                                  <span
                                    className="mr-1 shrink-0 text-[10px] font-bold uppercase"
                                    style={{ color: 'var(--muted)' }}
                                  >
                                    RPE
                                  </span>
                                  {QUICK_RPE_OPTIONS.map((rpeOpt) => {
                                    const active = s.rpe === rpeOpt;
                                    return (
                                      <button
                                        key={rpeOpt ?? 'none'}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() =>
                                          handleUpdateSet(idx, sIdx, { rpe: rpeOpt })
                                        }
                                        className="font-mono-num min-h-[40px] min-w-[40px] shrink-0 rounded-lg border px-1.5 text-[11px] font-bold"
                                        style={{
                                          backgroundColor: active
                                            ? 'var(--accent)'
                                            : 'var(--surface-muted)',
                                          borderColor: active
                                            ? 'var(--accent)'
                                            : 'var(--border)',
                                          color: active
                                            ? 'var(--accent-ink)'
                                            : 'var(--ink-secondary)',
                                        }}
                                      >
                                        {rpeOpt === undefined ? '—' : rpeOpt}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>

                          <Button
                            variant="secondary"
                            fullWidth
                            disabled={ex.sets.length >= 12}
                            onClick={() => handleAddSet(idx)}
                          >
                            <Plus size={15} />
                            Ajouter une série
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}

                <div>
                  <label
                    htmlFor="ai-log-notes-input"
                    className="mb-1 block text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--muted)' }}
                  >
                    Notes de séance
                  </label>
                  <textarea
                    id="ai-log-notes-input"
                    rows={2}
                    maxLength={1000}
                    value={parsed.summaryNotes ?? ''}
                    onChange={(e) =>
                      updateParsed((prev) => ({ ...prev, summaryNotes: e.target.value }))
                    }
                    placeholder="Sensations, détails utiles pour la suite..."
                    className="w-full rounded-xl border p-2.5 text-sm leading-snug"
                    style={{
                      backgroundColor: 'var(--surface-muted)',
                      borderColor: 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  />
                </div>
              </div>
            )}

            {templateSavedLabel ? (
              <div
                id="ai-log-template-saved-badge"
                className="flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold"
                style={{
                  backgroundColor: 'var(--ok-soft)',
                  borderColor: 'var(--ok)',
                  color: 'var(--ok)',
                }}
              >
                <CheckCircle2 size={15} className="shrink-0" />
                <span>{templateSavedLabel} ✓</span>
              </div>
            ) : null}

            {errorMsg ? (
              <div
                id="ai-log-error-box"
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
                {saving ? 'Enregistrement...' : 'Valider et enregistrer'}
              </Button>

              {onOpenInActiveWorkout && parsed.kind === 'workout' ? (
                <Button
                  id="ai-log-open-active-btn"
                  variant="secondary"
                  fullWidth
                  disabled={parsed.exercises.length === 0}
                  onClick={handleOpenInActiveWorkout}
                >
                  <Edit3 size={16} />
                  Ouvrir et modifier dans la séance
                </Button>
              ) : null}

              {onSaveAsTemplate && parsed.kind === 'workout' ? (
                <Button
                  id="ai-log-save-template-btn"
                  variant="skill"
                  fullWidth
                  disabled={savingTemplate || parsed.exercises.length === 0}
                  onClick={() => void handleSaveAsTemplate()}
                >
                  <BookmarkPlus size={16} />
                  {savingTemplate
                    ? 'Ajout au gestionnaire...'
                    : 'Ajouter au gestionnaire de séances'}
                </Button>
              ) : null}

              <Button
                variant="ghost"
                fullWidth
                onClick={() => {
                  setParsed(null);
                  setErrorMsg(null);
                  setTemplateSavedLabel(null);
                }}
              >
                Modifier le texte / redicter
              </Button>
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}
