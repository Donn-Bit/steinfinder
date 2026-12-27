import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import { App } from './app.tsx';
import './style.css';

registerSW({ immediate: true });
// Bittet den Browser, die Offline-Daten nicht von sich aus zu löschen.
navigator.storage?.persist?.().catch(() => {});
render(<App />, document.getElementById('app')!);
