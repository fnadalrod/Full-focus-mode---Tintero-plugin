import { useState, useEffect, useCallback } from 'react';
import { useSession } from './hooks/useSession';
import { Setup } from './phases/Setup';
import { Countdown } from './phases/Countdown';
import { Writing } from './phases/Writing';
import { Results } from './phases/Results';
import { History } from './phases/History';
import { syncLanguageFromHost } from './i18n';
import { applyHostTheme } from './theme/host-theme';

const INTRO_KEY = 'fullFocusSeenIntro';

export default function App() {
  const { phase, session, lastStats, startSprint, startWriting, endSprint, reset, viewHistory } = useSession();
  // Starts as "seen" so the intro never flashes before storage answers
  const [hasSeenIntro, setHasSeenIntro] = useState(true);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const bootstrap = async () => {
      applyHostTheme();
      await syncLanguageFromHost();

      try {
        const seen = await window.tintero?.storage?.get(INTRO_KEY);
        setHasSeenIntro(!!seen);
      } catch (e) {
        console.warn('Full Focus: could not read the intro flag', e);
      }

      setIsReady(true);
    };

    bootstrap();
  }, []);

  // The host pushes a 'theme-update' message when the user switches theme with
  // the panel open: it rewrites its CSS vars, but which set of *our* fallbacks
  // applies has to be resolved again.
  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      if (e.data?.type === 'theme-update') {
        // after the host has applied the new variables
        requestAnimationFrame(() => applyHostTheme());
      }
    };

    window.addEventListener('message', handleMessage);

    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const handleIntroComplete = useCallback(() => {
    setHasSeenIntro(true);
    window.tintero?.storage?.set(INTRO_KEY, true).catch(e =>
      console.warn('Full Focus: could not persist the intro flag', e)
    );
  }, []);

  // Safety net: entering immersive mode belongs to Countdown and leaving it to
  // the end of the session, but if a session is interrupted (panel reopened,
  // plugin reloaded) the host must not be left without its sidebar.
  useEffect(() => {
    if (phase === 'writing' || phase === 'countdown') return;

    const restoreHostUI = async () => {
      try {
        if (typeof window.tintero?.ui?.isFullscreen === 'function' && await window.tintero.ui.isFullscreen()) {
          await window.tintero.ui.toggleFullscreen();
        }
        await window.tintero?.ui?.showSidebar();
      } catch (e) {
        console.warn('Full Focus: could not restore the host UI', e);
      }
    };

    restoreHostUI();
  }, [phase]);

  if (!isReady) {
    return <div className="w-full h-full bg-[var(--bg-primary)]" />;
  }

  return (
    <div className="w-full h-full bg-[var(--bg-primary)] text-[var(--text-main)] overflow-hidden overflow-y-auto">
      {phase === 'setup' && (
        <Setup
          onStart={startSprint}
          hasSeenIntro={hasSeenIntro}
          onIntroComplete={handleIntroComplete}
          onHistory={viewHistory}
        />
      )}

      {phase === 'countdown' && (
        <Countdown onComplete={startWriting} />
      )}

      {phase === 'writing' && session && (
        <Writing
          session={session}
          onEnd={endSprint}
        />
      )}

      {phase === 'results' && session && lastStats && (
        <Results
          session={session}
          stats={lastStats}
          onDiscard={reset}
          onSave={reset}
        />
      )}

      {phase === 'history' && (
        <History onBack={reset} />
      )}
    </div>
  );
}
