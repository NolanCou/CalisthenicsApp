import { useState } from 'react';
import type { GoalMode } from '../domain/schemas.js';
import { useTraining } from '../lib/training-store.tsx';
import { GoalProgressBars } from '../components/analytics/GoalProgressBars.tsx';
import { StrengthCharts } from '../components/analytics/StrengthCharts.tsx';
import { TendonTrafficLightGrid } from '../components/analytics/TendonTrafficLightGrid.tsx';
import { PrWallCard } from '../components/analytics/PrWallCard.tsx';
import { BeltPlateCalculator } from '../components/analytics/BeltPlateCalculator.tsx';
import { BodyweightAndBackupCard } from '../components/analytics/BodyweightAndBackupCard.tsx';

export function ProgressPage() {
  const {
    isAuthenticated,
    profile,
    goals,
    bodyweightLogs,
    workoutSessions,
    personalRecords,
    tendonCheckins,
    tendonSummary,
    catalog,
    updateProfile,
    addPersonalRecord,
    logBodyweight,
    exportBackupJson,
    importBackupJson,
  } = useTraining();
  const [previewGoalMode, setPreviewGoalMode] = useState<GoalMode>(profile.goalMode);
  const displayedGoalMode = isAuthenticated ? profile.goalMode : previewGoalMode;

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

      <TendonTrafficLightGrid checkins={tendonCheckins} tendonSummary={tendonSummary} />

      <PrWallCard
        records={personalRecords}
        catalog={catalog}
        currentWeightKg={profile.currentWeightKg}
        onAddPr={async (entry) => {
          await addPersonalRecord(entry);
        }}
      />

      <BeltPlateCalculator bodyweightKg={profile.currentWeightKg} />

      <BodyweightAndBackupCard
        currentWeightKg={profile.currentWeightKg}
        bodyweightLogs={bodyweightLogs}
        onLogBodyweight={logBodyweight}
        onExportJson={exportBackupJson}
        onImportJson={importBackupJson}
      />
    </div>
  );
}
