import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { reportError } from '@/lib/error-reporter';
import { recover, recoveryFor, RECOVERY_WAIT_MS } from '@/lib/module-recovery';

// =====================================================================
// ONE PAGE THAT FAILS IS ONE PAGE, NOT THE WORKSPACE (Step 123).
// ---------------------------------------------------------------------
// Wraps the page open in the workspace. If that page throws while it is
// drawn, the reader sees why in its place, with a way to try again or to
// go to the Dashboard, and the menu, the header and every other page keep
// working. Without it, one error unmounted the whole app and left a white
// page. Moving to another page (`resetKey`) clears it.
//
// Step 132: a page whose code a publication has removed is not a failure
// to tell the reader about. The tab reloads once by itself
// (lib/module-recovery.ts) and, until it has, this draws `waiting` (the
// Workspace's own loader), never the panel below.
// =====================================================================

interface Props {
  children: ReactNode;
  /** The page open: a new one starts clean. */
  resetKey: string;
  onDashboard?: () => void;
  /** Drawn while a stale tab's reload is on its way. */
  waiting?: ReactNode;
}

interface State { failed: boolean; recovering: boolean; key: string }

export class WorkspacePageBoundary extends Component<Props, State> {
  state: State = { failed: false, recovering: false, key: this.props.resetKey };
  private giveUp: number | undefined;

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { failed: true, recovering: recoveryFor(error) };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey !== state.key ? { failed: false, recovering: false, key: props.resetKey } : null;
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // A file a publication removed: the reload fetches the current build.
    if (recover(error, info.componentStack ?? '')) {
      this.giveUp = window.setTimeout(() => this.setState({ recovering: false }), RECOVERY_WAIT_MS);
      return;
    }
    if (this.state.recovering) this.setState({ recovering: false });
    console.error('A workspace page could not be shown', error, info.componentStack);
    // Step 131 (D8): told to the site's own error log, with no name, email
    // address or account (lib/error-reporter.ts).
    reportError(error, 'render');
  }

  componentWillUnmount() {
    window.clearTimeout(this.giveUp);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    if (this.state.recovering) return <div data-recovering>{this.props.waiting ?? null}</div>;
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-16 text-center font-body" role="alert" data-page-error>
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-accent/10 text-accent">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </span>
        <h2 className="mt-4 font-serif text-2xl text-accent">This page could not be shown</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Something went wrong while it was drawn. The rest of the workspace still works: try again, or open another page from the menu.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button type="button" data-ro className="inline-flex h-11 items-center rounded-md bg-accent px-5 text-sm text-accent-foreground lg:h-10" onClick={() => this.setState({ failed: false, recovering: false })}>
            Try again
          </button>
          {this.props.onDashboard && (
            <button type="button" data-ro className="inline-flex h-11 items-center rounded-md border border-separator px-5 text-sm text-accent lg:h-10" onClick={this.props.onDashboard}>
              Open the Dashboard
            </button>
          )}
        </div>
      </div>
    );
  }
}

export default WorkspacePageBoundary;
