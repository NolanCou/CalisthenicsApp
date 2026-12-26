import { useEffect, useState } from 'react';
import { useTraining } from '../lib/training-store.tsx';
import { SegmentedTabs } from '../components/ui/Primitives.tsx';
import { CoachChatPanel } from '../components/coach/CoachChatPanel.tsx';
import { VideoAnalyzerPanel } from '../components/coach/VideoAnalyzerPanel.tsx';
import { CycleReviewPanel } from '../components/coach/CycleReviewPanel.tsx';
import { SettingsAndVaultPanel } from '../components/coach/SettingsAndVaultPanel.tsx';

export type CoachSubTab = 'chat' | 'video' | 'settings';

interface CoachPageProps {
  initialSubTab?: CoachSubTab;
  preselectedVideoExerciseId?: string | null;
  prefilledChatPrompt?: string | null;
  onConsumePrefilledChatPrompt?: () => void;
  onSubTabChange?: (tab: CoachSubTab) => void;
}

export function CoachPage({
  initialSubTab = 'chat',
  preselectedVideoExerciseId = null,
  prefilledChatPrompt = null,
  onConsumePrefilledChatPrompt,
  onSubTabChange,
}: CoachPageProps) {
  const {
    user,
    isAuthenticated,
    theme,
    toggleTheme,
    signInWithGoogle,
    signOutUser,
    profile,
    goals,
    equipmentProfiles,
    catalog,
    activeExerciseIds,
    workoutTemplates,
    trainingCycle,
    preferences,
    weeklySchedule,
    climbingLogs,
    tendonCheckins,
    workoutSessions,
    personalRecords,
    aiHistory,
    aiKeyStatus,
    saveAiApiKey,
    updateProfile,
    resetTrainingHistory,
    getIdToken,
    recordAiEntry,
    applyAiActions,
    undoAiActions,
  } = useTraining();

  const [subTab, setSubTab] = useState<CoachSubTab>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  function handleTabChange(next: CoachSubTab) {
    setSubTab(next);
    onSubTabChange?.(next);
  }

  return (
    <div id="coach-page" className="space-y-4">
      <header>
        <p className="text-[11px] font-bold uppercase tracking-widest" style={{ color: 'var(--accent)' }}>
          Accompagnement
        </p>
        <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight" style={{ color: 'var(--ink)' }}>
          Coach IA &amp; Réglages
        </h1>
      </header>

      <SegmentedTabs
        idPrefix="coach-subtab"
        value={subTab}
        onChange={handleTabChange}
        options={[
          { value: 'chat', label: 'Coach Chat' },
          { value: 'video', label: 'Analyse Vidéo' },
          { value: 'settings', label: 'Bilan & Réglages' },
        ]}
      />

      {subTab === 'chat' ? (
        <CoachChatPanel
          profile={profile}
          goals={goals}
          equipmentProfiles={equipmentProfiles}
          weeklySchedule={weeklySchedule}
          trainingCycle={trainingCycle}
          workoutTemplates={workoutTemplates}
          activeExerciseIds={activeExerciseIds}
          climbingLogs={climbingLogs}
          tendonCheckins={tendonCheckins}
          personalRecords={personalRecords}
          preferences={preferences}
          aiHistory={aiHistory}
          aiKeyConfigured={aiKeyStatus.configured}
          isAuthenticated={isAuthenticated}
          prefilledPrompt={prefilledChatPrompt}
          onConsumePrefilledPrompt={onConsumePrefilledChatPrompt}
          getIdToken={getIdToken}
          onRecordEntry={recordAiEntry}
          onApplyActions={async (historyId, actions) => {
            await applyAiActions(historyId, actions);
          }}
          onUndoActions={async (historyId) => {
            await undoAiActions(historyId);
          }}
          onOpenVault={() => handleTabChange('settings')}
        />
      ) : null}

      {subTab === 'video' ? (
        <VideoAnalyzerPanel
          catalog={catalog}
          activeExerciseIds={activeExerciseIds}
          preselectedExerciseId={preselectedVideoExerciseId}
          isAuthenticated={isAuthenticated}
          getIdToken={getIdToken}
          onRecordEntry={recordAiEntry}
          onApplyActions={async (historyId, actions) => {
            await applyAiActions(historyId, actions);
          }}
          onUndoActions={async (historyId) => {
            await undoAiActions(historyId);
          }}
        />
      ) : null}

      {subTab === 'settings' ? (
        <div className="space-y-4">
          <CycleReviewPanel
            profile={profile}
            goals={goals}
            sessions={workoutSessions}
            climbingLogs={climbingLogs}
            tendonCheckins={tendonCheckins}
            personalRecords={personalRecords}
            aiHistory={aiHistory}
            isAuthenticated={isAuthenticated}
            getIdToken={getIdToken}
            onRecordEntry={recordAiEntry}
            onApplyActions={async (historyId, actions) => {
              await applyAiActions(historyId, actions);
            }}
            onUndoActions={async (historyId) => {
              await undoAiActions(historyId);
            }}
          />

          <SettingsAndVaultPanel
            profile={profile}
            aiKeyStatus={aiKeyStatus}
            theme={theme}
            isAuthenticated={isAuthenticated}
            userEmail={user?.email}
            onSaveAiKey={saveAiApiKey}
            onUpdateProfile={async (patch) => {
              await updateProfile(patch);
            }}
            onResetTrainingHistory={resetTrainingHistory}
            onToggleTheme={toggleTheme}
            onSignIn={async () => {
              await signInWithGoogle();
            }}
            onSignOut={signOutUser}
          />
        </div>
      ) : null}
    </div>
  );
}
