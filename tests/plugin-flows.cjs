/**
 * End-to-end checks of the plugin against a fake Tintero host (tests/fake-host.cjs).
 *
 * It drives the real built bundle (`dist/plugin.js`) in Chromium with real key
 * presses, so what it exercises is what the host would run: the keyboard
 * capture, the phases, and the writes that reach the project. Assertions read
 * the fake host's state afterwards (files written, storage, notifications,
 * sidebar/fullscreen calls).
 *
 * Run: npm run test:e2e  (needs `npm run build` first; the npm script does it)
 */

const { chromium } = require('playwright');
const { buildHostPage, DARK_THEME, LIGHT_THEME } = require('./fake-host.cjs');

// ── tiny assertion helpers ───────────────────────────────────────────────────

let failures = 0;
let checks = 0;

function check(name, actual, expected) {
    checks++;
    const a = JSON.stringify(actual);
    const e = JSON.stringify(expected);

    if (a !== e) {
        failures++;
        console.log(`FAIL ${name}\n  expected ${e}\n  actual   ${a}`);
    } else {
        console.log(`ok   ${name}`);
    }
}

function checkThat(name, condition, detail) {
    checks++;

    if (!condition) {
        failures++;
        console.log(`FAIL ${name}${detail ? `\n  ${detail}` : ''}`);
    } else {
        console.log(`ok   ${name}`);
    }
}

// ── fixtures ─────────────────────────────────────────────────────────────────

const pmDoc = (...paragraphs) => JSON.stringify({
    type: 'doc',
    content: paragraphs.map(text => ({ type: 'paragraph', content: [{ type: 'text', text }] })),
});

const SEEN_INTRO = { fullFocusSeenIntro: true };

function manyFiles(n) {
    return Array.from({ length: n }, (_, i) => ({
        id: `f${i + 1}`,
        name: `Capitulo ${i + 1}`,
        location: `c${i + 1}`,
        createdAt: 0,
        lastModified: 0,
    }));
}

async function openPlugin(browser, opts = {}) {
    const page = await browser.newPage({ viewport: { width: 1000, height: 820 } });
    const errors = [];

    const note = (text) => {
        errors.push(text);
        // printed as they happen: a crashed wait is usually explained by one of these
        console.error(`   [page] ${text}`);
    };

    page.on('pageerror', e => note(e.message));
    page.on('console', m => {
        if (m.type() === 'error') note(m.text());
    });

    await page.setContent(buildHostPage(opts), { waitUntil: 'load' });
    await page.waitForSelector('#plugin-root *', { timeout: 10000 });

    return { page, errors };
}

const hostState = page => page.evaluate(() => window.__host.state);
const callNames = page => page.evaluate(() => window.__host.state.calls.map(c => c.name));

/** Picks a file, starts the sprint and waits for the writing phase. */
async function startSprint(page, fileName) {
    if (fileName) {
        await page.getByTestId('file-option').filter({ hasText: fileName }).first().click();
    }

    await page.getByTestId('begin-session').click();
    // The countdown is 3-2-1 plus a beat; the STOP button only exists while writing
    await page.getByTestId('stop-session').waitFor({ timeout: 15000 });
}

const activeLine = page => page.getByTestId('active-line').innerText();

// ── the flows ────────────────────────────────────────────────────────────────

async function testSetupLanguageAndSearch(browser) {
    console.log('\n— Setup: host language, file search and pagination');
    const { page, errors } = await openPlugin(browser, {
        files: manyFiles(7),
        storage: SEEN_INTRO,
        language: 'es',
    });

    const title = await page.locator('h1').first().innerText();
    check('UI in the host language', title, 'MODO FULL FOCUS');

    const theme = await page.evaluate(() => document.documentElement.dataset.theme);
    check('dark host → dark fallbacks', theme, 'dark');

    check('paginated file list', await page.getByTestId('file-option').count(), 5);

    await page.getByPlaceholder('Buscar ficheros...').fill('tulo 7');
    check('search filters the list', await page.getByTestId('file-option').count(), 1);

    await page.getByPlaceholder('Buscar ficheros...').fill('');
    check('clearing the search restores it', await page.getByTestId('file-option').count(), 5);

    check('no page errors', errors, []);
    await page.close();
}

