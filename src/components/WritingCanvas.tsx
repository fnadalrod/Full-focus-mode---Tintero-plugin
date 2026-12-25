import { memo, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

interface WritingCanvasProps {
    currentLine: string;
    paragraphs: string[];
    pendingSentences: string[];
    pastContext: string[];
}

/**
 * Typewriter layout: the active line is anchored at a fixed spot of the panel
 * (flex 5 above / flex 4 below, so it stays put whatever the panel height is).
 * Past sentences stack above it and are pushed upward, fading and blurring out.
 * When the active line wraps it grows *upward* (align-end + max-height), so the
 * caret never leaves its visual line.
 *
 * memo: this is the one component that must re-render per keystroke, so
 * everything else in Writing is memoized around it.
 */
export const WritingCanvas = memo(function WritingCanvas({ currentLine, paragraphs, pendingSentences, pastContext }: WritingCanvasProps) {
    const { t } = useTranslation();

    const visibleItems = useMemo(() =>
        [...pastContext, ...paragraphs, ...pendingSentences]
            .slice(-4)
            // trimmed for display: a sentence remainder keeps its leading space
            .map((text, i) => ({ text: text.trim(), id: `item-${i}` })),
        [pastContext, paragraphs, pendingSentences]
    );

    const showHint = currentLine.length === 0 && visibleItems.length === 0;

    return (
        <div className="relative flex h-full w-full flex-col font-serif px-4 md:px-8 pt-20 pointer-events-none select-none">
            {/* Past text — pushed upward, fading away */}
            <div className="flex-[5] flex flex-col justify-end items-center overflow-hidden pb-6" data-testid="past-lines">
                {visibleItems.map((item, i) => {
                    const depth = visibleItems.length - 1 - i;

                    return (
                        <p
                            key={item.id}
                            className="w-full max-w-2xl text-center text-lg md:text-2xl mb-3 line-clamp-2 text-[var(--text-muted)]"
                            style={{
                                opacity: 0.15 + ((i + 1) / visibleItems.length) * 0.35,
                                filter: `blur(${depth * 1.2}px)`
                            }}
                        >
                            {item.text}
                        </p>
                    );
                })}
            </div>

            {/* Active line — fixed anchor, wrapped text grows upward */}
            <div className="flex shrink-0 justify-center items-end overflow-hidden max-h-[7.5rem]" data-testid="active-line">
                <p className="w-full max-w-3xl text-center text-[1.75rem] md:text-[2.25rem] leading-[2.5rem] text-[var(--text-main)] whitespace-pre-wrap break-words">
                    {currentLine}
                    <span className="ff-caret ml-1 inline-block h-[1.5rem] w-[2px] md:w-[3px] translate-y-[2px] bg-[var(--accent)]" />
                </p>
            </div>

            <div className="flex-[4] items-start pt-4 text-center">
                {showHint && (
                    <span className="text-sm text-[var(--text-dim)]">{t('writing.beginTyping')}</span>
                )}
            </div>
        </div>
    );
});
