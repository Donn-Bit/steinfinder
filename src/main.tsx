import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import { App } from './app.tsx';
import '@fontsource-variable/fraunces/opsz.css';
import '@fontsource-variable/figtree/wght.css';
import './style.css';

registerSW({ immediate: true });
// Bittet den Browser, die Offline-Daten nicht von sich aus zu löschen.
navigator.storage?.persist?.().catch(() => {});
render(<App />, document.getElementById('app')!);