async function testThemeFollowsHost(browser) {
    console.log('\n— Theme: follows the host, including a live switch');
    const { page } = await openPlugin(browser, { files: manyFiles(1), storage: SEEN_INTRO, light: true });

    check('light host → light fallbacks',
        await page.evaluate(() => document.documentElement.dataset.theme), 'light');

    const bg = await page.evaluate(() =>
        getComputedStyle(document.body).backgroundColor);
    checkThat('light host → light background', bg === 'rgb(246, 241, 231)', `background was ${bg}`);

    // The host announces a theme change by postMessage while the panel is open
    await page.evaluate(dark => window.__host.applyTheme(dark), DARK_THEME);
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark', null, { timeout: 5000 })
        .catch(() => { });

    check('theme-update is picked up',
        await page.evaluate(() => document.documentElement.dataset.theme), 'dark');

    await page.close();
}

async function testIntro(browser) {
    console.log('\n— Intro: shows once and remembers');
    const { page } = await openPlugin(browser, { files: manyFiles(1), language: 'es' });

    await page.getByText('LAS REGLAS SON SIMPLES.').waitFor({ timeout: 5000 });
    check('intro plays on first run', true, true);

    await page.locator('h1').first().click(); // click anywhere skips
    await page.getByTestId('begin-session').waitFor({ timeout: 5000 });

    const state = await hostState(page);
    check('intro is remembered in storage', state.storage.fullFocusSeenIntro, true);

    await page.close();
}

async function testWriteAndSave(browser) {
    console.log('\n— Writing → save: context, fast typing, paragraphs, append to the file');
    const { page, errors } = await openPlugin(browser, {
        files: manyFiles(2),
        fileContent: { f1: pmDoc('Un parrafo que ya estaba escrito.') },
        storage: SEEN_INTRO,
    });

    await startSprint(page, 'Capitulo 1');

    const calls = await callNames(page);
    check('countdown asks for immersive mode once',
        calls.filter(n => n === 'ui.hideSidebar').length, 1);
    check('countdown toggles fullscreen once',
        calls.filter(n => n === 'ui.toggleFullscreen').length, 1);

    const past = await page.getByTestId('past-lines').innerText();
    checkThat('the file\'s last paragraph shows as context',
        past.includes('Un parrafo que ya estaba escrito.'), `past lines were: ${past}`);

    // Real keystrokes, no delay: this is what used to drop characters
    await page.keyboard.type('Escribo muy rapido y no se pierde ni una letra', { delay: 0 });
    check('nothing is lost typing fast', await activeLine(page), 'Escribo muy rapido y no se pierde ni una letra');

    await page.keyboard.press('Enter');
    // A paste arrives as one single input event
    await page.keyboard.insertText('Segundo parrafo pegado de golpe.');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Y la ultima linea', { delay: 0 });

    const words = await page.getByTestId('hud-words').innerText();
    check('word count counts words, not characters', words, '19 words');

    await page.keyboard.press('Escape');
    await page.getByTestId('save-session').waitFor({ timeout: 10000 });

    check('the host UI is restored when the sprint ends',
        (await callNames(page)).includes('ui.showSidebar'), true);

    await page.getByTestId('save-session').click();
    await page.getByTestId('begin-session').waitFor({ timeout: 10000 });

    const state = await hostState(page);

    check('the file was updated once', state.updatedFiles.length, 1);

    const saved = JSON.parse(state.updatedFiles[0].content);
    const paragraphs = saved.content.map(n => (n.content || []).map(l => l.text).join(''));

    check('the sprint is appended after what was there', paragraphs, [
        'Un parrafo que ya estaba escrito.',
        'Escribo muy rapido y no se pierde ni una letra',
        'Segundo parrafo pegado de golpe.',
        'Y la ultima linea',
    ]);

    const history = state.storage.sprintHistory;
    check('the session is in the history', history.length, 1);
    check('history keeps the word count', history[0].totalWords, 19);
    checkThat('the countdown is not counted as writing time',
        history[0].duration < 4000, `duration was ${history[0].duration}ms`);
    check('not marked as discarded', !!history[0].discarded, false);

    check('no page errors', errors, []);
    await page.close();
}

