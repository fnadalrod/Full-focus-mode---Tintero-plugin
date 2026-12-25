import type { WritingSession } from '../engine/session';
import type { SessionStats } from '../engine/stats';
import { MinimalHUD } from '../components/MinimalHUD';
import { WritingCanvas } from '../components/WritingCanvas';
import { ConstellationBackground } from '../components/ConstellationBackground';
import { MotivationalQuotes } from '../components/MotivationalQuotes';
import { useSettings } from '../hooks/useSettings';
import { StopCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useWritingSession } from './useWritingSession';

interface WritingProps {
    session: WritingSession;
    onEnd: (stats: SessionStats) => void;
}

export function Writing({ session, onEnd }: WritingProps) {
    const { settings } = useSettings();
    const { t } = useTranslation();
    const {
        state,
        inputProps,
        totalWords,
        wpm,
        isPaused,
        timeLeft,
        finishSprint,
    } = useWritingSession({ session, onEnd, allowBackspace: settings.allowBackspace });

    return (
        <div className="relative w-full h-[100dvh] flex flex-col overflow-hidden cursor-none">
            {/* Invisible field that captures the keyboard */}
            <textarea {...inputProps} autoFocus />

            {settings.showBackground && <ConstellationBackground />}

            <div className="absolute top-4 w-full flex justify-center z-50 pointer-events-auto cursor-pointer">
                <button
                    onClick={finishSprint}
                    data-testid="stop-session"
                    className="flex items-center gap-2 px-4 py-2 bg-[var(--danger-soft)] hover:opacity-100 opacity-60 text-[var(--danger)] border border-[var(--danger)] rounded-full transition-all text-sm uppercase tracking-widest backdrop-blur-sm"
                >
                    <StopCircle className="w-4 h-4" /> {t('writing.stopSession')}
                </button>
            </div>

            {settings.showQuotes && (
                <MotivationalQuotes wpm={wpm} isPaused={isPaused} />
            )}

            <WritingCanvas
                currentLine={state.currentLine}
                paragraphs={state.paragraphs}
                pendingSentences={state.pendingSentences}
                pastContext={state.pastContext}
            />

            {settings.showTimer && (
                <MinimalHUD
                    wordCount={totalWords}
                    // Rounded to whole seconds: that's all the HUD shows, and it
                    // keeps the memo from re-rendering four times a second
                    timeLeft={Math.floor(timeLeft / 1000) * 1000}
                    isInfinite={session.durationTarget === 0}
                />
            )}
        </div>
    );
}
