import { useEffect, useState } from 'react';
import { AlertCircle, KeyRound, MessageSquare, Send } from 'lucide-react';
import {
  AiCoachResponseSchema,
  type AiCoachResponse,
  type AiHistoryEntry,
  type AiProposedAction,
  type AthleteProfile,
  type ClimbingLog,
  type EquipmentProfile,
  type ExercisePreference,
  type Goal,
  type PersonalRecord,
  type TendonCheckin,
  type TrainingCycle,
  type WeeklySchedule,
  type WorkoutTemplate,
} from '../../domain/schemas.js';
import { Badge, Button, Card, SectionHeader } from '../ui/Primitives.tsx';
import { ActionProposalDiffCard } from './ActionProposalDiffCard.tsx';

interface CoachChatPanelProps {
  profile: AthleteProfile;
  goals: Goal[];
  equipmentProfiles: EquipmentProfile[];
  weeklySchedule: WeeklySchedule;
  trainingCycle: TrainingCycle;
  workoutTemplates: WorkoutTemplate[];
  activeExerciseIds: string[];
  climbingLogs: ClimbingLog[];
  tendonCheckins: TendonCheckin[];
  personalRecords: PersonalRecord[];
  preferences: ExercisePreference[];
  aiHistory: AiHistoryEntry[];
  aiKeyConfigured: boolean;
  isAuthenticated: boolean;
  prefilledPrompt?: string | null;
  onConsumePrefilledPrompt?: () => void;
  getIdToken: () => Promise<string | null>;
  onRecordEntry: (entry: {
    kind: 'coach_diff';
    title: string;
    promptOrMeta: string;
    structuredResultJson: string;
    proposedActions: AiProposedAction[];
  }) => Promise<AiHistoryEntry | null>;
  onApplyActions: (historyId: string, actions: AiProposedAction[]) => Promise<void>;
  onUndoActions: (historyId: string) => Promise<void>;
  onOpenVault: () => void;
}

const QUICK_CHIPS = [
  'Adapter mon cycle & mes séances',
  'Gêne coude après bloc',
  '10 jours vacances barre seule',
  "Trop facile aujourd'hui",
];

