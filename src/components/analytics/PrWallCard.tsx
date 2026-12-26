import { useState } from 'react';
import { ArrowRight, Award, BadgeCheck, Plus, ShieldCheck } from 'lucide-react';
import { calculateRelativeStrengthPercent, getBestPersonalRecords } from '../../domain/index.js';
import type { Exercise, PersonalRecord } from '../../domain/schemas.js';
import { Badge, Button, Card, SectionHeader } from '../ui/Primitives.tsx';
import { formatShortDate, formatWeightKg } from '../ui/domain-labels.ts';

interface PrWallCardProps {
  records: PersonalRecord[];
  catalog: Exercise[];
  currentWeightKg: number;
  onAddPr: (entry: {
    exerciseId: string;
    exerciseName: string;
    metricType: PersonalRecord['metricType'];
    value: number;
    unit: PersonalRecord['unit'];
    bodyweightAtPr: number;
    isStrict: boolean;
    aiVideoVerified: boolean;
    notes?: string;
  }) => Promise<void> | void;
  onOpenHistory?: () => void;
}

export function PrWallCard({
  records,
  catalog,
  currentWeightKg,
  onAddPr,
  onOpenHistory,
}: PrWallCardProps) {
  const [showForm, setShowForm] = useState(false);
  const [exerciseId, setExerciseId] = useState('weighted-pullup');
  const [metricType, setMetricType] = useState<PersonalRecord['metricType']>('1rm_kg');
  const [value, setValue] = useState('40');
  const [isStrict, setIsStrict] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const bestRecords = getBestPersonalRecords(records);

  async function handleSubmit() {
    const parsed = Number(value.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 0) return;
    const exercise = catalog.find((e) => e.id === exerciseId);
    const unit: PersonalRecord['unit'] =
      metricType === '1rm_kg' ? 'kg' : metricType === 'hold_sec' ? 'sec' : 'reps';
    setSaving(true);
    try {
      await onAddPr({
        exerciseId,
        exerciseName: exercise?.name ?? exerciseId,
        metricType,
        value: parsed,
        unit,
        bodyweightAtPr: currentWeightKg,
        isStrict,
        aiVideoVerified: false,
        notes: notes.trim() || undefined,
      });
      setNotes('');
      setShowForm(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card id="pr-wall-card">
      <SectionHeader
        title="Mur des records (PR)"
        subtitle="Distinction stricte entre PR validés et kippés."
        action={
          <Button
            id="pr-add-toggle-btn"
            variant="secondary"
            onClick={() => setShowForm((prev) => !prev)}
          >
            <Plus size={16} />
            Ajouter
          </Button>
        }
      />

      {showForm ? (
        <div
          id="pr-add-form"
          className="mb-4 space-y-3 rounded-2xl border p-3.5"
          style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border)' }}
        >
          <select
            id="pr-exercise-select"
            value={exerciseId}
            onChange={(e) => {
              const id = e.target.value;
              setExerciseId(id);
              const ex = catalog.find((c) => c.id === id);
              if (ex?.metricType === 'isometric_sec') setMetricType('hold_sec');
              else if (ex?.metricType === 'weighted_reps') setMetricType('1rm_kg');
              else setMetricType('reps');
            }}
            className="min-h-[48px] w-full rounded-xl border px-3 text-sm"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--ink)',
            }}
          >
            {catalog
              .filter((e) => e.category !== 'warmup_mobility' && e.category !== 'prehab')
              .map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name}
                </option>
              ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <select
              id="pr-metric-select"
              value={metricType}
              onChange={(e) => setMetricType(e.target.value as PersonalRecord['metricType'])}
              className="min-h-[48px] rounded-xl border px-3 text-xs font-bold"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            >
              <option value="1rm_kg">1RM lest (kg)</option>
              <option value="hold_sec">Tenue (sec)</option>
              <option value="reps">Répétitions</option>
            </select>

            <input
              id="pr-value-input"
              type="number"
              step="0.5"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Valeur"
              className="font-mono-num min-h-[48px] rounded-xl border px-3 text-sm font-bold"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            />
          </div>

          <button
            id="pr-strict-toggle"
            type="button"
            aria-pressed={isStrict}
            onClick={() => setIsStrict((prev) => !prev)}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border text-xs font-bold"
            style={{
              backgroundColor: isStrict ? 'var(--ok-soft)' : 'var(--warn-soft)',
              borderColor: isStrict ? 'var(--ok)' : 'var(--warn)',
              color: isStrict ? 'var(--ok)' : 'var(--warn)',
            }}
          >
            <ShieldCheck size={16} />
            {isStrict ? 'Exécution stricte (Rep Clean)' : 'Non strict / avec kipping'}
          </button>

          <input
            id="pr-notes-input"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Note (amplitude, pause, contexte)..."
            className="min-h-[48px] w-full rounded-xl border px-3 text-sm"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--ink)',
            }}
          />

          <Button
            id="pr-submit-btn"
            variant="primary"
            fullWidth
            disabled={saving}
            onClick={() => void handleSubmit()}
          >
            {saving ? 'Enregistrement...' : 'Valider ce record'}
          </Button>
        </div>
      ) : null}

      <div className="space-y-2.5">
        {bestRecords.map((pr) => {
          const pctBw =
            pr.metricType === '1rm_kg'
              ? calculateRelativeStrengthPercent(pr.bodyweightAtPr, pr.value)
              : null;
          return (
            <div
              key={pr.id}
              id={`pr-item-${pr.id}`}
              className="rounded-2xl border p-3"
              style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)' }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-extrabold" style={{ color: 'var(--ink)' }}>
                    {pr.exerciseName}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <Badge tone={pr.isStrict ? 'ok' : 'warn'}>
                      <Award size={11} />
                      {pr.isStrict ? 'Strict' : 'Non strict'}
                    </Badge>
                    {pr.aiVideoVerified ? (
                      <Badge tone="skill">
                        <BadgeCheck size={11} />
                        Vidéo vérifiée IA
                      </Badge>
                    ) : null}
                    {pctBw !== null ? (
                      <Badge tone="neutral">{pctBw.toFixed(0)} % PDC</Badge>
                    ) : null}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-mono-num text-lg font-extrabold" style={{ color: 'var(--accent)' }}>
                    {pr.unit === 'kg'
                      ? `+${formatWeightKg(pr.value)}`
                      : pr.unit === 'sec'
                        ? `${pr.value.toString().replace('.', ',')} s`
                        : `${pr.value} reps`}
                  </p>
                  <p className="font-mono-num text-[10px]" style={{ color: 'var(--muted)' }}>
                    {formatShortDate(pr.achievedAt)} • {formatWeightKg(pr.bodyweightAtPr)}
                  </p>
                </div>
              </div>
              {pr.notes ? (
                <p className="mt-2 text-[11px] leading-snug" style={{ color: 'var(--muted)' }}>
                  {pr.notes}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      {onOpenHistory ? (
        <Button
          id="pr-wall-open-history-btn"
          variant="ghost"
          fullWidth
          className="mt-3"
          onClick={onOpenHistory}
        >
          <span>Voir l’historique des anciens records dans Progrès</span>
          <ArrowRight size={15} />
        </Button>
      ) : null}
    </Card>
  );
}
