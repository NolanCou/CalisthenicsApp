import { useEffect, useState } from 'react';
import { Dumbbell, SlidersHorizontal, Sparkles, TrendingUp } from 'lucide-react';
import { TrainingProvider, useTraining } from './lib/training-store.tsx';
import { AuthBanner, Toast } from './components/ui/Primitives.tsx';
import { WorkoutPage } from './pages/WorkoutPage.tsx';
import { SetupPage } from './pages/SetupPage.tsx';
import { ProgressPage, type ProgressSubTab } from './pages/ProgressPage.tsx';
import { CoachPage, type CoachSubTab } from './pages/CoachPage.tsx';

type AppTab = 'workout' | 'setup' | 'progress' | 'coach';

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  Icon: typeof Dumbbell;
}> = [
  { id: 'workout', label: 'Entraînement', Icon: Dumbbell },
  { id: 'setup', label: 'Setup', Icon: SlidersHorizontal },
  { id: 'progress', label: 'Progrès', Icon: TrendingUp },
  { id: 'coach', label: 'Coach IA', Icon: Sparkles },
];

function AppShell() {
  const {
    theme,
    profile,
    isAuthenticated,
    authLoading,
    authError,
    isEmbeddedIframe,
    signInWithGoogle,
    lastNotice,
    clearNotice,
  } = useTraining();

  const [activeTab, setActiveTab] = useState<AppTab>('workout');
  const [progressSubTab, setProgressSubTab] = useState<ProgressSubTab>('stats');
  const [coachSubTab, setCoachSubTab] = useState<CoachSubTab>('chat');
  const [videoExerciseId, setVideoExerciseId] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#0B0D10' : '#F3F5F8');
    }
  }, [theme]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeTab]);

  useEffect(() => {
    const onOpenFormLab = () => {
      setProgressSubTab('form');
      setActiveTab('progress');
    };
    window.addEventListener('apex:open-form-lab', onOpenFormLab);
    return () => window.removeEventListener('apex:open-form-lab', onOpenFormLab);
  }, []);

  function handleNavigateVideoAnalysis(exerciseId: string) {
    setVideoExerciseId(exerciseId);
    setCoachSubTab('video');
    setActiveTab('coach');
  }

  return (
    <div className="min-h-[100dvh]" style={{ backgroundColor: 'var(--bg-desktop)' }}>
      <div
        className="app-shell safe-pt mx-auto w-full max-w-lg px-4 sm:border-x"
        style={{ borderColor: 'var(--border)' }}
      >
        <Toast message={lastNotice} onDismiss={clearNotice} />

        <AuthBanner
          isAuthenticated={isAuthenticated}
          authLoading={authLoading}
          authError={authError}
          isEmbeddedIframe={isEmbeddedIframe}
          displayName={profile.displayName}
          onSignIn={async () => {
            await signInWithGoogle();
          }}
        />

        <main className="safe-bottom-content">
          {activeTab === 'workout' ? (
            <WorkoutPage
              onNavigateVideoAnalysis={handleNavigateVideoAnalysis}
              onNavigateSetup={() => setActiveTab('setup')}
              onNavigateProgress={() => {
                setProgressSubTab('stats');
                setActiveTab('progress');
              }}
            />
          ) : null}

          {activeTab === 'setup' ? (
            <SetupPage onLaunchWorkout={() => setActiveTab('workout')} />
          ) : null}

          {activeTab === 'progress' ? (
            <ProgressPage
              initialSubTab={progressSubTab}
              onSubTabChange={setProgressSubTab}
              onNavigateVideoAnalysis={handleNavigateVideoAnalysis}
            />
          ) : null}

          {activeTab === 'coach' ? (
            <CoachPage
              initialSubTab={coachSubTab}
              preselectedVideoExerciseId={videoExerciseId}
              onSubTabChange={setCoachSubTab}
            />
          ) : null}
        </main>

        <nav
          id="bottom-tab-nav"
          aria-label="Navigation principale"
          className="safe-pb-nav fixed right-0 bottom-0 left-0 z-30 mx-auto w-full max-w-lg border-t px-2 pt-1.5 backdrop-blur-md"
          style={{
            backgroundColor: 'var(--nav-bg)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="grid grid-cols-4 gap-1">
            {NAV_ITEMS.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  id={`nav-tab-${id}`}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  aria-current={active ? 'page' : undefined}
                  className="flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-2xl transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    color: active ? 'var(--accent)' : 'var(--muted)',
                  }}
                >
                  <Icon size={20} strokeWidth={active ? 2.5 : 2} />
                  <span className="text-[11px] font-bold leading-none">{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}

export function App() {
  return (
    <TrainingProvider>
      <AppShell />
    </TrainingProvider>
  );
}

export default App;
