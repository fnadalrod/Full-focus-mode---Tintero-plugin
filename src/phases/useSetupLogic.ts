import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useSettings } from '../hooks/useSettings';

interface UseSetupLogicProps {
    onStart: (fileId: string, fileName: string, duration: number, mode: 'append' | 'new', initialContext?: string[]) => void;
    hasSeenIntro: boolean;
    onIntroComplete: () => void;
}

const CONTEXT_PARAGRAPHS = 3;

/**
 * Last paragraphs of the target file, to show faded above the active line when
 * continuing it. Tintero stores files as ProseMirror JSON, so it goes through
 * the host's converter; anything that fails just means no context.
 */
async function loadFileContext(fileId: string): Promise<string[]> {
    try {
        const host = window.tintero;
        const raw = await host?.project.getFileContent(fileId);
        if (!raw) return [];

        // ProseMirror JSON only the host can flatten; plain text (or no host, in
        // standalone dev) is used as it comes.
        const text = raw.trim().startsWith('{') && host
            ? await host.convert.toText(JSON.parse(raw))
            : raw;

        return text
            .split(/\n{2,}/)
            .map(p => p.trim())
            .filter(p => p.length > 0)
            .slice(-CONTEXT_PARAGRAPHS);
    } catch (e) {
        console.warn('Full Focus: failed to load file context', e);

        return [];
    }
}

export function useSetupLogic({ onStart, hasSeenIntro, onIntroComplete }: UseSetupLogicProps) {
    const { t } = useTranslation();
    const { settings, updateSetting } = useSettings();

    const [selectedFile, setSelectedFile] = useState<{ id: string, name: string } | null>(null);
    const [duration, setDuration] = useState<number>(10 * 60 * 1000);
    const [customMinutes, setCustomMinutes] = useState<string>('');
    const [isCustomDuration, setIsCustomDuration] = useState(false);
    const [isPreferencesOpen, setIsPreferencesOpen] = useState(false);
    const [currentPhraseIndex, setCurrentPhraseIndex] = useState(-1);
    const [showIntro, setShowIntro] = useState(!hasSeenIntro);
    const [newFileName, setNewFileName] = useState('');
    const [isCreatingNew, setIsCreatingNew] = useState(false);
    const [isStarting, setIsStarting] = useState(false);

    const PHRASES = [
        t('setup.introLine1'),
        t('setup.introLine2'),
        t('setup.introLine3'),
        t('setup.introLine4'),
        t('setup.introLine5'),
        t('setup.introLine6')
    ];

    useEffect(() => {
        if (!showIntro) return;

        if (hasSeenIntro) {
            setShowIntro(false);

            return;
        }

        let isMounted = true;

        const runSequence = async () => {
            await new Promise(r => setTimeout(r, 500));
            if (!isMounted) return;

            setCurrentPhraseIndex(0);

            for (let i = 0; i < PHRASES.length; i++) {
                await new Promise(r => setTimeout(r, 1500));
                if (!isMounted) return;

                if (i < PHRASES.length - 1) {
                    setCurrentPhraseIndex(i + 1);
                }
            }

            await new Promise(r => setTimeout(r, 1000));
            if (!isMounted) return;

            setShowIntro(false);
            onIntroComplete();
        };

        runSequence();

        return () => { isMounted = false; };
        // Runs once: the sequence owns its own lifetime through isMounted
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleCustomDurationChange = (value: string) => {
        setCustomMinutes(value);
        setIsCustomDuration(true);

        const mins = parseInt(value, 10);
        setDuration(!isNaN(mins) && mins > 0 ? mins * 60 * 1000 : 10 * 60 * 1000);
    };

    const selectPresetDuration = (value: number) => {
        setDuration(value);
        setIsCustomDuration(false);
        setCustomMinutes('');
    };

    const handleStart = async () => {
        if (isStarting) return;

        if (isCreatingNew) {
            if (!newFileName.trim()) return;

            onStart('NEW_FILE_PENDING', newFileName.trim(), duration, 'new');

            return;
        }

        if (!selectedFile) return;

        setIsStarting(true);
        const initialContext = await loadFileContext(selectedFile.id);
        setIsStarting(false);

        onStart(selectedFile.id, selectedFile.name, duration, 'append', initialContext);
    };

    const skipIntro = () => {
        setShowIntro(false);
        onIntroComplete();
    };

    const currentPhrase = currentPhraseIndex >= 0 && currentPhraseIndex < PHRASES.length
        ? PHRASES[currentPhraseIndex]
        : '';

    const canStart = isCreatingNew ? !!newFileName.trim() : !!selectedFile;

    return {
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
    };
}
