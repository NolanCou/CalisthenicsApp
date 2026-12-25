import { useTraining } from '../lib/training-store.tsx';
import { WeekPlanner } from '../components/planning/WeekPlanner.tsx';
import { ClimbingQuickLog } from '../components/planning/ClimbingQuickLog.tsx';
import { BonusModuleCard } from '../components/planning/BonusModuleCard.tsx';
import { BlockAndEquipmentPanel } from '../components/planning/BlockAndEquipmentPanel.tsx';
import { DeloadControlCard } from '../components/planning/DeloadControlCard.tsx';

export function PlanningPage() {
  const {
    profile,
    equipmentProfiles,
    activeEquipmentProfile,
    weeklySchedule,
    climbingLogs,
    deloadStatus,
    switchBlock,
    switchEquipmentProfile,
    saveCustomEquipmentProfile,
    toggleBonusSession,
    regenerateSchedule,
    swapDays,
    overrideDayAndReplan,
    triggerDeload,
    snoozeDeload,
    skipDeloadReset,
    logClimbing,
  } = useTraining();

  return (
    <div id="planning-page" className="space-y-4">
      <header>
        <p className="text-[11px] font-bold uppercase tracking-widest" style={{ color: 'var(--accent)' }}>
          Organisation
        </p>
        <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight" style={{ color: 'var(--ink)' }}>
          Planning &amp; Modularité
        </h1>
      </header>

      <WeekPlanner
        schedule={weeklySchedule}
        climbingLogs={climbingLogs}
        onSwapDays={async (a, b) => {
          await swapDays(a, b);
        }}
        onRegenerate={async (climbingDayIndices, unavailableDayIndices) => {
          await regenerateSchedule({ climbingDayIndices, unavailableDayIndices });
        }}
        onOverrideDayAndReplan={async (dayIndex, newSessionType) => {
          await overrideDayAndReplan(dayIndex, newSessionType);
        }}
      />

      <ClimbingQuickLog
        logs={climbingLogs}
        onLogClimbing={async (entry) => {
          await logClimbing(entry);
        }}
      />

      <BonusModuleCard
        enabled={profile.bonusSessionEnabled}
        activeModule={profile.bonusModule}
        onToggle={async (enabled, mod) => {
          await toggleBonusSession(enabled, mod);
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
    </div>
  );
}
