import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { startI18n } from './i18n';
import { watchInstallPrompt } from './lib/installPrompt';
import { capturePendingInvite } from './lib/invite';
import { startTheme } from './lib/theme';
import './styles.css';

startTheme();
startI18n();
capturePendingInvite();
watchInstallPrompt();

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
