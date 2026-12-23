import { Component, ErrorInfo, ReactNode } from 'react';
import { BTN_PRIMARY, CARD_RAISED, cx } from './cls';

interface State {
  failed: boolean;
}

/** Catches unexpected render errors so a corrupted state never leaves a blank screen. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Unhandled UI error', error, info);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4 font-sans text-slate-900">
        <div className={cx(CARD_RAISED, 'max-w-md space-y-3 p-6 text-center')}>
          <h1 className="text-xl font-semibold">Etwas ist schiefgelaufen.</h1>
          <p className="text-sm text-slate-600">Bitte die Seite neu laden. Gespeicherte Stimmungen bleiben erhalten.</p>
          <button type="button" onClick={() => window.location.reload()} className={cx('h-11 px-6 text-base', BTN_PRIMARY)}>
            Neu laden
          </button>
        </div>
      </div>
    );
  }
}
