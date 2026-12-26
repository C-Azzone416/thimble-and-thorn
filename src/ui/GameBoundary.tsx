import { Component, type ErrorInfo, type ReactNode } from 'react';

export class GameBoundary extends Component<{ children: ReactNode; clearSave?: () => Promise<void> }, { failed: boolean; recovering: boolean }> {
  state = { failed: false, recovering: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('The game could not be displayed.', error, info);
  }
  private startOver = async () => {
    if (this.state.recovering) return;
    this.setState({ recovering: true });
    try { await this.props.clearSave?.(); }
    catch { console.error('Could not clear the saved run.'); }
    // Drop the debug-start query as well, so recovery always opens the title.
    window.location.assign(window.location.pathname);
  };
  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="app"><section className="stop">
      <h1>The game could not be displayed.</h1>
      <p role="alert">An unexpected error interrupted the game. Starting a new run will replace the saved run in this browser.</p>
      <div className="stop-actions">
        <button className="btn primary" disabled={this.state.recovering} onClick={this.startOver}>Start a new run</button>
        <button className="btn" disabled={this.state.recovering} onClick={() => window.location.reload()}>Reload</button>
      </div>
    </section></main>;
  }
}
