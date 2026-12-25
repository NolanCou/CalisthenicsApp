import { useState } from 'react';
import { Download, Scale, Upload } from 'lucide-react';
import type { BodyweightLog } from '../../domain/schemas.js';
import { Button, Card, SectionHeader } from '../ui/Primitives.tsx';
import { formatShortDate, formatWeightKg } from '../ui/domain-labels.ts';

interface BodyweightAndBackupCardProps {
  currentWeightKg: number;
  bodyweightLogs: BodyweightLog[];
  onLogBodyweight: (weightKg: number, notes?: string) => Promise<boolean> | Promise<void> | void;
  onExportJson: () => string;
  onImportJson: (raw: string) => Promise<boolean>;
}

export function BodyweightAndBackupCard({
  currentWeightKg,
  bodyweightLogs,
  onLogBodyweight,
  onExportJson,
  onImportJson,
}: BodyweightAndBackupCardProps) {
  const [weightInput, setWeightInput] = useState(currentWeightKg.toString());
  const [notes, setNotes] = useState('');
  const [importText, setImportText] = useState('');
  const [importStatus, setImportStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [showImport, setShowImport] = useState(false);

  const recentLogs = bodyweightLogs
    .slice()
    .sort((a, b) => b.loggedAt.localeCompare(a.loggedAt))
    .slice(0, 4);

  async function handleWeightSubmit() {
    const val = Number(weightInput.replace(',', '.'));
    if (!Number.isFinite(val) || val < 35 || val > 180) return;
    await onLogBodyweight(val, notes.trim() || undefined);
    setNotes('');
  }

  function handleExportDownload() {
    const raw = onExportJson();
    const blob = new Blob([raw], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `apex-calisthenics-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function handleImportRaw(raw: string) {
    const ok = await onImportJson(raw);
    if (ok) {
      setImportStatus({ ok: true, message: 'Sauvegarde restaurée avec succès.' });
      setImportText('');
    } else {
      setImportStatus({
        ok: false,
        message: 'Format JSON invalide — aucune donnée écrasée.',
      });
    }
  }

  async function handleFileSelect(file: File | null) {
    if (!file) return;
    const text = await file.text();
    await handleImportRaw(text);
  }

  return (
    <div className="space-y-4">
      <Card id="bodyweight-log-card">
        <SectionHeader
          title="Suivi du poids de corps"
          subtitle="Sert à recalculer tes ratios % PDC."
          action={<Scale size={19} style={{ color: 'var(--skill)' }} />}
        />

        <div className="flex gap-2">
          <input
            id="bw-weight-input"
            type="number"
            step="0.1"
            value={weightInput}
            onChange={(e) => setWeightInput(e.target.value)}
            aria-label="Poids en kg"
            className="font-mono-num min-h-[48px] w-28 shrink-0 rounded-xl border px-3 text-sm font-bold"
            style={{
              backgroundColor: 'var(--surface-muted)',
              borderColor: 'var(--border)',
              color: 'var(--ink)',
            }}
          />
          <input
            id="bw-notes-input"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Note (ex : à jeun)"
            className="min-h-[48px] min-w-0 flex-1 rounded-xl border px-3 text-sm"
            style={{
              backgroundColor: 'var(--surface-muted)',
              borderColor: 'var(--border)',
              color: 'var(--ink)',
            }}
          />
        </div>

        <Button
          id="bw-submit-btn"
          variant="primary"
          fullWidth
          className="mt-2.5"
          onClick={() => void handleWeightSubmit()}
        >
          Enregistrer {formatWeightKg(Number(weightInput.replace(',', '.')) || currentWeightKg)}
        </Button>

        {recentLogs.length > 0 ? (
          <div className="mt-3 space-y-1.5 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
            {recentLogs.map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between text-xs"
                style={{ color: 'var(--ink-secondary)' }}
              >
                <span>
                  {formatShortDate(log.loggedAt)}
                  {log.notes ? ` • ${log.notes}` : ''}
                </span>
                <span className="font-mono-num font-bold" style={{ color: 'var(--ink)' }}>
                  {formatWeightKg(log.weightKg)}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </Card>

      <Card id="backup-card">
        <SectionHeader
          title="Export & Import de sauvegarde"
          subtitle="Copie complète de ton carnet au format JSON vérifié."
        />

        <div className="grid grid-cols-2 gap-2">
          <Button id="backup-export-btn" variant="secondary" onClick={handleExportDownload}>
            <Download size={16} />
            Exporter
          </Button>
          <Button
            id="backup-import-toggle-btn"
            variant="secondary"
            onClick={() => setShowImport((prev) => !prev)}
          >
            <Upload size={16} />
            Importer
          </Button>
        </div>

        {showImport ? (
          <div className="mt-3 space-y-2.5 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
            <label
              htmlFor="backup-file-input"
              className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-3 text-xs font-bold"
              style={{
                backgroundColor: 'var(--surface-muted)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-secondary)',
              }}
            >
              <Upload size={15} />
              Choisir un fichier .json
              <input
                id="backup-file-input"
                type="file"
                accept="application/json,.json"
                className="sr-only"
                onChange={(e) => void handleFileSelect(e.target.files?.[0] ?? null)}
              />
            </label>

            <textarea
              id="backup-json-textarea"
              rows={3}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="Ou colle ici le contenu JSON de ta sauvegarde..."
              className="font-mono-num w-full rounded-xl border p-3 text-xs"
              style={{
                backgroundColor: 'var(--surface-muted)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            />

            <Button
              id="backup-import-submit-btn"
              variant="primary"
              fullWidth
              disabled={!importText.trim()}
              onClick={() => void handleImportRaw(importText)}
            >
              Vérifier et importer
            </Button>

            {importStatus ? (
              <p
                className="text-xs font-bold"
                style={{ color: importStatus.ok ? 'var(--ok)' : 'var(--danger)' }}
              >
                {importStatus.message}
              </p>
            ) : null}
          </div>
        ) : null}
      </Card>
    </div>
  );
}