async function testBackspacePolicy(browser) {
    console.log('\n— Backspace: blocked by default, within the word when allowed');

    const blocked = await openPlugin(browser, {
        files: manyFiles(1),
        storage: SEEN_INTRO,
    });
    await startSprint(blocked.page, 'Capitulo 1');
    await blocked.page.keyboard.type('hola mundo', { delay: 0 });
    await blocked.page.keyboard.press('Backspace');
    await blocked.page.keyboard.press('Backspace');
    await blocked.page.keyboard.press('Backspace');
    check('backspace does nothing by default', await activeLine(blocked.page), 'hola mundo');
    await blocked.page.close();

    const allowed = await openPlugin(browser, {
        files: manyFiles(1),
        storage: { ...SEEN_INTRO, fullFocusSettings: { showBackground: true, showQuotes: true, showTimer: true, allowBackspace: true } },
    });
    await startSprint(allowed.page, 'Capitulo 1');
    await allowed.page.keyboard.type('hola mundo', { delay: 0 });

    for (let i = 0; i < 5; i++) await allowed.page.keyboard.press('Backspace');
    check('deletes inside the current word', await activeLine(allowed.page), 'hola ');

    // the trailing space is the wall: the word before it is untouchable
    for (let i = 0; i < 3; i++) await allowed.page.keyboard.press('Backspace');
    check('stops at the word boundary', await activeLine(allowed.page), 'hola ');
    await allowed.page.close();
}

async function testNewFileCollision(browser) {
    console.log('\n— New file: never overwrites an existing name');
    const { page } = await openPlugin(browser, {
        files: [{ id: 'f1', name: 'Relato', location: 'r', createdAt: 0, lastModified: 0 }],
        storage: SEEN_INTRO,
    });

    await page.getByText('CREATE NEW').click();
    await page.getByPlaceholder('Enter file name...').fill('Relato');
    await startSprint(page);

    await page.keyboard.type('Texto del relato nuevo.', { delay: 0 });
    await page.keyboard.press('Escape');
    await page.getByTestId('save-session').click();
    await page.getByTestId('begin-session').waitFor({ timeout: 10000 });

    const state = await hostState(page);
    check('a new file was created', state.addedFiles.length, 1);
    check('the existing name is not reused', state.addedFiles[0].name, 'Relato-1');
    check('nothing was written over the existing file', state.updatedFiles.length, 0);

    await page.close();
}

async function testDiscardKeepsHistory(browser) {
    console.log('\n— Discard: confirms, leaves the file alone, keeps the text recoverable');
    const { page } = await openPlugin(browser, {
        files: manyFiles(1),
        fileContent: { f1: pmDoc('Intacto.') },
        storage: SEEN_INTRO,
        language: 'es',
    });

    await startSprint(page, 'Capitulo 1');
    await page.keyboard.type('Esto se va a descartar pero no se pierde', { delay: 0 });
    await page.keyboard.press('Escape');

    const discard = page.getByTestId('discard-session');
    await discard.waitFor({ timeout: 10000 });
    check('discard starts unarmed', (await discard.innerText()).trim(), 'DESCARTAR');

    await discard.click();
    check('first click asks for confirmation', (await discard.innerText()).trim(), 'SÍ, DESCARTAR');

    await discard.click();
    await page.getByTestId('begin-session').waitFor({ timeout: 10000 });

    const state = await hostState(page);
    check('the file was not touched', state.updatedFiles.length, 0);
    check('the file keeps its content', JSON.parse(state.fileContent.f1).content.length, 1);

    const history = state.storage.sprintHistory;
    check('the discarded session is archived', history.length, 1);
    check('and marked as discarded', history[0].discarded, true);
    check('with its text', history[0].currentLine, 'Esto se va a descartar pero no se pierde');

    // And it is reachable from the history screen
    await page.getByTestId('open-history').click();
    await page.getByTestId('history-card').waitFor({ timeout: 5000 });

    const card = await page.getByTestId('history-card').innerText();
    checkThat('the history marks it as discarded', card.includes('DESCARTADA'), `card was: ${card}`);

    await page.getByTestId('history-card').click();
    const copy = page.getByTestId('copy-session');
    await copy.waitFor({ timeout: 5000 });
    check('the text can be copied back', (await copy.innerText()).trim(), 'COPIAR TEXTO');

    await page.close();
}

