import { useEffect, useState, useCallback, useRef } from 'react';
import type { WritingSession } from '../engine/session';
import { calculateStats, type SessionStats } from '../engine/stats';
import { useKeyCapture } from '../hooks/useKeyCapture';

const NO_OP = () => { };

interface UseWritingSessionProps {
    session: WritingSession;
    onEnd: (stats: SessionStats) => void;
    allowBackspace?: boolean;
}

export function useWritingSession({ session, onEnd, allowBackspace = false }: UseWritingSessionProps) {
    const [elapsedTime, setElapsedTime] = useState(0);
    const [isFinished, setIsFinished] = useState(false);

    const elapsedTimeRef = useRef(0);
    const isFinishedRef = useRef(false);

    const { state, getFullState, inputProps } = useKeyCapture({
        isActive: !isFinished,
        backspaceMode: allowBackspace ? 'within-word' : 'disabled',
        // onUpdate omitted — Writing doesn't need external state notifications
        onActivity: NO_OP,
        initialContext: session.initialContext,
    });

    // getFullState is stable (reads from refs), so finishSprint is stable too.
    // The timer interval lives for the entire session without being recreated
    // on keystrokes, and the stats are built from the latest state, not from
    // whatever render closed over them.
    const finishSprint = useCallback(async () => {
        if (isFinishedRef.current) return;
        isFinishedRef.current = true;
        setIsFinished(true);

        // Leave the immersive mode we entered in Countdown
        try {
            if (typeof window.tintero?.ui?.isFullscreen === 'function' && await window.tintero.ui.isFullscreen()) {
                await window.tintero.ui.toggleFullscreen();
            }
            await window.tintero?.ui?.showSidebar();
        } catch (e) {
            console.warn('Full Focus: could not restore the host UI', e);
        }

        const fullState = getFullState();
        const stats = calculateStats(
            fullState,
            elapsedTimeRef.current,
            session.fileId,
            session.fileName,
            fullState.pauses.length
        );
        onEnd(stats);
    }, [getFullState, session, onEnd]);

    useEffect(() => {
        // 250ms: the HUD only shows whole seconds; 100ms quadrupled render churn
        const interval = setInterval(() => {
            const elapsed = Date.now() - session.startTime;
            elapsedTimeRef.current = elapsed;
            setElapsedTime(elapsed);

            if (session.durationTarget > 0 && elapsed >= session.durationTarget) {
                finishSprint();
            }
        }, 250);

        return () => clearInterval(interval);
    }, [session, finishSprint]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                finishSprint();
            }
        };
        document.addEventListener('keydown', handleKeyDown);

        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [finishSprint]);

    const wordsInCurrent = state.currentLine.trim().split(/\s+/).filter(w => w.length > 0).length;
    const totalWords = state.accumulatedWordCount + wordsInCurrent;
    const minutes = Math.max(elapsedTime / 60000, 0.1);
    const wpm = Math.round(totalWords / minutes);
    // Derived from the ticking elapsedTime instead of Date.now(): reading the
    // clock during render makes the result depend on *when* React re-renders.
    const isPaused = (session.startTime + elapsedTime - state.lastKeystroke) > 3000;
    const timeLeft = session.durationTarget > 0
        ? Math.max(0, session.durationTarget - elapsedTime)
        : elapsedTime;

    return {
        state,
        inputProps,
        isFinished,
        elapsedTime,
        totalWords,
        wpm,
        isPaused,
        timeLeft,
        finishSprint,
    };
}
