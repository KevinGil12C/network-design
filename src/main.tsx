import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { LocaleProvider } from './i18n';
import { setupAutosave } from './store/autosave';
import { setupTabSync } from './store/tabSync';

setupAutosave();
setupTabSync();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <LocaleProvider>
      <App />
    </LocaleProvider>
  </React.StrictMode>,
);