async function testSentenceSplitting(browser) {
    console.log('\n— Typewriter: sentences, decimals and ellipsis in a real session');
    const { page } = await openPlugin(browser, { files: manyFiles(1), storage: SEEN_INTRO });

    await startSprint(page, 'Capitulo 1');
    await page.keyboard.type('Cuesta 3.5 euros. Dudaba... y siguio', { delay: 0 });

    const past = await page.getByTestId('past-lines').innerText();
    checkThat('the decimal did not close a sentence',
        past.includes('Cuesta 3.5 euros.'), `past lines were: ${past}`);
    checkThat('the ellipsis closed one',
        past.includes('Dudaba...'), `past lines were: ${past}`);
    check('the rest stays on the active line', (await activeLine(page)).trim(), 'y siguio');

    await page.keyboard.press('Escape');
    await page.getByTestId('save-session').click();
    await page.getByTestId('begin-session').waitFor({ timeout: 10000 });

    const state = await hostState(page);
    const saved = JSON.parse(state.updatedFiles[0].content);
    const text = saved.content.map(n => (n.content || []).map(l => l.text).join('')).join('\n');

    check('the saved text keeps the decimal intact', text, 'Cuesta 3.5 euros. Dudaba... y siguio');

    await page.close();
}


// ── the append must only ever add ────────────────────────────────────────────

/**
 * A chapter with nodes the host's HTML converter cannot express. The old
 * implementation ran the whole document through toHtml → fromHtml, so these
 * came back as empty paragraphs: the sprint silently ate the chapter.
 */
const RICH_DOC = JSON.stringify({
    type: 'doc',
    content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Capitulo uno' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Habia una vez.' }] },
        { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [] }] }] },
        { type: 'blockquote', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'una cita' }] }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'en negrita', marks: [{ type: 'bold' }] }] },
    ],
});

async function testAppendPreservesRichNodes(browser) {
    console.log('\n— Save: appending never rewrites the existing document');
    const { page, errors } = await openPlugin(browser, {
        files: manyFiles(1),
        fileContent: { f1: RICH_DOC },
        storage: SEEN_INTRO,
    });

    await startSprint(page, 'Capitulo 1');
    await page.keyboard.type('Lo nuevo de hoy.\n', { delay: 0 });
    await page.keyboard.press('Escape');
    await page.getByTestId('save-session').click();
    await page.getByTestId('begin-session').waitFor({ timeout: 10000 });

    const state = await hostState(page);
    check('the file was written once', state.updatedFiles.length, 1);

    const written = JSON.parse(state.updatedFiles[0].content);
    const before = JSON.parse(RICH_DOC).content;

    check('every pre-existing node survives byte for byte',
        written.content.slice(0, before.length), before);
    check('the sprint was appended at the end', written.content.length, before.length + 1);
    check('and it is the sprint text',
        written.content[before.length].content[0].text, 'Lo nuevo de hoy.');

    check('no page errors', errors, []);
    await page.close();
}

async function testEmptyReadIsRefused(browser) {
    console.log('\n— Save: a file that reads back empty is never overwritten');
    const { page } = await openPlugin(browser, {
        files: manyFiles(1),
        fileContent: { f1: RICH_DOC },
        storage: SEEN_INTRO,
    });

    await startSprint(page, 'Capitulo 1');
    await page.keyboard.type('Texto del sprint.\n', { delay: 0 });

    // The read now comes back empty although Setup found text in this very file
    await page.evaluate(() => { window.__host.state.fileContent.f1 = ''; });

    await page.keyboard.press('Escape');
    await page.getByTestId('save-session').click();
    await page.waitForFunction(
        () => window.__host.state.notifications.some(n => n.type === 'error'),
        null, { timeout: 10000 }
    ).catch(() => { });

    const state = await hostState(page);
    check('nothing was written', state.updatedFiles.length, 0);
    checkThat('the writer is told the save was refused',
        state.notifications.some(n => n.type === 'error'),
        `notifications were ${JSON.stringify(state.notifications)}`);
    checkThat('the sprint is still on screen to retry or copy',
        await page.getByTestId('save-session').isVisible(), 'Results was left');

    await page.close();
}

