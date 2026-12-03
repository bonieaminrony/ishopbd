import {StrictMode, Suspense, useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import { HelmetProvider } from 'react-helmet-async';
import App from './App.tsx';
import { UIProvider } from './context/UIContext.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { CartProvider } from './context/CartContext.tsx';
import { ProductProvider } from './context/ProductContext.tsx';
import ErrorBoundary from './ErrorBoundary.tsx';
import './index.css';

// Prevent QuotaExceededError from crashing the app due to local storage limits or private browsing
try {
  if (typeof window !== 'undefined' && window.Storage) {
    const proto = Storage.prototype;
    const originalSetItem = proto.setItem;
    proto.setItem = function (key: string, value: string) {
      try {
        originalSetItem.apply(this, [key, value]);
      } catch (e) {
        console.warn("Storage.setItem quota limit exceeded:", e);
      }
    };
  }
} catch (e) {
  console.warn("Could not patch Storage.prototype.setItem:", e);
}

/** Tells the startup safety net in index.html that the app is on screen (hides its help bar). */
function StartedSignal() {
  useEffect(() => {
    try {
      (window as any).__ishopbdStarted?.();
    } catch {
      /* nothing to do */
    }
  }, []);
  return null;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StartedSignal />
    <HelmetProvider>
      <ErrorBoundary>
        <AuthProvider>
          <ProductProvider>
            <CartProvider>
              <UIProvider>
                <Suspense fallback={null}>
                  <App />
                </Suspense>
              </UIProvider>
            </CartProvider>
          </ProductProvider>
        </AuthProvider>
      </ErrorBoundary>
    </HelmetProvider>
  </StrictMode>,
);
