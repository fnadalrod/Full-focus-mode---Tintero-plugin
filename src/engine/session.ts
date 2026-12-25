export type SprintPhase = 'setup' | 'countdown' | 'writing' | 'results' | 'history';

export interface WritingSession {
    id: string;
    fileId: string;
    fileName: string;
    durationTarget: number;
    mode: 'append' | 'new';
    startTime: number;
    /** Last paragraphs of the target file, shown faded as context */
    initialContext?: string[];
}
