import type { AfterMistake } from "./afterMistake";
import type { VideoTag } from "./const";
import type { Currency, PayMethod, SalePlan } from "./plans";

export interface UserInfo {
  username: string;
  email: string;
  avatar: string;
  language: string;
  // The language AI explanations are written in (see hooks/useExplanationLanguage.ts)
  explanation_language?: "zh" | "zhTraditional" | "en" | "ja" | "ko" | "es" | "fr" | "de";
  // Only sent with a login, to apply an invite code
  invite_code?: string;
  plan: Plan;
  role: string;
  dictation_config: DictationConfig;
  missed_words: StructuredMissedWords;
  dictation_progress?: DictationProgress;
  created_at: number;
  updated_at: number;
}

export interface Plan {
  name: string;
  expireTime?: number;
  isRecurring: boolean;
  status: string;
  nextPaymentTime?: number;
}

export interface DictationConfig {
  // The language of the videos to practise, once chosen (utils/learningLanguage.ts)
  learning_language?: string;
  // The guide through the first sentence has been finished or skipped
  guide_seen?: boolean;
  // See utils/afterMistake.ts; the second is what an earlier version kept
  after_mistake?: AfterMistake;
  stop_on_mistake?: boolean;
  // Had the short summary after ten sentences open by itself
  early_summary_seen?: boolean;
  playback_speed: number | 1;
  auto_repeat: number | 0;
  shortcuts:
    | ShortcutKeys
    | {
        repeat: "Tab";
        next: "Enter";
        prev: "ControlLeft";
      };
  language?: string; // 'en', 'zh', 'ja', 'ko'
}

export interface DictationProgress {
  [key: string]: {
    userInput: { [key: number]: string };
    currentTime: number;
    overallCompletion: number;
  };
}

export interface ShortcutKeys {
  repeat: string;
  next: string;
  prev: string;
}

export interface Channel {
  name: string;
  id: string;
  // 2400px, for the cards
  image_url: string;
  // The stored 800px one, for the small spots (the server sends it with the channel list)
  image_url_small?: string;
  // A 16:9 picture for the channel card, set by hand for a channel whose avatar is too small to be
  // sharp there (the card falls back to image_url)
  cover_url?: string;
  visibility: string;
  language: string;
  link: string;
  videos: string[];
}

export interface RefinementStatus {
  is_refined: boolean;
  refined_at?: number | null;
  refine_version?: string | null;
  refine_method?: "auto" | "manual" | "hybrid" | null;
}

export interface Video extends RefinementStatus {
  video_id: string;
  title: string;
  link: string;
  visibility: string;
  created_at: number;
  updated_at: number;
  // Places left to check by hand (admin video list only)
  review_count?: number;
  // 1 (easiest) - 5, computed by the backend; null when the video can't be graded
  difficulty?: VideoDifficulty | null;
  // Topic tags (VIDEO_TAGS), most fitting first
  tags?: VideoTag[];
}

// How the all-videos view is ordered
export type LibrarySort = "recent" | "channel" | "difficulty" | "progress";

// A video in the all-videos view, with its channel and the user's progress
export interface LibraryVideo extends Video {
  channel_id: string;
  channel_name: string;
  channel_image_url: string;
  progress: number;
  // Has a progress record, also at 0% when opened on the quota and not typed in yet
  started?: boolean;
  // Not opened on a Free user's dictation quota yet
  locked?: boolean;
}

// Measured for English videos; the others only have a level, estimated by AI
export interface VideoDifficulty {
  level: number;
  estimated?: boolean;
  wpm?: number;
  words_per_sentence?: number;
  rare_ratio?: number;
}

export interface ProgressData {
  transcriptVersion?: string;
  channelId: string;
  videoId: string;
  userInput: { [key: number]: string };
  currentTime: number;
  overallCompletion: number;
  duration: number;
  channelName?: string;
  videoTitle?: string;
  videoLink?: string;
}

export interface TranscriptItem {
  start: number;
  end: number;
  transcript: string;
  userInput?: string;
}

export interface MenuItem {
  key: string;
  icon?: React.ReactNode;
  label: string;
  path?: string;
  children?: MenuItem[];
}

export interface FilterOption {
  key: string;
  translationKey: string;
  checked: boolean;
}

export interface DailyDuration {
  date: string;
  count: number;
}

export interface Message {
  id: string;
  content: string;
  type: "text" | "image";
  sender: "user" | "admin";
  timestamp: number;
}

