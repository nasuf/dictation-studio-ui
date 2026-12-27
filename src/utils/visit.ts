// Counts a visit once per tab, with where it came from. No cookie, no identifier: the server only adds one.
// The label stays in the tab until sign-up, so a new account can say what brought it here.
const SOURCE_KEY = "visitSource";
// Someone has signed in with this browser before. Survives signing out.
export const KNOWN_KEY = "signedInBefore";
// Opened from an email or a payment page, in the middle of something
const RETURNS = /^\/(signup-|reset-password|payment)/;

export const signedInBefore = () => localStorage.getItem(KNOWN_KEY) !== null;
export const rememberSignIn = () => localStorage.setItem(KNOWN_KEY, "1");
export const visitSource = (): string | undefined => sessionStorage.getItem(SOURCE_KEY) ?? undefined;

// utm_source, an invite link, the site that linked here, or a page of ours without the app (server/articles.mjs)
export function sourceOf(address: string, referrer: string): string {
  const url = new URL(address);
  const named = url.searchParams.get("utm_source")?.trim();
  if (named) return named.toLowerCase().slice(0, 60);
  if (url.searchParams.has("ref")) return "invite";
  try {
    const from = new URL(referrer);
    return from.host === url.host ? "articles" : from.hostname.replace(/^www\./, "").slice(0, 60);
  } catch {
    return "direct";
  }
}

export function recordVisit(send: (visit: { source: string; known: boolean }) => Promise<unknown>) {
  if (visitSource() || navigator.webdriver || RETURNS.test(window.location.pathname)) return;
  const source = sourceOf(window.location.href, document.referrer);
  sessionStorage.setItem(SOURCE_KEY, source);
  void send({ source, known: signedInBefore() }).catch(() => undefined);
}
