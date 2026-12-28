"use client";

import { Component, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback || (
          <div className="flex flex-col items-center justify-center h-full p-4 text-center">
            <p className="text-red-400 text-sm font-bold mb-2">
              This view stopped working
            </p>
            <p className="text-text-secondary text-xs mb-4">
              The dashboard hit an unexpected error. Reload the page to continue from your last link.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-3 py-1.5 bg-surface-elevated border border-border rounded text-xs hover:text-text-primary text-text-secondary"
            >
              Reload
            </button>
          </div>
        )
      );
    }

    return this.props.children;
  }
}
