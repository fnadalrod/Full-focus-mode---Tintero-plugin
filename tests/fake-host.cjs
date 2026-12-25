/**
 * A fake Tintero host, good enough to run the real built plugin against it.
 *
 * It mirrors what `PluginHostService.createSandboxedIframe` does in the app
 * (ScribeSquire/src/app/application/services/plugins/plugin-host.service.ts):
 * the same CSP, the host's theme variables on :root, a `#plugin-root` div, and
 * the plugin's bundle inlined as a script (the real host inlines it into an
 * iframe's srcdoc, which is why an external <script src> would be blocked by
 * that CSP — so we inline it too).
 *
 * On top of that it implements `window.tintero` in memory: project files,
 * plugin storage, notifications, sidebar/fullscreen state and the format
 * converters. Everything the plugin does is observable afterwards from
 * `window.__host.state`, which is what the assertions read.
 */

const fs = require('fs');
const path = require('path');

const DARK_THEME = {
    '--dark-bg': '#121212',
    '--dark-secondary': '#181818',
    '--dark-tertiary': '#222222',
    '--text-primary': '#e6d7c2',
    '--text-secondary': '#a98e6b',
    '--text-tertiary': '#8a7f78',
    '--accent-color': '#c98a48',
    '--accent-color-hover': '#e1a66b',
    '--border-color': '#2d2d2d',
};

// A light theme of the host: the ink is dark, which is how the plugin works out
// that it must use its light fallbacks (src/theme/host-theme.ts).
const LIGHT_THEME = {
    ...DARK_THEME,
    '--dark-bg': '#f6f1e7',
    '--dark-secondary': '#fffcf6',
    '--dark-tertiary': '#f0e7d7',
    '--text-primary': '#33291c',
    '--text-secondary': '#7a6a4f',
    '--text-tertiary': '#6b5d46',
    '--border-color': '#d9ccb5',
};

function themeCss(vars) {
    return Object.entries(vars).map(([k, v]) => `${k}: ${v};`).join(' ');
}

/**
 * In-page script: the SDK surface the plugin talks to. Written as a string
 * because it runs inside the page, not here.
 */
