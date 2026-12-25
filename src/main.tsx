import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './i18n';
import './index.css';

const getRoot = () => {
  const pluginRoot = document.getElementById('plugin-root');

  if (pluginRoot) {
    return pluginRoot;
  }

  const root = document.getElementById('root');

  if (root) {
    return root;
  }

  console.warn("Creating plugin-root as fallback");
  const newRoot = document.createElement('div');
  newRoot.id = 'plugin-root';
  document.body.appendChild(newRoot);

  return newRoot;
};

const rootElement = getRoot();

if (rootElement) {
  Object.assign(rootElement.style, {
    display: 'flex',
    flexDirection: 'column',
    width: '100%',
    height: '100%',
    overflow: 'hidden',
    backgroundColor: 'var(--bg-primary)',
    color: 'var(--text-main)',
    margin: '0',
    padding: '0'
  });

  createRoot(rootElement).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
} else {
  console.error("Failed to find or create root element for Full Focus Mode plugin");
}

if (typeof window.registerPlugin !== 'undefined' && typeof window.TinteroPlugin !== 'undefined') {
  const plugin = new window.TinteroPlugin();

  plugin.onActivate = () => {

  };

  window.registerPlugin(plugin);
} else {
  console.warn('Tintero Plugin SDK not found. Running in standalone/dev mode.');
}
