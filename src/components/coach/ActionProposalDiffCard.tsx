import { Check, CheckCircle2, RotateCcw, Sparkles } from 'lucide-react';
import type { AiProposedAction } from '../../domain/schemas.js';
import { Badge, Button } from '../ui/Primitives.tsx';

interface ActionProposalDiffCardProps {
  idPrefix: string;
  actions: AiProposedAction[];
  applied?: boolean;
  undone?: boolean;
  busy?: boolean;
  onApply: () => Promise<void> | void;
  onUndo?: () => Promise<void> | void;
}

export function ActionProposalDiffCard({
  idPrefix,
  actions,
  applied = false,
  undone = false,
  busy = false,
  onApply,
  onUndo,
}: ActionProposalDiffCardProps) {
  if (actions.length === 0) return null;

  return (
    <div
      id={`${idPrefix}-diff-card`}
      className="mt-3 space-y-2.5 rounded-2xl border p-3.5"
      style={{
        backgroundColor: 'var(--surface-elevated)',
        borderColor: applied && !undone ? 'var(--ok)' : 'var(--accent)',
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles size={15} style={{ color: 'var(--accent)' }} />
          <span className="text-xs font-extrabold" style={{ color: 'var(--ink)' }}>
            Ajustements proposés ({actions.length})
          </span>
        </div>
        {applied && !undone ? (
          <Badge tone="ok">Appliqué</Badge>
        ) : undone ? (
          <Badge tone="neutral">Annulé</Badge>
        ) : (
          <Badge tone="accent">En attente</Badge>
        )}
      </div>

      <div className="space-y-2">
        {actions.map((action) => (
          <div
            key={action.id}
            className="rounded-xl border px-3 py-2"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <p className="text-xs font-extrabold" style={{ color: 'var(--ink)' }}>
              {action.label}
            </p>
            <p className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--muted)' }}>
              {action.diffSummary}
            </p>
          </div>
        ))}
      </div>

      {!applied || undone ? (
        <Button
          id={`${idPrefix}-apply-btn`}
          variant="primary"
          fullWidth
          disabled={busy}
          onClick={() => void onApply()}
        >
          <Check size={16} strokeWidth={3} />
          {busy ? 'Application...' : 'Appliquer'}
        </Button>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div
            className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border text-xs font-bold"
            style={{
              backgroundColor: 'var(--ok-soft)',
              borderColor: 'transparent',
              color: 'var(--ok)',
            }}
          >
            <CheckCircle2 size={16} />
            Changements actifs
          </div>
          {onUndo ? (
            <Button
              id={`${idPrefix}-undo-btn`}
              variant="secondary"
              disabled={busy}
              onClick={() => void onUndo()}
            >
              <RotateCcw size={15} />
              Annuler (Undo)
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );
}
