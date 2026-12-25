import { useState, useEffect, useCallback } from 'react';
import type { SessionStats } from '../engine/stats';

const HISTORY_KEY = 'sprintHistory';

/**
 * Every entry carries the session's full text, so an unbounded history grows
 * forever inside the host's plugin storage (which is read and written whole).
 * The oldest sprints past this are dropped on write.
 */
const MAX_ENTRIES = 50;

/**
 * Session history lives in the host's plugin storage. Reading and writing it
 * used to be duplicated (and divergent: one side sorted, the other appended)
 * between Results and History — this hook is the single path.
 */

/** Entries written by old versions wrapped the stats in a `stats` field. */
interface LegacyEntry {
    stats?: SessionStats;
    date?: number | string;
    totalWords?: number;
}

function normalize(entry: SessionStats | LegacyEntry): SessionStats {
    const legacy = entry as LegacyEntry;

    if (legacy.stats && typeof legacy.stats === 'object' && !legacy.totalWords) {
        return {
            ...legacy.stats,
            date: new Date(legacy.date ?? 0).getTime() || legacy.stats.date
        };
    }

    return entry as SessionStats;
}

async function readHistory(): Promise<SessionStats[]> {
    const stored = await window.tintero?.storage?.get(HISTORY_KEY);

    if (!Array.isArray(stored)) return [];

    return stored
        .map(normalize)
        .sort((a, b) => (b.date || 0) - (a.date || 0));
}

export function useHistory() {
    const [history, setHistory] = useState<SessionStats[]>([]);

    const loadHistory = useCallback(async () => {
        try {
            setHistory(await readHistory());
        } catch (e) {
            console.warn('Full Focus: failed to load history', e);
        }
    }, []);

    useEffect(() => {
        let cancelled = false;

        readHistory()
            .then(entries => {
                if (!cancelled) setHistory(entries);
            })
            .catch(e => console.warn('Full Focus: failed to load history', e));

        return () => { cancelled = true; };
    }, []);

    const saveSession = useCallback(async (session: SessionStats) => {
        // Re-read before writing: the panel may have been reopened since mount,
        // and two writes that both started from the mount-time copy would each
        // drop the other's sessions.
        const current = await readHistory();
        // `speedOverTime` and `timePoints` are the same series under two names;
        // only the one the UI reads is persisted.
        const stored: SessionStats = { ...session };
        delete stored.speedOverTime;
        const newHistory = [stored, ...current].slice(0, MAX_ENTRIES);

        await window.tintero?.storage?.set(HISTORY_KEY, newHistory);
        setHistory(newHistory);
    }, []);

    const clearHistory = useCallback(async () => {
        try {
            await window.tintero?.storage?.remove(HISTORY_KEY);
            setHistory([]);
        } catch (e) {
            console.warn('Full Focus: failed to clear history', e);
        }
    }, []);

    return { history, loadHistory, saveSession, clearHistory };
}
