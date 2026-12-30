import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {ThemeProvider} from './context/ThemeContext.tsx';
import {LanguageProvider} from './context/LanguageContext.tsx';
import './index.css';

import {registerSW} from 'virtual:pwa-register';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const isDevHost =
    window.location.hostname === 'localhost' ||
    window.location.hostname.startsWith('ais-dev-');
  if (isDevHost) {
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((reg) => {
        void reg.unregister();
      });
    });
  } else {
    let refreshing = false;
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshing || !navigator.onLine) return;
      refreshing = true;
      window.location.reload();
    });
    registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;
        const checkUpdate = () => {
          if (navigator.onLine) {
            void registration.update().catch(() => {});
          }
        };
        checkUpdate();
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            checkUpdate();
          }
        });
        window.addEventListener('online', checkUpdate);
        window.setInterval(checkUpdate, 3 * 60 * 1000);
      },
    });
  }
}

createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <LanguageProvider>
      <App />
    </LanguageProvider>
  </ThemeProvider>,
);
