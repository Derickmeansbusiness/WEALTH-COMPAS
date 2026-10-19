import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@/components/ui';

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error('Wealth Compass error boundary', error, info); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <div className="card max-w-md p-6 text-center">
          <h1 className="font-display text-xl font-bold">Something went wrong</h1>
          <p className="mt-2 text-sm text-fg-muted">Your data is safe on this device. Reload the page to continue. If the problem repeats, export a backup from Settings and let us know.</p>
          <pre className="mt-3 max-h-32 overflow-auto rounded-xl bg-muted p-3 text-left text-xs">{this.state.error.message}</pre>
          <Button className="mt-4" onClick={() => window.location.reload()}>Reload</Button>
        </div>
      </div>
    );
  }
}
