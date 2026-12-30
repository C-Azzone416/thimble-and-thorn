import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { FeedbackRoot } from './feedback/Feedback';
import './fonts/fonts.css';
import './styles.css';
import { GameBoundary } from './ui/GameBoundary';
import { openSaveSlot } from './ui/useRunSave';

const slot = openSaveSlot();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GameBoundary clearSave={slot.clearOwnedSave}><FeedbackRoot><App slot={slot} /></FeedbackRoot></GameBoundary>
  </StrictMode>,
);
