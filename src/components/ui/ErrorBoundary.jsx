import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from './Primitives';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', this.props.title || 'Component error', error, info);
  }

  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, error: null });
    }
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      const msg =
        this.state.error?.message ||
        'An unexpected rendering error occurred in this view.';
      return (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50/80 p-5 text-xs text-rose-900"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-rose-900">
                  {this.props.title || 'Unable to render this section'}
                </div>
                <p className="mt-1 break-words text-xs text-rose-700">{msg}</p>
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={this.handleReset}
              className="border-rose-300 text-rose-800 hover:bg-rose-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Try Again
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
