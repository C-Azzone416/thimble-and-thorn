import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { FeedbackRoot } from './feedback/Feedback';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <FeedbackRoot>
      <App />
    </FeedbackRoot>
  </StrictMode>,
);