export interface StructuredMissedWords {
  [key: string]: string[]; // language code as key, array of words as value
}

export interface ChannelRecommendationItem {
  id: string;
  name: string;
  link: string;
  imageUrl: string;
  submittedAt: string;
  status: "pending" | "approved" | "rejected";
  language: string;
  userEmail: string;
  reason?: string;
}

export interface FeedbackMessage {
  id: string;
  email: string;
  message: string;
  sender: string;
  senderType: string;
  timestamp: number;
  images?: string[];
}

export interface FeedbackUserList {
  email: string;
  timestamp: number;
}

export interface VideoErrorReport {
  id: string;
  channelId: string;
  channelName: string;
  videoId: string;
  videoTitle: string;
  userEmail: string;
  userName: string;
  errorType: string;
  description: string;
  status: "pending" | "resolved" | "rejected";
  timestamp: number;
  adminResponse?: string;
  resolvedAt?: number;
}

// An order, from GET /payment/orders
export interface PaymentOrder {
  orderId: string;
  status: "pending" | "paid" | "failed" | "expired";
  tradeNo?: string;
  amount: string;
  currency: Currency;
  payType: string;
  planName: string;
  duration: number;
  createdAt: number;
  paidAt?: number;
  // With GET /payment/orders/<id>, once it is paid
  userInfo?: UserInfo;
}

export interface TranscriptSummaryItem extends RefinementStatus {
  video_id: string;
  title: string;
  transcriptCount: number;
  hasOriginal: boolean;
  lastUpdated?: number;
}

export interface InsightWord {
  word: string;
  lemma?: string;
  pos?: string;
  ipa?: string;
  reading?: string;
  meaning: string;
  contrast?: string;
  collocation?: string;
}

export interface SentenceInsight {
  translation: string;
  words: InsightWord[];
  note: string;
  chunks?: string[];
  listening?: { quote: string; tip: string };
  expression?: { quote: string; tip: string };
}

export interface GuideSource {
  index: number;
  example: string;
  start?: number;
  end?: number;
}

export interface GuideCheck extends GuideSource {
  focus: "main" | "cause" | "detail" | "contrast" | "sequence" | "cloze" | "recall";
  quote?: string;
  question?: string;
  answer?: string;
}

export interface VideoOverview {
  guideVersion?: number;
  sentenceCount?: number;
  metrics?: { wpm: number; words_per_sentence: number; rare_ratio?: number; from_audio?: boolean };
  checks?: GuideCheck[];
  summary: string;
  topics?: string[];
  key_vocabulary?: (Partial<GuideSource> & { word: string; meaning: string })[];
  difficulty?: { cefr?: string; jlpt?: string; topik?: string; reason?: string };
  listening_tips?: string[];
}

export interface VideoInsights {
  transcriptVersion?: string;
  // generating: the first viewer started it and it fills in batch by batch, so poll again
  // locked: without full AI access, the video isn't one of the user's free ones
  status: "idle" | "ready" | "generating" | "failed" | "unavailable" | "locked";
  access?: {
    full: boolean;
    overview: { allowed: boolean; used: number; limit: number };
    // -1 = every sentence, 0 = none: the video is locked
    sentenceLimit: number;
  };
  overview?: VideoOverview | null;
  // One entry per transcript sentence; null when hidden by the trial or not generated
  sentences?: (SentenceInsight | null)[];
  language?: string;
  // The language the explanations are written in
  outputLanguage?: "zh" | "en" | "ja" | "ko" | "es" | "fr" | "de";
}

// The plans page, from GET /payment/plans
export interface PlansOnSale {
  plans: SalePlan[];
  // A lifetime member, who is sold the AI pack; no plans once their AI is lifetime too
  lifetime: boolean;
  // Test mode: no real payment, admins only
  test: boolean;
  subscriptions: Subscription[];
}

// A price as the admin page shows it. USD_RENEWING: a subscription's
export interface AdminPrice {
  list: "CNY" | "USD" | "USD_RENEWING";
  plan: string;
  duration: number;
  price: string;
  // Lifetime plans only: the price until the offer ends
  offerPrice?: string;
  defaultPrice: string;
  defaultOfferPrice?: string;
  updatedAt: number | null;
  updatedBy: string | null;
}

export interface AdminPrices {
  offerEndsAt: number;
  prices: AdminPrice[];
}

