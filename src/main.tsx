import '@fontsource-variable/overpass/wght.css';
import './ui/style.css';
import { render } from 'preact';
import { App } from './ui/app';

render(<App />, document.getElementById('app')!);

// Offline: the service worker keeps every file of the app. Only in the built app, under this app's own path.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL }).catch(() => undefined);
}
