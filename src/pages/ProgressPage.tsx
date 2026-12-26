import { useEffect, useState } from 'react';
import type { GoalMode } from '../domain/schemas.js';
import { useTraining } from '../lib/training-store.tsx';
import { SegmentedTabs } from '../components/ui/Primitives.tsx';
import { LifetimeStatsCard } from '../components/analytics/LifetimeStatsCard.tsx';
import { GoalProgressBars } from '../components/analytics/GoalProgressBars.tsx';
import { StrengthCharts } from '../components/analytics/StrengthCharts.tsx';
import { TendonTrafficLightGrid } from '../components/analytics/TendonTrafficLightGrid.tsx';
import { PrWallCard } from '../components/analytics/PrWallCard.tsx';
import { PrHistoryCard } from '../components/analytics/PrHistoryCard.tsx';
import { FormComparisonLab } from '../components/analytics/FormComparisonLab.tsx';
import { BeltPlateCalculator } from '../components/analytics/BeltPlateCalculator.tsx';
import { BodyweightAndBackupCard } from '../components/analytics/BodyweightAndBackupCard.tsx';

export type ProgressSubTab = 'stats' | 'records' | 'perfs' | 'form' | 'tools';

interface ProgressPageProps {
  initialSubTab?: ProgressSubTab;
  onSubTabChange?: (tab: ProgressSubTab) => void;
  onNavigateVideoAnalysis?: (exerciseId: string) => void;
}

export function ProgressPage({
  initialSubTab = 'stats',
  onSubTabChange,
  onNavigateVideoAnalysis,
}: ProgressPageProps) {
  const {
    isAuthenticated,
    profile,
    goals,
    bodyweightLogs,
    workoutSessions,
    personalRecords,
    tendonCheckins,
    tendonSummary,
    lifetimeStats,
    aiHistory,
    catalog,
    activeExerciseIds,
    getIdToken,
    updateProfile,
    addPersonalRecord,
    logBodyweight,
    exportBackupJson,
    importBackupJson,
  } = useTraining();

  const [subTab, setSubTab] = useState<ProgressSubTab>(initialSubTab);
  const [previewGoalMode, setPreviewGoalMode] = useState<GoalMode>(profile.goalMode);
  const displayedGoalMode = isAuthenticated ? profile.goalMode : previewGoalMode;

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  function handleTabChange(next: ProgressSubTab) {
    setSubTab(next);
    onSubTabChange?.(next);
  }

  return (
    <div id="progress-page" className="space-y-4">
      <header>
        <p className="text-[11px] font-bold uppercase tracking-widest" style={{ color: 'var(--accent)' }}>
          Performances
        </p>
        <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight" style={{ color: 'var(--ink)' }}>
          Progression &amp; Outils
        </h1>
      </header>

      <SegmentedTabs
        idPrefix="progress-subtab"
        value={subTab}
        onChange={handleTabChange}
        options={[
          { value: 'stats', label: 'Stats' },
          { value: 'records', label: 'Records' },
          { value: 'perfs', label: 'Progrès' },
          { value: 'form', label: 'Forme' },
          { value: 'tools', label: 'Outils' },
        ]}
      />

      {subTab === 'stats' ? <LifetimeStatsCard lifetimeStats={lifetimeStats} /> : null}

      {subTab === 'records' ? (
        <PrWallCard
          records={personalRecords}
          catalog={catalog}
          activeExerciseIds={activeExerciseIds}
          currentWeightKg={profile.currentWeightKg}
          onAddPr={async (entry) => {
            await addPersonalRecord(entry);
          }}
          onOpenHistory={() => handleTabChange('perfs')}
        />
      ) : null}

      {subTab === 'perfs' ? (
        <div className="space-y-4">
          <GoalProgressBars
            goals={goals}
            goalMode={displayedGoalMode}
            onChangeMode={async (goalMode) => {
              setPreviewGoalMode(goalMode);
              if (isAuthenticated) {
                await updateProfile({ goalMode });
              }
            }}
          />

          <StrengthCharts
            sessions={workoutSessions}
            personalRecords={personalRecords}
            bodyweightKg={profile.currentWeightKg}
          />

          <PrHistoryCard records={personalRecords} />

          <TendonTrafficLightGrid checkins={tendonCheckins} tendonSummary={tendonSummary} />
        </div>
      ) : null}

      {subTab === 'form' ? (
        <FormComparisonLab
          catalog={catalog}
          activeExerciseIds={activeExerciseIds}
          aiHistory={aiHistory}
          isAuthenticated={isAuthenticated}
          getIdToken={getIdToken}
          onJumpToAiAnalyzer={onNavigateVideoAnalysis}
        />
      ) : null}

      {subTab === 'tools' ? (
        <div className="space-y-4">
          <BeltPlateCalculator bodyweightKg={profile.currentWeightKg} />

          <BodyweightAndBackupCard
            currentWeightKg={profile.currentWeightKg}
            bodyweightLogs={bodyweightLogs}
            onLogBodyweight={logBodyweight}
            onExportJson={exportBackupJson}
            onImportJson={importBackupJson}
          />
        </div>
      ) : null}
    </div>
  );
}
