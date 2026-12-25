import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Film,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  Video,
} from 'lucide-react';
import {
  AiFormComparisonResultSchema,
  type AiFormComparisonResult,
  type AiHistoryEntry,
  type AiVideoAnalysisResult,
  type Exercise,
} from '../../domain/schemas.js';
import {
  deleteFormVideoClip,
  getFormVideoBlobUrl,
  listFormVideoRecords,
  saveFormVideoClip,
  type FormVideoRecord,
  type LocalFormVerdict,
} from '../../lib/form-video-vault.ts';
import { extractVideoKeyframes } from '../../lib/video-keyframes.ts';
import { Badge, Button, Card, SectionHeader } from '../ui/Primitives.tsx';
import { formatShortDate } from '../ui/domain-labels.ts';

interface FormComparisonLabProps {
  catalog: Exercise[];
  aiHistory: AiHistoryEntry[];
  isAuthenticated: boolean;
  getIdToken: () => Promise<string | null>;
  onJumpToAiAnalyzer?: (exerciseId: string) => void;
}

type SkillFilter = 'all' | 'planche' | 'hs' | 'hspu' | 'dip' | 'pull' | 'mu' | 'fl';

const SKILL_FILTERS: Array<{ id: SkillFilter; label: string }> = [
  { id: 'all', label: 'Tous' },
  { id: 'planche', label: 'Planche' },
  { id: 'hs', label: 'HS' },
  { id: 'hspu', label: 'HSPU' },
  { id: 'dip', label: 'Dips' },
  { id: 'pull', label: 'Tractions' },
  { id: 'mu', label: 'MU' },
  { id: 'fl', label: 'FL' },
];

const VERDICT_META: Record<LocalFormVerdict, { label: string; tone: 'ok' | 'warn' | 'danger' | 'skill' }> = {
  clean: { label: 'CLEAN IA', tone: 'ok' },
  borderline: { label: 'LIMITE IA', tone: 'warn' },
  no_rep: { label: 'NO-REP IA', tone: 'danger' },
  self_clean: { label: 'Propre', tone: 'skill' },
  self_review: { label: 'À corriger', tone: 'warn' },
};

const TREND_META: Record<AiFormComparisonResult['overallTrend'], { label: string; tone: 'ok' | 'warn' | 'danger' }> = {
  improved: { label: 'EN PROGRÈS', tone: 'ok' },
  stable: { label: 'STABLE', tone: 'warn' },
  regressed: { label: 'À RECALER', tone: 'danger' },
};

const PLAYBACK_SPEEDS = [0.25, 0.5, 1] as const;

function matchesFilter(exerciseId: string, exerciseName: string, filter: SkillFilter): boolean {
  if (filter === 'all') return true;
  const hay = `${exerciseId} ${exerciseName}`.toLowerCase();
  switch (filter) {
    case 'planche':
      return hay.includes('planche') || hay.includes('frog-tuck');
    case 'hs':
      return hay.includes('handstand') || hay.startsWith('hs-') || hay.includes(' hs ');
    case 'hspu':
      return hay.includes('hspu') || hay.includes('pike-pushup');
    case 'dip':
      return hay.includes('dip') && !hay.includes('mu-');
    case 'pull':
      return hay.includes('pullup') || hay.includes('chinup') || hay.includes('traction');
    case 'mu':
      return hay.includes('muscle-up') || hay.startsWith('mu-');
    case 'fl':
      return hay.startsWith('fl-') || hay.includes('front lever') || hay.includes('front-lever');
    default:
      return true;
  }
}

function verdictToScore(verdict: AiVideoAnalysisResult['verdict']): number {
  if (verdict === 'clean') return 92;
  if (verdict === 'borderline') return 70;
  return 45;
}

function dataUrlsToKeyframes(
  urls: string[],
  durationSec: number,
): Array<{ timestampSec: number; mimeType: 'image/jpeg'; base64Data: string }> {
  const capped = urls.slice(0, 8);
  const safeDuration = Math.max(1, durationSec || 5);
  return capped
    .map((url, idx) => {
      const base64Data = url.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
      const ratio = capped.length > 1 ? idx / (capped.length - 1) : 0;
      return {
        timestampSec: Number((safeDuration * ratio).toFixed(2)),
        mimeType: 'image/jpeg' as const,
        base64Data,
      };
    })
    .filter((frame) => frame.base64Data.length >= 10);
}

interface ScoreChartPoint {
  key: string;
  date: string;
  score: number;
  label: string;
  source: 'local' | 'ai';
}

