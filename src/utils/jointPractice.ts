import type { TranscriptItem } from "./type.ts";

interface SessionFlags {
  answers: { index: number }[];
  blocked?: number[];
}

// The answers on screen that the server has refused since
export function newlyBlocked(shown: SessionFlags | null, next: SessionFlags | null): number[] {
  return (next?.blocked ?? []).filter((index) => shown?.answers.some((a) => a.index === index));
}

// Whether a sentence can be retold and then written down word for word: only while its original is unknown.
// The server checks again, against what was practised elsewhere.
export function canPair(index: number, item: TranscriptItem | undefined, revealed: number[], session: SessionFlags | null): boolean {
  if (!session || !item || !/[\p{L}\p{N}]/u.test(item.transcript)) return false;
  if (revealed.includes(index) || item.userInput?.trim()) return false;
  return !session.answers.some((a) => a.index === index) && !session.blocked?.includes(index);
}

// An exercise suggestion for one response, not an estimate of a learner's overall level.
export function jointFocus(wordScore: number, meaningScore: number) {
  const strong = 80;
  if (wordScore >= strong) return meaningScore >= strong ? "jointBothStrong" : "jointMeaningFocus";
  return meaningScore >= strong ? "jointWordingFocus" : "jointBothFocus";
}
