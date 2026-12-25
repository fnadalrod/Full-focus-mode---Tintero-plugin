import { useEffect, useRef, useState } from 'react';
import type { WritingSession } from '../engine/session';
import type { SessionStats } from '../engine/stats';
import { sprintTextToHtml } from '../engine/html-generator';
import { appendToDocument, parseDocument, serializeDocument, toPmDoc, AppendError } from '../engine/document-append';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Save, Trash2, AlertTriangle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useHistory } from '../hooks/useHistory';

interface ResultsProps {
    session: WritingSession;
    stats: SessionStats;
    onDiscard: () => void;
    onSave: () => void;
}

/** 'new' mode must never silently overwrite an existing file of the project. */
async function uniqueFileName(desired: string): Promise<string> {
    try {
        const files = await window.tintero?.project.getFiles();
        if (!files) return desired;

        const taken = new Set(files.map(f => f.name.toLowerCase()));

        if (!taken.has(desired.toLowerCase())) return desired;

        for (let n = 1; n < 10000; n++) {
            const candidate = `${desired}-${n}`;
            if (!taken.has(candidate.toLowerCase())) return candidate;
        }

        return `${desired}-${Date.now()}`;
    } catch (e) {
        console.warn('Full Focus: could not check for name collisions', e);

        return desired;
    }
}

/**
 * `project.getFileContent()` reads the file from **disk**, but the editor may
 * be holding unsaved changes for it in memory — and `updateFileContent()`
 * overwrites both. Appending to a file that is open with pending edits would
 * throw those edits away, so the writer gets told instead of finding out
 * later. Best-effort: no `editor.read` scope, no host, no check.
 */
async function isOpenInEditor(fileId: string): Promise<boolean> {
    try {
        const open = await window.tintero?.editor?.getOpenDocuments?.();

        return Array.isArray(open) && open.some(d => d.id === fileId);
    } catch {
        return false;
    }
}

