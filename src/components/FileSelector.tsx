import { useMemo, useState, useEffect } from 'react';
import { FileText, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface FileSelectorProps {
    selectedId?: string | null;
    onSelect: (fileId: string, fileName: string) => void;
}

const ITEMS_PER_PAGE = 5;

export function FileSelector({ selectedId, onSelect }: FileSelectorProps) {
    const { t } = useTranslation();
    const [files, setFiles] = useState<TinteroSDK.FileMetadata[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [currentPage, setCurrentPage] = useState(0);

    useEffect(() => {
        async function load() {
            try {
                if (typeof window.tintero !== 'undefined') {
                    setFiles(await window.tintero.project.getFiles());
                } else {
                    console.warn('Tintero SDK not found, using mock data');
                    setFiles([
                        { id: '1', name: 'Chapter 1', location: 'c1', createdAt: 0, lastModified: 0 },
                        { id: '2', name: 'Chapter 2', location: 'c2', createdAt: 0, lastModified: 0 }
                    ]);
                }
            } catch (e) {
                console.error('Full Focus: failed to load files', e);
            } finally {
                setLoading(false);
            }
        }

        load();
    }, []);

    // A Tintero project can hold dozens of files: search first, then paginate.
    const filteredFiles = useMemo(() => {
        const query = searchQuery.trim().toLowerCase();

        return query ? files.filter(f => f.name.toLowerCase().includes(query)) : files;
    }, [files, searchQuery]);

    const totalPages = Math.max(1, Math.ceil(filteredFiles.length / ITEMS_PER_PAGE));
    const page = Math.min(currentPage, totalPages - 1);
    const paginatedFiles = filteredFiles.slice(page * ITEMS_PER_PAGE, (page + 1) * ITEMS_PER_PAGE);

    if (loading) {
        return <div className="p-4 text-center text-sm text-[var(--text-dim)]">{t('files.loading')}</div>;
    }

    return (
        <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 border border-[var(--border-dim)] px-3 bg-[var(--bg-primary)]">
                <Search className="w-3 h-3 text-[var(--text-dim)] shrink-0" />
                <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setCurrentPage(0);
                    }}
                    placeholder={t('files.search')}
                    className="w-full bg-transparent py-2 text-sm text-[var(--text-main)] placeholder:text-[var(--text-dim)] outline-none"
                />
            </div>

            <div className="flex flex-col gap-1 border border-[var(--border-dim)] p-2 bg-[var(--bg-tertiary)]/20">
                {paginatedFiles.map(file => (
                    <button
                        key={file.id}
                        onClick={() => onSelect(file.id, file.name)}
                        data-testid="file-option"
                        className={`flex items-center gap-3 p-3 text-left transition-colors group ${selectedId === file.id
                            ? 'bg-[var(--accent-soft)] border border-[var(--accent-border)]'
                            : 'border border-transparent hover:bg-[var(--bg-tertiary)]'
                            }`}
                    >
                        <FileText className={`w-4 h-4 shrink-0 ${selectedId === file.id ? 'text-[var(--accent)]' : 'text-[var(--text-dim)] group-hover:text-[var(--accent)]'}`} />
                        <span className="text-sm text-[var(--text-main)] truncate">{file.name}</span>
                    </button>
                ))}

                {filteredFiles.length === 0 && (
                    <div className="text-center p-4 text-[var(--text-dim)] text-sm">{t('files.noFiles')}</div>
                )}
            </div>

            {totalPages > 1 && (
                <div className="flex items-center justify-between text-xs text-[var(--text-dim)]">
                    <button
                        onClick={() => setCurrentPage(p => Math.max(0, p - 1))}
                        disabled={page === 0}
                        className="p-1 disabled:opacity-20 hover:text-[var(--text-main)] transition-colors"
                    >
                        <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="font-mono">{t('files.page', { current: page + 1, total: totalPages })}</span>
                    <button
                        onClick={() => setCurrentPage(p => Math.min(totalPages - 1, p + 1))}
                        disabled={page >= totalPages - 1}
                        className="p-1 disabled:opacity-20 hover:text-[var(--text-main)] transition-colors"
                    >
                        <ChevronRight className="w-4 h-4" />
                    </button>
                </div>
            )}
        </div>
    );
}
