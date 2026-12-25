import { useState, useCallback } from 'react';
import type { SprintPhase, WritingSession } from '../engine/session';
import type { SessionStats } from '../engine/stats';

/**
 * `crypto.randomUUID` only exists in a **secure context**. The plugin iframe is
 * one inside Tintero, but anywhere else (a plain-http host, an opaque origin,
 * a test harness) it is simply undefined, and the "begin session" click used to
 * die on it with nothing shown to the writer. The id is cosmetic, so a cheap
 * fallback is better than a hard dependency.
 */
function newSessionId(): string {
    const uuid = globalThis.crypto?.randomUUID?.();

    return uuid ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function useSession() {
    const [phase, setPhase] = useState<SprintPhase>('setup');
    const [session, setSession] = useState<WritingSession | null>(null);
    const [lastStats, setLastStats] = useState<SessionStats | null>(null);

    const startSprint = useCallback((fileId: string, fileName: string, durationTarget: number, mode: 'append' | 'new', initialContext?: string[]) => {
        setSession({
            id: newSessionId(),
            fileId,
            fileName,
            durationTarget,
            mode,
            startTime: Date.now(),
            initialContext
        });
        setPhase('countdown');
    }, []);

    const startWriting = useCallback(() => {
        // The clock starts when the writing does, not when Setup was submitted:
        // otherwise the 3-2-1 countdown (~4s) ate into the sprint's duration and
        // padded the average WPM with seconds nobody could type in.
        setSession(prev => prev ? { ...prev, startTime: Date.now() } : prev);
        setPhase('writing');
    }, []);

    const endSprint = useCallback((stats: SessionStats) => {
        setLastStats(stats);
        setPhase('results');
    }, []);

    const reset = useCallback(() => {
        setSession(null);
        setLastStats(null);
        setPhase('setup');
    }, []);

    const viewHistory = useCallback(() => {
        setPhase('history');
    }, []);

    return {
        phase,
        session,
        lastStats,
        startSprint,
        startWriting,
        endSprint,
        reset,
        viewHistory,
        setPhase
    };
}
