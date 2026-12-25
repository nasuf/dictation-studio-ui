import type { Clip } from "./coach.ts";
import type { ReportMode } from "./listeningTypes.ts";
import type { SemanticResult } from "./type.ts";

export interface SemanticReviewReceipt {
  status: "pending" | "ready" | "failed";
  id: number;
  result: SemanticResult | null;
  attemptsLeft: number;
}

export function isRetelling(clip: Clip, view?: ReportMode) {
  // Mixed plans carry the actual mode on each clip. Existing, untagged drills are dictations.
  return (clip.mode ?? view) === "semantic";
}

export function reviewError(error: unknown) {
  const response = (error as {response?: {status?: number; data?: {error?: string}}})?.response;
  switch (response?.status) {
    case 401:
    case 403:
      return "reviewAccessDenied";
    case 404:
    case 409:
      return "reviewStale";
    case 429:
      return response.data?.error === "account_limit" ? "reviewMonthlyLimit"
        : response.data?.error === "sentence_limit" ? "reviewSentenceLimit" : "reviewBusy";
    case 422:
      return "aiContentBlocked";
    default:
      return "reviewRequestFailed";
  }
}

export function scoredResult(receipt: SemanticReviewReceipt): SemanticResult | null {
  const { id, result, status } = receipt;
  if (status !== "ready" || !Number.isSafeInteger(id) || id < 1 || !result) return null;
  if (!Number.isFinite(result.score) || result.score < 0 || result.score > 100 ||
      typeof result.feedback !== "string" || !Array.isArray(result.points)) return null;
  if (![result.main_idea, result.details, result.accuracy].every((n) => Number.isInteger(n) && n >= 0 && n <= 3)) return null;
  return result;
}

// Poll the receipt only. A lost response or a slow model must never trigger another scoring POST.
export function watchSemanticReview(id: number, options: {
  read: (id: number) => Promise<SemanticReviewReceipt>;
  onResult: (receipt: SemanticReviewReceipt) => void;
  onPause: (error?: unknown) => void;
  visibility: Pick<Document, "hidden" | "addEventListener" | "removeEventListener">;
}) {
  let stopped = false;
  let busy = false;
  let attempts = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function schedule(delay: number) {
    clearTimeout(timer);
    if (!stopped && !busy && !options.visibility.hidden) timer = setTimeout(check, delay);
  }

  function stop() {
    stopped = true;
    clearTimeout(timer);
    options.visibility.removeEventListener("visibilitychange", resume);
  }

  async function check() {
    if (stopped || busy || options.visibility.hidden) return;
    busy = true;
    try {
      const response = await options.read(id);
      if (stopped) return;
      if (response.id !== id) {
        stop();
        options.onPause();
      } else if (response.status !== "pending") {
        stop();
        options.onResult(response);
      } else if (++attempts >= 24) {
        stop();
        options.onPause();
      }
    } catch (error) {
      if (stopped) return;
      stop();
      options.onPause(error);
    } finally {
      busy = false;
      if (!stopped) schedule(Math.min(1500 + 500 * attempts, 6000));
    }
  }

  function resume() { schedule(250); }
  options.visibility.addEventListener("visibilitychange", resume);
  schedule(1200);
  return stop;
}
