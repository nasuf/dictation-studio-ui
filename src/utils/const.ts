export const DEFAULT_DARK_MODE = false;
export const DEFAULT_LANGUAGE = "en";
export const USER_PLAN = {
  FREE: "Free",
  BASIC: "Basic",
  PRO: "Pro",
  PREMIUM: "Premium",
};
export const USER_PLAN_DURATION = {
  BASIC: 30,
  PRO: 90,
  PREMIUM: 180,
};
export const USER_ROLE = {
  ADMIN: "Admin",
  USER: "User",
};
export const DARK_THEME_CLASS_NAME = "dark";
export const JWT_ACCESS_TOKEN_KEY = "ds_a_token";
export const JWT_REFRESH_TOKEN_KEY = "ds_r_token";
export const USER_KEY = "user";
export const SUPPORT_EMAIL = "support@dictationstudio.com";
export const EMAIL_VERIFIED_KEY = "emailVerified";
// An invite code from an invite link (?ref=CODE), kept until a login applies it
export const INVITE_CODE_KEY = "ds_invite_code";

// The model behind every AI text and score, named wherever they show (components/AiNotice.tsx). Keep in step
// with MODEL in the backend's insights/generator.py and MODELS in server/pricing.mjs.
export const AI_MODEL = "deepseek-flash";

// What is sold, keyed by `${plan}:${duration}`. The AI pack is for lifetime members only
export const PLAN_TITLES: Record<string, string> = {
  "Premium:30": "monthlyMembership",
  "Premium:365": "yearlyMembership",
  "Premium:36500": "lifetimeMembership",
  "AI:30": "aiPackMonthly",
  "AI:365": "aiPackYearly",
  "AI:36500": "aiPackLifetime",
};

// What the free plan and a membership or AI pack include: [feature, free, paid]. An empty text means not included.
// The numbers come from packLimits. Keep in step with the table in server/pricing.mjs.
export const PLAN_COMPARISON: [string, string, string][] = [
  ["cmpDictation", "cmpDictationFree", "cmpUnlimited"],
  ["cmpMeaning", "cmpMeaningFree", "cmpMeaningPaid"],
  ["cmpOverview", "cmpOverviewFree", "cmpUnlimited"],
  ["cmpSentences", "cmpSentencesFree", "cmpUnlimited"],
  ["cmpSummary", "cmpSummaryFree", "cmpSummaryPaid"],
  ["cmpWords", "cmpWordsFree", "cmpUnlimited"],
  ["cmpVoice", "cmpVoiceFree", "cmpVoicePaid"],
  ["cmpReport", "cmpReportFree", "cmpReportPaid"],
  ["cmpRetry", "cmpRetryFree", "cmpRetryPaid"],
  ["cmpCombined", "", "cmpIncluded"],
  ["cmpProfile", "", "cmpIncluded"],
];

export const FILTER_OPTIONS = [
  {
    key: "removePrepositions",
    translationKey: "filterPrepositions",
    checked: false,
  },
  { key: "removePronouns", translationKey: "filterPronouns", checked: false },
  {
    key: "removeAuxiliaryVerbs",
    translationKey: "filterAuxiliaryVerbs",
    checked: false,
  },
  { key: "removeNumbers", translationKey: "filterNumbers", checked: false },
  {
    key: "removeArticleOrDeterminer",
    translationKey: "filterArticlesAndDeterminers",
    checked: false,
  },
  {
    key: "removeConjunctions",
    translationKey: "filterConjunctions",
    checked: false,
  },
];

export const COMPONENT_STYLE = {
  width: "640px",
  height: "390px",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};

export const ARTICLES_AND_DETERMINERS = [
  "a",
  "an",
  "the",
  "this",
  "that",
  "these",
  "those",
  "my",
  "your",
  "his",
  "her",
  "its",
  "our",
  "their",
  "some",
  "any",
  "many",
  "much",
  "few",
  "little",
  "several",
  "enough",
  "all",
  "both",
  "each",
  "every",
];

export const VISIBILITY_OPTIONS = {
  Public: "public",
  Private: "private",
  All: "all",
};

export const LANGUAGES = {
  English: "en",
  Chinese: "zh",
  Japanese: "ja",
  Korean: "ko",
  German: "de",
  Spanish: "es",
  French: "fr",
  All: "all",
};

// Topic tags of a video, picked by AI from this list (the backend's content/tags.py); named as tag_<key>
export const VIDEO_TAGS = [
  "science_tech",
  "nature_animals",
  "health_body",
  "mind_brain",
  "history_culture",
  "society_people",
  "work_business",
  "education_learning",
  "daily_life",
  "food",
  "travel_geography",
  "arts_entertainment",
] as const;
export type VideoTag = (typeof VIDEO_TAGS)[number];
