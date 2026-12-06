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

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Unexpected application error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#050814] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#0A1024] border border-[#1E2D52] rounded-xl p-8 space-y-4">
            <h1 className="font-display text-xl font-bold text-[#00E5FF]">
              Interface Recovery Mode
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              An unexpected view error occurred. Your session data remains protected on the server.
            </p>
            <p className="text-xs font-mono text-slate-400 break-words bg-[#050814] p-3 rounded border border-[#1E2D52]">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#1D6FFF] hover:bg-[#00E5FF] hover:text-[#050814] text-white transition-colors"
            >
              Restore View
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
