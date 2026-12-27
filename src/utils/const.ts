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

// Identical AI benefits for both membership offers and the add-on for existing lifetime members.
export const AI_PACK_FEATURES = [
  "planStageFull",
  "planAiOverviewAll",
  "planAiSentenceAll",
  "planGlossaryFull",
  "planSemanticFull",
  "planReviewFull",
  "planCombinedFull",
  "planSummaryFull",
  "planVoiceFull",
  "planProfileFull",
];
export const AI_TRIAL_FEATURES = [
  "planStageTrial",
  "planAiOverviewTrial",
  "planAiSentenceTrial",
  "planGlossaryTrial",
  "planSemanticTrial",
  "planReviewTrial",
  "planCombinedTrial",
  "planSummaryTrial",
  "planVoiceTrial",
  "planReportsTrial",
];

const MEMBERSHIP_FEATURES = ["unlimitedDictations", "unlimitedRedictations", ...AI_PACK_FEATURES];

// The Free plan card; paid plans and prices come from GET /payment/zpay/products
export const FREE_PLAN_CARD = {
  id: USER_PLAN.FREE,
  title: "freePlan",
  price: 0,
  duration: "unlimitedTime",
  features: [
    "planDictationFree",
    "unlimitedRedictations",
    ...AI_TRIAL_FEATURES,
  ].map((feature) => ({ feature, included: true })),
};

// Card text and features per product, keyed by `${plan}:${duration}`
export const PRODUCT_CARDS: Record<string, { title: string; duration: string; features: string[] }> = {
  // The monthly ones are subscriptions, sold in USD only
  "Premium:30": { title: "monthlyMembership", duration: "monthUnit", features: MEMBERSHIP_FEATURES },
  "Premium:365": { title: "yearlyMembership", duration: "oneYear", features: MEMBERSHIP_FEATURES },
  "Premium:36500": {
    title: "lifetimeMembership",
    duration: "lifetimeDuration",
    features: [
      "unlimitedDictationsForever",
      "unlimitedRedictations",
      ...AI_PACK_FEATURES,
      "planNoRenewal",
    ],
  },
  // Sold only to lifetime members
  "AI:30": { title: "aiPackMonthly", duration: "monthUnit", features: AI_PACK_FEATURES },
  "AI:365": { title: "aiPackYearly", duration: "oneYear", features: AI_PACK_FEATURES },
  "AI:36500": {
    title: "aiPackLifetime",
    duration: "lifetimeDuration",
    features: [...AI_PACK_FEATURES, "planNoRenewal"],
  },
};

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
