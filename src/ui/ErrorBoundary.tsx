import { Component, type ReactNode } from 'react';

/** Keeps a fault in one screen from taking the whole interface down: shows a message with a way out. */
export class ErrorBoundary extends Component<{ children: ReactNode; label: string; action: string; onAction: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    console.error(e);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="ui-fault">
        <b>{this.props.label}</b>
        <button
          className="btn"
          onClick={() => {
            this.props.onAction();
            this.setState({ failed: false });
          }}
        >
          {this.props.action}
        </button>
      </div>
    );
  }
}
