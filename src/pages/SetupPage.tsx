import { useEffect, useMemo, useState } from 'react';
import { Moon, Play, Sun } from 'lucide-react';
import { useTraining } from '../lib/training-store.tsx';
import { Badge, Button, Card, SegmentedTabs } from '../components/ui/Primitives.tsx';
import { BLOCK_LABELS } from '../components/ui/domain-labels.ts';
import { CyclePlanner } from '../components/planning/CyclePlanner.tsx';
import { WorkoutManagerPanel } from '../components/planning/WorkoutManagerPanel.tsx';
import { CheckInCard } from '../components/workout/CheckInCard.tsx';
import { ClimbingQuickLog } from '../components/planning/ClimbingQuickLog.tsx';
import { DeloadControlCard } from '../components/planning/DeloadControlCard.tsx';
import { BlockAndEquipmentPanel } from '../components/planning/BlockAndEquipmentPanel.tsx';

export type SetupSubTab = 'planning' | 'templates' | 'readiness' | 'gear';

interface SetupPageProps {
  initialSubTab?: SetupSubTab;
  onSubTabChange?: (next: SetupSubTab) => void;
  onLaunchWorkout: () => void;
  onLaunchTemplate?: (templateId: string) => void;
  onAskAiCoach?: (prompt: string) => void;
}

