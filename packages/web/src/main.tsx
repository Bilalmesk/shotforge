import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './components/App';
import { loadFonts } from './fonts';
import './styles.css';

const root = createRoot(document.getElementById('root') as HTMLElement);

loadFonts()
  .catch((error) => console.warn('font load problem', error))
  .finally(() => {
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  });