async function testOpenInEditorWarns(browser) {
    console.log('\n— Save: warns before clobbering a file open in the editor');
    const { page } = await openPlugin(browser, {
        files: manyFiles(1),
        fileContent: { f1: pmDoc('Ya escrito.') },
        storage: SEEN_INTRO,
        openInEditor: ['f1'],
    });

    await startSprint(page, 'Capitulo 1');
    await page.keyboard.type('Mas texto.\n', { delay: 0 });
    await page.keyboard.press('Escape');

    await page.getByTestId('save-session').click();
    await page.waitForFunction(
        () => window.__host.state.notifications.some(n => n.type === 'error'),
        null, { timeout: 10000 }
    ).catch(() => { });

    let state = await hostState(page);
    check('the first click writes nothing', state.updatedFiles.length, 0);
    checkThat('it warns that the file is open',
        state.notifications.some(n => n.type === 'error' && /editor/i.test(n.msg)),
        `notifications were ${JSON.stringify(state.notifications)}`);

    // A second click is the writer saying they know: it goes through
    await page.getByTestId('save-session').click();
    await page.getByTestId('begin-session').waitFor({ timeout: 10000 });

    state = await hostState(page);
    check('the second click appends', state.updatedFiles.length, 1);
    check('and it did append, not replace',
        JSON.parse(state.updatedFiles[0].content).content.length, 2);

    await page.close();
}

async function testDoubleClickSavesOnce(browser) {
    console.log('\n— Save: a double click cannot append twice or lose a sprint');
    const { page } = await openPlugin(browser, {
        files: manyFiles(1),
        fileContent: { f1: pmDoc('Parrafo previo.') },
        storage: SEEN_INTRO,
    });

    await startSprint(page, 'Capitulo 1');
    await page.keyboard.type('Una sola vez.\n', { delay: 0 });
    await page.keyboard.press('Escape');

    await page.getByTestId('save-session').dblclick();
    await page.getByTestId('begin-session').waitFor({ timeout: 10000 });

    const state = await hostState(page);
    check('exactly one write', state.updatedFiles.length, 1);

    const written = JSON.parse(state.fileContent.f1);
    check('the file holds the old paragraph plus one sprint', written.content.length, 2);
    check('one history entry, not two', state.storage.sprintHistory.length, 1);

    await page.close();
}

async function testHistoryIsCapped(browser) {
    console.log('\n— History: bounded, and a write does not drop other sessions');
    const old = Array.from({ length: 60 }, (_, i) => ({
        fileId: 'f1', fileName: 'Capitulo 1', date: i + 1, duration: 1000,
        timePoints: [], totalWords: i, avgWPM: 0, peakWPM: 0, pauseCount: 0,
        longestStreak: 0, paragraphCount: 0, avgSentenceLength: 0,
        paragraphs: [`sesion ${i}`], currentLine: '', pendingSentences: [],
    }));

    const { page } = await openPlugin(browser, {
        files: manyFiles(1),
        fileContent: { f1: pmDoc('Previo.') },
        storage: { ...SEEN_INTRO, sprintHistory: old },
    });

    await startSprint(page, 'Capitulo 1');
    await page.keyboard.type('La sesion nueva.\n', { delay: 0 });
    await page.keyboard.press('Escape');
    await page.getByTestId('save-session').click();
    await page.getByTestId('begin-session').waitFor({ timeout: 10000 });

    const state = await hostState(page);
    const history = state.storage.sprintHistory;

    check('the history is capped', history.length, 50);
    check('the newest session is first', history[0].paragraphs, ['La sesion nueva.']);
    checkThat('the oldest sessions are the ones dropped',
        history.every(h => h.date !== 1), 'date 1 should have fallen off the end');
    checkThat('the duplicated speedOverTime series is not persisted',
        history[0].speedOverTime === undefined,
        `entry still carries ${JSON.stringify(history[0].speedOverTime)}`);

    await page.close();
}

// ── runner ───────────────────────────────────────────────────────────────────

(async () => {
    const browser = await chromium.launch();

    try {
        await testSetupLanguageAndSearch(browser);
        await testThemeFollowsHost(browser);
        await testIntro(browser);
        await testWriteAndSave(browser);
        await testBackspacePolicy(browser);
        await testNewFileCollision(browser);
        await testDiscardKeepsHistory(browser);
        await testSentenceSplitting(browser);
        await testAppendPreservesRichNodes(browser);
        await testEmptyReadIsRefused(browser);
        await testOpenInEditorWarns(browser);
        await testDoubleClickSavesOnce(browser);
        await testHistoryIsCapped(browser);
    } finally {
        await browser.close();
    }

    console.log(`\n${checks} checks, ${failures ? `${failures} FAILURES` : 'all green'}`);
    process.exit(failures ? 1 : 0);
})().catch(e => {
    console.error('\nharness crashed:', e);
    process.exit(1);
});