export function FormComparisonLab({
  catalog,
  aiHistory,
  isAuthenticated,
  getIdToken,
  onJumpToAiAnalyzer,
}: FormComparisonLabProps) {
  const trackableExercises = useMemo(
    () => catalog.filter((e) => e.category !== 'warmup_mobility' && e.category !== 'prehab'),
    [catalog],
  );

  const [clips, setClips] = useState<FormVideoRecord[]>([]);
  const [loadingClips, setLoadingClips] = useState(true);
  const [filter, setFilter] = useState<SkillFilter>('all');

  // Quick capture state
  const [quickFile, setQuickFile] = useState<File | null>(null);
  const [quickExerciseId, setQuickExerciseId] = useState<string>('adv-tuck-planche');
  const [quickVerdict, setQuickVerdict] = useState<'self_clean' | 'self_review'>('self_clean');
  const [quickLoad, setQuickLoad] = useState('');
  const [quickRepsOrSec, setQuickRepsOrSec] = useState('');
  const [quickNote, setQuickNote] = useState('');
  const [quickPreviews, setQuickPreviews] = useState<string[]>([]);
  const [quickDuration, setQuickDuration] = useState<number>(0);
  const [extracting, setExtracting] = useState(false);
  const [savingClip, setSavingClip] = useState(false);
  const [captureMessage, setCaptureMessage] = useState<{ tone: 'ok' | 'danger'; text: string } | null>(null);

  // Comparator state
  const [beforeId, setBeforeId] = useState<string>('');
  const [afterId, setAfterId] = useState<string>('');
  const [beforeUrl, setBeforeUrl] = useState<string | null>(null);
  const [afterUrl, setAfterUrl] = useState<string | null>(null);
  const [playbackRate, setPlaybackRate] = useState<(typeof PLAYBACK_SPEEDS)[number]>(0.5);
  const [isSyncPlaying, setIsSyncPlaying] = useState(false);
  const [comparingAi, setComparingAi] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [comparisonResult, setComparisonResult] = useState<AiFormComparisonResult | null>(null);

  const beforeVideoRef = useRef<HTMLVideoElement | null>(null);
  const afterVideoRef = useRef<HTMLVideoElement | null>(null);

  async function refreshClips() {
    setLoadingClips(true);
    const list = await listFormVideoRecords();
    setClips(list);
    setLoadingClips(false);
  }

  useEffect(() => {
    void refreshClips();
  }, []);

  const filteredClips = useMemo(
    () => clips.filter((clip) => matchesFilter(clip.exerciseId, clip.exerciseName, filter)),
    [clips, filter],
  );

  // Auto-select oldest vs newest clip when list changes
  useEffect(() => {
    if (filteredClips.length === 0) {
      setBeforeId('');
      setAfterId('');
      return;
    }
    const oldest = filteredClips[filteredClips.length - 1];
    const newest = filteredClips[0];
    setBeforeId((prev) =>
      filteredClips.some((c) => c.id === prev) ? prev : oldest.id,
    );
    setAfterId((prev) =>
      filteredClips.some((c) => c.id === prev) ? prev : newest.id,
    );
  }, [filteredClips]);

  const beforeClip = useMemo(
    () => filteredClips.find((c) => c.id === beforeId) ?? null,
    [filteredClips, beforeId],
  );
  const afterClip = useMemo(
    () => filteredClips.find((c) => c.id === afterId) ?? null,
    [filteredClips, afterId],
  );

  // Load object URLs for side-by-side HTML5 videos with clean revocation
  useEffect(() => {
    let cancelled = false;
    let createdBefore: string | null = null;
    let createdAfter: string | null = null;

    setIsSyncPlaying(false);
    setComparisonResult(null);
    setCompareError(null);

    async function loadUrls() {
      if (beforeClip?.hasVideoBlob) {
        const url = await getFormVideoBlobUrl(beforeClip.id);
        if (cancelled) {
          if (url) URL.revokeObjectURL(url);
        } else {
          createdBefore = url;
          setBeforeUrl(url);
        }
      } else {
        setBeforeUrl(null);
      }

      if (afterClip?.hasVideoBlob) {
        const url = await getFormVideoBlobUrl(afterClip.id);
        if (cancelled) {
          if (url) URL.revokeObjectURL(url);
        } else {
          createdAfter = url;
          setAfterUrl(url);
        }
      } else {
        setAfterUrl(null);
      }
    }

    void loadUrls();
    return () => {
      cancelled = true;
      if (createdBefore) URL.revokeObjectURL(createdBefore);
      if (createdAfter) URL.revokeObjectURL(createdAfter);
    };
  }, [beforeClip?.id, beforeClip?.hasVideoBlob, afterClip?.id, afterClip?.hasVideoBlob]);

  // Apply playbackRate to both videos
  useEffect(() => {
    if (beforeVideoRef.current) beforeVideoRef.current.playbackRate = playbackRate;
    if (afterVideoRef.current) afterVideoRef.current.playbackRate = playbackRate;
  }, [playbackRate, beforeUrl, afterUrl]);

  // Build form score trend points merging local vault clips + AI history video verdicts
  const scorePoints = useMemo<ScoreChartPoint[]>(() => {
    const linkedHistoryIds = new Set(
      clips.map((c) => c.aiHistoryId).filter((id): id is string => Boolean(id)),
    );
    const items: Array<{ ts: string; point: ScoreChartPoint }> = [];

    for (const clip of filteredClips) {
      items.push({
        ts: clip.capturedAt,
        point: {
          key: clip.id,
          date: formatShortDate(clip.capturedAt),
          score: clip.formScore,
          label: `${clip.exerciseName} (${VERDICT_META[clip.verdict].label})`,
          source: clip.aiHistoryId ? 'ai' : 'local',
        },
      });
    }

    for (const entry of aiHistory) {
      if (entry.kind !== 'video' || linkedHistoryIds.has(entry.id)) continue;
      try {
        const parsed = JSON.parse(entry.structuredResultJson) as Partial<AiVideoAnalysisResult>;
        const exId = parsed.exerciseId ?? '';
        const exName = catalog.find((e) => e.id === exId)?.shortName ?? entry.title;
        if (!matchesFilter(exId, exName, filter)) continue;
        if (!parsed.verdict) continue;
        items.push({
          ts: entry.createdAt,
          point: {
            key: entry.id,
            date: formatShortDate(entry.createdAt),
            score: verdictToScore(parsed.verdict),
            label: `${exName} (IA)`,
            source: 'ai',
          },
        });
      } catch {
        // Ignore malformed legacy entry
      }
    }

    return items
      .sort((a, b) => a.ts.localeCompare(b.ts))
      .map((item) => item.point);
  }, [clips, filteredClips, aiHistory, catalog, filter]);

  const avgScore =
    scorePoints.length > 0
      ? Math.round(scorePoints.reduce((sum, p) => sum + p.score, 0) / scorePoints.length)
      : 0;
  const scoreDelta =
    scorePoints.length >= 2
      ? scorePoints[scorePoints.length - 1].score - scorePoints[0].score
      : null;

  async function handleQuickFileChange(file: File | null) {
    if (!file) return;
    setCaptureMessage(null);
    setQuickFile(file);
    setQuickPreviews([]);
    setQuickDuration(0);
    setExtracting(true);
    try {
      const extracted = await extractVideoKeyframes(file, { targetFrames: 12 });
      setQuickPreviews(extracted.previewDataUrls.slice(0, 8));
      setQuickDuration(extracted.durationSec);
    } catch {
      setCaptureMessage({
        tone: 'danger',
        text: 'Lecture impossible sur cet appareil. Essaie un court clip MP4 ou MOV.',
      });
      setQuickFile(null);
    } finally {
      setExtracting(false);
    }
  }

  async function handleSaveQuickClip() {
    if (!quickFile || quickPreviews.length === 0) return;
    const exercise = trackableExercises.find((e) => e.id === quickExerciseId) ?? trackableExercises[0];
    if (!exercise) return;

    setSavingClip(true);
    setCaptureMessage(null);

    const parsedLoad = quickLoad.trim() !== '' ? Number(quickLoad.replace(',', '.')) : undefined;
    const parsedReps = quickRepsOrSec.trim() !== '' ? Number(quickRepsOrSec.replace(',', '.')) : undefined;

    const newRecord: FormVideoRecord = {
      id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      exerciseId: exercise.id,
      exerciseName: exercise.shortName,
      capturedAt: new Date().toISOString(),
      fileName: quickFile.name,
      durationSec: quickDuration || 5,
      loadKg: parsedLoad !== undefined && Number.isFinite(parsedLoad) && parsedLoad >= 0 ? parsedLoad : undefined,
      repsOrSec: parsedReps !== undefined && Number.isFinite(parsedReps) && parsedReps > 0 ? parsedReps : undefined,
      notes: quickNote.trim() || undefined,
      verdict: quickVerdict,
      formScore: quickVerdict === 'self_clean' ? 86 : 62,
      previewDataUrls: quickPreviews,
      hasVideoBlob: true,
    };

    const ok = await saveFormVideoClip(newRecord, quickFile);
    setSavingClip(false);

    if (!ok) {
      setCaptureMessage({
        tone: 'danger',
        text: 'Impossible d’enregistrer ce clip sur cet appareil (espace de stockage plein ?).',
      });
      return;
    }

    setQuickFile(null);
    setQuickPreviews([]);
    setQuickDuration(0);
    setQuickLoad('');
    setQuickRepsOrSec('');
    setQuickNote('');
    setCaptureMessage({
      tone: 'ok',
      text: `Clip ${exercise.shortName} sauvegardé sur cet appareil (disponible hors-ligne).`,
    });
    await refreshClips();
  }

  async function handleDeleteClip(id: string) {
    await deleteFormVideoClip(id);
    await refreshClips();
  }

  function handleSyncTogglePlay() {
    const vA = beforeVideoRef.current;
    const vB = afterVideoRef.current;
    if (!vA && !vB) return;

    if (isSyncPlaying) {
      vA?.pause();
      vB?.pause();
      setIsSyncPlaying(false);
    } else {
      if (vA) {
        vA.playbackRate = playbackRate;
        void vA.play().catch(() => undefined);
      }
      if (vB) {
        vB.playbackRate = playbackRate;
        void vB.play().catch(() => undefined);
      }
      setIsSyncPlaying(true);
    }
  }

  function handleSyncRestart() {
    const vA = beforeVideoRef.current;
    const vB = afterVideoRef.current;
    if (vA) {
      vA.currentTime = 0;
      vA.playbackRate = playbackRate;
    }
    if (vB) {
      vB.currentTime = 0;
      vB.playbackRate = playbackRate;
    }
    if (isSyncPlaying) {
      if (vA) void vA.play().catch(() => undefined);
      if (vB) void vB.play().catch(() => undefined);
    }
  }

  async function handleCompareWithAi() {
    if (!beforeClip || !afterClip) return;
    setCompareError(null);
    setComparisonResult(null);

    if (!isAuthenticated) {
      setCompareError('Connecte-toi avec Google pour comparer ces deux vidéos avec le Coach IA.');
      return;
    }

    const beforeFrames = dataUrlsToKeyframes(beforeClip.previewDataUrls, beforeClip.durationSec);
    const afterFrames = dataUrlsToKeyframes(afterClip.previewDataUrls, afterClip.durationSec);

    if (beforeFrames.length < 2 || afterFrames.length < 2) {
      setCompareError('Chaque clip doit contenir au moins 2 images clés pour lancer la comparaison IA.');
      return;
    }

    const refExercise =
      catalog.find((e) => e.id === afterClip.exerciseId) ??
      catalog.find((e) => e.id === beforeClip.exerciseId);

    setComparingAi(true);
    try {
      const token = await getIdToken();
      if (!token) {
        setCompareError('Session expirée. Reconnecte-toi avec Google.');
        return;
      }

      const res = await fetch('/api/ai/compare-form', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          exerciseId: afterClip.exerciseId,
          exerciseName: refExercise?.name ?? afterClip.exerciseName,
          cleanRepChecklist: refExercise?.cleanRepChecklist ?? ['Contrôle complet', 'Alignement propre'],
          beforeLabel: `${beforeClip.exerciseName} (${formatShortDate(beforeClip.capturedAt)})`,
          afterLabel: `${afterClip.exerciseName} (${formatShortDate(afterClip.capturedAt)})`,
          beforeFrames,
          afterFrames,
        }),
      });

      const payload = (await res.json()) as { error?: string } & Record<string, unknown>;
      if (!res.ok) {
        setCompareError(payload.error || 'Comparaison IA indisponible pour le moment.');
        return;
      }

      const parsed = AiFormComparisonResultSchema.safeParse(payload);
      if (!parsed.success) {
        setCompareError('Réponse de comparaison inattendue. Réessaie.');
        return;
      }

      setComparisonResult(parsed.data);
    } catch {
      setCompareError('Erreur réseau lors de la comparaison vidéo.');
    } finally {
      setComparingAi(false);
    }
  }

  const canSyncPlay = Boolean(beforeUrl || afterUrl);

  return (
    <div id="form-comparison-lab" className="space-y-4">
      <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar" role="group" aria-label="Filtrer par mouvement">
        {SKILL_FILTERS.map((item) => {
          const active = filter === item.id;
          return (
            <button
              key={item.id}
              id={`form-filter-${item.id}`}
              type="button"
              onClick={() => setFilter(item.id)}
              aria-pressed={active}
              className="min-h-[48px] shrink-0 rounded-2xl border px-3.5 text-xs font-extrabold transition-colors whitespace-nowrap"
              style={{
                backgroundColor: active ? 'var(--accent)' : 'var(--surface)',
                borderColor: active ? 'var(--accent)' : 'var(--border)',
                color: active ? 'var(--accent-ink)' : 'var(--ink-secondary)',
              }}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <Card id="form-score-chart-card">
        <SectionHeader
          title="Évolution technique (0–100)"
          subtitle="Tes clips locaux et verdicts vidéo IA sur la durée."
          action={<TrendingUp size={20} style={{ color: 'var(--skill)' }} />}
        />

        <div className="mb-3 grid grid-cols-3 gap-2">
          <div className="rounded-2xl border px-3 py-2" style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}>
            <p className="text-[10px] font-bold" style={{ color: 'var(--muted)' }}>
              Moyenne
            </p>
            <p className="font-mono-num mt-0.5 text-lg font-extrabold" style={{ color: 'var(--skill)' }}>
              {scorePoints.length > 0 ? avgScore : '—'}
            </p>
          </div>
          <div className="rounded-2xl border px-3 py-2" style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}>
            <p className="text-[10px] font-bold" style={{ color: 'var(--muted)' }}>
              Clips
            </p>
            <p className="font-mono-num mt-0.5 text-lg font-extrabold" style={{ color: 'var(--ink)' }}>
              {scorePoints.length}
            </p>
          </div>
          <div className="rounded-2xl border px-3 py-2" style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}>
            <p className="text-[10px] font-bold" style={{ color: 'var(--muted)' }}>
              Tendance
            </p>
            <p
              className="font-mono-num mt-0.5 text-lg font-extrabold"
              style={{
                color:
                  scoreDelta === null
                    ? 'var(--muted)'
                    : scoreDelta > 0
                      ? 'var(--ok)'
                      : scoreDelta < 0
                        ? 'var(--danger)'
                        : 'var(--warn)',
              }}
            >
              {scoreDelta === null ? '—' : `${scoreDelta > 0 ? '+' : ''}${scoreDelta}`}
            </p>
          </div>
        </div>

        {scorePoints.length === 0 ? (
          <div
            className="flex min-h-[120px] flex-col items-center justify-center rounded-2xl border border-dashed px-4 text-center"
            style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border-strong)' }}
          >
            <Film size={20} style={{ color: 'var(--muted)' }} />
            <p className="mt-2 text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
              Aucun clip pour ce filtre
            </p>
            <p className="mt-0.5 text-[11px]" style={{ color: 'var(--muted)' }}>
              Enregistre un clip rapide ci-dessous pour suivre ta courbe de propreté.
            </p>
          </div>
        ) : (
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={scorePoints} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: 'var(--muted)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fill: 'var(--muted)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface-elevated)',
                    border: '1px solid var(--border)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: 'var(--ink)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="score"
                  name="Score forme"
                  stroke="var(--skill)"
                  strokeWidth={2.5}
                  fill="var(--skill-soft)"
                  dot={{ r: 4, fill: 'var(--skill)' }}
                  activeDot={{ r: 6 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      <Card id="form-quick-capture-card">
        <SectionHeader
          title="Enregistrer un clip rapide"
          subtitle="Stocké sur cet appareil pour comparer tes progrès, même hors-ligne."
          action={<Video size={20} style={{ color: 'var(--accent)' }} />}
        />

        <div className="space-y-3">
          <label
            htmlFor="form-quick-capture-input"
            className="flex min-h-[76px] w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed p-4 text-center"
            style={{
              backgroundColor: 'var(--surface-muted)',
              borderColor: quickPreviews.length > 0 ? 'var(--accent)' : 'var(--border-strong)',
              color: 'var(--ink-secondary)',
            }}
          >
            {extracting ? (
              <span className="text-xs font-bold" style={{ color: 'var(--accent)' }}>
                Extraction des images clés en cours...
              </span>
            ) : (
              <>
                <Upload size={20} style={{ color: 'var(--accent)' }} />
                <span className="text-xs font-extrabold">
                  {quickFile ? `Clip prêt : ${quickFile.name}` : 'Importer ou filmer un clip (.MOV / .MP4)'}
                </span>
                <span className="text-[11px]" style={{ color: 'var(--muted)' }}>
                  Les 15 vidéos les plus récentes restent lisibles au ralenti
                </span>
              </>
            )}
            <input
              id="form-quick-capture-input"
              type="file"
              accept="video/*"
              className="sr-only"
              onChange={(e) => void handleQuickFileChange(e.target.files?.[0] ?? null)}
            />
          </label>

          {quickPreviews.length > 0 ? (
            <div className="space-y-3">
              <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                {quickPreviews.map((src, idx) => (
                  <img
                    key={idx}
                    src={src}
                    alt={`Aperçu clip ${idx + 1}`}
                    className="h-16 w-14 shrink-0 rounded-xl border object-cover"
                    style={{ borderColor: 'var(--border)' }}
                  />
                ))}
              </div>

              <div>
                <label
                  htmlFor="form-quick-exercise-select"
                  className="mb-1 block text-xs font-bold"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Exercice
                </label>
                <select
                  id="form-quick-exercise-select"
                  value={quickExerciseId}
                  onChange={(e) => setQuickExerciseId(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border px-3 text-sm"
                  style={{
                    backgroundColor: 'var(--surface-muted)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                >
                  {trackableExercises.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  id="form-quick-verdict-clean"
                  type="button"
                  onClick={() => setQuickVerdict('self_clean')}
                  aria-pressed={quickVerdict === 'self_clean'}
                  className="min-h-[48px] rounded-xl border text-xs font-extrabold transition-colors"
                  style={{
                    backgroundColor: quickVerdict === 'self_clean' ? 'var(--ok-soft)' : 'var(--surface-muted)',
                    borderColor: quickVerdict === 'self_clean' ? 'var(--ok)' : 'var(--border)',
                    color: quickVerdict === 'self_clean' ? 'var(--ok)' : 'var(--muted)',
                  }}
                >
                  Propre
                </button>
                <button
                  id="form-quick-verdict-review"
                  type="button"
                  onClick={() => setQuickVerdict('self_review')}
                  aria-pressed={quickVerdict === 'self_review'}
                  className="min-h-[48px] rounded-xl border text-xs font-extrabold transition-colors"
                  style={{
                    backgroundColor: quickVerdict === 'self_review' ? 'var(--warn-soft)' : 'var(--surface-muted)',
                    borderColor: quickVerdict === 'self_review' ? 'var(--warn)' : 'var(--border)',
                    color: quickVerdict === 'self_review' ? 'var(--warn)' : 'var(--muted)',
                  }}
                >
                  À corriger
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="form-quick-load-input"
                    className="mb-1 block text-[11px] font-bold"
                    style={{ color: 'var(--muted)' }}
                  >
                    Charge (kg, opt.)
                  </label>
                  <input
                    id="form-quick-load-input"
                    type="number"
                    step="0.5"
                    min="0"
                    placeholder="ex: 30"
                    value={quickLoad}
                    onChange={(e) => setQuickLoad(e.target.value)}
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
                    htmlFor="form-quick-reps-input"
                    className="mb-1 block text-[11px] font-bold"
                    style={{ color: 'var(--muted)' }}
                  >
                    Reps / Durée s (opt.)
                  </label>
                  <input
                    id="form-quick-reps-input"
                    type="number"
                    step="1"
                    min="0"
                    placeholder="ex: 5"
                    value={quickRepsOrSec}
                    onChange={(e) => setQuickRepsOrSec(e.target.value)}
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
                  htmlFor="form-quick-note-input"
                  className="mb-1 block text-[11px] font-bold"
                  style={{ color: 'var(--muted)' }}
                >
                  Note technique (opt.)
                </label>
                <input
                  id="form-quick-note-input"
                  type="text"
                  maxLength={140}
                  placeholder="ex: Protraction mieux tenue en fin de série"
                  value={quickNote}
                  onChange={(e) => setQuickNote(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border px-3 text-sm"
                  style={{
                    backgroundColor: 'var(--surface-muted)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                />
              </div>

              <Button
                id="form-quick-save-btn"
                variant="primary"
                fullWidth
                size="lg"
                disabled={savingClip}
                onClick={() => void handleSaveQuickClip()}
              >
                <CheckCircle2 size={18} />
                {savingClip ? 'Sauvegarde...' : 'Sauvegarder sur cet appareil'}
              </Button>
            </div>
          ) : null}

          {captureMessage ? (
            <div
              className="flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold"
              style={{
                backgroundColor: captureMessage.tone === 'ok' ? 'var(--ok-soft)' : 'var(--danger-soft)',
                borderColor: captureMessage.tone === 'ok' ? 'var(--ok)' : 'var(--danger)',
                color: captureMessage.tone === 'ok' ? 'var(--ok)' : 'var(--danger)',
              }}
            >
              {captureMessage.tone === 'ok' ? (
                <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
              ) : (
                <AlertCircle size={15} className="mt-0.5 shrink-0" />
              )}
              <span>{captureMessage.text}</span>
            </div>
          ) : null}
        </div>
      </Card>

      <Card id="form-comparator-card">
        <SectionHeader
          title="Comparateur Avant / Après"
          subtitle="Lecture synchronisée au ralenti et comparaison par analyse IA."
          action={<Sparkles size={18} style={{ color: 'var(--skill)' }} />}
        />

        {filteredClips.length < 2 ? (
          <div
            className="rounded-2xl border border-dashed p-4 text-center"
            style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border-strong)' }}
          >
            <p className="text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
              Ajoute au moins 2 clips pour activer le duel Avant / Après.
            </p>
            <p className="mt-1 text-[11px]" style={{ color: 'var(--muted)' }}>
              Chaque analyse vidéo IA ou capture rapide est ajoutée automatiquement ici.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="form-compare-before-select"
                  className="mb-1 block text-[11px] font-extrabold uppercase tracking-wider"
                  style={{ color: 'var(--muted)' }}
                >
                  Avant
                </label>
                <select
                  id="form-compare-before-select"
                  value={beforeId}
                  onChange={(e) => setBeforeId(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border px-3 text-xs font-bold"
                  style={{
                    backgroundColor: 'var(--surface-muted)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                >
                  {filteredClips.map((clip) => (
                    <option key={clip.id} value={clip.id}>
                      {clip.exerciseName} · {formatShortDate(clip.capturedAt)} ({clip.formScore})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="form-compare-after-select"
                  className="mb-1 block text-[11px] font-extrabold uppercase tracking-wider"
                  style={{ color: 'var(--accent)' }}
                >
                  Après
                </label>
                <select
                  id="form-compare-after-select"
                  value={afterId}
                  onChange={(e) => setAfterId(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border px-3 text-xs font-bold"
                  style={{
                    backgroundColor: 'var(--surface-muted)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                >
                  {filteredClips.map((clip) => (
                    <option key={clip.id} value={clip.id}>
                      {clip.exerciseName} · {formatShortDate(clip.capturedAt)} ({clip.formScore})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {beforeClip && afterClip ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Badge tone="neutral">AVANT</Badge>
                      <span className="font-mono-num text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
                        {beforeClip.formScore}/100
                      </span>
                    </div>
                    {beforeUrl ? (
                      <video
                        ref={beforeVideoRef}
                        src={beforeUrl}
                        playsInline
                        muted
                        loop
                        className="aspect-[3/4] w-full rounded-2xl border bg-black object-cover"
                        style={{ borderColor: 'var(--border)' }}
                      />
                    ) : beforeClip.previewDataUrls[0] ? (
                      <img
                        src={beforeClip.previewDataUrls[0]}
                        alt="Image clé Avant"
                        className="aspect-[3/4] w-full rounded-2xl border object-cover"
                        style={{ borderColor: 'var(--border)' }}
                      />
                    ) : null}
                  </div>

                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Badge tone="accent">APRÈS</Badge>
                      <span className="font-mono-num text-[11px] font-bold" style={{ color: 'var(--accent)' }}>
                        {afterClip.formScore}/100
                      </span>
                    </div>
                    {afterUrl ? (
                      <video
                        ref={afterVideoRef}
                        src={afterUrl}
                        playsInline
                        muted
                        loop
                        className="aspect-[3/4] w-full rounded-2xl border bg-black object-cover"
                        style={{ borderColor: 'var(--accent)' }}
                      />
                    ) : afterClip.previewDataUrls[0] ? (
                      <img
                        src={afterClip.previewDataUrls[0]}
                        alt="Image clé Après"
                        className="aspect-[3/4] w-full rounded-2xl border object-cover"
                        style={{ borderColor: 'var(--accent)' }}
                      />
                    ) : null}
                  </div>
                </div>

                {canSyncPlay ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        id="form-sync-play-btn"
                        variant="secondary"
                        onClick={handleSyncTogglePlay}
                      >
                        {isSyncPlaying ? <Pause size={16} /> : <Play size={16} />}
                        {isSyncPlaying ? 'Pause sync' : 'Lecture sync'}
                      </Button>
                      <Button
                        id="form-sync-restart-btn"
                        variant="ghost"
                        onClick={handleSyncRestart}
                      >
                        <RotateCcw size={16} />
                        Début
                      </Button>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Vitesse de ralenti">
                      {PLAYBACK_SPEEDS.map((speed) => {
                        const active = playbackRate === speed;
                        return (
                          <button
                            key={speed}
                            id={`form-speed-${String(speed).replace('.', '_')}`}
                            type="button"
                            onClick={() => setPlaybackRate(speed)}
                            aria-pressed={active}
                            className="font-mono-num min-h-[48px] rounded-xl border text-xs font-extrabold transition-colors"
                            style={{
                              backgroundColor: active ? 'var(--skill-soft)' : 'var(--surface-muted)',
                              borderColor: active ? 'var(--skill)' : 'var(--border)',
                              color: active ? 'var(--skill)' : 'var(--muted)',
                            }}
                          >
                            {String(speed).replace('.', ',')}×
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                <div className="space-y-1.5 pt-1">
                  <p className="text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
                    Pellicules clés (toujours disponibles)
                  </p>
                  <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                    {beforeClip.previewDataUrls.slice(0, 6).map((src, idx) => (
                      <img
                        key={`b-${idx}`}
                        src={src}
                        alt={`Avant ${idx + 1}`}
                        className="h-14 w-12 shrink-0 rounded-lg border object-cover"
                        style={{ borderColor: 'var(--border)' }}
                      />
                    ))}
                  </div>
                  <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                    {afterClip.previewDataUrls.slice(0, 6).map((src, idx) => (
                      <img
                        key={`a-${idx}`}
                        src={src}
                        alt={`Après ${idx + 1}`}
                        className="h-14 w-12 shrink-0 rounded-lg border object-cover"
                        style={{ borderColor: 'var(--accent)' }}
                      />
                    ))}
                  </div>
                </div>

                <Button
                  id="form-ai-compare-btn"
                  variant="primary"
                  fullWidth
                  size="lg"
                  disabled={comparingAi}
                  onClick={() => void handleCompareWithAi()}
                >
                  <Sparkles size={18} />
                  {comparingAi ? 'Comparaison IA en cours...' : 'Comparer les 2 vidéos avec le Coach IA'}
                </Button>

                {compareError ? (
                  <div
                    className="flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--danger-soft)',
                      borderColor: 'var(--danger)',
                      color: 'var(--danger)',
                    }}
                  >
                    <AlertCircle size={15} className="mt-0.5 shrink-0" />
                    <span>{compareError}</span>
                  </div>
                ) : null}

                {comparisonResult ? (
                  <div
                    id="form-ai-compare-result"
                    className="space-y-3 rounded-2xl border p-3.5"
                    style={{
                      backgroundColor: 'var(--surface-muted)',
                      borderColor: 'var(--border-strong)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge tone={TREND_META[comparisonResult.overallTrend].tone}>
                        {TREND_META[comparisonResult.overallTrend].label}
                      </Badge>
                      <div className="font-mono-num flex items-center gap-1.5 text-sm font-extrabold">
                        <span style={{ color: 'var(--muted)' }}>{comparisonResult.scoreBefore}</span>
                        <ArrowRight size={14} style={{ color: 'var(--muted)' }} />
                        <span style={{ color: 'var(--accent)' }}>{comparisonResult.scoreAfter}/100</span>
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                      {comparisonResult.summary}
                    </p>

                    {comparisonResult.improvements.length > 0 ? (
                      <div>
                        <p className="mb-1 text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--ok)' }}>
                          Progrès observés
                        </p>
                        <ul className="space-y-1 text-xs" style={{ color: 'var(--ink)' }}>
                          {comparisonResult.improvements.map((pt, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <CheckCircle2 size={14} className="mt-0.5 shrink-0" style={{ color: 'var(--ok)' }} />
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {comparisonResult.remainingFixes.length > 0 ? (
                      <div>
                        <p className="mb-1 text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--warn)' }}>
                          À peaufiner
                        </p>
                        <ul className="space-y-1 text-xs" style={{ color: 'var(--ink-secondary)' }}>
                          {comparisonResult.remainingFixes.map((pt, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <AlertCircle size={14} className="mt-0.5 shrink-0" style={{ color: 'var(--warn)' }} />
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    <div
                      className="rounded-xl border px-3 py-2 text-xs font-bold"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        borderColor: 'var(--accent)',
                        color: 'var(--ink)',
                      }}
                    >
                      Prochaine consigne : {comparisonResult.nextCue}
                    </div>
                  </div>
                ) : null}
              </>
            ) : null}
          </div>
        )}
      </Card>

      <Card id="form-clips-list-card">
        <SectionHeader
          title="Clips sur cet appareil"
          subtitle={
            loadingClips
              ? 'Chargement...'
              : `${filteredClips.length} clip${filteredClips.length > 1 ? 's' : ''} affiché${filteredClips.length > 1 ? 's' : ''}`
          }
        />

        {filteredClips.length === 0 ? (
          <p className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
            Aucun clip enregistré pour le moment.
          </p>
        ) : (
          <div className="space-y-2">
            {filteredClips.map((clip) => {
              const meta = VERDICT_META[clip.verdict];
              return (
                <div
                  key={clip.id}
                  id={`form-clip-row-${clip.id}`}
                  className="flex items-center gap-3 rounded-2xl border p-2.5"
                  style={{
                    backgroundColor: 'var(--surface-muted)',
                    borderColor: 'var(--border)',
                  }}
                >
                  {clip.previewDataUrls[0] ? (
                    <img
                      src={clip.previewDataUrls[0]}
                      alt={clip.exerciseName}
                      className="h-14 w-12 shrink-0 rounded-xl border object-cover"
                      style={{ borderColor: 'var(--border)' }}
                    />
                  ) : (
                    <div
                      className="flex h-14 w-12 shrink-0 items-center justify-center rounded-xl border"
                      style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border)' }}
                    >
                      <Film size={18} style={{ color: 'var(--muted)' }} />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-xs font-extrabold" style={{ color: 'var(--ink)' }}>
                        {clip.exerciseName}
                      </span>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </div>
                    <p className="font-mono-num mt-0.5 text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
                      {formatShortDate(clip.capturedAt)} · Score {clip.formScore}/100
                      {clip.loadKg ? ` · +${clip.loadKg} kg` : ''}
                      {clip.repsOrSec ? ` · ${clip.repsOrSec}` : ''}
                    </p>
                    {clip.notes ? (
                      <p className="mt-0.5 truncate text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                        {clip.notes}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {onJumpToAiAnalyzer ? (
                      <button
                        id={`form-clip-analyze-${clip.id}`}
                        type="button"
                        onClick={() => onJumpToAiAnalyzer(clip.exerciseId)}
                        aria-label={`Analyser ${clip.exerciseName} avec le Coach IA`}
                        className="flex h-12 w-12 items-center justify-center rounded-xl border"
                        style={{
                          backgroundColor: 'var(--skill-soft)',
                          borderColor: 'var(--skill)',
                          color: 'var(--skill)',
                        }}
                      >
                        <Sparkles size={16} />
                      </button>
                    ) : null}
                    <button
                      id={`form-clip-delete-${clip.id}`}
                      type="button"
                      onClick={() => void handleDeleteClip(clip.id)}
                      aria-label={`Supprimer le clip ${clip.exerciseName}`}
                      className="flex h-12 w-12 items-center justify-center rounded-xl border"
                      style={{
                        backgroundColor: 'var(--surface-elevated)',
                        borderColor: 'var(--border)',
                        color: 'var(--danger)',
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
