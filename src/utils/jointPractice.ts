import type { TranscriptItem } from "./type.ts";

interface SessionFlags {
  transcriptVersion?: string;
  total: number;
  answers: { index: number }[];
  seen?: number[];
  blocked?: number[];
}

// The answers on screen that the server has refused since
export function newlyBlocked(shown: SessionFlags | null, next: SessionFlags | null): number[] {
  return (next?.blocked ?? []).filter((index) => shown?.answers.some((a) => a.index === index));
}

// Pick only unexposed clips with usable original audio boundaries. The server checks
// exposure again when accepting the batch.
export function jointCandidates(
  transcript: TranscriptItem[], version: string, revealed: number[], session: SessionFlags
): number[] {
  if (!version || session.transcriptVersion !== version || session.total !== transcript.length) return [];
  const exposed = new Set([...revealed, ...(session.seen ?? []), ...(session.blocked ?? []), ...session.answers.map((a) => a.index)]);
  const batch: number[] = [];
  for (let i = 0; i < transcript.length && batch.length < 5; i++) {
    const item = transcript[i];
    if (exposed.has(i) || item.userInput?.trim() || !/[\p{L}\p{N}]/u.test(item.transcript)) continue;
    if (!Number.isFinite(item.start) || !Number.isFinite(item.end) || item.start < 0 || item.end <= item.start) continue;
    batch.push(i);
  }
  return batch;
}

// An exercise suggestion for one response, not an estimate of a learner's overall level.
export function jointFocus(wordScore: number, meaningScore: number) {
  const strong = 80;
  if (wordScore >= strong) return meaningScore >= strong ? "jointBothStrong" : "jointMeaningFocus";
  return meaningScore >= strong ? "jointWordingFocus" : "jointBothFocus";
}
