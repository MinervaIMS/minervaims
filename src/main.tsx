import { createRoot } from "react-dom/client";
import { Component, startTransition, type ErrorInfo, type ReactNode } from "react";
import { HelmetProvider } from "react-helmet-async";
import App from "./App.tsx";
import "./index.css";
import { installInputZoomGuard } from "./lib/input-zoom-guard";
import { installLinkGuard } from "./lib/link-guard";
import { installErrorReporter, reportError } from "./lib/error-reporter";
import { errorDetails, isRecoverableModuleError, recover, recoveryDone, recoveryFor, reloadPending, tryReload, RECOVERY_WAIT_MS } from "./lib/module-recovery";
import { PageLoader } from "./components/shared/PageLoader";
import { initPerfMode } from "./lib/perf";
import { PRERENDER_ATTRIBUTE } from "./lib/prerender";

// A tab left open on an older build recovers by itself (lib/module-recovery.ts):
// a page whose code a publication has removed is answered with one reload,
// and the reader waits on the loader, never on an error screen (Step 132).
window.addEventListener("error", (e) => {
  if (isRecoverableModuleError(`${e.message ?? ""}\n${e.error?.stack ?? ""}`)) tryReload();
});
window.addEventListener("unhandledrejection", (e) => {
  if (isRecoverableModuleError(errorDetails(e.reason))) tryReload();
});

interface ModuleRecoveryBoundaryProps {
  children: ReactNode;
}

interface ModuleRecoveryBoundaryState {
  failed: boolean;
  /** The failure is a missing file and a reload is fixing it: draw the loader. */
  recovering: boolean;
}

// Step 123: a boundary that draws something. Without a fallback, an error
// anywhere unmounted the whole app and the reader was left with a white,
// unresponsive page; now they are told, and can reload.
//
// Step 132: told only when there is something to tell. While the reload of
// a stale tab is on its way the boundary draws the page loader, the same
// screen the reader was already looking at, so the recovery is one quiet
// wait and not "Something went wrong" followed by the page opening anyway.
class ModuleRecoveryBoundary extends Component<ModuleRecoveryBoundaryProps, ModuleRecoveryBoundaryState> {
  state: ModuleRecoveryBoundaryState = { failed: false, recovering: false };
  private giveUp: number | undefined;

  static getDerivedStateFromError(error: unknown): ModuleRecoveryBoundaryState {
    return { failed: true, recovering: recoveryFor(error) };
  }

  componentDidMount() {
    // This lifecycle runs only after React has committed successfully. The
    // static loader already inside #root must not be mistaken for a commit.
    recoveryDone();
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    const onItsWay = recover(error, info.componentStack ?? "");
    // Step 131 (D8): a failure the reader is left with goes to the site's
    // own error log (lib/error-reporter.ts), unless a reload is fixing it.
    if (!reloadPending()) reportError(error, "render");
    if (onItsWay) {
      // The reload replaces this page. Should it not arrive, say so after all.
      this.giveUp = window.setTimeout(() => this.setState({ recovering: false }), RECOVERY_WAIT_MS);
    } else if (this.state.recovering) {
      this.setState({ recovering: false });
    }
  }

  componentWillUnmount() {
    window.clearTimeout(this.giveUp);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    if (this.state.recovering) {
      return (
        <div data-recovering>
          <PageLoader />
        </div>
      );
    }
    return (
      <div role="alert" className="flex min-h-screen items-center justify-center bg-background px-4 font-body" data-app-error>
        <div className="max-w-md text-center">
          <h1 className="font-serif text-2xl text-accent">Something went wrong</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            The page stopped while it was being drawn. Reloading usually brings it back.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button type="button" className="inline-flex h-11 items-center rounded-md bg-accent px-5 text-sm text-accent-foreground" onClick={() => window.location.reload()}>
              Reload
            </button>
            <a href="/" className="inline-flex h-11 items-center rounded-md border border-separator px-5 text-sm text-accent">
              Back to the website
            </a>
          </div>
        </div>
      </div>
    );
  }
}


// Suspend viewport scaling while a field has focus, so iOS never zooms
// into a control and leaves the reader magnified afterwards.
installInputZoomGuard();
// A link opens a page; it never runs a script (Step 106, lib/link-guard.ts).
installLinkGuard();
// A page that fails is reported to the site's own error log, with no name,
// email address or account (Step 131, D8; lib/error-reporter.ts).
installErrorReporter();

// Decide the motion budget BEFORE React renders, so no component ever mounts
// an ambient WebGL layer and then discards it. See lib/perf.ts: this is what
// keeps the in-app browsers of social media apps from stuttering through
// animations that Safari and Chrome handle without effort.
initPerfMode();

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Application root element is missing");

const app = (
  <ModuleRecoveryBoundary>
    <HelmetProvider>
      <App />
    </HelmetProvider>
  </ModuleRecoveryBoundary>
);
const root = createRoot(rootElement);
// OVER THE HOMEPAGE'S FIRST SCREEN THE APP IS DRAWN IN SLICES (Step 102).
// That screen is already on display (lib/prerender.ts), so nothing is
// waiting for the app's first frame: it is drawn as a transition, which
// lets the browser keep answering the reader while it is built, and then
// replaces the same screen in one step. Every other address renders as it
// always has, loader included.
if (document.documentElement.getAttribute(PRERENDER_ATTRIBUTE) === "home") {
  startTransition(() => root.render(app));
} else {
  root.render(app);
}