export function Results({ session, stats, onDiscard, onSave }: ResultsProps) {
    const [isSaving, setIsSaving] = useState(false);
    const [isConfirmingDiscard, setIsConfirmingDiscard] = useState(false);
    const [editorWarning, setEditorWarning] = useState(false);
    const { t } = useTranslation();
    const { saveSession } = useHistory();

    // Refs, not the `isSaving`/`isConfirmingDiscard` state: a double click (or a
    // held Enter on the focused button) can fire the handler twice before React
    // has re-rendered the disabled button. Two concurrent appends both read the
    // same file and both write `existing + theirs`, so one sprint is lost.
    const writeInFlight = useRef(false);
    const discardInFlight = useRef(false);
    const disarmTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => () => {
        if (disarmTimer.current) clearTimeout(disarmTimer.current);
    }, []);

    // Discarding skips the file but still records the session (with its text) in
    // History, so the words can at least be copied back later.
    const discardKeepingHistory = async () => {
        if (discardInFlight.current) return;
        discardInFlight.current = true;

        try {
            await saveSession({ ...stats, discarded: true });
        } catch (e) {
            console.warn('Full Focus: failed to archive discarded session', e);
        }
        onDiscard();
    };

    const handleDiscard = () => {
        if (writeInFlight.current || discardInFlight.current) return;

        if (stats.totalWords === 0) {
            onDiscard();

            return;
        }

        // Two steps instead of a confirm() — a modal dialog inside the plugin
        // iframe blocks the host window. It disarms itself so a stray click
        // can't discard a session minutes later.
        if (!isConfirmingDiscard) {
            setIsConfirmingDiscard(true);

            if (disarmTimer.current) clearTimeout(disarmTimer.current);
            disarmTimer.current = setTimeout(() => setIsConfirmingDiscard(false), 6000);

            return;
        }

        discardKeepingHistory();
    };

    /**
     * Appends the sprint to an existing file.
     *
     * Only the sprint's own nodes are converted and concatenated; the existing
     * document is parsed and handed back untouched. The old implementation ran
     * the whole chapter through `toHtml` → `fromHtml`, which quietly dropped
     * every node the HTML converter does not support.
     */
    const appendToFile = async (host: TinteroSDK.TinteroAPI, htmlContent: string) => {
        const existingRaw = await host.project.getFileContent(session.fileId);

        // A read that comes back null/empty is not proof the file is empty: it
        // is also what a failed or mis-targeted read looks like. Writing then
        // would replace the chapter with just this sprint, so when Setup did
        // find text in this same file, the mismatch aborts the save.
        const hadTextAtSetup = (session.initialContext?.length ?? 0) > 0;

        if (hadTextAtSetup && !existingRaw?.trim()) {
            throw new AppendError('the file read back empty although it had text when the sprint started');
        }

        const existingDoc = parseDocument(existingRaw);

        if (!existingDoc) {
            // Not a ProseMirror document (legacy plain text, or a format we do
            // not know): fall back to the HTML concat, which is lossy but is
            // the only thing that can carry the old content across.
            const existingHtml = existingRaw ?? '';
            const merged = await host.convert.fromHtml(existingHtml + htmlContent);

            await host.project.updateFileContent(session.fileId, serializeDocument(toPmDoc(merged)));

            return;
        }

        const sprintDoc = await host.convert.fromHtml(htmlContent);
        const merged = appendToDocument(existingDoc, toPmDoc(sprintDoc));

        await host.project.updateFileContent(session.fileId, serializeDocument(merged));
    };

    const handleSave = async () => {
        if (writeInFlight.current || discardInFlight.current) return;
        writeInFlight.current = true;
        setIsSaving(true);

        const htmlContent = sprintTextToHtml(stats.paragraphs, stats.currentLine, stats.pendingSentences);
        const host = window.tintero;

        if (!host) {
            console.warn('Full Focus: no host available, nothing was written');
            onSave();

            return;
        }

        // Nothing was written: don't rewrite the file to append an empty string.
        if (!htmlContent) {
            await saveSession(stats).catch(e => console.warn('Full Focus: failed to archive session', e));
            onSave();

            return;
        }

        try {
            if (session.fileId === 'NEW_FILE_PENDING') {
                await host.ui.showNotification(t('results.creatingFile'), 'info');

                const name = await uniqueFileName(session.fileName);
                const json = await host.convert.fromHtml(htmlContent);

                await host.project.addFile({
                    name,
                    content: serializeDocument(toPmDoc(json)),
                    writingMode: 'prose'
                });

                await host.ui.showNotification(t('results.fileCreated'), 'success');
            } else {
                if (await isOpenInEditor(session.fileId)) {
                    // Warn once and let the next click through: the writer may
                    // know the file is open and have nothing pending in it.
                    if (!editorWarning) {
                        setEditorWarning(true);
                        await host.ui.showNotification(t('results.fileOpenWarning'), 'error');
                        setIsSaving(false);
                        writeInFlight.current = false;

                        return;
                    }
                }

                await host.ui.showNotification(t('results.savingFile'), 'info');
                await appendToFile(host, htmlContent);
                await host.ui.showNotification(t('results.sprintSaved'), 'success');
            }

            await saveSession(stats);
        } catch (err) {
            console.error('Full Focus: save failed', err);
            await host.ui.showNotification(
                err instanceof AppendError ? t('results.saveRefused') : t('results.saveFailed'),
                'error'
            );
            setIsSaving(false);
            writeInFlight.current = false;

            return;
        }

        onSave();
    };

    const chartData = stats.timePoints.map((tp, i) => ({ time: i, wpm: tp.wpm }));
    const hasText = stats.paragraphs.length > 0 || stats.pendingSentences.length > 0 || !!stats.currentLine;

    return (
        <div className="flex flex-col items-center justify-center min-h-screen p-8 text-center max-w-4xl mx-auto">
            <h2 className="text-4xl font-serif mb-2 text-[var(--accent)] uppercase tracking-widest">{t('results.sessionComplete')}</h2>
            <div className="text-[var(--text-dim)] mb-12 font-mono text-sm uppercase tracking-wider">
                {session.fileName} • {Math.floor(stats.duration / 1000 / 60)}m {Math.floor((stats.duration / 1000) % 60)}s
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 w-full mb-12">
                <div className="bg-[var(--bg-secondary)] border border-[var(--border-dim)] p-6 flex flex-col items-center">
                    <span className="text-5xl font-bold text-[var(--text-main)] mb-2">{stats.totalWords}</span>
                    <span className="text-xs uppercase tracking-widest text-[var(--text-dim)]">{t('results.wordsWritten')}</span>
                </div>
                <div className="bg-[var(--bg-secondary)] border border-[var(--border-dim)] p-6 flex flex-col items-center">
                    <span className="text-5xl font-bold text-[var(--accent)] mb-2">{Math.round(stats.avgWPM)}</span>
                    <span className="text-xs uppercase tracking-widest text-[var(--text-dim)]">{t('results.avgWpm')}</span>
                </div>
                <div className="bg-[var(--bg-secondary)] border border-[var(--border-dim)] p-6 flex flex-col items-center">
                    <span className="text-5xl font-bold text-[var(--text-main)] mb-2">{stats.longestStreak}</span>
                    <span className="text-xs uppercase tracking-widest text-[var(--text-dim)]">{t('results.bestStreak')}</span>
                </div>
            </div>

            {/* WPM Graph */}
            {chartData.length > 1 && (
                <div className="w-full bg-[var(--bg-secondary)] border border-[var(--border-dim)] p-4 mb-8 overflow-hidden" style={{ height: 300 }}>
                    <ResponsiveContainer>
                        <LineChart data={chartData}>
                            <XAxis dataKey="time" hide />
                            <YAxis hide domain={['auto', 'auto']} />
                            <Tooltip
                                contentStyle={{ backgroundColor: 'var(--bg-primary)', border: '1px solid var(--border-dim)' }}
                                itemStyle={{ color: 'var(--accent)' }}
                                labelStyle={{ display: 'none' }}
                            />
                            <Line
                                type="monotone"
                                dataKey="wpm"
                                stroke="var(--accent)"
                                strokeWidth={2}
                                dot={false}
                                activeDot={{ r: 4, fill: 'var(--text-main)' }}
                            />
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            )}

            {/* Written Text Preview */}
            <div className="w-full max-w-3xl mb-8 text-left">
                <h3 className="text-xs uppercase tracking-widest text-[var(--text-dim)] mb-4 font-bold border-b border-[var(--border-dim)] pb-2">{t('results.sessionContent')}</h3>
                <div className="bg-[var(--bg-secondary)] border border-[var(--border-dim)] p-6 h-64 overflow-y-auto font-serif text-[var(--text-main)] text-lg leading-relaxed whitespace-pre-wrap select-text">
                    {!hasText ? (
                        <p className="text-[var(--text-dim)] italic text-center text-sm py-10">{t('results.noText')}</p>
                    ) : (
                        <>
                            {stats.paragraphs.map((p, i) => (
                                <p key={i} className="mb-4">{p}</p>
                            ))}
                            {(stats.pendingSentences.length > 0 || stats.currentLine) && (
                                <p className="mb-4">
                                    {[...stats.pendingSentences, stats.currentLine].map(s => (s || '').trim()).filter(s => s).join(' ')}
                                </p>
                            )}
                        </>
                    )}
                </div>
            </div>

            <div className="flex gap-4 w-full max-w-md">
                <button
                    onClick={handleDiscard}
                    data-testid="discard-session"
                    disabled={isSaving}
                    className={`flex-1 py-4 border uppercase tracking-widest font-bold flex items-center justify-center gap-2 transition-all ${isConfirmingDiscard
                        ? 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]'
                        : 'border-[var(--border-dim)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-tertiary)]'
                        }`}
                >
                    <Trash2 className="w-4 h-4" /> {isConfirmingDiscard ? t('results.confirmDiscard') : t('results.discard')}
                </button>
                <button
                    onClick={handleSave}
                    data-testid="save-session"
                    disabled={isSaving}
                    className="flex-1 py-4 bg-[var(--accent)] text-[var(--bg-primary)] hover:bg-[var(--accent-hover)] uppercase tracking-widest font-bold flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                >
                    {isSaving ? t('results.saving') : <><Save className="w-4 h-4" /> {t('results.saveToFile')}</>}
                </button>
            </div>

            {isConfirmingDiscard && (
                <div className="mt-4 text-xs text-[var(--text-muted)] max-w-md">
                    {t('results.discardConfirm', { words: stats.totalWords })}
                </div>
            )}

            {editorWarning && (
                <div className="mt-4 text-xs text-[var(--danger)] flex items-center gap-2 max-w-md text-left">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    {t('results.fileOpenWarning')}
                </div>
            )}

            {session.fileId === 'NEW_FILE_PENDING' && (
                <div className="mt-4 text-xs text-[var(--accent)] flex items-center gap-2">
                    <AlertTriangle className="w-3 h-3" />
                    {t('results.newFileNotice', { name: session.fileName })}
                </div>
            )}
        </div>
    );
}
