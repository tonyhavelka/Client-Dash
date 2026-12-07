import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

declare global {
  interface Window {
    gm_authFailure?: () => void;
  }
}

if (typeof window !== 'undefined') {
  window.gm_authFailure = () => {
    window.dispatchEvent(
      new CustomEvent('gmp-quota-exceeded', {
        detail:
          'Google Maps JavaScript API authorization or demo quota limit exceeded (gm_authFailure).',
      }),
    );
  };

  const originalConsoleError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    originalConsoleError(...args);
    try {
      const joined = args
        .map((a) => (typeof a === 'string' ? a : a instanceof Error ? a.message : ''))
        .join(' ');
      if (/OverQuotaMapError|QuotaExceeded|OVER_QUERY_LIMIT/i.test(joined)) {
        window.dispatchEvent(
          new CustomEvent('gmp-quota-exceeded', {
            detail: 'Google Maps Demo Project quota limit reached (OverQuotaMapError).',
          }),
        );
      }
    } catch {
      // Never interfere with console logging
    }
  };
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