export function CoachChatPanel({
  profile,
  goals,
  equipmentProfiles,
  weeklySchedule,
  trainingCycle,
  workoutTemplates,
  activeExerciseIds,
  climbingLogs,
  tendonCheckins,
  personalRecords,
  preferences,
  aiHistory,
  aiKeyConfigured,
  isAuthenticated,
  prefilledPrompt,
  onConsumePrefilledPrompt,
  getIdToken,
  onRecordEntry,
  onApplyActions,
  onUndoActions,
  onOpenVault,
}: CoachChatPanelProps) {
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!prefilledPrompt) return;
    setMessage(prefilledPrompt);
    onConsumePrefilledPrompt?.();
  }, [prefilledPrompt, onConsumePrefilledPrompt]);

  const chatEntries = aiHistory
    .filter((h) => h.kind === 'coach_diff')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 6);

  async function sendPrompt(rawText: string) {
    const prompt = rawText.trim();
    if (!prompt) return;
    setError(null);

    if (!isAuthenticated) {
      setError('Connecte-toi avec Google pour discuter avec ton Coach IA.');
      return;
    }

    setLoading(true);
    try {
      const token = await getIdToken();
      if (!token) {
        setError('Session expirée. Reconnecte-toi pour continuer.');
        return;
      }

      const context = {
        profile,
        goals: goals.slice(0, 10),
        equipmentProfiles: equipmentProfiles.slice(0, 15),
        weeklySchedule,
        trainingCycle,
        workoutTemplates: workoutTemplates.slice(0, 30).map((tpl) => ({
          id: tpl.id,
          name: tpl.name,
          category: tpl.category,
          durationMin: tpl.durationMin,
          blocksSummary: tpl.blocks
            .map((b) => `${b.exerciseId} ${b.sets}x${b.repsOrSec}`)
            .join(', ')
            .slice(0, 500),
        })),
        activeExerciseIds: activeExerciseIds.slice(0, 120),
        recentClimbingLogs: climbingLogs.slice(-10),
        recentCheckins: tendonCheckins.slice(-10),
        personalRecords: personalRecords.slice(0, 20),
        pinnedExerciseIds: preferences
          .filter((p) => p.status === 'pinned')
          .map((p) => p.exerciseId)
          .slice(0, 30),
        excludedExerciseIds: preferences
          .filter((p) => p.status === 'excluded')
          .map((p) => p.exerciseId)
          .slice(0, 30),
      };

      const res = await fetch('/api/ai/coach-chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ message: prompt, context }),
      });

      const payload = (await res.json()) as { error?: string } & Record<string, unknown>;
      if (!res.ok) {
        setError(payload.error || 'Le Coach IA n’a pas pu répondre pour le moment.');
        return;
      }

      const parsed = AiCoachResponseSchema.safeParse(payload);
      if (!parsed.success) {
        setError('Réponse reçue invalide. Réessaie dans un instant.');
        return;
      }

      await onRecordEntry({
        kind: 'coach_diff',
        title: prompt.slice(0, 72),
        promptOrMeta: prompt,
        structuredResultJson: JSON.stringify(parsed.data),
        proposedActions: parsed.data.proposedActions,
      });
      setMessage('');
    } catch {
      setError('Connexion au Coach IA impossible. Vérifie ton réseau.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      {!aiKeyConfigured ? (
        <div
          className="flex flex-col gap-2.5 rounded-2xl border p-3.5"
          style={{
            backgroundColor: 'var(--warn-soft)',
            borderColor: 'var(--warn)',
            color: 'var(--warn)',
          }}
        >
          <div className="flex items-start gap-2 text-xs font-semibold">
            <KeyRound size={16} className="mt-0.5 shrink-0" />
            <span>
              Configure ta clé d’accès Coach IA dans ton coffre privé (onglet Bilan &amp; Réglages) pour activer l’analyse personnalisée.
            </span>
          </div>
          <Button id="coach-open-vault-btn" variant="secondary" onClick={onOpenVault}>
            Configurer ma clé privée
          </Button>
        </div>
      ) : null}

      <Card id="coach-chat-card">
        <SectionHeader
          title="Coach intelligent"
          subtitle="Demande un ajustement de planning, matériel ou récupération."
          action={<MessageSquare size={19} style={{ color: 'var(--accent)' }} />}
        />

        <div className="mb-3 flex flex-wrap gap-2">
          {QUICK_CHIPS.map((chip, idx) => (
            <button
              key={chip}
              id={`coach-quick-chip-${idx}`}
              type="button"
              disabled={loading}
              onClick={() => {
                setMessage(chip);
                void sendPrompt(chip);
              }}
              className="min-h-[48px] rounded-full border px-3.5 text-xs font-bold transition-colors"
              style={{
                backgroundColor: 'var(--surface-elevated)',
                borderColor: 'var(--border)',
                color: 'var(--ink-secondary)',
              }}
            >
              {chip}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendPrompt(message);
          }}
          className="space-y-2.5"
        >
          <textarea
            id="coach-chat-input"
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Décris ta situation (douleur tendineuse, voyage, plateau, fatigue post-bloc)..."
            className="w-full rounded-2xl border p-3.5 text-sm leading-relaxed"
            style={{
              backgroundColor: 'var(--surface-muted)',
              borderColor: 'var(--border)',
              color: 'var(--ink)',
            }}
          />
          <Button
            id="coach-chat-send-btn"
            type="submit"
            variant="primary"
            fullWidth
            size="lg"
            disabled={loading || !message.trim()}
          >
            <Send size={17} />
            {loading ? 'Analyse en cours...' : 'Envoyer au Coach'}
          </Button>
        </form>

        {error ? (
          <div
            className="mt-3 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold"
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
      </Card>

      {chatEntries.length > 0 ? (
        <div className="space-y-3">
          {chatEntries.map((entry) => {
            let parsed: AiCoachResponse | null = null;
            try {
              parsed = JSON.parse(entry.structuredResultJson) as AiCoachResponse;
            } catch {
              parsed = null;
            }
            return (
              <Card key={entry.id} id={`coach-entry-${entry.id}`}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-bold" style={{ color: 'var(--muted)' }}>
                    Toi : « {entry.promptOrMeta} »
                  </p>
                  {parsed?.reasoningTag ? <Badge tone="skill">{parsed.reasoningTag}</Badge> : null}
                </div>
                <p
                  className="text-sm leading-relaxed whitespace-pre-wrap"
                  style={{ color: 'var(--ink)' }}
                >
                  {parsed?.reply ?? 'Réponse enregistrée.'}
                </p>

                <ActionProposalDiffCard
                  idPrefix={`coach-action-${entry.id}`}
                  actions={entry.proposedActions}
                  applied={Boolean(entry.appliedAt)}
                  undone={Boolean(entry.undoneAt)}
                  busy={busyId === entry.id}
                  onApply={async () => {
                    setBusyId(entry.id);
                    try {
                      await onApplyActions(entry.id, entry.proposedActions);
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  onUndo={async () => {
                    setBusyId(entry.id);
                    try {
                      await onUndoActions(entry.id);
                    } finally {
                      setBusyId(null);
                    }
                  }}
                />
              </Card>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