export function SetupPage({
  initialSubTab = 'planning',
  onSubTabChange,
  onLaunchWorkout,
  onLaunchTemplate,
  onAskAiCoach,
}: SetupPageProps) {
  const {
    theme,
    toggleTheme,
    profile,
    catalog,
    activeExerciseIds,
    workoutTemplates,
    equipmentProfiles,
    activeEquipmentProfile,
    trainingCycle,
    todayCycleInfo,
    todayPlannedType,
    activeCheckin,
    climbingLogs,
    deloadStatus,
    tendonSummary,
    activeCycleBaseline,
    hasPreviousCycleBaseline,
    previousCycleBaselineLabel,
    previewCycleRefresh,
    applyCycleRefresh,
    revertCycleToPreviousBaseline,
    switchBlock,
    switchEquipmentProfile,
    saveCustomEquipmentProfile,
    moveCycleDay,
    assignTemplateToCycleDay,
    appendTemplateToCycle,
    resizeCycle,
    removeCycleDay,
    setCycleTodayIndex,
    optimizeCycle,
    submitCheckin,
    triggerDeload,
    snoozeDeload,
    skipDeloadReset,
    logClimbing,
    toggleActiveExercise,
    saveWorkoutTemplate,
    deleteWorkoutTemplate,
    resetTrainingManagerDefaults,
  } = useTraining();

  const [subTab, setSubTab] = useState<SetupSubTab>(initialSubTab);
  const [templateToEditId, setTemplateToEditId] = useState<string | null>(null);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  function handleTabChange(next: SetupSubTab) {
    setSubTab(next);
    onSubTabChange?.(next);
  }

  function handleAskAiCycle() {
    const prompt =
      `Adapte mon cycle actuel (${trainingCycle.lengthDays} jours, base ${activeCycleBaseline.label}) et mes séances types en tenant compte de ma récupération, de mes séances d'escalade et de mes objectifs. Propose des modifications précises que je pourrai appliquer en 1 clic.`;
    if (onAskAiCoach) {
      onAskAiCoach(prompt);
    } else {
      window.dispatchEvent(new CustomEvent('apex:ask-ai-coach', { detail: { prompt } }));
    }
  }

  const latestClimbingLog = useMemo(() => {
    if (climbingLogs.length === 0) return null;
    return climbingLogs.slice().sort((a, b) => b.loggedAt.localeCompare(a.loggedAt))[0];
  }, [climbingLogs]);

  return (
    <div id="setup-page" className="space-y-4">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-widest" style={{ color: 'var(--accent)' }}>
            Organisation
          </p>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight" style={{ color: 'var(--ink)' }}>
            Setup &amp; Cycle
          </h1>
          <p className="mt-0.5 text-xs font-medium" style={{ color: 'var(--muted)' }}>
            Cycle modulable, séances types, exercices actifs, forme &amp; matériel.
          </p>
        </div>
        <button
          id="setup-theme-toggle-btn"
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Passer en mode clair plein soleil' : 'Passer en mode sombre'}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--ink)',
          }}
        >
          {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
        </button>
      </header>

      {/* Today quick bridge strip */}
      <Card id="setup-today-banner" className="surface-card flex items-center justify-between gap-3 py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="accent">
              Jour {todayCycleInfo.dayIndex + 1}/{trainingCycle.slots.length}
            </Badge>
            <Badge tone={activeCycleBaseline.isDeload ? 'warn' : 'ok'}>
              {activeCycleBaseline.isDeload ? 'Deload' : 'Base stable'}
            </Badge>
            <Badge tone="neutral">{BLOCK_LABELS[profile.activeBlock].shortLabel}</Badge>
          </div>
          <p className="mt-1 truncate text-sm font-extrabold" style={{ color: 'var(--ink)' }}>
            {todayCycleInfo.label}
          </p>
        </div>
        <Button id="setup-launch-today-btn" variant="primary" onClick={onLaunchWorkout}>
          <Play size={15} fill="currentColor" />
          Lancer
        </Button>
      </Card>

      <SegmentedTabs
        idPrefix="setup-subtab"
        value={subTab}
        onChange={handleTabChange}
        options={[
          { value: 'planning', label: 'Cycle' },
          { value: 'templates', label: 'Séances' },
          { value: 'readiness', label: 'Forme' },
          { value: 'gear', label: 'Matos' },
        ]}
      />

      {subTab === 'planning' ? (
        <CyclePlanner
          cycle={trainingCycle}
          todayCycleInfo={todayCycleInfo}
          templates={workoutTemplates}
          climbingLogs={climbingLogs}
          activeBaseline={activeCycleBaseline}
          hasPreviousBaseline={hasPreviousCycleBaseline}
          previousBaselineLabel={previousCycleBaselineLabel}
          deloadStatus={deloadStatus}
          tendonAlertsCount={tendonSummary.activeAlerts.length}
          onMoveDay={moveCycleDay}
          onAssignSlot={assignTemplateToCycleDay}
          onResizeCycle={resizeCycle}
          onRemoveDay={removeCycleDay}
          onSetTodayIndex={setCycleTodayIndex}
          onOptimize={optimizeCycle}
          onPreviewRefresh={previewCycleRefresh}
          onApplyRefresh={applyCycleRefresh}
          onRevertPreviousBaseline={revertCycleToPreviousBaseline}
          onEditTemplate={(templateId) => {
            setTemplateToEditId(templateId);
            handleTabChange('templates');
          }}
          onOpenTemplatesTab={() => handleTabChange('templates')}
          onAskAiToAdaptCycle={handleAskAiCycle}
        />
      ) : null}

      {subTab === 'templates' ? (
        <WorkoutManagerPanel
          catalog={catalog}
          templates={workoutTemplates}
          activeExerciseIds={activeExerciseIds}
          cycle={trainingCycle}
          activeBaseline={activeCycleBaseline}
          initialEditTemplateId={templateToEditId}
          onConsumeInitialEditTemplateId={() => setTemplateToEditId(null)}
          onLaunchTemplate={(templateId) => {
            if (onLaunchTemplate) {
              onLaunchTemplate(templateId);
            } else {
              window.dispatchEvent(
                new CustomEvent('apex:launch-template', { detail: { templateId } }),
              );
            }
          }}
          onToggleActiveExercise={toggleActiveExercise}
          onSaveTemplate={saveWorkoutTemplate}
          onDeleteTemplate={deleteWorkoutTemplate}
          onResetDefaults={resetTrainingManagerDefaults}
          onAssignToCycleDay={assignTemplateToCycleDay}
          onAppendToCycle={appendTemplateToCycle}
          onAskAiCoach={handleAskAiCycle}
        />
      ) : null}

      {subTab === 'readiness' ? (
        <div className="space-y-4">
          <CheckInCard
            activeCheckin={activeCheckin ?? null}
            latestClimbingLog={latestClimbingLog}
            isPullSession={todayPlannedType === 'pull_force_mu'}
            onSubmit={async (payload) => {
              await submitCheckin(payload);
            }}
          />

          <ClimbingQuickLog
            logs={climbingLogs}
            onLogClimbing={async (entry) => {
              await logClimbing(entry);
            }}
          />

          <DeloadControlCard
            weeksSinceDeload={profile.weeksSinceDeload}
            deloadIntervalWeeks={profile.deloadIntervalWeeks}
            deloadActive={profile.deloadActive}
            shouldRecommend={deloadStatus.shouldRecommendDeload}
            reason={deloadStatus.message}
            onTrigger={async () => {
              await triggerDeload();
            }}
            onSnooze={async () => {
              await snoozeDeload();
            }}
            onSkipReset={async () => {
              await skipDeloadReset();
            }}
          />
        </div>
      ) : null}

      {subTab === 'gear' ? (
        <BlockAndEquipmentPanel
          activeBlock={profile.activeBlock}
          equipmentProfiles={equipmentProfiles}
          activeEquipmentProfile={activeEquipmentProfile}
          onSwitchBlock={async (block) => {
            await switchBlock(block);
          }}
          onSwitchEquipment={async (id) => {
            await switchEquipmentProfile(id);
          }}
          onSaveCustomEquipment={async (name, availableEquipment) => {
            await saveCustomEquipmentProfile({ name, availableEquipment });
          }}
        />
      ) : null}
    </div>
  );
}
