import type { DifferenceCause } from "./differenceCauses.ts";

// Old archived reports predate the three views. Only fields present on those reports are required.
export type ReportMode = "words" | "semantic" | "combined";
export type AttemptMode = Exclude<ReportMode, "combined">;
export type Evidence = {
  channelId: string;
  videoId: string;
  index: number;
  transcriptVersion: string;
  word?: string;
  typed?: string;
  mode?: AttemptMode;
  point?: string;
  status?: "covered" | "partial" | "missed" | "wrong";
  cue?: string;
  wordScore?: number;
  semanticScore?: number;
};

export type Ability = {
  key: string;
  mode?: AttemptMode;
  total: number;
  errors: number;
  score: number | null;
  videos: number;
  previous?: number | null;
  // Newer word skills count words. `sentences` marks them, and low..high is the likely range of the score.
  sentences?: number;
  low?: number | null;
  high?: number | null;
};

// Written wrong: `typed` is missing where nothing was written for the word
export type WrongPair = Evidence & { word: string };

// The match rate to expect on a video of `level`, and the range it is likely in
export type LevelEstimate = { level: number; score: number; low: number; high: number };
export type DictationLevel = { settled: false; videos: number; sentences: number } | LevelEstimate & {
  settled: true;
  videos: number;
  sentences: number;
  early: boolean;
  levels: LevelEstimate[];
  history: (LevelEstimate & { videos: number })[];
};

export type Focus = {
  key: string;
  mode?: AttemptMode;
  errors: number;
  total: number;
  videos: number;
  evidence: Evidence[];
  note?: string;
  sentences?: number;
  tentative?: boolean;
  pairs?: WrongPair[];
  // Against the previous report
  since?: "new" | "still";
};

export type Diagnosis = {
  count: number;
  differing: number;
  causes: { key: DifferenceCause; sentences: number; videos: number; share: number; evidence: Evidence[]; pairs?: WrongPair[] }[];
  length: { limit: number; short: { total: number; gaps: number }; long: { total: number; gaps: number } } | null;
  listens: { count: number; average: number; once: number; slowed: number } | null;
  second: {
    count: number;
    solved: number;
    improved: number;
    persistent: { key: DifferenceCause; sentences: number }[];
  } | null;
};

export type MistakeWord = {
  word: string;
  errors: number;
  videos: number;
  status: "recovered" | "improving" | "review";
  evidence: Evidence[];
};

export type TrainingDay = {
  day: number;
  minutes: number;
  skill: string | null;
  cause?: DifferenceCause;
  kind: "review" | "transfer" | "test" | "mixed";
  mode?: AttemptMode;
};

export type Trend = {
  date: string;
  accuracy: number | null;
  sentences: number;
  review: number | null;
  semantic: number | null;
  semanticReview?: number | null;
  semanticCount?: number;
};

export type ReportComparison = {
  current: number;
  previous: number;
  level: number;
  sentences: number;
  previousSentences: number;
  margin?: number;
  changed?: boolean;
};

export type PointCounts = Record<"covered" | "partial" | "missed" | "wrong", number>;

export type SemanticStats = {
  score: number | null;
  reviewScore: number | null;
  dimensions: Record<"main_idea" | "details" | "accuracy", number | null>;
  points: PointCounts;
  categories: (PointCounts & { key: string; total: number; videos: number })[];
  comparison: ReportComparison | null;
  repeated: number;
  recovered: number;
};

export type JointStats = {
  count: number;
  wordScore: number | null;
  semanticScore: number | null;
  strongBoth: number;
  wordsAhead: number;
  meaningAhead: number;
  needsBoth: number;
  evidence: Evidence[];
};

export type ReportView = {
  focus: Focus[];
  plan: TrainingDay[];
  abilities: Ability[];
  adequate: boolean;
  summary: string;
  strengths: string[];
  tips: string[];
};

export type StageContent = {
  summary: string;
  strengths: string[];
  tips: string[];
  ai: boolean;
  videos: number;
  sentences: number;
  accuracy: number | null;
  reviewAccuracy: number | null;
  semanticCount: number;
  abilities: Ability[];
  focus: Focus[];
  words: MistakeWord[];
  plan: TrainingDay[];
  comparison: ReportComparison | null;
  recovered: number;
  repeated: number;
  trends: Trend[];
  mode?: ReportMode;
  views?: Partial<Record<ReportMode, ReportView>>;
  semantic?: SemanticStats;
  joint?: JointStats;
  recent?: { words: number; semantic: number; joint: number };
  sampleCount?: number;
  sourceCounts?: { firstWords: number; savedWords: number; firstSemantic: number; savedSemantic: number };
  preliminary?: boolean;
  // Since the reports separate unfinished sentences
  stage?: "collecting" | "early" | "full" | null;
  needed?: number | null;
  complete?: number;
  incomplete?: number;
  reviewCount?: number;
  diagnosis?: Diagnosis | null;
  // Since the reports allow for the difficulty of the videos
  level?: DictationLevel | null;
  change?: ReportComparison | null;
  improved?: { key: string; mode?: AttemptMode; previous: number; current: number }[];
};

export type StageMeta = {
  id: number;
  language: string;
  milestone: number;
  explanationLanguage: string;
  trial: boolean;
  createdAt: string;
  unread: boolean;
  mode?: ReportMode;
  wordScore?: number | null;
  semanticScore?: number | null;
  sampleCount?: number;
};

export type StageReport = StageMeta & {
  content: StageContent;
  completedDays: number[];
  completedDaysByView?: Partial<Record<ReportMode, number[]>>;
};

export type LanguageProgress = {
  language: string;
  level?: DictationLevel | null;
  practiceVideos?: number;
  practiceSentences?: number;
  videos: number;
  sentences: number;
  complete?: number;
  next: number;
  accuracy: number | null;
  minutes: number | null;
  preliminary?: StageContent | null;
  words?: number;
  semantic?: number;
  semanticVideos?: number;
  semanticEligible?: number;
  saved?: number;
  historyPending?: boolean;
};

export type ListeningOverview = {
  full: boolean;
  trialUsed: boolean;
  languages: LanguageProgress[];
  history: StageMeta[];
  pending: string[];
  exhausted?: string[];
  retryAfterSeconds?: Record<string, number>;
  failed: string[];
  minSentences: number;
  minPerVideo: number;
  interval: number;
  stages?: { early: number; full: number };
  historyPending?: boolean;
  historyFailed?: boolean;
};

export type ReportRecommendation = {
  channelId: string;
  channelName?: string;
  channelImage?: string;
  videoId: string;
  title: string;
  level?: number;
  skill?: string;
  mode?: ReportMode;
};

// How far one video's language is from its next report
export type ReportCounter = {
  language: string;
  videos: number;
  next: number;
  first: boolean;
  complete: number;
  minSentences: number;
  minPerVideo: number;
  here: number;
  locked: boolean;
};