const FAKE_SDK = `
(function () {
  var state = {
    files: __FILES__,
    fileContent: __FILE_CONTENT__,
    storage: __STORAGE__,
    language: __LANGUAGE__,
    openDocs: __OPEN_DOCS__,
    notifications: [],
    calls: [],
    sidebarHidden: false,
    fullscreen: false,
    addedFiles: [],
    updatedFiles: []
  };

  function track(name, args) { state.calls.push({ name: name, args: args }); }

  // Minimal but faithful stand-ins for the host converters: the plugin only
  // ever round-trips <p> paragraphs through them.
  function fromHtml(html) {
    var paras = (html.match(/<p>[\\s\\S]*?<\\/p>/g) || []).map(function (p) {
      return p.replace(/^<p>/, '').replace(/<\\/p>$/, '');
    });
    return {
      type: 'doc',
      content: paras.map(function (text) {
        return { type: 'paragraph', content: text ? [{ type: 'text', text: unescapeHtml(text) }] : [] };
      })
    };
  }

  function unescapeHtml(s) {
    return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
            .replace(/&#039;/g, "'").replace(/&amp;/g, '&');
  }

  function escapeHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
  }

  function docParagraphs(doc) {
    return ((doc && doc.content) || []).map(function (node) {
      return ((node.content) || []).map(function (leaf) { return leaf.text || ''; }).join('');
    });
  }

  function toHtml(doc) {
    return docParagraphs(doc).map(function (p) { return '<p>' + escapeHtml(p) + '</p>'; }).join('');
  }

  function toText(doc) { return docParagraphs(doc).join('\\n\\n'); }

  window.__host = {
    state: state,
    // Lets a test flip the host theme the way the app does
    applyTheme: function (vars) {
      var root = document.documentElement;
      for (var key in vars) root.style.setProperty(key, vars[key]);
      window.postMessage({ type: 'theme-update', variables: vars }, '*');
    }
  };

  window.tintero = {
    project: {
      getFiles: function () { track('project.getFiles', []); return Promise.resolve(state.files.slice()); },
      getFileContent: function (id) {
        track('project.getFileContent', [id]);
        return Promise.resolve(state.fileContent[id] === undefined ? null : state.fileContent[id]);
      },
      addFile: function (data) {
        track('project.addFile', [data]);
        // The host requires a string with ProseMirror JSON and throws otherwise
        var parsed = JSON.parse(data.content);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return Promise.reject(new Error('Content must be a ProseMirror document object'));
        }
        var file = { id: 'new-' + (state.addedFiles.length + 1), name: data.name, location: data.name, createdAt: 0, lastModified: 0 };
        state.files.push(file);
        state.fileContent[file.id] = data.content;
        state.addedFiles.push(data);
        return Promise.resolve(file);
      },
      updateFileContent: function (id, content) {
        track('project.updateFileContent', [id, content]);
        var parsed = JSON.parse(content);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return Promise.reject(new Error('Content must be a ProseMirror document object'));
        }
        state.fileContent[id] = content;
        state.updatedFiles.push({ id: id, content: content });
        return Promise.resolve();
      }
    },
    storage: {
      get: function (k) { track('storage.get', [k]); return Promise.resolve(k in state.storage ? state.storage[k] : null); },
      set: function (k, v) { track('storage.set', [k, v]); state.storage[k] = v; return Promise.resolve(); },
      remove: function (k) { delete state.storage[k]; return Promise.resolve(); },
      getAll: function () { return Promise.resolve(state.storage); }
    },
    app: {
      getSettings: function () { return Promise.resolve({ generalSettings: { languageIsoCode: state.language } }); },
      getSettingsField: function (p) {
        track('app.getSettingsField', [p]);
        return Promise.resolve(p === 'generalSettings.languageIsoCode' ? state.language : null);
      }
    },
    ui: {
      showNotification: function (msg, type) { state.notifications.push({ msg: msg, type: type }); return Promise.resolve(); },
      showSidebar: function () { track('ui.showSidebar', []); state.sidebarHidden = false; return Promise.resolve(); },
      hideSidebar: function () { track('ui.hideSidebar', []); state.sidebarHidden = true; return Promise.resolve(); },
      toggleSidebar: function () { return Promise.resolve(); },
      toggleFullscreen: function () { track('ui.toggleFullscreen', []); state.fullscreen = !state.fullscreen; return Promise.resolve(); },
      isFullscreen: function () { return Promise.resolve(state.fullscreen); }
    },
    editor: {
      // The host's OpenDocument carries no content and no dirty flag: all a
      // plugin can learn is *that* the file is open.
      getOpenDocuments: function () {
        track('editor.getOpenDocuments', []);
        return Promise.resolve(state.openDocs.map(function (id) {
          return { id: id, name: id, isActive: true };
        }));
      },
      getActiveDocument: function () { return Promise.resolve(null); }
    },
    convert: {
      fromHtml: function (html) { return Promise.resolve(fromHtml(html)); },
      toHtml: function (json) { return Promise.resolve(toHtml(json)); },
      toText: function (json) { return Promise.resolve(toText(json)); },
      toMarkdown: function (json) { return Promise.resolve(toText(json)); },
      fromText: function (text) { return Promise.resolve(fromHtml('<p>' + text + '</p>')); },
      fromMarkdown: function (md) { return Promise.resolve(fromHtml('<p>' + md + '</p>')); }
    }
  };
})();
`;


/**
 * Optional instrumentation, injected **before** the plugin bundle so it wraps
 * the timers and listeners the plugin itself creates. `window.__leaks.live()`
 * then reports what is still outstanding, which is how the leak test tells a
 * cleaned-up session from one that left a timer running.
 */
