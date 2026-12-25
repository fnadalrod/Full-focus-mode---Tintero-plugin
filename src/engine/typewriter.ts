import type { WritingState } from './stats';

/** What the UI needs to render: the rest of WritingState lives in refs. */
export type RenderState = Omit<WritingState, 'wordTimestamps' | 'pauses'>;

export type BackspaceMode = 'within-word' | 'disabled';

export interface InputResult {
    /** null when the input was rejected (a forbidden deletion) */
    next: RenderState | null;
    /** Text the native field must be set to, if it has to be corrected */
    fieldText: string | null;
    /** Words gained (or lost) by this input, for the timestamps ledger */
    wordsAdded: number;
}

export const countWords = (s: string) => s.trim().split(/\s+/).filter(w => w.length > 0).length;

export function makeInitialState(initialContext?: string[]): RenderState {
    return {
        pastContext: initialContext || [],
        paragraphs: [],
        accumulatedWordCount: 0,
        currentLine: '',
        pendingSentences: [],
        cursorPosition: 0,
        sessionStart: Date.now(),
        lastKeystroke: Date.now(),
    };
}

/**
 * The typewriter rule, as a pure function: given the previous state and the
 * whole content of the capture field, work out the new state.
 *
 * The field is read in full (not just its last character) because more than one
 * character can arrive at once — fast typing, paste, autocomplete or an IME
 * composition — and reading only the last one silently dropped the rest.
 *
 * Closing a sentence (a `.`) moves it to `pendingSentences`; a newline closes
 * the paragraph. Both cases shorten the active line, which is why the caller
 * may have to write `fieldText` back into the field.
 */
/**
 * Splits a line into the sentences it has closed plus the rest still being
 * written. A '.' closes a sentence only when something already follows it (as
 * the last character the writer may still be typing an ellipsis), consecutive
 * dots count as one terminator, and a dot between digits ("3.5") is never a
 * full stop — splitting there used to turn "3.5" into "3. 5" in the saved text.
 */
export function splitSentences(line: string): { sentences: string[]; rest: string } {
    const sentences: string[] = [];
    let start = 0;

    for (let i = 0; i < line.length; i++) {
        if (line[i] !== '.') continue;

        let end = i;
        while (end + 1 < line.length && line[end + 1] === '.') end++;

        const next = line[end + 1];
        if (next === undefined) break; // still typing: nothing closed yet

        const prev = line[i - 1];

        if (prev !== undefined && /\d/.test(prev) && /\d/.test(next)) {
            i = end;
            continue;
        }

        sentences.push(line.slice(start, end + 1));
        start = end + 1;
        i = end;
    }

    return { sentences, rest: line.slice(start) };
}

export function applyInput(
    prev: RenderState,
    text: string,
    backspaceMode: BackspaceMode,
    now: number
): InputResult {
    if (text.length < prev.currentLine.length) {
        const removed = prev.currentLine.slice(text.length);

        // Deleting is allowed only from the end of the line (`startsWith`, so a
        // select-all-and-retype can't wipe the line) and only inside the word
        // being typed (no whitespace in what disappears, so a word already
        // finished is never reachable).
        const allowed = backspaceMode === 'within-word'
            && prev.currentLine.startsWith(text)
            && !/\s/.test(removed);

        if (!allowed) {
            return { next: null, fieldText: prev.currentLine, wordsAdded: 0 };
        }
    }

    let newCurrentLine = text;
    // Only allocate new arrays when they actually change
    let paragraphs = prev.paragraphs;
    let pendingSentences = prev.pendingSentences;
    let accumulatedWordCount = prev.accumulatedWordCount;
    let paragraphsChanged = false;
    let pendingChanged = false;

    const parts = text.split('\n');

    for (let i = 0; i < parts.length; i++) {
        const { sentences, rest } = splitSentences(parts[i]);

        if (sentences.length > 0) {
            if (!pendingChanged) {
                pendingSentences = [...prev.pendingSentences];
                pendingChanged = true;
            }

            for (const sentence of sentences) {
                pendingSentences.push(sentence);
                accumulatedWordCount += countWords(sentence);
            }
        }

        if (i < parts.length - 1) {
            // trim each piece: a sentence split leaves the remainder starting
            // with the space the writer typed, and joining with ' ' doubled it
            const completeParagraph = [...pendingSentences, rest]
                .map(s => s.trim())
                .filter(s => s.length > 0)
                .join(' ');

            if (completeParagraph) {
                if (!paragraphsChanged) {
                    paragraphs = [...prev.paragraphs];
                    paragraphsChanged = true;
                }
                paragraphs.push(completeParagraph);
            }

            accumulatedWordCount += countWords(rest);
            pendingSentences = [];
            pendingChanged = true;
        } else {
            newCurrentLine = rest;
        }
    }

    const prevTotalWords = prev.accumulatedWordCount + countWords(prev.currentLine);
    const newTotalWords = accumulatedWordCount + countWords(newCurrentLine);

    return {
        next: {
            ...prev,
            paragraphs,
            pendingSentences,
            accumulatedWordCount,
            currentLine: newCurrentLine,
            cursorPosition: newCurrentLine.length,
            lastKeystroke: now,
        },
        // The active line was cut short by a split: the field has to follow
        fieldText: newCurrentLine !== text ? newCurrentLine : null,
        wordsAdded: newTotalWords - prevTotalWords,
    };
}
