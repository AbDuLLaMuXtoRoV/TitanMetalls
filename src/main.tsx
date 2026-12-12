import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import '@fontsource-variable/manrope/wght.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './styles/global.css';
import './styles/layout.css';
import './styles/home.css';
import './styles/catalog.css';
import './styles/pages.css';
import './styles/form.css';
import './styles/selector.css';
import './styles/fx.css';
import App from './App';
import { applyContent, embeddedContent } from './content';
import { I18nProvider } from './i18n';

// Content published through the admin panel arrives embedded in the page; it has to be in place
// before the first render so the browser draws exactly what the server sent.
const published = embeddedContent();
if (published) applyContent(published);

const app = (
  <StrictMode>
    <BrowserRouter>
      <I18nProvider>
        <App />
      </I18nProvider>
    </BrowserRouter>
  </StrictMode>
);

const root = document.getElementById('root')!;

// Prerendered pages are hydrated. A query string (catalogue filters, a prefilled quote) changes
// what the first render shows, so those pages are rendered fresh instead of hydrated.
if (root.firstElementChild && !window.location.search) {
  hydrateRoot(root, app);
} else {
  root.textContent = '';
  createRoot(root).render(app);
}

// Tells public/intro.js that the page script is running, so content may keep waiting for its entrance animations.
document.documentElement.setAttribute('data-app', '');
