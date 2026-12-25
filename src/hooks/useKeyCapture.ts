import { useEffect, useCallback, useState, useRef } from 'react';
import type { WritingState } from '../engine/stats';
import { applyInput, makeInitialState, type RenderState } from '../engine/typewriter';

export type { RenderState };

interface KeyCaptureProps {
    isActive: boolean;
    backspaceMode: 'within-word' | 'disabled';
    onUpdate?: (state: WritingState) => void;
    onActivity: () => void;
    initialContext?: string[];
}

const PAUSE_THRESHOLD_MS = 3000;

// Stable style — lives outside so it's never recreated
const inputStyle: React.CSSProperties = {
    position: 'absolute',
    opacity: 0,
    top: 0,
    left: 0,
    height: '100%',
    width: '100%',
    zIndex: 10,
    resize: 'none',
    border: 'none',
    cursor: 'text',
};

export function useKeyCapture({ isActive, backspaceMode, onUpdate, onActivity, initialContext }: KeyCaptureProps) {
    const [state, setState] = useState<RenderState>(() => makeInitialState(initialContext));

    // These grow with every word/pause but are only needed at session end — keep out of state
    const wordTimestampsRef = useRef<number[]>([]);
    const pausesRef = useRef<number[]>([]);
    const inputRef = useRef<HTMLTextAreaElement>(null);

    // Mirror of state in a ref so getFullState stays stable and doesn't cascade dep changes
    const stateRef = useRef(state);
    stateRef.current = state;

    const getFullState = useCallback((): WritingState => ({
        ...stateRef.current,
        wordTimestamps: wordTimestampsRef.current,
        pauses: pausesRef.current,
    }), []); // stable — reads from refs, no deps needed

    useEffect(() => {
        if (isActive) {
            const initial = makeInitialState(initialContext);
            setState(initial);
            stateRef.current = initial;
            wordTimestampsRef.current = [];
            pausesRef.current = [];

            if (inputRef.current) {
                inputRef.current.value = '';
                inputRef.current.focus();
            }
        }
        // initialContext is captured once per activation on purpose
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isActive]);

    useEffect(() => {
        if (!isActive) return;

        const interval = setInterval(() => {
            if (inputRef.current && document.activeElement !== inputRef.current) {
                inputRef.current.focus();
            }
        }, 500);

        return () => clearInterval(interval);
    }, [isActive]);

    // The field is UNCONTROLLED (no `value` prop): we diff its whole content in
    // engine/typewriter.ts and only write back to it when a line was split or a
    // deletion was rejected.
    const handleChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
        if (!isActive) return;
        onActivity();

        const prev = stateRef.current;
        const now = Date.now();

        if (now - prev.lastKeystroke > PAUSE_THRESHOLD_MS) {
            pausesRef.current.push(now);
        }

        const { next, fieldText, wordsAdded } = applyInput(prev, e.target.value, backspaceMode, now);

        if (fieldText !== null && inputRef.current) {
            inputRef.current.value = fieldText;
        }

        if (!next) return; // rejected deletion: the field was already reverted

        // Word timestamps live in a ref: one entry per word, no state cost
        if (wordsAdded > 0) {
            for (let k = 0; k < wordsAdded; k++) wordTimestampsRef.current.push(now);
        } else if (wordsAdded < 0) {
            wordTimestampsRef.current.splice(wordTimestampsRef.current.length + wordsAdded, -wordsAdded);
        }

        stateRef.current = next;
        setState(next);
    }, [isActive, onActivity, backspaceMode]);

    // Undo/redo and cut would rewrite the field behind the diff's back (an undo
    // that re-adds text looks like legitimate typing), so they never reach it.
    const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (!isActive) return;
        onActivity();

        const mod = e.metaKey || e.ctrlKey;
        if (mod && ['z', 'y', 'x'].includes(e.key.toLowerCase())) {
            e.preventDefault();
        }
    }, [isActive, onActivity]);

    // Only notify external listeners if they opted in — avoids full-state construction on every keystroke
    useEffect(() => {
        if (isActive && onUpdate) {
            onUpdate(getFullState());
        }
    }, [state, isActive, onUpdate, getFullState]);

    return {
        state,
        getFullState,
        inputProps: {
            ref: inputRef,
            onChange: handleChange,
            onKeyDown: handleKeyDown,
            autoCapitalize: 'none' as const,
            autoComplete: 'off' as const,
            autoCorrect: 'off',
            spellCheck: false,
            style: inputStyle,
        }
    };
}