// A way to pay, which an admin can close and open again
export interface PaymentMethodState {
  method: PayMethod;
  isOpen: boolean;
  updatedAt: number | null;
  updatedBy: string | null;
}

export interface AdminAuditEvent {
  id: string;
  time: number;
  // <category>.<what>, e.g. order.paid
  event: string;
  outcome: "ok" | "ignored" | "refused" | "failed";
  source: string;
  actor: string | null;
  email: string | null;
  orderId: string | null;
  subscriptionId: string | null;
  detail: Record<string, string | number | boolean>;
}

export interface Subscription {
  id: string;
  plan: string;
  duration: number;
  // A renewal, before tax
  price: string;
  // canceling: paid for until periodEnd, then over. past_due: the last renewal failed
  status: "active" | "canceling" | "past_due";
  periodEnd: number | null;
}

// The result of an invite code sent with a login
export interface InviteLoginResult {
  bound: boolean;
  code?: string;
  discount?: string;
  error?: string;
  reason?: string;
}

export interface InviteSummary {
  code: string;
  // What the code gives a friend on their first payment, e.g. "0.80"
  discount: string;
  // What a friend's first payment earns the owner now
  reward: "membership" | "ai" | "none";
  rewardDays: number;
  // For a friend who pays by the month
  rewardDaysMonthly: number;
  // The days are added this long after the payment, once it can't be refunded any more
  rewardAfterDays: number;
  // Rewards on their way, and when the next is due (ms)
  waiting: number;
  nextRewardAt: number | null;
  invited: number;
  paid: number;
  membershipDays: number;
  aiDays: number;
  // The code applied to this account; discount is set while it still discounts the next order
  applied: { code: string; used: boolean; discount: string | null } | null;
  canApply: boolean;
}

export interface ReferralInfo {
  inviter: string;
  code: string;
  discount: string;
  regularAmount: string;
}

export type MembershipStatus = "lifetime_ai" | "lifetime" | "active" | "expired" | "free";

export interface AdminBillingOverview {
  paid_orders: number;
  revenue: string;
  revenue_usd: string;
  invite_codes: number;
  bindings: number;
  converted: number;
  membership_days: number;
  ai_days: number;
}

export interface AdminOrder {
  orderId: string;
  email: string;
  username: string;
  planName: string;
  duration: number;
  amount: string;
  currency: "CNY" | "USD";
  payType: string;
  status: "pending" | "paid" | "failed" | "expired";
  createdAt: number;
  paidAt: number | null;
  tradeNo: string | null;
  paidSource: string | null;
  granted?: unknown;
  referral: ReferralInfo | null;
}

export interface AdminMember {
  email: string;
  username: string;
  plan: { name?: string; expireTime?: number; nextPaymentTime?: number; isRecurring?: boolean } | null;
  aiExpireTime: number | null;
  membership: MembershipStatus;
  updatedAt: number;
  lastSource: string | null;
  lastGrantedAt: number | null;
  paidOrders: number;
  paidTotal: string;
  paidTotalUsd: string;
  inviteCode: string | null;
}

export interface AdminReferral {
  invitee: string;
  inviter: string;
  inviteeName?: string;
  inviterName?: string;
  code: string;
  bindSource: "signup" | "link" | "manual";
  boundAt: number;
  firstOrderId: string | null;
  discount: number | null;
  regularAmount: string | null;
  paidAmount: string | null;
  paidAt: number | null;
  rewardType: "membership" | "ai" | "none" | null;
  rewardDays: number | null;
  rewardedAt: number | null;
  // Refunded before the reward was due, so there is none
  refundedAt: number | null;
  // While the reward waits for the end of the refund period
  rewardDueAt: number | null;
  currency: Currency | null;
}

export interface AdminInviter {
  email: string;
  username: string;
  code: string;
  createdAt: number;
  invited: number;
  paid: number;
  membershipDays: number;
  aiDays: number;
  revenue: string;
  revenueUsd: string;
}

export interface AdminReferralEvent {
  id: number;
  event: string;
  invitee: string;
  inviter: string | null;
  code: string | null;
  orderId: string | null;
  detail: Record<string, unknown>;
  createdAt: number;
}

export interface AdminHistoryEntry {
  time: number;
  daysAdded: number;
  orderId: string | null;
  code: string | null;
  source: string | null;
  feature?: string;
}

