import React from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

/**
 * ErrorBoundary — Production React Error Boundary.
 * Renders a compassionate, accessible bilingual recovery interface.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ errorInfo });
    if (typeof console !== 'undefined' && console.error) {
      console.error('[Sanjeevani ErrorBoundary]:', error, errorInfo);
    }
    if (typeof window !== 'undefined' && window.__sanjeevani_sentry_capture) {
      window.__sanjeevani_sentry_capture(error, errorInfo);
    }
  }

  handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  handleGoHome = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    if (typeof window !== 'undefined') {
      window.location.href = '/';
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[75vh] flex items-center justify-center p-6 bg-mist text-primary">
          <div className="max-w-md w-full clean-card p-6 sm:p-8 shadow-elevated text-center flex flex-col items-center">
            <div className="w-16 h-16 rounded-2xl bg-tier-yellow-bg border border-tier-yellow-border flex items-center justify-center text-tier-yellow-text mb-5">
              <AlertTriangle className="w-8 h-8" />
            </div>

            <h2 className="font-serif text-xl font-bold text-primary mb-2">
              कुछ गड़बड़ हुई • Something went wrong
            </h2>
            <p className="text-sm text-secondary mb-6 leading-relaxed">
              चिंता न करें, आपका स्वास्थ्य डेटा सुरक्षित है। कृपया पेज पुनः लोड करें या मुख्य पृष्ठ पर जाएं।
              <span className="block text-xs text-muted mt-1">
                Don't worry, your health data is safe. Please reload the page or return home.
              </span>
            </p>

            <div className="flex flex-col sm:flex-row items-center gap-3 w-full">
              <button
                type="button"
                onClick={this.handleReload}
                className="btn-primary w-full sm:flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm min-h-[48px] cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>पुनः लोड करें / Reload</span>
              </button>
              <button
                type="button"
                onClick={this.handleGoHome}
                className="btn-secondary w-full sm:flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm min-h-[48px] cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>होम / Home</span>
              </button>
            </div>

            {this.state.error && (
              <details className="mt-6 text-left w-full text-xs text-muted border-t border-border-subtle pt-3">
                <summary className="cursor-pointer hover:underline font-mono font-bold text-secondary">
                  तकनीकी विवरण / Technical details
                </summary>
                <pre className="mt-2 p-3 bg-surface-secondary rounded-xl overflow-x-auto text-xs font-mono border border-border-subtle text-tier-red-text whitespace-pre-wrap select-all">
                  {this.state.error.toString()}
                  {'\n\n'}
                  {this.state.error.stack || ''}
                </pre>
              </details>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
