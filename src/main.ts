import './styles.css';
import { GameApp } from './app';

const root = document.getElementById('app');
if (!root) {
  throw new Error('Root #app container not found.');
}

const gameApp = new GameApp(root);

if (import.meta.env.PROD && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    if (!navigator.onLine) return;
    void navigator.serviceWorker.register('./sw.js').catch(() => {
      // Service worker registration failure should not block gameplay
    });
  });
}

// Expose safe cleanup hook for HMR or lifecycle teardown
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    gameApp.dispose();
  });
}
