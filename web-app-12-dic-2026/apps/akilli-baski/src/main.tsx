import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  error: Error | null;
  errorInfo: React.ErrorInfo | null;
}

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    this.setState({ error, errorInfo });
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-[#0b0f17] text-slate-100 flex items-center justify-center p-5">
          <div className="max-w-xl w-full bg-[#131a26] border border-red-500/40 rounded-2xl p-5 shadow-2xl space-y-3">
            <h2 className="text-base font-bold text-red-400">
              Uygulama Çizim Hatası (Render Error)
            </h2>
            <p className="text-sm text-slate-200 break-words">
              {this.state.error.message || 'Bilinmeyen bir arayüz hatası oluştu.'}
            </p>
            {(this.state.error.stack || this.state.errorInfo?.componentStack) && (
              <pre className="p-3 bg-[#0b0f17] border border-slate-800 rounded-xl text-[11px] text-slate-400 max-h-56 overflow-auto whitespace-pre-wrap break-words font-mono">
                {this.state.error.stack || ''}
                {this.state.errorInfo?.componentStack || ''}
              </pre>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold cursor-pointer"
            >
              Sayfayı Yenile
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  (window as any).__BASKIMATIK_MOUNTED__ = true;
  createRoot(rootEl).render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
}

