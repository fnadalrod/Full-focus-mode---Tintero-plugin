import { memo } from 'react';
import { Timer } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface MinimalHUDProps {
    wordCount: number;
    timeLeft: number;
    isInfinite: boolean;
}

// memo: only re-renders when the word count or the whole second changes
export const MinimalHUD = memo(function MinimalHUD({ wordCount, timeLeft, isInfinite }: MinimalHUDProps) {
    const { t } = useTranslation();

    const formatTime = (ms: number) => {
        const totalSeconds = Math.floor(ms / 1000);
        const m = Math.floor(totalSeconds / 60);
        const s = totalSeconds % 60;

        return `${m}:${s.toString().padStart(2, '0')}`;
    };

    return (
        <div className="fixed bottom-8 right-8 flex items-center gap-4 text-[var(--text-dim)] font-mono text-xs opacity-50 select-none pointer-events-none">
            <span data-testid="hud-words">{wordCount} {t('writing.words')}</span>
            <span className="flex items-center gap-1">
                <Timer className="w-3 h-3" />
                {isInfinite ? `∞ ${formatTime(timeLeft)}` : formatTime(timeLeft)}
            </span>
        </div>
    );
});
