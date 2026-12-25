/**
 * Leak check: runs the full sprint cycle over and over and asserts the plugin
 * does not accumulate timers, animation frames, event listeners or DOM nodes.
 *
 * Timers/listeners are counted by instrumentation injected before the bundle
 * (see tests/fake-host.cjs). Reading the code is not enough here: an interval
 * recreated by a changing effect dependency, or a `setTimeout` whose component
 * unmounted first, only shows up as growth across iterations.
 *
 * Run: npm run test:leaks
 */

const { chromium } = require('playwright');
const { buildHostPage } = require('./fake-host.cjs');

let failures = 0;
let checks = 0;

function checkThat(name, condition, detail) {
    checks++;

    if (!condition) {
        failures++;
        console.log(`FAIL ${name}${detail ? `\n  ${detail}` : ''}`);
    } else {
        console.log(`ok   ${name}`);
    }
}

const CYCLES = 5;

const files = [{ id: 'f1', name: 'Capitulo 1', location: 'c1', createdAt: 0, lastModified: 0 }];
const content = { f1: JSON.stringify({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Previo.' }] }] }) };

const live = page => page.evaluate(() => window.__leaks.live());
const nodeCount = page => page.evaluate(() => document.getElementsByTagName('*').length);

/** One complete pass: setup → countdown → writing → results → back to setup. */
async function oneCycle(page) {
    await page.getByTestId('file-option').filter({ hasText: 'Capitulo 1' }).first().click();
    await page.getByTestId('begin-session').click();
    await page.getByTestId('stop-session').waitFor({ timeout: 15000 });

    // Long enough for the quote interval (5s) and the focus-keeper (500ms) to
    // have fired, and for the constellation canvas to be animating.
    await page.keyboard.type('Escribo unas palabras para la sesion. Y otra frase mas.\n', { delay: 30 });
    await page.waitForTimeout(1200);

    await page.keyboard.press('Escape');
    await page.getByTestId('save-session').waitFor({ timeout: 10000 });
    await page.getByTestId('discard-session').click();  // arm
    await page.getByTestId('discard-session').click();  // confirm
    await page.getByTestId('begin-session').waitFor({ timeout: 10000 });
}

(async () => {
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1000, height: 820 } });
    const errors = [];

    page.on('pageerror', e => { errors.push(e.message); console.error(`   [page] ${e.message}`); });
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

    try {
        await page.setContent(buildHostPage({
            files,
            fileContent: content,
            storage: { fullFocusSeenIntro: true },
            instrument: true,
        }), { waitUntil: 'load' });

        await page.waitForSelector('#plugin-root *', { timeout: 10000 });

        const samples = [];

        for (let i = 0; i < CYCLES; i++) {
            await oneCycle(page);
            // Back on Setup and settled: nothing of the session should still be pending
            await page.waitForTimeout(600);

            const sample = { ...(await live(page)), nodes: await nodeCount(page) };
            samples.push(sample);
            console.log(`   cycle ${i + 1}: ${JSON.stringify(sample)}`);
        }

        const first = samples[0];
        const last = samples[samples.length - 1];

        // The steady state is what matters, not the absolute number: Setup owns
        // a couple of its own timers. Nothing may GROW per cycle.
        checkThat('no interval accumulates per session',
            last.intervals <= first.intervals,
            `${first.intervals} after the first cycle, ${last.intervals} after ${CYCLES}`);

        checkThat('no timeout is left pending per session',
            last.timeouts <= first.timeouts,
            `${first.timeouts} → ${last.timeouts}`);

        checkThat('the animation loop stops when the session ends',
            last.rafs <= first.rafs && last.rafs <= 2,
            `${first.rafs} → ${last.rafs} outstanding frames`);

        checkThat('window listeners are removed again',
            last.windowListeners <= first.windowListeners,
            `${first.windowListeners} → ${last.windowListeners}`);

        checkThat('document listeners are removed again',
            last.documentListeners <= first.documentListeners,
            `${first.documentListeners} → ${last.documentListeners}`);

        // framer-motion and recharts allocate per phase; a flat count is not
        // realistic, but the tree must not grow by a session's worth each time.
        const growth = last.nodes - first.nodes;
        checkThat('the DOM does not grow per session',
            growth <= 5,
            `grew by ${growth} nodes over ${CYCLES} cycles (${first.nodes} → ${last.nodes})`);

        // A session's worth of history, 5 times over, must not pile up as 5
        // copies of the plugin's own state either.
        const history = await page.evaluate(() => window.__host.state.storage.sprintHistory.length);
        checkThat('one history entry per cycle, no more', history === CYCLES, `history holds ${history}`);

        checkThat('no page errors during the whole run', errors.length === 0, errors.join('\n  '));
    } finally {
        await browser.close();
    }

    console.log(`\n${checks} checks, ${failures ? `${failures} FAILURES` : 'all green'}`);
    process.exit(failures ? 1 : 0);
})().catch(e => {
    console.error('\nharness crashed:', e);
    process.exit(1);
});
