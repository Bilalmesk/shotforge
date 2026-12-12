import { Component, type ReactNode } from 'react';

/** A view that throws shows the error and a way back, never a blank page. */
export default class ErrorBoundary extends Component<{ children: ReactNode; onReset?: () => void }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="crash">
          <h2>This view stopped working</h2>
          <p>{this.state.error.message || String(this.state.error)}</p>
          <button
            onClick={() => {
              this.setState({ error: null });
              this.props.onReset?.();
            }}
          >
            Back to the editor
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
