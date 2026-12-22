// GET /ai/access. Older responses expose the trial limits but omit the metered limits.
export interface PackAccess {
  full: boolean;
  source: "ai_pack" | "membership" | "admin" | null;
  aiPackExpireTime: number | null;
  trial?: { overviewVideos: number; analyzedSentences: number; glossaryWords: number };
  reportReview?: { trial: number; full: number; perSentence: number };
  limits?: Partial<Record<"semantic_dictation" | "dictation_summary" | "shadowing", { trial: number; full: number }>>;
}

// Keep the previous API compatible during a rolling release. All card and preview text uses this map.
export function packLimits(access?: PackAccess | null) {
  const { trial, limits } = access ?? {};
  return {
    overview: trial?.overviewVideos ?? 3,
    sentences: trial?.analyzedSentences ?? 3,
    glossary: trial?.glossaryWords ?? 3,
    semanticTrial: limits?.semantic_dictation?.trial ?? 2,
    semanticFull: limits?.semantic_dictation?.full ?? 100,
    reviewTrial: access?.reportReview?.trial ?? 20,
    reviewFull: access?.reportReview?.full ?? 100,
    reviewPerSentence: access?.reportReview?.perSentence ?? 2,
    summaryTrial: limits?.dictation_summary?.trial ?? 3,
    summaryFull: limits?.dictation_summary?.full ?? 100,
    voiceTrial: limits?.shadowing?.trial ?? 5,
    voiceFull: limits?.shadowing?.full ?? 1500,
  };
}

export interface ListeningStats {
  sentences: number;
  videos: number;
  wordVideos?: number;
  accuracy: number | null;
  skills: Record<string, { total: number; errors: number }>;
  semantic: { count: number; main_idea: number | null; details: number | null; accuracy: number | null };
}

export interface CoachProfile {
  full: boolean;
  hasMore?: boolean;
  days: number;
  first: ListeningStats;
  review: ListeningStats;
  previous: ListeningStats;
  reports: Array<{
    title: string;
    createdAt: string;
    channelId: string;
    videoId: string;
    mode?: "words" | "semantic";
    summary: string;
    strengths?: string[];
    weaknesses?: string[];
    coaching?: { index: number; note: string }[];
    tips: string[];
    encouragement: string;
    language: string;
  }>;
}

// Only compare first attempts across windows with enough material from more than one video.
// This is a display threshold for a descriptive comparison, not a test of significance.
export function firstAttemptDifference(current: ListeningStats, previous: ListeningStats) {
  // Mixed-mode totals can include videos where the learner has only ever retold sentences.
  const enough = (period: ListeningStats) => period.sentences >= 10 &&
    (period.wordVideos ?? (period.semantic.count ? 0 : period.videos)) >= 2;
  if (!enough(current) || !enough(previous) || current.accuracy == null || previous.accuracy == null) return null;
  return Math.round(current.accuracy) - Math.round(previous.accuracy);
}

export function practiceSkills(stats: ListeningStats) {
  // Rank by number of sentences that need work. A single rare miss should not dominate by ratio.
  return Object.entries(stats.skills)
    .filter(([, { total, errors }]) => total > 0 && errors > 0)
    .sort(([, a], [, b]) => b.errors - a.errors || a.total - b.total);
}
