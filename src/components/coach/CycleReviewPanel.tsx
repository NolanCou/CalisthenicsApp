import { useState } from 'react';
import { AlertCircle, ClipboardList, Sparkles } from 'lucide-react';
import {
  AiCycleReviewSchema,
  type AiCycleReview,
  type AiHistoryEntry,
  type AiProposedAction,
  type AthleteProfile,
  type ClimbingLog,
  type Goal,
  type PersonalRecord,
  type TendonCheckin,
  type WorkoutSession,
} from '../../domain/schemas.js';
import { Badge, Button, Card, SectionHeader } from '../ui/Primitives.tsx';
import { ActionProposalDiffCard } from './ActionProposalDiffCard.tsx';
import { BLOCK_LABELS } from '../ui/domain-labels.ts';

interface CycleReviewPanelProps {
  profile: AthleteProfile;
  goals: Goal[];
  sessions: WorkoutSession[];
  climbingLogs: ClimbingLog[];
  tendonCheckins: TendonCheckin[];
  personalRecords: PersonalRecord[];
  aiHistory: AiHistoryEntry[];
  isAuthenticated: boolean;
  getIdToken: () => Promise<string | null>;
  onRecordEntry: (entry: {
    kind: 'cycle_review';
    title: string;
    promptOrMeta: string;
    structuredResultJson: string;
    proposedActions: AiProposedAction[];
  }) => Promise<AiHistoryEntry | null>;
  onApplyActions: (historyId: string, actions: AiProposedAction[]) => Promise<void>;
  onUndoActions: (historyId: string) => Promise<void>;
}

export function CycleReviewPanel({
  profile,
  goals,
  sessions,
  climbingLogs,
  tendonCheckins,
  personalRecords,
  aiHistory,
  isAuthenticated,
  getIdToken,
  onRecordEntry,
  onApplyActions,
  onUndoActions,
}: CycleReviewPanelProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const reviews = aiHistory
    .filter((h) => h.kind === 'cycle_review')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 3);

  async function handleGenerateReview() {
    setError(null);
    if (!isAuthenticated) {
      setError('Connecte-toi avec Google pour générer ton bilan de cycle.');
      return;
    }

    setLoading(true);
    try {
      const token = await getIdToken();
      if (!token) {
        setError('Session expirée. Reconnecte-toi.');
        return;
      }

      const res = await fetch('/api/ai/cycle-review', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          cycleLabel: `Cycle ${profile.weeksSinceDeload + 1} sem. — ${BLOCK_LABELS[profile.activeBlock].shortLabel}`,
          profile,
          goals: goals.slice(0, 10),
          personalRecords: personalRecords.slice(0, 30),
          climbingLogs: climbingLogs.slice(-30),
          tendonCheckins: tendonCheckins.slice(-30),
          workoutSessions: sessions.slice(-30),
        }),
      });

      const payload = (await res.json()) as { error?: string } & Record<string, unknown>;
      if (!res.ok) {
        setError(payload.error || 'Impossible de générer le bilan pour le moment.');
        return;
      }

      const parsed = AiCycleReviewSchema.safeParse(payload);
      if (!parsed.success) {
        setError('Format du bilan inattendu.');
        return;
      }

      await onRecordEntry({
        kind: 'cycle_review',
        title: parsed.data.cycleLabel || 'Bilan de cycle',
        promptOrMeta: `${sessions.filter((s) => Boolean(s.completedAt)).length} séances analysées`,
        structuredResultJson: JSON.stringify(parsed.data),
        proposedActions: parsed.data.proposedActions,
      });
    } catch {
      setError('Erreur réseau lors de la génération du bilan.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card id="cycle-review-card">
        <SectionHeader
          title="Bilan de cycle (4–5 semaines)"
          subtitle="Analyse points forts, plateaux, équilibre Push/Pull et fatigue tendineuse."
          action={<ClipboardList size={19} style={{ color: 'var(--accent)' }} />}
        />

        <Button
          id="cycle-review-generate-btn"
          variant="primary"
          fullWidth
          size="lg"
          disabled={loading}
          onClick={() => void handleGenerateReview()}
        >
          <Sparkles size={17} />
          {loading ? 'Rédaction du bilan...' : 'Générer le bilan du cycle'}
        </Button>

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

      {reviews.map((entry) => {
        let parsed: AiCycleReview | null = null;
        try {
          parsed = JSON.parse(entry.structuredResultJson) as AiCycleReview;
        } catch {
          parsed = null;
        }
        if (!parsed) return null;

        return (
          <Card key={entry.id} id={`cycle-review-entry-${entry.id}`}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-extrabold" style={{ color: 'var(--ink)' }}>
                {parsed.cycleLabel}
              </h3>
              <Badge tone="accent">
                Recommandé : {BLOCK_LABELS[parsed.recommendedBlock].shortLabel}
              </Badge>
            </div>

            <p className="mb-3 text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
              {parsed.summary}
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <p className="mb-1 font-extrabold" style={{ color: 'var(--ok)' }}>
                  Points forts
                </p>
                <ul className="space-y-1" style={{ color: 'var(--ink-secondary)' }}>
                  {parsed.highlights.map((h, i) => (
                    <li key={i}>• {h}</li>
                  ))}
                </ul>
              </div>

              {parsed.plateausOrRisks.length > 0 ? (
                <div>
                  <p className="mb-1 font-extrabold" style={{ color: 'var(--warn)' }}>
                    Plateaux &amp; risques à surveiller
                  </p>
                  <ul className="space-y-1" style={{ color: 'var(--ink-secondary)' }}>
                    {parsed.plateausOrRisks.map((r, i) => (
                      <li key={i}>• {r}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div
                className="rounded-xl border p-3"
                style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}
              >
                <p className="font-extrabold" style={{ color: 'var(--ink)' }}>
                  Équilibre Push / Pull
                </p>
                <p className="mt-0.5 leading-snug" style={{ color: 'var(--muted)' }}>
                  {parsed.pushPullBalance}
                </p>
              </div>

              <div
                className="rounded-xl border p-3"
                style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}
              >
                <p className="font-extrabold" style={{ color: 'var(--ink)' }}>
                  Bilan tendineux
                </p>
                <p className="mt-0.5 leading-snug" style={{ color: 'var(--muted)' }}>
                  {parsed.tendonSummary}
                </p>
              </div>
            </div>

            <ActionProposalDiffCard
              idPrefix={`cycle-action-${entry.id}`}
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
  );
}
