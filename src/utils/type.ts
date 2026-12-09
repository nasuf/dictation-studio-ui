export interface UserInfo {
  username: string;
  email: string;
  avatar: string;
  language: string;
  // The language AI explanations are written in (see hooks/useExplanationLanguage.ts)
  explanation_language?: "zh" | "zhTraditional" | "en";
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
  image_url: string;
  visibility: string;
  language: string;
  link: string;
  videos: string[];
}

export interface Video {
  video_id: string;
  title: string;
  link: string;
  visibility: string;
  created_at: number;
  updated_at: number;
  is_refined: boolean;
  refined_at?: number;
  // 1 (easiest) - 5, computed by the backend; null when the video can't be graded
  difficulty?: VideoDifficulty | null;
}

// A video in the all-videos view, with its channel and the user's progress
export interface LibraryVideo extends Video {
  channel_id: string;
  channel_name: string;
  channel_image_url: string;
  progress: number;
  // Has a progress record, also at 0% when opened on the quota and not typed in yet
  started?: boolean;
}

export interface VideoDifficulty {
  level: number;
  wpm: number;
  words_per_sentence: number;
  rare_ratio: number;
}

export interface ProgressData {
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

export interface PlanFeature {
  feature: string;
  included: boolean;
  isCurrent?: boolean;
}

export interface PlanProps {
  id: string;
  title: string;
  price: number;
  duration: string;
  features: PlanFeature[];
  // Price before the first-year discount
  regularPrice?: number;
  // A limited-time offer: when it stops being sold (ms)
  promoEndsAt?: number;
  // What a quarterly or yearly plan comes to per month
  perMonth?: number;
  // Sold to this user (from /payment/zpay/products), so it can always be bought or renewed
  purchasable?: boolean;
  isCurrent?: boolean;
  toBeCanceled?: boolean;
  currentPlan?: Plan;
  onSelect: () => void;
  onCancel: () => void;
  onCancelSubscription: () => void;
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

// ZPAY related types
export interface ZPayOrderResponse {
  orderId: string;
  paymentUrl: string;
  amount: string;
  currency: string;
}

export interface ZPayOrderStatus {
  orderId: string;
  status: "pending" | "paid" | "failed" | "expired";
  tradeNo?: string;
  amount: string;
  planName: string;
  duration: number;
  createdAt: string;
  paidAt?: string;
  userInfo?: UserInfo;
}

export interface PaymentOption {
  provider: "stripe" | "zpay";
  method: string;
  label: string;
  icon?: React.ReactNode;
  currency?: string;
  disabled?: boolean;
}

export interface TranscriptSummaryItem {
  video_id: string;
  title: string;
  transcriptCount: number;
  hasOriginal: boolean;
  lastUpdated?: number;
  is_refined: boolean;
  refined_at?: number;
}

export interface InsightWord {
  word: string;
  lemma?: string;
  pos?: string;
  ipa?: string;
  reading?: string;
  meaning: string;
}

export interface SentenceInsight {
  translation: string;
  words: InsightWord[];
  note: string;
}

export interface VideoOverview {
  summary: string;
  topics?: string[];
  key_vocabulary?: { word: string; meaning: string; example?: string }[];
  difficulty?: { cefr?: string; jlpt?: string; reason?: string };
  listening_tips?: string[];
}

export interface VideoInsights {
  // generating: the first viewer started it and it fills in batch by batch, so poll again
  status: "ready" | "generating" | "failed" | "unavailable";
  access?: {
    full: boolean;
    overview: { allowed: boolean; used: number; limit: number };
    // -1 = every sentence
    sentenceLimit: number;
  };
  overview?: VideoOverview | null;
  // One entry per transcript sentence; null when hidden by the trial or not generated
  sentences?: (SentenceInsight | null)[];
  language?: string;
  // The language the explanations are written in
  outputLanguage?: "zh" | "en";
}

// A plan the user can buy, from GET /payment/zpay/products
export interface ZPayProduct {
  plan: string; // Basic, Premium, or AI for the AI pack
  duration: number;
  price: string;
  kind: "membership" | "ai_pack";
  regularPrice?: string;
  // The limited-time lifetime membership, sold until endsAt (ms)
  lifetime?: boolean;
  endsAt?: number;
}

export interface GlossaryEntry {
  lemma?: string;
  pos?: string;
  ipa?: string;
  reading?: string;
  meaning: string;
}

export interface WordGlossary {
  access: { full: boolean; wordLimit: number };
  entries: Record<string, GlossaryEntry>;
  locked: string[];
}

// Usage of a metered AI feature over its period
export interface AiQuota {
  used: number;
  limit: number;
  canProceed: boolean;
  period: "day" | "month";
}

export interface DictationSummary {
  summary: string;
  tips: string[];
  encouragement: string;
  quota: AiQuota;
}

export interface RecommendedVideo {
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
