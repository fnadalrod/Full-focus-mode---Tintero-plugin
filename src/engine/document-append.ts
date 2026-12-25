/**
 * Appending a sprint to an existing Tintero file.
 *
 * The naive way — `convert.toHtml(existing) + ourHtml` back through
 * `convert.fromHtml()` — rewrites the **whole** chapter from an HTML round
 * trip. The host's converter only speaks headings, paragraphs, lists, bold,
 * italic, links and images, so everything else in the document (tables,
 * blockquotes, code blocks, highlights, scene markers, any custom node) is
 * silently destroyed on every save. A sprint must only ever *add* nodes.
 *
 * So the sprint is converted on its own and its nodes are concatenated onto
 * the parsed existing document, which is never re-parsed or re-serialized
 * through HTML.
 */

export interface PmNode {
    type?: string;
    content?: unknown[];
    attrs?: Record<string, unknown>;
    marks?: unknown[];
}

export interface PmDoc {
    type?: string;
    content?: unknown[];
}

/**
 * The host's `ProseMirrorDocument` and ours describe the same JSON; this keeps
 * the cast in one place instead of sprinkling `as unknown as` at every call.
 */
export function toPmDoc(doc: unknown): PmDoc {
    return (doc ?? {}) as PmDoc;
}

/**
 * Parses what `project.getFileContent()` returned, and only accepts something
 * we are sure is a ProseMirror document — anything else falls back to the
 * legacy path instead of being appended to blindly.
 */
export function parseDocument(raw: string | null | undefined): PmDoc | null {
    if (typeof raw !== 'string' || !raw.trim().startsWith('{')) return null;

    let parsed: unknown;

    try {
        parsed = JSON.parse(raw);
    } catch {
        return null;
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;

    const doc = parsed as PmDoc;

    if (doc.type !== 'doc') return null;
    if (doc.content !== undefined && !Array.isArray(doc.content)) return null;

    return doc;
}

/** A `<p>` with nothing in it: what an untouched Tintero file holds. */
function isEmptyParagraph(node: unknown): boolean {
    if (!node || typeof node !== 'object') return false;

    const n = node as PmNode;

    return n.type === 'paragraph'
        && (n.content === undefined || (Array.isArray(n.content) && n.content.length === 0))
        && n.attrs === undefined
        && n.marks === undefined;
}

export class AppendError extends Error { }

/**
 * Concatenates the sprint's nodes onto the existing document.
 *
 * Trailing empty paragraphs of the existing document are dropped (otherwise a
 * sprint on a fresh file always starts one blank line down, and each sprint
 * leaves another gap). Nothing else of the existing content is touched: the
 * nodes come out of the append byte-identical to how they went in.
 */
export function appendToDocument(existing: PmDoc, sprint: PmDoc): PmDoc {
    const sprintNodes = Array.isArray(sprint?.content) ? sprint.content : [];

    if (sprintNodes.length === 0) {
        throw new AppendError('the converted sprint has no nodes: refusing to rewrite the file for nothing');
    }

    const existingNodes = Array.isArray(existing.content) ? existing.content : [];
    let keep = existingNodes.length;

    while (keep > 0 && isEmptyParagraph(existingNodes[keep - 1])) keep--;

    const kept = existingNodes.slice(0, keep);
    const result: PmDoc = { ...existing, content: [...kept, ...sprintNodes] };

    // An append can only ever grow the document. If this does not hold, the
    // code above is wrong and the user's chapter is one `updateFileContent`
    // away from being truncated — so it is checked, not assumed.
    if ((result.content?.length ?? 0) < kept.length + sprintNodes.length) {
        throw new AppendError('append produced fewer nodes than it was given');
    }

    return result;
}

/**
 * Last gate before `updateFileContent()`: the host writes to disk *before*
 * parsing, so whatever is handed over must already be known-serializable and
 * known-parseable. A plugin bug here lands as a corrupt chapter.
 */
export function serializeDocument(doc: PmDoc): string {
    const json = JSON.stringify(doc);

    if (typeof json !== 'string' || !json.startsWith('{')) {
        throw new AppendError('the document did not serialize to a JSON object');
    }

    const reparsed = parseDocument(json);

    if (!reparsed) {
        throw new AppendError('the serialized document does not parse back as a ProseMirror document');
    }

    return json;
}
