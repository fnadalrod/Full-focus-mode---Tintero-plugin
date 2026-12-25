# Full Focus Mode 🌌

**Full Focus Mode** is a distraction-free writing environment plugin for Tintero, designed to immerse you completely in your creative flow. When you enter Full Focus Mode, say goodbye to toolbars, notifications, and clutter—it's just you, your words, and the infinite canvas.

## Key Features

### 🧘 **Immersive Distraction-Free Environment**
*   **True Fullscreen**: Automatically enters fullscreen mode to eliminate OS distractions.
*   **Minimalist UI**: Hides all unnecessary controls. The interface fades away, leaving only your text.
*   **Constellation Background**: A subtle, animated starry background provides a calm, deep-focus atmosphere without being intrusive.
*   **Follows Tintero**: Colors and language come from the host, so the plugin looks and reads like the rest of your workspace (light themes included).

### 📜 **Typewriter Scrolling & Focus**
*   **Active Line Focus**: Your current typing line stays anchored at a fixed spot, whatever the panel size.
*   **Automatic Scroll**: As you write, the page moves up automatically—just like a classic typewriter. You never have to manually scroll to keep your cursor visible.
*   **History Blur**: Previously written text gently fades and blurs out, keeping your attention locked on the present thought.
*   **No Looking Back**: Deleting is off by default. You can opt into backspace *within the current word only* — never over words you already finished.
*   **Continue Where You Left Off**: When you pick an existing file, its last paragraphs appear faded above your active line as context.

### ⏱️ **Flexible Session Timer**
*   **Quick Presets**: Jump straight into a writing sprint with 5m, 10m, 30m, 1h, or 2h timers.
*   **Infinite Mode**: Write without time constraints using the "∞" option.
*   **Custom Duration**: Set the sprint to any number of minutes.
*   **Session Stats**: Track your remaining time and word count live; the full report (WPM, peak, best streak, pauses, speed curve) comes at the end.
*   **Stop Anytime**: The STOP button (or `Esc`) ends the session without losing a word.

### 📁 **Seamless Workflow**
*   **Project Integration**: Write directly into your existing Tintero project files or create new ones on the fly.
*   **Searchable File Picker**: Search and page through the project's files instead of scrolling a flat list.
*   **Auto-Append**: Choose to append your sprint text to an existing file or start a fresh one — a new file never overwrites an existing name.
*   **Discard With a Copy**: Discarding asks for confirmation and archives the session in the history, so the text can be copied back later.
*   **Save Before You Leave**: The text of a session is kept in memory until you save or discard it on the results screen. Closing or reloading Tintero before that loses it.
*   **Session History**: Every sprint is kept with its stats, speed chart and full text, with one-click copy.

## How to Use

1.  **Open the Plugin**: Click the "Full Focus" icon in the Tintero sidebar.
2.  **Setup Your Session**:
    *   **Select a File**: Search for an existing file to continue writing, or type a new name to create one.
    *   **Set Duration**: Pick a preset time or enter a custom number of minutes.
    *   **Preferences**: The gear toggles the starry background, the timer/word count, the motivational quotes and whether backspace is allowed.
3.  **Start Writing**: Click "Begin Session". After a 3-second countdown, write until the timer stops!
4.  **Review**: When time is up, check your session statistics and decide whether the text goes into your project or only into the history.

## Development

```bash
npm install
npm run dev     # vite dev server (standalone: mock files, no host)
npm run build   # tsc -b && vite build → dist/plugin.js
make package    # build + plugin.zip, ready to install
npm test        # engine checks + full flows in Chromium against a fake host + leak check
npm run test:engine
npm run test:e2e
npm run test:leaks
npm run lint
```

The e2e run drives the real bundle with real keystrokes against `tests/fake-host.cjs`, a stand-in for the
Tintero host (same CSP and theme variables, `window.tintero` in memory), so writing, saving, discarding and
the history can be checked without the app.

### Testing it inside Tintero

Tintero has a plugin dev mode, so you don't reinstall by hand:

1. `make package`
2. **Settings → Plugins → "Load local plugin (dev)"**, pick `plugin.zip`, approve the scopes.
3. Turn on **auto-reload** on the plugin's card: it watches the zip and reloads the panel every time you
   regenerate it. There's a manual **Reload** button too.

Desktop only (the file dialog returns no path on web/mobile). `console.*` from the plugin is forwarded to the
host, so the Dev Console plugin shows our `Full Focus:` warnings.

---
*Built for writers who need to shut out the world and just write.*
