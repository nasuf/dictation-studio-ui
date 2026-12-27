const KEY = "reloadedForNewVersion";
const AGAIN_AFTER_MS = 60_000;

// A tab left open over a release asks for parts of the page that are no longer there. Load the new version, but
// not over and over when the network is the problem.
export function reloadOnNewVersion() {
  window.addEventListener("vite:preloadError", (event) => {
    const last = Number(sessionStorage.getItem(KEY));
    if (Date.now() - last < AGAIN_AFTER_MS) return;
    sessionStorage.setItem(KEY, String(Date.now()));
    event.preventDefault();
    window.location.reload();
  });
}
