import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const raw = error instanceof Error ? error.message : String(error);
    let friendly = 'Something went wrong while loading Chaos Chess.';
    if (raw.toLowerCase().includes('quota exceeded')) {
      friendly = 'Daily cloud match quota reached. Offline play is still available, and cloud quota resets at midnight Pacific.';
    } else if (raw.includes('"operationType"')) {
      friendly = 'A live match permission or sync error occurred. Reload to reconnect safely.';
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: unknown): void {
    console.error('ErrorBoundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F4F5F7] dark:bg-[#0E1116] p-6">
          <div className="max-w-md w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] p-6 space-y-4 text-center">
            <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
              Connection Interrupted
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-[#0F766E] text-sm font-medium text-white hover:bg-[#0D655E] transition-colors cursor-pointer"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
