import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Saathi Sight ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[60svh] flex flex-col items-center justify-center px-6 py-12 text-center">
          <h1 className="text-2xl font-bold text-slate-950 dark:text-white mb-3">
            Something went wrong
          </h1>
          <p className="text-base text-slate-700 dark:text-slate-300 max-w-md mb-6">
            Please refresh the page to continue using Saathi Sight.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-[48px] px-6 rounded-xl bg-[#0B4DA2] dark:bg-[#FFD12E] text-white dark:text-slate-950 text-base font-bold cursor-pointer"
          >
            Reload page
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
