import { Component, type ErrorInfo, type ReactNode } from 'react';

export class GameBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('The game could not be displayed.', error, info);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="app"><section className="stop">
      <h1>The game could not be displayed.</h1>
      <p role="alert">An unexpected error interrupted the game. Starting a new run will replace the saved run in this browser.</p>
      <div className="stop-actions">
        <button className="btn primary" onClick={() => {
          try {
            const debug = new URLSearchParams(window.location.search).get('start') === 'wildwood';
            localStorage.removeItem(debug ? 'thimble-and-thorn/debug-wildwood' : 'thimble-and-thorn/run');
          } catch (error) { console.error('Could not clear the saved run.', error); }
          // Drop the debug-start query as well, so recovery always opens the title.
          window.location.assign(window.location.pathname);
        }}>Start a new run</button>
        <button className="btn" onClick={() => window.location.reload()}>Reload</button>
      </div>
    </section></main>;
  }
}
