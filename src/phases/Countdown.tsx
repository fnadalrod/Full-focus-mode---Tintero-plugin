import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';

interface CountdownProps {
    onComplete: () => void;
}

export function Countdown({ onComplete }: CountdownProps) {
    const { t } = useTranslation();
    const [count, setCount] = useState(3);

    // Entering immersive mode belongs to mounting, not to every tick: with the
    // count in the deps this asked the host for fullscreen three times in a row.
    useEffect(() => {
        const goImmersive = async () => {
            try {
                if (typeof window.tintero?.ui?.isFullscreen === 'function') {
                    if (!await window.tintero.ui.isFullscreen()) {
                        await window.tintero.ui.toggleFullscreen();
                    }
                }
                await window.tintero?.ui?.hideSidebar();
            } catch (e) {
                console.warn('Full Focus: could not enter immersive mode', e);
            }
        };

        goImmersive();
    }, []);

    useEffect(() => {
        if (count > 0) {
            const timer = setTimeout(() => setCount(c => c - 1), 1000);

            return () => clearTimeout(timer);
        }

        const timer = setTimeout(onComplete, 1000);

        return () => clearTimeout(timer);
    }, [count, onComplete]);

    return (
        <div className="fixed inset-0 flex items-center justify-center bg-[var(--bg-primary)] z-50">
            <AnimatePresence mode="wait">
                <motion.div
                    key={count}
                    initial={{ opacity: 0, scale: 0.5, filter: 'blur(10px)' }}
                    animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                    exit={{ opacity: 0, scale: 1.5, filter: 'blur(20px)' }}
                    transition={{ duration: 0.5 }}
                    className="text-[15vw] font-bold text-[var(--text-main)] font-serif"
                >
                    {count > 0 ? count : t('writing.write')}
                </motion.div>
            </AnimatePresence>

            <div className="absolute bottom-20 text-[var(--text-dim)] text-lg font-light tracking-widest uppercase">
                {t('writing.breathe')}
            </div>
        </div>
    );
}
