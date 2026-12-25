
import { Clock, FileText, ChevronRight, Plus, Settings, X, History as HistoryIcon, LayoutTemplate } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { FileSelector } from '../components/FileSelector';
import { ConstellationBackground } from '../components/ConstellationBackground';
import { useSetupLogic } from './useSetupLogic';

interface SetupProps {
    onStart: (fileId: string, fileName: string, duration: number, mode: 'append' | 'new', initialContext?: string[]) => void;
    hasSeenIntro: boolean;
    onIntroComplete: () => void;
    onHistory: () => void;
}

const DURATIONS = [
    { label: '5m', value: 5 * 60 * 1000 },
    { label: '10m', value: 10 * 60 * 1000 },
    { label: '30m', value: 30 * 60 * 1000 },
    { label: '1h', value: 60 * 60 * 1000 },
    { label: '2h', value: 120 * 60 * 1000 },
    { label: '∞', value: 0 },
];

const INTRO_POSITIONS = [
    { top: '22%', align: 'left' as const },
    { top: '58%', align: 'right' as const },
    { top: '38%', align: 'center' as const },
    { top: '68%', align: 'left' as const },
    { top: '18%', align: 'right' as const },
    { top: '48%', align: 'center' as const },
];

export function Setup({ onStart, hasSeenIntro, onIntroComplete, onHistory }: SetupProps) {
    const {
        selectedFile, setSelectedFile,
        duration, selectPresetDuration,
        customMinutes, handleCustomDurationChange,
        isCustomDuration,
        isPreferencesOpen, setIsPreferencesOpen,
        settings, updateSetting,
        currentPhrase, currentPhraseIndex,
        showIntro, skipIntro,
        newFileName, setNewFileName,
        isCreatingNew, setIsCreatingNew,
        isStarting, canStart,
        handleStart
    } = useSetupLogic({ onStart, hasSeenIntro, onIntroComplete });

    const { t } = useTranslation();

    // Each intro phrase fades in at a different spot of the panel. The spot is
    // derived from the phrase index, not random: same effect, and it doesn't
    // need state nor an effect to shuffle on every phrase.
    const introPos = INTRO_POSITIONS[Math.max(0, currentPhraseIndex) % INTRO_POSITIONS.length];

    if (showIntro) {
        return (
            <div
                className="relative flex flex-col items-center justify-center min-h-screen bg-[var(--bg-primary)] cursor-pointer overflow-hidden"
                onClick={skipIntro}
            >
                <ConstellationBackground />
                {currentPhrase && (
                    <h1
                        key={currentPhraseIndex}
                        className="absolute left-0 right-0 px-8 text-2xl md:text-4xl font-serif text-[var(--text-main)] tracking-wider leading-tight animate-in fade-in duration-700 z-10"
                        style={{ top: introPos.top, textAlign: introPos.align }}
                    >
                        {currentPhrase}
                    </h1>
                )}
                <div className="absolute bottom-8 text-[var(--text-dim)] text-xs animate-pulse">
                    {t('setup.skipIntro')}
                </div>
            </div>
        );
    }

    const toggles = [
        { key: 'showBackground', label: t('setup.background') },
        { key: 'showTimer', label: t('setup.visuals') },
        { key: 'showQuotes', label: t('setup.motivationalQuotes') },
        { key: 'allowBackspace', label: t('setup.allowBackspace') },
    ] as const;

    return (
        <div className="relative flex flex-col items-center min-h-screen w-full">
            {settings.showBackground && <ConstellationBackground />}

            {/* Header */}
            <div className="w-full max-w-2xl flex items-center justify-between gap-4 p-4 z-10">
                <h1 className="text-lg md:text-2xl font-serif tracking-wide text-[var(--accent)] uppercase truncate">
                    {t('setup.title')}
                </h1>
                <div className="flex items-center gap-1 shrink-0">
                    <button
                        onClick={onHistory}
                        data-testid="open-history"
                        title={t('history.title')}
                        className="p-2 text-[var(--text-dim)] hover:text-[var(--text-main)] transition-colors"
                    >
                        <HistoryIcon className="w-4 h-4" />
                    </button>
                    <button
                        onClick={() => setIsPreferencesOpen(true)}
                        title={t('setup.preferences')}
                        className="p-2 text-[var(--text-dim)] hover:text-[var(--text-main)] transition-colors"
                    >
                        <Settings className="w-4 h-4" />
                    </button>
                </div>
            </div>

            <div className="w-full max-w-2xl flex-1 overflow-y-auto px-4 pb-4 z-10">
                <div className="w-full bg-[var(--bg-secondary)]/80 border border-[var(--border-dim)] p-4 md:p-8 text-left shadow-2xl backdrop-blur-md">
                    {/* File Selection */}
                    <div className="mb-8 border-b border-[var(--border-dim)] pb-8">
                        <div className="flex justify-between items-center mb-4 gap-4">
                            <label className="flex items-center gap-3 text-xs text-[var(--text-dim)] uppercase tracking-[0.2em] font-bold">
                                <FileText className="w-3 h-3" /> {t('files.selectTarget')}
                            </label>
                            <button
                                onClick={() => setIsCreatingNew(!isCreatingNew)}
                                className="text-xs text-[var(--accent)] hover:text-[var(--text-main)] uppercase tracking-wider flex items-center gap-1 shrink-0"
                            >
                                {isCreatingNew ? t('files.selectExisting') : <><Plus className="w-3 h-3" /> {t('files.createNew')}</>}
                            </button>
                        </div>

                        {isCreatingNew ? (
                            <input
                                type="text"
                                value={newFileName}
                                onChange={(e) => setNewFileName(e.target.value)}
                                placeholder={t('files.fileName')}
                                className="w-full bg-[var(--bg-primary)] border border-[var(--border-dim)] p-4 text-[var(--text-main)] placeholder:text-[var(--text-dim)] outline-none focus:border-[var(--accent)] transition-colors"
                            />
                        ) : (
                            <>
                                <FileSelector
                                    selectedId={selectedFile?.id}
                                    onSelect={(id, name) => setSelectedFile({ id, name })}
                                />
                                {selectedFile && (
                                    <div className="mt-3 text-sm text-[var(--accent)] font-mono truncate">
                                        &gt; {selectedFile.name} {t('files.selected')}
                                    </div>
                                )}
                            </>
                        )}
                    </div>

                    {/* Duration */}
                    <div className="mb-8">
                        <label className="flex items-center gap-3 text-xs text-[var(--text-dim)] mb-4 uppercase tracking-[0.2em] font-bold">
                            <Clock className="w-3 h-3" /> {t('setup.duration')}
                        </label>

                        <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
                            {DURATIONS.map(d => (
                                <button
                                    key={d.label}
                                    onClick={() => selectPresetDuration(d.value)}
                                    className={`py-3 text-xs font-mono transition-all border ${!isCustomDuration && duration === d.value
                                        ? 'bg-[var(--accent)] text-[var(--bg-primary)] border-[var(--accent)]'
                                        : 'bg-transparent text-[var(--text-dim)] border-[var(--border-dim)] hover:border-[var(--text-muted)] hover:text-[var(--text-main)]'
                                        }`}
                                >
                                    {d.label}
                                </button>
                            ))}
                        </div>

                        <div className="mt-4 flex items-center gap-3">
                            <span className="text-xs text-[var(--text-dim)] uppercase tracking-wider shrink-0">{t('setup.customMinutes')}</span>
                            <input
                                type="number"
                                min="1"
                                value={customMinutes}
                                onChange={(e) => handleCustomDurationChange(e.target.value)}
                                placeholder={t('setup.customPlaceholder')}
                                className={`w-24 bg-[var(--bg-primary)] border p-2 text-center font-mono text-[var(--text-main)] placeholder:text-[var(--text-dim)] outline-none transition-colors ${isCustomDuration ? 'border-[var(--accent)]' : 'border-[var(--border-dim)]'}`}
                            />
                        </div>
                    </div>

                    <button
                        disabled={!canStart || isStarting}
                        data-testid="begin-session"
                        onClick={handleStart}
                        className="group w-full py-5 bg-[var(--accent)] text-[var(--bg-primary)] font-bold uppercase tracking-[0.2em] hover:bg-[var(--accent-hover)] disabled:opacity-20 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-4"
                    >
                        {t('setup.beginSession')}
                        <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </button>
                </div>
            </div>

            {/* Preferences */}
            {isPreferencesOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
                    onClick={() => setIsPreferencesOpen(false)}
                >
                    <div
                        className="w-full max-w-md bg-[var(--bg-secondary)] border border-[var(--border-dim)] p-6"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between mb-6 border-b border-[var(--border-dim)] pb-3">
                            <span className="flex items-center gap-3 text-xs text-[var(--text-dim)] uppercase tracking-[0.2em] font-bold">
                                <LayoutTemplate className="w-3 h-3" /> {t('setup.preferences')}
                            </span>
                            <button
                                onClick={() => setIsPreferencesOpen(false)}
                                className="text-[var(--text-dim)] hover:text-[var(--text-main)] transition-colors"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="flex flex-col gap-2">
                            {toggles.map(toggle => (
                                <button
                                    key={toggle.key}
                                    onClick={() => updateSetting(toggle.key, !settings[toggle.key])}
                                    className="flex items-center gap-3 p-3 text-left hover:bg-[var(--bg-tertiary)] transition-colors"
                                >
                                    <span
                                        className={`w-4 h-4 shrink-0 border ${settings[toggle.key]
                                            ? 'bg-[var(--accent)] border-[var(--accent)]'
                                            : 'border-[var(--text-dim)]'
                                            }`}
                                    />
                                    <span className="text-sm text-[var(--text-main)]">{toggle.label}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
