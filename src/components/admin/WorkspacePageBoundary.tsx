import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { reportError } from '@/lib/error-reporter';

// =====================================================================
// ONE PAGE THAT FAILS IS ONE PAGE, NOT THE WORKSPACE (Step 123).
// ---------------------------------------------------------------------
// Wraps the page open in the workspace. If that page throws while it is
// drawn, the reader sees why in its place, with a way to try again or to
// go to the Dashboard, and the menu, the header and every other page keep
// working. Without it, one error unmounted the whole app and left a white
// page. Moving to another page (`resetKey`) clears it.
// =====================================================================

interface Props {
  children: ReactNode;
  /** The page open: a new one starts clean. */
  resetKey: string;
  onDashboard?: () => void;
}

interface State { failed: boolean; key: string }

export class WorkspacePageBoundary extends Component<Props, State> {
  state: State = { failed: false, key: this.props.resetKey };

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey !== state.key ? { failed: false, key: props.resetKey } : null;
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('A workspace page could not be shown', error, info.componentStack);
    // Step 131 (D8): told to the site's own error log, with no name, email
    // address or account (lib/error-reporter.ts).
    reportError(error, 'render');
  }

  render() {
    if (!this.state.failed) return this.props.children;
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
          <button type="button" data-ro className="inline-flex h-11 items-center rounded-md bg-accent px-5 text-sm text-accent-foreground lg:h-10" onClick={() => this.setState({ failed: false })}>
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
