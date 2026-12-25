import { useState } from 'react';
import { Check, Layers, Luggage, SlidersHorizontal } from 'lucide-react';
import { ALL_EQUIPMENT_ITEMS, EQUIPMENT_LABELS } from '../../data/equipment-profiles.ts';
import type { EquipmentItem, EquipmentProfile, TrainingBlock } from '../../domain/schemas.js';
import { Badge, Button, Card, SectionHeader } from '../ui/Primitives.tsx';
import { BLOCK_LABELS } from '../ui/domain-labels.ts';

interface BlockAndEquipmentPanelProps {
  activeBlock: TrainingBlock;
  equipmentProfiles: EquipmentProfile[];
  activeEquipmentProfile: EquipmentProfile;
  onSwitchBlock: (block: TrainingBlock) => Promise<void> | void;
  onSwitchEquipment: (profileId: string) => Promise<void> | void;
  onSaveCustomEquipment: (name: string, items: EquipmentItem[]) => Promise<void> | void;
}

const BLOCK_ORDER: TrainingBlock[] = [
  'planche_hspu',
  'streetlifting',
  'balanced',
  'peak_test',
];

export function BlockAndEquipmentPanel({
  activeBlock,
  equipmentProfiles,
  activeEquipmentProfile,
  onSwitchBlock,
  onSwitchEquipment,
  onSaveCustomEquipment,
}: BlockAndEquipmentPanelProps) {
  const [showCustomEditor, setShowCustomEditor] = useState(false);
  const [customName, setCustomName] = useState('Mon lieu perso');
  const [customItems, setCustomItems] = useState<EquipmentItem[]>(
    activeEquipmentProfile.availableEquipment,
  );
  const [saving, setSaving] = useState(false);

  function toggleItem(item: EquipmentItem) {
    setCustomItems((prev) =>
      prev.includes(item)
        ? prev.length > 1
          ? prev.filter((x) => x !== item)
          : prev
        : [...prev, item],
    );
  }

  async function handleSaveCustom() {
    if (!customName.trim() || customItems.length === 0) return;
    setSaving(true);
    try {
      await onSaveCustomEquipment(customName.trim(), customItems);
      setShowCustomEditor(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card id="block-selector-card">
        <SectionHeader
          title="Bloc d’entraînement actif"
          subtitle="Ajuste instantanément la priorité des séances."
          action={<Layers size={19} style={{ color: 'var(--accent)' }} />}
        />
        <div className="space-y-2">
          {BLOCK_ORDER.map((block) => {
            const meta = BLOCK_LABELS[block];
            const active = activeBlock === block;
            return (
              <button
                key={block}
                id={`block-btn-${block}`}
                type="button"
                aria-pressed={active}
                onClick={() => void onSwitchBlock(block)}
                className="flex min-h-[56px] w-full items-start justify-between gap-3 rounded-2xl border p-3 text-left transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--surface-muted)',
                  borderColor: active ? 'var(--accent)' : 'var(--border)',
                }}
              >
                <div className="min-w-0">
                  <p className="text-sm font-extrabold" style={{ color: 'var(--ink)' }}>
                    {meta.label}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--muted)' }}>
                    {meta.focus}
                  </p>
                </div>
                {active ? (
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                  >
                    <Check size={15} strokeWidth={3} />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </Card>

      <Card id="equipment-selector-card">
        <SectionHeader
          title="Matériel & Mode Vacances"
          subtitle="Substitution automatique des exercices incompatibles."
          action={
            <Button
              id="equipment-custom-toggle-btn"
              variant="secondary"
              onClick={() => {
                setCustomItems(activeEquipmentProfile.availableEquipment);
                setShowCustomEditor((prev) => !prev);
              }}
            >
              <SlidersHorizontal size={15} />
              Perso
            </Button>
          }
        />

        <div className="space-y-2">
          {equipmentProfiles.map((prof) => {
            const active = prof.id === activeEquipmentProfile.id;
            const isVacation =
              prof.presetType === 'vacation_bar_only' || prof.presetType === 'vacation_none';
            return (
              <button
                key={prof.id}
                id={`equipment-profile-btn-${prof.id}`}
                type="button"
                aria-pressed={active}
                onClick={() => void onSwitchEquipment(prof.id)}
                className="flex min-h-[54px] w-full items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left"
                style={{
                  backgroundColor: active
                    ? isVacation
                      ? 'var(--warn-soft)'
                      : 'var(--accent-soft)'
                    : 'var(--surface-muted)',
                  borderColor: active
                    ? isVacation
                      ? 'var(--warn)'
                      : 'var(--accent)'
                    : 'var(--border)',
                }}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isVacation ? (
                      <Luggage size={14} style={{ color: 'var(--warn)' }} />
                    ) : null}
                    <span className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
                      {prof.name}
                    </span>
                    {isVacation ? <Badge tone="warn">Vacances</Badge> : null}
                  </div>
                  <p className="mt-0.5 text-[11px]" style={{ color: 'var(--muted)' }}>
                    {prof.availableEquipment.length} équipements disponibles
                  </p>
                </div>
                {active ? <Badge tone={isVacation ? 'warn' : 'accent'}>Actif</Badge> : null}
              </button>
            );
          })}
        </div>

        {showCustomEditor ? (
          <div
            id="custom-equipment-editor"
            className="mt-4 space-y-3 border-t pt-4"
            style={{ borderColor: 'var(--border)' }}
          >
            <div>
              <label
                htmlFor="custom-equipment-name"
                className="mb-1.5 block text-xs font-bold"
                style={{ color: 'var(--ink-secondary)' }}
              >
                Nom du profil personnalisé
              </label>
              <input
                id="custom-equipment-name"
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border px-3.5 text-sm"
                style={{
                  backgroundColor: 'var(--surface-muted)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              />
            </div>

            <div className="grid grid-cols-1 gap-2">
              {ALL_EQUIPMENT_ITEMS.map((item) => {
                const checked = customItems.includes(item);
                return (
                  <button
                    key={item}
                    id={`custom-equip-item-${item}`}
                    type="button"
                    aria-pressed={checked}
                    onClick={() => toggleItem(item)}
                    className="flex min-h-[48px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left"
                    style={{
                      backgroundColor: checked ? 'var(--accent-soft)' : 'var(--surface-muted)',
                      borderColor: checked ? 'var(--accent)' : 'var(--border)',
                    }}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold" style={{ color: 'var(--ink)' }}>
                        {EQUIPMENT_LABELS[item].label}
                      </p>
                      <p className="text-[10px]" style={{ color: 'var(--muted)' }}>
                        {EQUIPMENT_LABELS[item].description}
                      </p>
                    </div>
                    <span
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border"
                      style={{
                        backgroundColor: checked ? 'var(--accent)' : 'transparent',
                        borderColor: checked ? 'var(--accent)' : 'var(--border-strong)',
                        color: 'var(--accent-ink)',
                      }}
                    >
                      {checked ? <Check size={14} strokeWidth={3} /> : null}
                    </span>
                  </button>
                );
              })}
            </div>

            <Button
              id="custom-equip-save-btn"
              variant="primary"
              fullWidth
              disabled={saving || customItems.length === 0}
              onClick={() => void handleSaveCustom()}
            >
              {saving ? 'Sauvegarde...' : 'Enregistrer et activer ce profil'}
            </Button>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
