import { createRoot } from "react-dom/client";
import { Component, startTransition, type ErrorInfo, type ReactNode } from "react";
import { HelmetProvider } from "react-helmet-async";
import App from "./App.tsx";
import "./index.css";
import { installInputZoomGuard } from "./lib/input-zoom-guard";
import { installLinkGuard } from "./lib/link-guard";
import { installErrorReporter, reportError } from "./lib/error-reporter";
import { initPerfMode } from "./lib/perf";
import { PRERENDER_ATTRIBUTE } from "./lib/prerender";

// Auto-recover from stale chunk references after a new deploy.
// When index.html still in the browser points at vendor/asset hashes that no
// longer exist on the server, dynamic imports throw "Importing a module script
// failed". Reload once to fetch the new index.html and chunk hashes.
const RELOAD_KEY = "__module_reload_attempted__";
const RELOAD_PARAM = "module-reload";
const MAX_RELOADS = 2;
const isRecoverableModuleError = (value: unknown) => {
  const msg = typeof value === "string" ? value : "";
  return (
    msg.includes("Importing a module script failed") ||
    msg.includes("Failed to fetch dynamically imported module") ||
    msg.includes("error loading dynamically imported module") ||
    /Loading chunk \S+ failed/i.test(msg) ||
    // A long-lived Vite tab can briefly retain React from the previous
    // optimized-dependency generation while react-dom has already updated.
    // Hooks then reach the inactive singleton dispatcher and the app blanks.
    // Step 123: only those precise messages. A bare "useState" matched the
    // stack of ANY error thrown by a component (React's frames are named
    // useState), so an ordinary bug reloaded the page twice and then left
    // it white for the rest of the session.
    msg.includes("dispatcher.useState") ||
    /reading ['"]useState['"]/.test(msg) ||
    msg.includes("Invalid hook call")
  );
};
let reloading = false;
const tryReload = () => {
  if (reloading) return;
  const attempts = Number(sessionStorage.getItem(RELOAD_KEY) ?? "0");
  if (attempts >= MAX_RELOADS) return;
  reloading = true;
  sessionStorage.setItem(RELOAD_KEY, String(attempts + 1));
  const finish = () => {
    const url = new URL(window.location.href);
    // A fresh query string forces a network fetch of index.html, which in turn
    // hands the tab the module URLs of the current dependency generation
    // instead of the cached ones that reference a dead React copy.
    url.searchParams.set(RELOAD_PARAM, Date.now().toString());
    window.location.replace(url.toString());
  };
  // Drop any service-worker/HTTP cache copies of the stale module graph first.
  if (typeof caches !== "undefined" && caches.keys) {
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .catch(() => undefined)
      .finally(finish);
  } else {
    finish();
  }
};
window.addEventListener("error", (e) => {
  const details = `${e.message ?? ""}\n${e.error?.stack ?? ""}`;
  if (isRecoverableModuleError(details)) tryReload();
});
window.addEventListener("unhandledrejection", (e) => {
  const reason = e.reason;
  const details = typeof reason === "string"
    ? reason
    : `${reason?.message ?? ""}\n${reason?.stack ?? ""}`;
  if (isRecoverableModuleError(details)) tryReload();
});

interface ModuleRecoveryBoundaryProps {
  children: ReactNode;
}

interface ModuleRecoveryBoundaryState {
  failed: boolean;
}

// Step 123: a boundary that draws something. Without a fallback, an error
// anywhere unmounted the whole app and the reader was left with a white,
// unresponsive page; now they are told, and can reload.
class ModuleRecoveryBoundary extends Component<ModuleRecoveryBoundaryProps, ModuleRecoveryBoundaryState> {
  state: ModuleRecoveryBoundaryState = { failed: false };

  static getDerivedStateFromError(): ModuleRecoveryBoundaryState {
    return { failed: true };
  }

  componentDidMount() {
    // This lifecycle runs only after React has committed successfully. The
    // static loader already inside #root must not be mistaken for a commit.
    sessionStorage.removeItem(RELOAD_KEY);
    const url = new URL(window.location.href);
    if (!url.searchParams.has(RELOAD_PARAM)) return;
    url.searchParams.delete(RELOAD_PARAM);
    window.history.replaceState(window.history.state, "", url);
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    const details = `${error.message}\n${error.stack ?? ""}\n${info.componentStack ?? ""}`;
    if (isRecoverableModuleError(details)) tryReload();
    // Step 131 (D8): a failure the reader is left with goes to the site's
    // own error log (lib/error-reporter.ts), unless a reload is fixing it.
    if (!reloading) reportError(error, "render");
  }

  render() {
    if (!this.state.failed) return this.props.children;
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
