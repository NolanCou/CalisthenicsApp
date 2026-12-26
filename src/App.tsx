import { useEffect, useState } from 'react';
import { Dumbbell, SlidersHorizontal, Sparkles, TrendingUp } from 'lucide-react';
import { TrainingProvider, useTraining } from './lib/training-store.tsx';
import { AuthBanner, Toast } from './components/ui/Primitives.tsx';
import { WorkoutPage } from './pages/WorkoutPage.tsx';
import { SetupPage, type SetupSubTab } from './pages/SetupPage.tsx';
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
  const [setupSubTab, setSetupSubTab] = useState<SetupSubTab>('planning');
  const [progressSubTab, setProgressSubTab] = useState<ProgressSubTab>('stats');
  const [coachSubTab, setCoachSubTab] = useState<CoachSubTab>('chat');
  const [videoExerciseId, setVideoExerciseId] = useState<string | null>(null);
  const [pendingTemplateId, setPendingTemplateId] = useState<string | null>(null);
  const [prefilledCoachPrompt, setPrefilledCoachPrompt] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#090B0E' : '#F2F5F9');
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
    const onOpenWorkoutManager = () => {
      setSetupSubTab('templates');
      setActiveTab('setup');
    };
    const onLaunchTemplate = (ev: Event) => {
      const custom = ev as CustomEvent<{ templateId?: string }>;
      if (custom.detail?.templateId) {
        setPendingTemplateId(custom.detail.templateId);
        setActiveTab('workout');
      }
    };
    const onAskAiCoachEvent = (ev: Event) => {
      const custom = ev as CustomEvent<{ prompt?: string }>;
      if (custom.detail?.prompt) {
        setPrefilledCoachPrompt(custom.detail.prompt);
        setCoachSubTab('chat');
        setActiveTab('coach');
      }
    };
    window.addEventListener('apex:open-form-lab', onOpenFormLab);
    window.addEventListener('apex:open-workout-manager', onOpenWorkoutManager);
    window.addEventListener('apex:launch-template', onLaunchTemplate);
    window.addEventListener('apex:ask-ai-coach', onAskAiCoachEvent);
    return () => {
      window.removeEventListener('apex:open-form-lab', onOpenFormLab);
      window.removeEventListener('apex:open-workout-manager', onOpenWorkoutManager);
      window.removeEventListener('apex:launch-template', onLaunchTemplate);
      window.removeEventListener('apex:ask-ai-coach', onAskAiCoachEvent);
    };
  }, []);

  function handleNavigateVideoAnalysis(exerciseId: string) {
    setVideoExerciseId(exerciseId);
    setCoachSubTab('video');
    setActiveTab('coach');
  }

  function handleLaunchTemplate(templateId: string) {
    setPendingTemplateId(templateId);
    setActiveTab('workout');
  }

  function handleAskAiCoach(prompt: string) {
    setPrefilledCoachPrompt(prompt);
    setCoachSubTab('chat');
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
              preselectedTemplateId={pendingTemplateId}
              onConsumePreselectedTemplate={() => setPendingTemplateId(null)}
              onNavigateVideoAnalysis={handleNavigateVideoAnalysis}
              onNavigateSetup={() => {
                setSetupSubTab('planning');
                setActiveTab('setup');
              }}
              onNavigateWorkoutManager={() => {
                setSetupSubTab('templates');
                setActiveTab('setup');
              }}
              onNavigateProgress={() => {
                setProgressSubTab('stats');
                setActiveTab('progress');
              }}
              onNavigateCoach={() => {
                setCoachSubTab('settings');
                setActiveTab('coach');
              }}
            />
          ) : null}

          {activeTab === 'setup' ? (
            <SetupPage
              initialSubTab={setupSubTab}
              onSubTabChange={setSetupSubTab}
              onLaunchWorkout={() => setActiveTab('workout')}
              onLaunchTemplate={handleLaunchTemplate}
              onAskAiCoach={handleAskAiCoach}
            />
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
              prefilledChatPrompt={prefilledCoachPrompt}
              onConsumePrefilledChatPrompt={() => setPrefilledCoachPrompt(null)}
              onSubTabChange={setCoachSubTab}
            />
          ) : null}
        </main>

        <nav
          id="bottom-tab-nav"
          aria-label="Navigation principale"
          className="safe-pb-nav fixed right-0 bottom-0 left-0 z-30 mx-auto w-full max-w-lg border-t px-2 pt-1.5 backdrop-blur-xl"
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
                  className="relative flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-2xl transition-all duration-200"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    color: active ? 'var(--accent)' : 'var(--muted)',
                  }}
                >
                  {active ? (
                    <span
                      className="absolute top-1 h-1 w-6 rounded-full"
                      style={{ backgroundColor: 'var(--accent)' }}
                    />
                  ) : null}
                  <Icon size={20} strokeWidth={active ? 2.6 : 1.9} />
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
