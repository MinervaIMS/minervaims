// =====================================================================
// A TAB LEFT OPEN ON AN OLDER BUILD RECOVERS BY ITSELF, AND QUIETLY
// (Steps 123 and 129b; one file and a quiet screen since Step 132).
// ---------------------------------------------------------------------
// Every publication replaces the site's code files. A tab opened before
// it still names the old files, so the first page it has not fetched yet
// fails to load ("Importing a module script failed"). The answer is one
// reload, which fetches the current build; the reader loses nothing,
// because the page they asked for had not opened yet.
//
// WHAT THE READER SEES IS THE LOADER, NEVER AN ERROR. Until Step 132 the
// app drew "Something went wrong" for the half second the reload took to
// arrive, and the President saw the site announce a failure and then
// open the page anyway. A boundary now asks this file whether a reload is
// on its way (`recoveryFor`) and waits on the loader if it is. The error
// screen is kept for what a reload cannot fix: a failure that is not a
// missing file, or one that two reloads have not cured.
//
// AT MOST TWO RELOADS, counted in this tab's session storage (and by the
// address, where storage is closed), so a file that is really gone can
// never turn into a loop. The counter starts again once the app has
// drawn (`recoveryDone`), so the next publication recovers too.
// =====================================================================

const RELOAD_KEY = "__module_reload_attempted__";
export const RELOAD_PARAM = "module-reload";
const MAX_RELOADS = 2;

/** Is this the failure of a tab that names files a publication removed? */
export const isRecoverableModuleError = (value: unknown) => {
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

/** What an error says, for the test above: its message and where it came from. */
export const errorDetails = (error: unknown, extra = ""): string => {
  if (typeof error === "string") return `${error}\n${extra}`;
  const e = error as { message?: unknown; stack?: unknown } | null | undefined;
  return `${typeof e?.message === "string" ? e.message : ""}\n${typeof e?.stack === "string" ? e.stack : ""}\n${extra}`;
};

let reloading = false;

/** A reload has been started: this page is about to be replaced. */
export const reloadPending = () => reloading;

/** Reloads already tried for this failure. Where storage is closed, the
 *  address counts instead: a page that is itself a recovery reload has
 *  had its one try. */
const attempts = (): number => {
  try {
    return Number(sessionStorage.getItem(RELOAD_KEY) ?? "0");
  } catch {
    try {
      return new URL(window.location.href).searchParams.has(RELOAD_PARAM) ? MAX_RELOADS : 0;
    } catch {
      return MAX_RELOADS;
    }
  }
};

/** Start the reload that fetches the current build. True when one is on
 *  its way, false when the tries are used up. */
export const tryReload = (): boolean => {
  if (reloading) return true;
  const tried = attempts();
  if (tried >= MAX_RELOADS) return false;
  reloading = true;
  try {
    sessionStorage.setItem(RELOAD_KEY, String(tried + 1));
  } catch {
    /* counted by the address instead */
  }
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
  return true;
};

/**
 * What a boundary does with an error it caught, in two moments.
 *
 * `recoveryFor` is asked while the fallback is being chosen (it starts
 * nothing): true when this is a missing-file failure a reload can still
 * fix, so the boundary draws the loader and not an error.
 * `recover` is called once the error is committed: it starts the reload
 * and says whether one is on its way.
 */
export const recoveryFor = (error: unknown): boolean =>
  isRecoverableModuleError(errorDetails(error)) && (reloading || attempts() < MAX_RELOADS);

export const recover = (error: unknown, extra = ""): boolean =>
  isRecoverableModuleError(errorDetails(error, extra)) ? tryReload() : false;

/** How long a boundary waits on the loader for the reload to replace the
 *  page before it shows the way out after all. */
export const RECOVERY_WAIT_MS = 8000;

/** The app has drawn: the counter starts again and the address is cleaned. */
export const recoveryDone = () => {
  try {
    sessionStorage.removeItem(RELOAD_KEY);
  } catch {
    /* nothing was counted */
  }
  const url = new URL(window.location.href);
  if (!url.searchParams.has(RELOAD_PARAM)) return;
  url.searchParams.delete(RELOAD_PARAM);
  window.history.replaceState(window.history.state, "", url);
};
