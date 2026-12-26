import { useState } from 'react';
import {
  KeyRound,
  LogIn,
  LogOut,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import type { AthleteProfile } from '../../domain/schemas.js';
import { Badge, Button, Card, SectionHeader } from '../ui/Primitives.tsx';

interface AiKeyStatusInfo {
  configured: boolean;
  keyMode?: 'ai_studio' | 'vertex_express' | null;
}

interface SettingsAndVaultPanelProps {
  profile: AthleteProfile;
  aiKeyStatus: AiKeyStatusInfo;
  theme: 'dark' | 'light';
  isAuthenticated: boolean;
  userEmail?: string | null;
  onSaveAiKey: (apiKey: string) => Promise<{ ok: boolean; error?: string }>;
  onUpdateProfile: (patch: Partial<AthleteProfile>) => Promise<void> | void;
  onResetTrainingHistory?: () => Promise<boolean> | Promise<void> | void;
  onToggleTheme: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function SettingsAndVaultPanel({
  profile,
  aiKeyStatus,
  theme,
  isAuthenticated,
  userEmail,
  onSaveAiKey,
  onUpdateProfile,
  onResetTrainingHistory,
  onToggleTheme,
  onSignIn,
  onSignOut,
}: SettingsAndVaultPanelProps) {
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [keyBusy, setKeyBusy] = useState(false);
  const [keyFeedback, setKeyFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [age, setAge] = useState(String(profile.age));
  const [heightCm, setHeightCm] = useState(String(profile.heightCm));
  const [weightKg, setWeightKg] = useState(String(profile.currentWeightKg));
  const [climbingNote, setClimbingNote] = useState(profile.climbingFingerSensitivityNote);
  const [profileSaving, setProfileSaving] = useState(false);

  const [confirmReset, setConfirmReset] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);

  async function handleSaveKey() {
    if (!apiKeyInput.trim()) return;
    setKeyBusy(true);
    setKeyFeedback(null);
    try {
      const res = await onSaveAiKey(apiKeyInput.trim());
      if (res.ok) {
        setApiKeyInput('');
        setKeyFeedback({ ok: true, text: 'Clé enregistrée dans le coffre privé de ton compte.' });
      } else {
        setKeyFeedback({ ok: false, text: res.error || 'Enregistrement impossible.' });
      }
    } finally {
      setKeyBusy(false);
    }
  }

  async function handleSaveProfile() {
    const nextAge = Math.min(99, Math.max(14, Math.round(Number(age) || profile.age)));
    const nextHeight = Math.min(230, Math.max(120, Number(heightCm) || profile.heightCm));
    const nextWeight = Math.min(180, Math.max(35, Number(weightKg.replace(',', '.')) || profile.currentWeightKg));
    setProfileSaving(true);
    try {
      await onUpdateProfile({
        age: nextAge,
        heightCm: nextHeight,
        currentWeightKg: nextWeight,
        climbingFingerSensitivityNote: climbingNote.trim(),
      });
    } finally {
      setProfileSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card id="ai-vault-card">
        <SectionHeader
          title="Clé d’accès Coach IA"
          subtitle="Stockée dans le coffre privé de ton compte, jamais réaffichée."
          action={
            aiKeyStatus.configured ? (
              <Badge tone="ok">
                <ShieldCheck size={12} />
                Configurée — {aiKeyStatus.keyMode === 'vertex_express' ? 'mode express' : 'mode standard'}
              </Badge>
            ) : (
              <Badge tone="warn">Non configurée</Badge>
            )
          }
        />

        <div className="space-y-2.5">
          <input
            id="ai-vault-key-input"
            type="password"
            autoComplete="off"
            value={apiKeyInput}
            onChange={(e) => setApiKeyInput(e.target.value)}
            placeholder="Colle ta clé d’accès privée..."
            className="min-h-[48px] w-full rounded-xl border px-3.5 text-sm"
            style={{
              backgroundColor: 'var(--surface-muted)',
              borderColor: 'var(--border)',
              color: 'var(--ink)',
            }}
          />
          <Button
            id="ai-vault-save-btn"
            variant="primary"
            fullWidth
            disabled={keyBusy || apiKeyInput.trim().length < 10}
            onClick={() => void handleSaveKey()}
          >
            <KeyRound size={16} />
            {keyBusy ? 'Sécurisation...' : 'Enregistrer dans mon coffre privé'}
          </Button>
          {keyFeedback ? (
            <p
              className="text-xs font-bold"
              style={{ color: keyFeedback.ok ? 'var(--ok)' : 'var(--danger)' }}
            >
              {keyFeedback.text}
            </p>
          ) : null}
        </div>
      </Card>

      <Card id="athlete-profile-card">
        <SectionHeader
          title="Profil athlète & compte"
          subtitle="Base de calcul des ratios % PDC et de la vigilance escalade."
          action={<User size={19} style={{ color: 'var(--accent)' }} />}
        />

        <div className="mb-3 grid grid-cols-3 gap-2">
          <div>
            <label htmlFor="profile-age-input" className="mb-1 block text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
              Âge
            </label>
            <input
              id="profile-age-input"
              type="number"
              value={age}
              onChange={(e) => setAge(e.target.value)}
              className="font-mono-num min-h-[48px] w-full rounded-xl border px-3 text-sm font-bold"
              style={{
                backgroundColor: 'var(--surface-muted)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            />
          </div>
          <div>
            <label htmlFor="profile-height-input" className="mb-1 block text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
              Taille (cm)
            </label>
            <input
              id="profile-height-input"
              type="number"
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
              className="font-mono-num min-h-[48px] w-full rounded-xl border px-3 text-sm font-bold"
              style={{
                backgroundColor: 'var(--surface-muted)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            />
          </div>
          <div>
            <label htmlFor="profile-weight-input" className="mb-1 block text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
              Poids (kg)
            </label>
            <input
              id="profile-weight-input"
              type="number"
              step="0.1"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              className="font-mono-num min-h-[48px] w-full rounded-xl border px-3 text-sm font-bold"
              style={{
                backgroundColor: 'var(--surface-muted)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            />
          </div>
        </div>

        <label
          htmlFor="profile-finger-note"
          className="mb-1 block text-[11px] font-bold"
          style={{ color: 'var(--muted)' }}
        >
          Note sensibilité doigts / escalade
        </label>
        <textarea
          id="profile-finger-note"
          rows={3}
          value={climbingNote}
          onChange={(e) => setClimbingNote(e.target.value)}
          className="mb-3 w-full rounded-xl border p-3 text-xs leading-relaxed"
          style={{
            backgroundColor: 'var(--surface-muted)',
            borderColor: 'var(--border)',
            color: 'var(--ink)',
          }}
        />

        <Button
          id="profile-save-btn"
          variant="primary"
          fullWidth
          disabled={profileSaving}
          onClick={() => void handleSaveProfile()}
        >
          {profileSaving ? 'Sauvegarde...' : 'Enregistrer le profil'}
        </Button>

        <div className="mt-4 grid grid-cols-2 gap-2 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
          <Button id="settings-theme-toggle-btn" variant="secondary" onClick={onToggleTheme}>
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            {theme === 'dark' ? 'Mode Soleil' : 'Mode Sombre'}
          </Button>
          {isAuthenticated ? (
            <Button id="settings-signout-btn" variant="danger" onClick={() => void onSignOut()}>
              <LogOut size={16} />
              Déconnexion
            </Button>
          ) : (
            <Button id="settings-signin-btn" variant="skill" onClick={() => void onSignIn()}>
              <LogIn size={16} />
              Connexion
            </Button>
          )}
        </div>
        {isAuthenticated && userEmail ? (
          <p className="mt-2 text-center text-[11px]" style={{ color: 'var(--muted)' }}>
            Sauvegardé dans ton compte ({userEmail})
          </p>
        ) : null}
      </Card>

      {onResetTrainingHistory ? (
        <Card id="reset-training-history-card">
          <SectionHeader
            title="Remettre à zéro l’historique des séances"
            subtitle="Supprime uniquement les séances, logs d’escalade et check-ins. Tes vidéos, ton mur des records, tes objectifs et ta clé privée sont conservés."
            action={<RotateCcw size={18} style={{ color: 'var(--warn)' }} />}
          />

          {!confirmReset ? (
            <Button
              id="reset-history-start-btn"
              variant="secondary"
              fullWidth
              onClick={() => setConfirmReset(true)}
            >
              <RotateCcw size={16} />
              Repartir de zéro sur les séances
            </Button>
          ) : (
            <div className="space-y-2">
              <p className="text-xs font-semibold" style={{ color: 'var(--danger)' }}>
                Confirmer la suppression des séances, logs bloc et check-ins ? (Records &amp; vidéos intacts)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  id="reset-history-cancel-btn"
                  variant="secondary"
                  disabled={resetBusy}
                  onClick={() => setConfirmReset(false)}
                >
                  Annuler
                </Button>
                <Button
                  id="reset-history-confirm-btn"
                  variant="danger"
                  disabled={resetBusy}
                  onClick={async () => {
                    setResetBusy(true);
                    try {
                      await onResetTrainingHistory();
                      setConfirmReset(false);
                    } finally {
                      setResetBusy(false);
                    }
                  }}
                >
                  {resetBusy ? 'Suppression...' : 'Confirmer'}
                </Button>
              </div>
            </div>
          )}
        </Card>
      ) : null}
    </div>
  );
}
