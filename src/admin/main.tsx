import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/manrope/wght.css';
import '@fontsource/ibm-plex-mono/400.css';
import './admin.css';
import App from './App';
import { AuthProvider } from './auth';
import { I18nProvider } from './i18n';
import { FeedbackProvider } from './ui';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <FeedbackProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </FeedbackProvider>
    </I18nProvider>
  </StrictMode>,
);
