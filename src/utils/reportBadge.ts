// Badge checks are cheap metadata reads. Only poll while the server is preparing a report.
export const REPORTS_PATH = "/dictation/reports";
export const REPORTS_CHANGED = "ds:reports-changed";
// A last answer can finish syncing just after navigation to the reports page.
export const REPORT_QUEUED = "ds:report-queued";

export const leftDictation = (previous: string, next: string) =>
  previous !== next && /^\/dictation\/video\/[^/]+\/[^/]+\/?$/.test(previous);

const BACKOFF_MS = [4_000, 9_000, 18_000, 35_000, 65_000, 120_000];
const FOCUS_COOLDOWN_MS = 30_000;

interface BadgeSource {
  load: () => Promise<{ unread: boolean; pending: boolean }>;
  update: (unread: boolean) => void;
  visible: () => boolean;
}

// One account, one timer, at most one request in flight. A successful read event arriving
// mid-request wins over that request's stale result. No storage shared by different learners.
export function reportBadgeWatcher({ load, update, visible }: BadgeSource) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inflight = false;
  let disposed = false;
  let dirty = false;
  let pending = false;
  let attempts = 0;
  let lastCheck = -Infinity;

  function schedule(delay: number) {
    clearTimeout(timer);
    if (!disposed && visible()) timer = setTimeout(check, delay);
  }

  async function check() {
    if (disposed || inflight || !visible()) return;
    inflight = true;
    dirty = false;
    lastCheck = Date.now();
    try {
      const result = await load();
      if (!disposed && !dirty) {
        update(result.unread);
        pending = result.pending && !result.unread;
      }
    } catch {
      // Preserve the last known value. A failed read cannot mark a report read.
    } finally {
      inflight = false;
      if (!disposed && visible()) {
        if (dirty) schedule(200);
        else if (pending && attempts < BACKOFF_MS.length) schedule(BACKOFF_MS[attempts++]);
      }
    }
  }

  function changed() {
    attempts = 0;
    dirty = true;
    if (!inflight) schedule(200);
  }

  function foreground() {
    if (!visible()) {
      clearTimeout(timer);
    } else if (!inflight && (dirty || pending || Date.now() - lastCheck >= FOCUS_COOLDOWN_MS)) {
      attempts = 0;
      schedule(200);
    }
  }

  // Schedule rather than fetch during mount so React StrictMode's discarded mount does no work.
  schedule(0);
  return {
    changed,
    foreground,
    dispose() {
      disposed = true;
      clearTimeout(timer);
    },
  };
}
