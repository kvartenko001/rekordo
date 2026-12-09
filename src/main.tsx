import { createRoot } from 'react-dom/client'
import App from '@/app/App'
import '@/index.css'
import '@/shared/i18n'
import { registerSW } from 'virtual:pwa-register'

// New versions install by themselves and the page reloads into them. Besides the check on start,
// look again whenever the app comes back to the screen and every 10 minutes, so an open tab never keeps old code.
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    const check = () => { if (navigator.onLine) reg.update().catch(() => undefined); };
    setInterval(check, 10 * 60_000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  },
});

createRoot(document.getElementById("root")!).render(<App />);
