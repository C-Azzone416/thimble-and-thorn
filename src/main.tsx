import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { FeedbackRoot } from './feedback/Feedback';
import './styles.css';
import { GameBoundary } from './ui/GameBoundary';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GameBoundary><FeedbackRoot><App /></FeedbackRoot></GameBoundary>
  </StrictMode>,
);