export interface AdminMemberDetail {
  email: string;
  username: string;
  plan: AdminMember["plan"];
  aiExpireTime: number | null;
  membership: MembershipStatus;
  inviteCode: string | null;
  planHistory: AdminHistoryEntry[];
  entitlementHistory: AdminHistoryEntry[];
  orders: Omit<AdminOrder, "email" | "username" | "granted">[];
  referrals: AdminReferral[];
  events: AdminReferralEvent[];
}

export interface GlossaryEntry {
  lemma?: string;
  pos?: string;
  ipa?: string;
  reading?: string;
  meaning: string;
  contrast?: string;
  collocation?: string;
}

export interface WordSource extends GuideSource, Partial<GlossaryEntry> {
  word: string;
  title: string;
  channelId: string;
  videoId: string;
  transcriptVersion: string;
  saved: boolean;
  typed?: string;
}

export interface NotebookContext {
  channelId: string;
  videoId: string;
  transcriptVersion: string;
  items: { word: string; index: number; typed?: string }[];
}

export interface WordGlossary {
  contexts?: Record<string, WordSource[]>;
  access: { full: boolean; wordLimit: number };
  entries: Record<string, GlossaryEntry>;
  locked: string[];
}

// Use of a metered AI feature. total: the free part, which never comes back. month: a member's, which starts again
// at resetsAt (ms)
export interface AiQuota {
  used: number;
  limit: number;
  canProceed: boolean;
  period: "total" | "month";
  resetsAt: number | null;
}

// GET /ai/usage
export interface AiUsage {
  full: boolean;
  resetsAt: number | null;
  items: Record<"semantic_dictation" | "dictation_summary" | "shadowing" | "report_retry", AiQuota>;
}

export interface DictationSummary {
  cached?: boolean;
  coaching?: { index: number; note: string }[];
  summary: string;
  tips: string[];
  encouragement: string;
  quota: AiQuota;
}

// Semantic dictation (the learner retells each sentence; the AI judges the meaning)
export type SemanticPointStatus = "covered" | "partial" | "missed" | "wrong";

export interface SemanticResult {
  // 0-3 each
  main_idea: number;
  details: number;
  accuracy: number;
  // 0-100
  score: number;
  feedback: string;
  // The sentence's meaning points, main idea first. cue (partial and wrong points): the words of the
  // original behind the lost meaning, as written there
  points: { text: string; status: SemanticPointStatus; cue?: string }[];
}

export interface SemanticAnswer {
  pairedScore?: number | null;
  index: number;
  retelling: string;
  attempts: number;
  // null until scored
  result: SemanticResult | null;
  // Being scored right now
  scoring: boolean;
  // Its safety check is still running: the answer moves to the session's `blocked` if it is refused
  checking?: boolean;
}

export interface SemanticSummaryContent {
  summary: string;
  strengths: string[];
  weaknesses: string[];
  tips: string[];
  encouragement: string;
}

export interface SemanticSession {
  seen?: number[];
  transcriptVersion?: string;
  answers: SemanticAnswer[];
  // Sentences whose retelling was refused by the safety check: not among the answers until rewritten
  blocked?: number[];
  // scored: how many scored sentences it was written from
  summary: { status: "generating" | "ready" | "failed"; content: SemanticSummaryContent | null; scored: number } | null;
  // Per video: videoUnlocked once this video used its one use
  quota: AiQuota & { videoUnlocked: boolean };
  summaryQuota: AiQuota;
  total: number;
  // Retold sentences needed before the summary can be written
  summaryFrom: number;
  batch: number;
  maxAttempts: number;
}

export interface RecommendedVideo {
  focus?: string;
  video_id: string;
  title: string;
  link: string;
  channel_id: string;
  channel_name: string;
  channel_image_url: string;
  difficulty: VideoDifficulty | null;
  progress: number;
}

// From GET /service/recommendations: by difficulty when the video is graded, else similar ones
export interface VideoRecommendations {
  level: number | null;
  groups: { easier?: RecommendedVideo[]; same?: RecommendedVideo[]; harder?: RecommendedVideo[]; similar?: RecommendedVideo[] };
}

export type ReviewKind = "text" | "time" | "added" | "changed" | "dropped" | "missing";

// A place auto-refine wasn't sure of. Anchored by time, so it still finds its row after rows are
// merged or split
export interface ReviewMark {
  start: number;
  end: number;
  kinds: ReviewKind[];
  detail: string;
}
