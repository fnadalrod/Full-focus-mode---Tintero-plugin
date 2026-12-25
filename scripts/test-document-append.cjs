/**
 * Tests for the append path — the one place where a bug costs the user their
 * chapter. Run through the compiled engine, no DOM involved.
 */
const {
    parseDocument,
    appendToDocument,
    serializeDocument,
    toPmDoc,
    AppendError,
} = require('../node_modules/.tmp/document-append.cjs');

let failures = 0;

function check(name, actual, expected) {
    const a = JSON.stringify(actual);
    const e = JSON.stringify(expected);

    if (a === e) {
        console.log(`  ok   ${name}`);
    } else {
        failures++;
        console.log(`  FAIL ${name}\n       expected ${e}\n       actual   ${a}`);
    }
}

function throws(name, fn, type) {
    try {
        fn();
        failures++;
        console.log(`  FAIL ${name}\n       expected it to throw, it returned`);
    } catch (e) {
        if (type && !(e instanceof type)) {
            failures++;
            console.log(`  FAIL ${name}\n       wrong error type: ${e.constructor.name}`);
        } else {
            console.log(`  ok   ${name}`);
        }
    }
}

const sprint = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Nuevo' }] }] };
const p = text => ({ type: 'paragraph', content: [{ type: 'text', text }] });

// ── parseDocument only accepts something it is sure about ──
check('parses a ProseMirror doc', parseDocument('{"type":"doc","content":[]}'), { type: 'doc', content: [] });
check('rejects null', parseDocument(null), null);
check('rejects empty string', parseDocument(''), null);
check('rejects plain text', parseDocument('Erase una vez'), null);
check('rejects broken JSON', parseDocument('{"type":"doc",'), null);
check('rejects a JSON array', parseDocument('[1,2]'), null);
check('rejects a non-doc node', parseDocument('{"type":"paragraph"}'), null);
check('rejects content that is not an array', parseDocument('{"type":"doc","content":"x"}'), null);

// ── the existing document survives the append byte for byte ──
const rich = {
    type: 'doc',
    content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Capitulo' }] },
        { type: 'table', content: [{ type: 'tableRow', content: [] }] },
        { type: 'blockquote', content: [p('cita')] },
        { type: 'paragraph', content: [{ type: 'text', text: 'negrita', marks: [{ type: 'bold' }] }] },
        { type: 'sceneMarker', attrs: { id: 'abc' } },
    ],
};
const richBefore = JSON.stringify(rich);
const merged = appendToDocument(rich, sprint);

check('every existing node is kept, in order', merged.content.slice(0, 5), rich.content);
check('the sprint goes last', merged.content[5], sprint.content[0]);
check('node count is existing + sprint', merged.content.length, 6);
check('the input document is not mutated', JSON.stringify(rich), richBefore);

// ── a fresh file's empty paragraph does not leave a blank line ──
check(
    'trailing empty paragraph is dropped',
    appendToDocument({ type: 'doc', content: [{ type: 'paragraph' }] }, sprint).content,
    sprint.content
);
check(
    'several trailing empty paragraphs are dropped',
    appendToDocument({ type: 'doc', content: [p('texto'), { type: 'paragraph' }, { type: 'paragraph', content: [] }] }, sprint).content,
    [p('texto'), sprint.content[0]]
);
check(
    'an empty paragraph in the MIDDLE is kept (it is the writer\'s blank line)',
    appendToDocument({ type: 'doc', content: [p('a'), { type: 'paragraph' }, p('b')] }, sprint).content,
    [p('a'), { type: 'paragraph' }, p('b'), sprint.content[0]]
);
check(
    'a paragraph with attrs is not treated as empty',
    appendToDocument({ type: 'doc', content: [{ type: 'paragraph', attrs: { align: 'center' } }] }, sprint).content.length,
    2
);
check('a doc with no content key still appends', appendToDocument({ type: 'doc' }, sprint).content, sprint.content);
check('unknown top-level doc fields are preserved', appendToDocument({ type: 'doc', content: [], docVersion: 7 }, sprint).docVersion, 7);

// ── refuses to rewrite a file for nothing ──
throws('empty sprint is refused', () => appendToDocument(rich, { type: 'doc', content: [] }), AppendError);
throws('sprint with no content key is refused', () => appendToDocument(rich, { type: 'doc' }), AppendError);

// ── serializeDocument is the last gate before the host writes to disk ──
check('serializes and parses back', !!parseDocument(serializeDocument(merged)), true);
throws('a doc that cannot serialize is refused', () => {
    const cyclic = { type: 'doc', content: [] };
    cyclic.content.push(cyclic);

    return serializeDocument(cyclic);
});
check('toPmDoc tolerates undefined', toPmDoc(undefined), {});

console.log(failures ? `\n${failures} FAILURES` : '\nall green');
process.exit(failures ? 1 : 0);
