import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Clock, Calendar, TrendingUp, FileText, AlertCircle, Copy, Check } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useTranslation } from 'react-i18next';
import type { SessionStats } from '../engine/stats';
import { useHistory } from '../hooks/useHistory';

interface HistoryProps {
    onBack: () => void;
}

export function History({ onBack }: HistoryProps) {
    const { t } = useTranslation();
    const { history } = useHistory();
    const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
    const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
    const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => () => {
        if (copiedTimer.current) clearTimeout(copiedTimer.current);
    }, []);

    const copyText = async (text: string, index: number) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopiedIndex(index);

            if (copiedTimer.current) clearTimeout(copiedTimer.current);
            copiedTimer.current = setTimeout(() => setCopiedIndex(current => (current === index ? null : current)), 2000);
        } catch (e) {
            console.warn('Full Focus: clipboard not available', e);
        }
    };

    const formatDateTime = (ts: number) => {
        if (!ts) return t('history.unknownDate');

        const date = new Date(ts);

        return `${date.toLocaleDateString()} ${t('history.at')} ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    };

    const getChartData = (session: SessionStats) => {
        if (!Array.isArray(session.timePoints) || session.timePoints.length === 0) return [];

        const cutoffTime = Math.max(0, session.duration - 3000);

        return session.timePoints
            .filter(tp => tp.time * 1000 <= cutoffTime)
            .map((tp, i) => ({ time: i, wpm: tp.wpm }));
    };

    const formatXAxisLabel = (value: number, session: SessionStats) => {
        const durationMinutes = (session.duration || 0) / 60000;

        if (durationMinutes < 2) {
            return `${value * 10}s`;
        }

        return `${Math.floor((value * 10) / 60)}m`;
    };

    const getTextPreview = (session: SessionStats) => {
        const tail = [...(session.pendingSentences || []), session.currentLine || '']
            .map(s => (typeof s === 'string' ? s.trim() : ''))
            .filter(s => s.length > 0)
            .join(' ');

        const allText = [...(session.paragraphs || []), tail]
            .filter(s => typeof s === 'string' && s.trim().length > 0)
            .join('\n\n');

        return allText || null;
    };

    return (
        <div className="flex flex-col items-center min-h-screen p-8 max-w-4xl mx-auto animate-in fade-in duration-500">
            <div className="w-full flex items-center justify-between mb-8">
                <button onClick={onBack} className="flex items-center gap-2 text-[var(--text-dim)] hover:text-[var(--text-main)] transition-colors">
                    <ArrowLeft className="w-4 h-4" /> {t('history.back')}
                </button>
                <h1 className="text-xl font-serif text-[var(--accent)]">{t('history.title')}</h1>
                <div className="w-16" />
            </div>

            <div className="w-full space-y-4">
                {history.map((session, i) => {
                    const isExpanded = expandedIndex === i;
                    const chartData = getChartData(session);
                    const totalWords = session.totalWords || 0;
                    const avgWPM = session.avgWPM || 0;
                    const durationMs = session.duration || 0;
                    const textContent = getTextPreview(session);

                    return (
                        <div key={i} className="bg-[var(--bg-secondary)] border border-[var(--border-dim)] rounded overflow-hidden">
                            <div
                                className="p-4 flex justify-between items-center cursor-pointer hover:bg-[var(--bg-tertiary)] transition-colors"
                                onClick={() => setExpandedIndex(isExpanded ? null : i)}
                                data-testid="history-card"
                            >
                                <div className="flex-1">
                                    <div className="text-[var(--text-main)] font-semibold flex items-center gap-2 flex-wrap">
                                        <Calendar className="w-3 h-3 text-[var(--text-dim)]" />
                                        {formatDateTime(session.date)}
                                        <span className="text-[var(--text-dim)] text-xs font-normal ml-2">{session.fileName || 'Untitled'}</span>
                                        {session.discarded && (
                                            <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 border border-[var(--danger)] text-[var(--danger)] rounded-full">
                                                {t('history.discarded')}
                                            </span>
                                        )}
                                    </div>
                                    <div className="text-[var(--text-dim)] text-xs mt-1 flex gap-4">
                                        <span className="flex items-center gap-1">
                                            <Clock className="w-3 h-3" />
                                            {Math.floor(durationMs / 60000)}m {Math.floor((durationMs / 1000) % 60)}s
                                        </span>
                                        <span className="flex items-center gap-1">
                                            <TrendingUp className="w-3 h-3" />
                                            {avgWPM} WPM
                                        </span>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <div className="text-xl font-bold text-[var(--text-main)]">{totalWords}</div>
                                    <div className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">{t('history.words')}</div>
                                </div>
                            </div>

                            {isExpanded && (
                                <div className="border-t border-[var(--border-dim)] p-6 space-y-6 bg-[var(--bg-tertiary)]/50">
                                    {/* Chart */}
                                    <div className="bg-[var(--bg-secondary)] border border-[var(--border-dim)] p-4 rounded">
                                        {chartData.length > 1 ? (
                                            <div style={{ width: '100%', height: 200 }}>
                                                <ResponsiveContainer>
                                                    <LineChart data={chartData}>
                                                        <XAxis
                                                            dataKey="time"
                                                            tick={{ fill: 'var(--text-dim)', fontSize: 10 }}
                                                            tickFormatter={(value) => formatXAxisLabel(value, session)}
                                                        />
                                                        <YAxis
                                                            tick={{ fill: 'var(--text-dim)', fontSize: 10 }}
                                                            domain={['auto', 'auto']}
                                                            width={30}
                                                        />
                                                        <Tooltip
                                                            contentStyle={{ backgroundColor: 'var(--bg-primary)', border: '1px solid var(--border-dim)' }}
                                                            itemStyle={{ color: 'var(--accent)' }}
                                                            labelFormatter={(value) => formatXAxisLabel(value as number, session)}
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
                                        ) : (
                                            <div className="h-[200px] flex flex-col items-center justify-center text-[var(--text-dim)]">
                                                <AlertCircle className="w-8 h-8 mb-2 opacity-50" />
                                                <span className="text-sm">{t('history.chartUnavailable')}</span>
                                            </div>
                                        )}
                                    </div>

                                    {/* Text Content */}
                                    <div className="bg-[var(--bg-secondary)] border border-[var(--border-dim)] p-4 rounded">
                                        <div className="flex items-center justify-between gap-2 mb-3 text-[var(--text-dim)] text-xs uppercase tracking-wider font-bold border-b border-[var(--border-dim)] pb-2">
                                            <span className="flex items-center gap-2">
                                                <FileText className="w-3 h-3" />
                                                {t('history.writtenContent')}
                                            </span>
                                            {textContent && (
                                                <button
                                                    onClick={() => copyText(textContent, i)}
                                                    data-testid="copy-session"
                                                    className="flex items-center gap-1 hover:text-[var(--accent)] transition-colors"
                                                >
                                                    {copiedIndex === i
                                                        ? <><Check className="w-3 h-3" /> {t('history.copied')}</>
                                                        : <><Copy className="w-3 h-3" /> {t('history.copy')}</>}
                                                </button>
                                            )}
                                        </div>
                                        <div className="text-[var(--text-main)] text-sm font-serif leading-relaxed whitespace-pre-wrap max-h-60 overflow-y-auto pr-2 select-text">
                                            {textContent || (
                                                <span className="text-[var(--text-dim)] italic">{t('history.noContent')}</span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })}

                {history.length === 0 && (
                    <div className="text-center py-12 text-[var(--text-dim)]">
                        {t('history.noSessions')}
                    </div>
                )}
            </div>
        </div>
    );
}