const INSTRUMENT = `
(function () {
  var liveIntervals = new Set();
  var liveTimeouts = new Set();
  var liveRafs = new Set();
  var listeners = { window: 0, document: 0 };

  var _setInterval = window.setInterval;
  var _clearInterval = window.clearInterval;
  var _setTimeout = window.setTimeout;
  var _clearTimeout = window.clearTimeout;
  var _raf = window.requestAnimationFrame;
  var _caf = window.cancelAnimationFrame;

  window.setInterval = function () {
    var id = _setInterval.apply(window, arguments);
    liveIntervals.add(id);
    return id;
  };
  window.clearInterval = function (id) { liveIntervals.delete(id); return _clearInterval.call(window, id); };

  window.setTimeout = function (fn) {
    var args = Array.prototype.slice.call(arguments);
    var id;
    args[0] = function () {
      liveTimeouts.delete(id);
      return typeof fn === 'function' ? fn.apply(this, arguments) : fn;
    };
    id = _setTimeout.apply(window, args);
    liveTimeouts.add(id);
    return id;
  };
  window.clearTimeout = function (id) { liveTimeouts.delete(id); return _clearTimeout.call(window, id); };

  window.requestAnimationFrame = function (fn) {
    var id;
    id = _raf.call(window, function (t) {
      liveRafs.delete(id);
      return fn(t);
    });
    liveRafs.add(id);
    return id;
  };
  window.cancelAnimationFrame = function (id) { liveRafs.delete(id); return _caf.call(window, id); };

  function countOn(target, key) {
    var add = target.addEventListener;
    var remove = target.removeEventListener;
    target.addEventListener = function () { listeners[key]++; return add.apply(target, arguments); };
    target.removeEventListener = function () { listeners[key]--; return remove.apply(target, arguments); };
  }
  countOn(window, 'window');
  countOn(document, 'document');

  window.__leaks = {
    live: function () {
      return {
        intervals: liveIntervals.size,
        timeouts: liveTimeouts.size,
        rafs: liveRafs.size,
        windowListeners: listeners.window,
        documentListeners: listeners.document
      };
    }
  };
})();
`;

/**
 * Builds the page the plugin runs in.
 *
 * @param {object} opts
 * @param {Array}  opts.files        project files (FileMetadata-ish)
 * @param {object} opts.fileContent  fileId → stored content string
 * @param {object} opts.storage      preloaded plugin storage
 * @param {string} opts.language     host language iso code
 * @param {boolean} opts.light       start with the host's light theme
 * @param {string[]} opts.openInEditor ids of files the host has open in a tab
 * @param {boolean} opts.instrument  wrap timers/listeners so leaks are countable
 */
function buildHostPage(opts = {}) {
    const bundlePath = path.join(__dirname, '..', 'dist', 'plugin.js');

    if (!fs.existsSync(bundlePath)) {
        throw new Error('dist/plugin.js not found — run `npm run build` first');
    }

    const pluginCode = fs.readFileSync(bundlePath, 'utf8');
    const vars = opts.light ? LIGHT_THEME : DARK_THEME;

    const sdk = FAKE_SDK
        .replace('__FILES__', JSON.stringify(opts.files || []))
        .replace('__FILE_CONTENT__', JSON.stringify(opts.fileContent || {}))
        .replace('__STORAGE__', JSON.stringify(opts.storage || {}))
        .replace('__LANGUAGE__', JSON.stringify(opts.language || 'en'))
        .replace('__OPEN_DOCS__', JSON.stringify(opts.openInEditor || []));

    // Same shape as the host's srcdoc, including its CSP
    return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy"
  content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:;">
<style>
  :root { ${themeCss(vars)} }
  *, *::before, *::after { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; font-family: sans-serif; font-size: 14px; color: var(--text-primary, #e0e0e0); background: var(--dark-bg, #1a1a1a); height: 100%; overflow: hidden; }
  #plugin-root { width: 100%; height: 100vh; }
</style>
</head>
<body>
<div id="plugin-root"></div>
<script>window.__TINTERO_SURFACE__ = "app";</script>
${opts.instrument ? `<script>${INSTRUMENT}</script>` : ''}
<script>${sdk}</script>
<script>${pluginCode}</script>
</body>
</html>`;
}

module.exports = { buildHostPage, DARK_THEME, LIGHT_THEME };
