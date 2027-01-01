import { REPORT_QUEUED, REPORTS_CHANGED } from "@/utils/reportBadge";
import type { SemanticReviewReceipt } from "@/utils/semanticReview";
import type { AttemptMode, Evidence, ListeningOverview, ReportCounter, ReportMode, ReportRecommendation, StageReport, Trend } from "@/utils/listeningTypes";
import type { JointInput, Measurement, Clip } from "@/utils/coach";
import type { DifferenceCause } from "@/utils/differenceCauses";
import type { Funnel } from "@/components/admin/Visitors";
import type { ListeningAnalytics } from "@/components/admin/ListeningEffect";
import type { CoachProfile } from "@/utils/pack";
import type { AiUsage, AdminAuditEvent, AdminPrice, AdminPrices, PaymentMethodState, PaymentOrder, PlansOnSale, SemanticSession, Subscription } from "@/utils/type";
import type { PayMethod } from "@/utils/plans";
import axios from "axios";
import {
  DictationConfig,
  NotebookContext,
  ProgressData,
  TranscriptItem,
  UserInfo,
  Video,
  Channel,
  ReviewMark,
  RefinementStatus,
} from "@/utils/type";
import { JWT_ACCESS_TOKEN_KEY, JWT_REFRESH_TOKEN_KEY } from "@/utils/const";
import { jwtDecode } from "jwt-decode";
import config from "@/config";
import {
  clearUser,
  setIsLoginModalVisible,
  setUser,
} from "@/redux/userSlice";
import { store } from "@/redux/store";
import { supabase } from "@/utils/supabaseClient";

export const UI_HOST = config.UI_HOST;
export const SERVICE_HOST = config.SERVICE_HOST;
const SERVICE_BASE_URL = `${SERVICE_HOST}${config.SERVICE_PATH}`;

const axiosInstance = axios.create({
  baseURL: `${SERVICE_BASE_URL}`,
});

// The backend only issues its JWT for the email verified from this Supabase token
async function getSupabaseAccessToken() {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token;
}

// Our JWT is invalid or expired: drop the local login state and ask the user to log in again
function handleSessionExpired() {
  localStorage.removeItem(JWT_ACCESS_TOKEN_KEY);
  localStorage.removeItem(JWT_REFRESH_TOKEN_KEY);
  if (store.getState().user.userInfo) {
    store.dispatch(clearUser());
    store.dispatch(setIsLoginModalVisible(true));
  }
}

async function refreshToken() {
  const refreshToken = localStorage.getItem(JWT_REFRESH_TOKEN_KEY);
  const response = await fetch(`${SERVICE_BASE_URL}/auth/refresh-token`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${refreshToken}`,
    },
  });
  if (!response.ok) {
    handleSessionExpired();
    throw new Error(`Token refresh failed: HTTP ${response.status}`);
  }
  const userInfo = await response.json();
  store.dispatch(setUser(userInfo));
  const newAccessToken = response.headers.get("x-ds-access-token");
  if (!newAccessToken) {
    throw new Error("No access token in response headers");
  }
  localStorage.setItem(JWT_ACCESS_TOKEN_KEY, newAccessToken);
  return newAccessToken;
}

axiosInstance.interceptors.request.use(async (config) => {
  const accessToken = localStorage.getItem(JWT_ACCESS_TOKEN_KEY);
  if (accessToken) {
    const decodedToken = jwtDecode(accessToken);
    const currentTime = Date.now() / 1000;
    if (decodedToken.exp && decodedToken.exp - currentTime < 600) {
      const newToken = await refreshToken();
      config.headers["Authorization"] = `Bearer ${newToken}`;
    } else {
      config.headers["Authorization"] = `Bearer ${accessToken}`;
    }
  }

  return config;
});

axiosInstance.interceptors.response.use(
  (response) => {
    const access_token = response.headers["x-ds-access-token"];
    const refresh_token = response.headers["x-ds-refresh-token"];
    if (access_token) {
      localStorage.setItem(JWT_ACCESS_TOKEN_KEY, access_token);
    }
    if (refresh_token) {
      localStorage.setItem(JWT_REFRESH_TOKEN_KEY, refresh_token);
    }
    return response;
  },
  (error) => {
    const sentToken = error.config?.headers?.["Authorization"];
    if (error.response?.status === 401 && sentToken) {
      handleSessionExpired();
    }
    return Promise.reject(error);
  }
);

function notifyStage<T extends {data: unknown}>(response: T) {
  if ((response.data as {reportPending?:boolean})?.reportPending) {
    window.dispatchEvent(new Event(REPORTS_CHANGED));
    window.dispatchEvent(new Event(REPORT_QUEUED));
  }
  return response;
}

const stages = "/ai/listening-reports";
export const api = {
  getListeningReports: () => axiosInstance.get<ListeningOverview>(stages),
  // left: the learner has just left a video, so a report that is due need not wait any longer
  getReportBadge: (left = false) =>
    axiosInstance.get<{unread:boolean;pending:boolean}>(stages + "/badge", { params: left ? { left: 1 } : undefined }),
  // Without a video: the language practised last
  getReportCounter: (channelId?: string, videoId?: string) =>
    axiosInstance.get<ReportCounter>(`${stages}/progress${channelId && videoId ? `/${channelId}/${videoId}` : ""}`),
  getListeningReport: (id: number, language?: string) => axiosInstance.get<StageReport>(stages + "/" + id, { params: { language } }),
  readListeningReport: (id: number) => axiosInstance.post(stages + "/" + id + "/read"),
  retryListeningReport: (language: string) => axiosInstance.post(stages + "/retry", { language }),
  getListeningTrend: (language: string, days: number, level?: number) =>
    axiosInstance.get<{points:Trend[]}>(stages + "/trend", { params: { language, days, level } }),
  getReportRecommendations: (id: number, view?: ReportMode) =>
    axiosInstance.get<{ items: ReportRecommendation[] }>(stages + "/" + id + "/recommendations", { params: { view } }),
  submitSemanticReview: (id: number, clip: Clip, retelling: string) =>
    axiosInstance.post<SemanticReviewReceipt>(stages + "/" + id + "/retell", {
      channelId: clip.channelId, videoId: clip.videoId, transcriptVersion: clip.transcriptVersion,
      index: clip.index, retelling,
    }),
  getSemanticReview: (id: number) => axiosInstance.get<SemanticReviewReceipt>(stages + "/retell/" + id),
  getReportClips: (id: number, params: {
    day?: number; skill?: string; cause?: DifferenceCause; word?: string; evidence?: Evidence; view?: ReportMode; mode?: AttemptMode;
  }) => axiosInstance.post<{ items: Clip[] }>(stages + "/" + id + "/clips", params),
  completeReportDay: (id: number, day: number, view?: ReportMode) =>
    axiosInstance.post<{ completedDays: number[] }>(stages + "/" + id + "/complete", { day, view }),
  getChannels: (visibility: string, language: string) =>
    axiosInstance.get("/service/channel", { params: { visibility, language } }),
  uploadChannels: (channels: { channels: Channel[] }) =>
    axiosInstance.post("/service/channel", channels),
  getVideoList: (channelId: string, visibility: string, language?: string) =>
    axiosInstance.get(`/service/video-list/${channelId}`, {
      params: { visibility, language },
    }),
  getAdminVideoById: (videoId: string) =>
    axiosInstance.get<{ channel_id: string; channel: Channel; video: Video }>(`/service/video-list/by-id/${encodeURIComponent(videoId)}`),
  // tags: comma-separated, videos with any of them
  getLibraryVideos: (params: { language: string; sort: string; offset: number; limit: number; tags?: string }) =>
    axiosInstance.get("/service/videos", { params }),
  getVideoTranscript: (channelId: string, videoId: string, editing = false) =>
    axiosInstance.get(`/service/video-transcript/${channelId}/${videoId}`, {
      params: editing ? { editing: 1 } : { versioned: 1 },
    }),
  getTranscriptVersions: (channelId: string, videoId: string) =>
    axiosInstance.get(`/service/${channelId}/${videoId}/transcript-versions`),
  activateTranscriptVersion: (channelId: string, videoId: string, version: string, expected: string) =>
    axiosInstance.put(`/service/${channelId}/${videoId}/transcript-versions`, { version, expected }),
  uploadVideos: async (formData: FormData) => {
    const response = await axiosInstance.post("/service/video-list", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    });
    return response.data;
  },
  loadUserInfo: (email: string) => axiosInstance.get(`/auth/userinfo/${email}`),
  logout: () => axiosInstance.post("/auth/logout"),

  // explanationLanguage and language are only kept for a new account (picked before or at sign-up); inviteCode is applied if it can be
  login: async (
    email: string,
    username: string,
    avatar: string,
    explanationLanguage?: string,
    inviteCode?: string,
    language?: string,
    source?: string
  ) =>
    axiosInstance.post("/auth/login", {
      email,
      username,
      avatar,
      explanation_language: explanationLanguage,
      language,
      source,
      invite_code: inviteCode || undefined,
      supabase_access_token: await getSupabaseAccessToken(),
    }),
  checkEmail: (email: string) =>
    axiosInstance.post("/auth/check-email", { email }),

  saveProgress: (progressData: ProgressData) =>
    axiosInstance.post("/user/progress", progressData),

  getUserProgress: (channelId: string, videoId: string) =>
    axiosInstance.get(
      `/user/progress?channelId=${channelId}&videoId=${videoId}`
    ),
  // Signed-out visitors browse without progress: no token, or one that has expired, gives none
  // rather than failing the video list
  getChannelProgress: (channelId: string) => {
    const none = { data: { channelId, progress: {} as Record<string, number>, started: [] as string[], locked: [] as string[] } };
    if (!localStorage.getItem(JWT_ACCESS_TOKEN_KEY)) return Promise.resolve(none);
    return axiosInstance
      .get(`/user/progress/channel?channelId=${channelId}`)
      .catch((error) => (error?.response?.status === 401 ? none : Promise.reject(error)));
  },

  getAllUsers: () => axiosInstance.get("/user/all"),
  getUserProgressByEmail: (userEmail: string) =>
    axiosInstance.get("/user/all-progress", { params: { userEmail } }),
  updateTranscript: async (
    channelId: string,
    videoId: string,
    index: number,
    transcriptItem: TranscriptItem
  ) => {
    const response = await axiosInstance.put(
      `/service/${channelId}/${videoId}/transcript`,
      { index, ...transcriptItem }
    );
    return response.data;
  },
  updateUserPlan: (emails: string[], plan: string, duration?: number) =>
    axiosInstance.put("/auth/user/plan", { emails, plan, duration }),
  updateUserRole: (emails: string[], role: string) =>
    axiosInstance.put("/auth/user/role", { emails, role }),
  updateFullTranscript: async (
    channelId: string,
    videoId: string,
    transcript: TranscriptItem[],
    expected?: string
  ) => {
    const response = await axiosInstance.put(
      `/service/${channelId}/${videoId}/full-transcript`,
      { transcript, expected }
    );
    return response.data;
  },
  batchUpdateTranscripts: async (
    channelId: string,
    videos: Array<{ video_id: string; transcript: TranscriptItem[] }>
  ) => {
    const response = await axiosInstance.put(
      `/service/${channelId}/batch-transcript-update`,
      { videos }
    );
    return response.data;
  },
  getOriginalTranscript: (videoId: string) =>
    axiosInstance.get(`/service/video-transcript/air/${videoId}`),

  deleteVideo: (channelId: string, videoId: string) =>
    axiosInstance.delete(`/service/video-list/${channelId}/${videoId}`),

  updateVideo: (
    channelId: string,
    videoId: string,
    updatedFields: Partial<Video>
  ) =>
    axiosInstance.put(
      `/service/video-list/${channelId}/${videoId}`,
      updatedFields
    ),

  getAllProgress: () => axiosInstance.get("/user/all-progress"),
  // The server merges dictation_config into what it has, so a part of it is enough
  saveUserConfig: (config: Partial<Omit<UserInfo, "dictation_config">> & { dictation_config?: Partial<DictationConfig> }) =>
    axiosInstance.post("/user/config", config),
  getUserDuration: () => axiosInstance.get("/user/duration"),

  updateChannel: (channelId: string, updatedFields: Partial<Channel>) =>
    axiosInstance.put(`/service/channel/${channelId}`, updatedFields),

  updateChannelVisibility: (channelId: string, visibility: string) =>
    axiosInstance.put(`/service/channel/${channelId}`, { visibility }),
  updateChannelLanguage: (channelId: string, language: string) =>
    axiosInstance.put(`/service/channel/${channelId}`, { language }),
  restoreTranscript: async (channelId: string, videoId: string) => {
    const response = await axiosInstance.post(
      `/service/${channelId}/${videoId}/restore-transcript?versioned=1`
    );
    return response.data;
  },
  // Pass the token from onAuthStateChange: calling getSession() inside that callback can deadlock
  updateUserInfo: (userInfo: Partial<UserInfo> & { source?: string }, supabaseAccessToken: string) =>
    axiosInstance.post("/auth/userinfo", {
      ...userInfo,
      supabase_access_token: supabaseAccessToken,
    }),
  saveMissedWords: (words: string[], context?: NotebookContext) => {
    return axiosInstance.post("/user/missed-words", { words, context });
  },
  getMissedWords: () => axiosInstance.get("/user/missed-words"),
  deleteMissedWords: (words: string[]) =>
    axiosInstance.delete("/user/missed-words", { data: { words } }),
  generateVerificationCode: (duration: string) => {
    return axiosInstance.post("/payment/generate-code", { duration });
  },
  verifyMembershipCode: (code: string) => {
    return axiosInstance.post("/payment/verify-code", { code });
  },
  getAllVerificationCodes: () => {
    return axiosInstance.get("/payment/verification-codes");
  },
  assignVerificationCode: (code: string, userEmail: string) => {
    return axiosInstance.post("/payment/assign-code", { code, userEmail });
  },
  generateCustomVerificationCode: (days: number) => {
    return axiosInstance.post("/payment/generate-custom-code", { days });
  },

  // AI video insights, written in the user's explanation language (stored on the account)
  getVideoInsights: (channelId: string, videoId: string, cachedOnly = false) =>
    axiosInstance.get(`/ai/insights/${channelId}/${videoId}${cachedOnly ? "?cachedOnly=1" : ""}`),
  unlockVideoOverview: (channelId: string, videoId: string) =>
    axiosInstance.post(`/ai/insights/${channelId}/${videoId}/unlock-overview`),
  getCoachReport: (fingerprint: string) => axiosInstance.get(`/ai/coach/reports/${fingerprint}`),
  getCoachProfile: (days: number, language?: string, level?: number, offset = 0) =>
    axiosInstance.get<CoachProfile>("/ai/coach/profile", { params: { days, language, level, offset } }),
  getDrills: (minutes: number, skill?: string, language?: string, level?: number) =>
    axiosInstance.get<{ items: Clip[] }>("/ai/coach/drills", { params: { minutes, skill, language, level } }),
  recordPractice: (channelId: string, videoId: string, transcriptVersion: string, events: Measurement[]) =>
    axiosInstance.post(`/ai/coach/attempts/${channelId}/${videoId}`, { transcriptVersion, events }).then(notifyStage),
  submitJoint: (channelId: string, videoId: string, transcriptVersion: string, answers: JointInput[]) =>
    axiosInstance.post<SemanticSession>(`/ai/semantic/${channelId}/${videoId}/joint`, { transcriptVersion, answers }).then(notifyStage),
  retryJoint: (channelId: string, videoId: string, transcriptVersion: string) =>
    axiosInstance.post<SemanticSession>(`/ai/semantic/${channelId}/${videoId}/joint`, { transcriptVersion, retry: true }),
  getAiAccess: () => axiosInstance.get("/ai/access"),
  // A short-lived DashScope token for one voice-input answer (counts one use)
  getVoiceToken: () => axiosInstance.post("/ai/voice-token"),
  // The voice-input quota as it stands (uses none)
  getVoiceQuota: () => axiosInstance.get("/ai/voice-quota"),
  getWordGlossary: (words: string[], includeContexts = false) =>
    axiosInstance.post("/ai/glossary", { words, includeContexts }),
  // The AI-written review of one attempt, in the explanation language (counts one use)
  getDictationSummary: (
    channelId: string,
    videoId: string,
    body: {
      wrong: { correct: string; typed: string }[];
      weakPoints: Record<string, number>;
      // Of each weak point's words, how many were left out (the rest were written wrong)
      weakPointsLeftOut: Record<string, number>;
      leftOut: number;
      writtenWrong: number;
      answerId?: string;
      automatic?: boolean;
      background?: boolean;
      answered?: number;
      transcriptVersion?: string;
    }
  ) => axiosInstance.post(`/ai/dictation-summary/${channelId}/${videoId}`, body),
  getDictationSummaryQuota: () => axiosInstance.get("/ai/dictation-summary-quota"),
  getAiUsage: () => axiosInstance.get<AiUsage>("/ai/usage"),
  // Semantic dictation: retellings scored by meaning, five at a time, and the overall summary
  getSemanticSession: (channelId: string, videoId: string, joint = false) =>
    axiosInstance.get<SemanticSession>(`/ai/semantic/${channelId}/${videoId}`, { params: joint ? { joint: 1 } : {} }),
  saveSemanticAnswer: (channelId: string, videoId: string, index: number, retelling: string, transcriptVersion?: string) =>
    axiosInstance.post(`/ai/semantic/${channelId}/${videoId}/answers`, { index, retelling, transcriptVersion }),
  requestSemanticSummary: (channelId: string, videoId: string) =>
    axiosInstance.post(`/ai/semantic/${channelId}/${videoId}/summary`),
  // Videos to dictate next: easier, same and harder (or similar when the video isn't graded)
  getVideoRecommendations: (channelId: string, videoId: string, skill?: string) =>
    axiosInstance.get(`/service/recommendations/${channelId}/${videoId}`, { params: { skill } }),

  // Plans and orders. Paying happens on the page at paymentUrl
  getPlans: () => axiosInstance.get<PlansOnSale>("/payment/plans"),
  // price: what the user was shown. The server refuses (409, reason price_changed) if it isn't that any more
  createOrder: (plan: string, duration: number, method: PayMethod, price: string, language: string) =>
    axiosInstance.post<{ orderId: string; paymentUrl: string }>("/payment/orders", { plan, duration, method, price, language }),
  getOrderStatus: (orderId: string) => axiosInstance.get<PaymentOrder>(`/payment/orders/${encodeURIComponent(orderId)}`),
  getOrders: () => axiosInstance.get<{ orders: PaymentOrder[] }>("/payment/orders"),
  cancelSubscription: (id: string) =>
    axiosInstance.post<{ subscriptions: Subscription[] }>(`/payment/waffo/subscriptions/${encodeURIComponent(id)}/cancel`),
  getAdminPrices: () => axiosInstance.get<AdminPrices>("/payment/admin/prices"),
  setPrice: (change: Pick<AdminPrice, "list" | "plan" | "duration" | "price" | "offerPrice">) =>
    axiosInstance.put<AdminPrices>("/payment/admin/prices", change),
  getPaymentMethods: () => axiosInstance.get<{ methods: PaymentMethodState[] }>("/payment/admin/methods"),
  switchPaymentMethod: (method: PayMethod, isOpen: boolean) =>
    axiosInstance.put<{ methods: PaymentMethodState[] }>("/payment/admin/methods", { method, isOpen }),

  // Invite codes
  getInvite: () => axiosInstance.get("/payment/invite"),
  bindInviteCode: (code: string) => axiosInstance.post("/payment/invite/bind", { code }),

  // Admin billing views (read-only)
  getAdminBillingOverview: () => axiosInstance.get("/payment/admin/overview"),
  getAdminOrders: (params: { status?: string; email?: string; limit?: number; offset?: number }) =>
    axiosInstance.get("/payment/admin/orders", { params }),
  getAdminMembers: (params: { all?: boolean; email?: string }) =>
    axiosInstance.get("/payment/admin/members", {
      params: { all: params.all ? "1" : undefined, email: params.email || undefined },
    }),
  getAdminMemberDetail: (email: string) =>
    axiosInstance.get(`/payment/admin/members/${encodeURIComponent(email)}`),
  getAdminReferrals: (email?: string) =>
    axiosInstance.get("/payment/admin/referrals", { params: { email: email || undefined } }),
  getAdminAudit: (params: { search?: string; category?: string; problems?: boolean; limit: number; offset?: number }) =>
    axiosInstance.get<{ events: AdminAuditEvent[]; total: number }>("/payment/admin/audit", {
      params: { ...params, problems: params.problems ? 1 : undefined },
    }),
  getAdminInviters: () => axiosInstance.get("/payment/admin/inviters"),
  getAdminReferralEvents: (email?: string) =>
    axiosInstance.get("/payment/admin/referral-events", { params: { email: email || undefined } }),
  updateUserDuration: (emails: string[], duration: number) => {
    return axiosInstance.post("/user/update-duration", { emails, duration });
  },
  checkDictationQuota: (channelId: string, videoId: string) => {
    return axiosInstance.get(`/user/dictation_quota`, {
      params: { channelId, videoId },
    });
  },
  registerDictationVideo: (channelId: string, videoId: string) => {
    return axiosInstance.post(`/user/register_dictation`, {
      channelId,
      videoId,
    });
  },
  getChannelRecommendations: () =>
    axiosInstance.get("/user/channel-recommendations"),

  submitChannelRecommendation: (recommendationData: {
    link: string;
    language: string;
    name: string;
  }) => axiosInstance.post("/user/channel-recommendations", recommendationData),

  getAllChannelRecommendations: () =>
    axiosInstance.get("/user/channel-recommendations/admin"),

  updateChannelRecommendation: (
    recommendationId: string,
    updateData: {
      status?: "pending" | "approved" | "rejected";
      name?: string;
      imageUrl?: string;
      channelId?: string;
      visibility?: string;
      link?: string;
      language?: string;
      reason?: string;
    }
  ) =>
    axiosInstance.put(
      `/user/channel-recommendations/${recommendationId}`,
      updateData
    ),

  // Feedback related APIs
  getFeedbackMessages: (userEmail?: string) =>
    axiosInstance.get("/user/feedback", { params: { userEmail } }),

  submitFeedback: (formData: FormData) =>
    axiosInstance.post("/user/feedback", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    }),

  getAllFeedbackUserList: () => axiosInstance.get("/user/feedback/admin/list"),
  replyFeedback: (
    userEmail: string,
    data: { response: string; images?: File }
  ) => {
    const formData = new FormData();
    formData.append("email", userEmail);
    formData.append("response", data.response);
    if (data.images) {
      formData.append("images", data.images);
    }
    return axiosInstance.post(`/user/feedback/admin`, formData);
  },
  batchRestoreTranscripts: async (
    channelId: string,
    videos: Array<{ video_id: string }>
  ) => {
    const response = await axiosInstance.put(
      `/service/${channelId}/batch-restore-transcripts`,
      { videos }
    );
    return response.data;
  },
  getTranscriptSummary: async (channelId: string) => {
    const response = await axiosInstance.get(
      `/service/${channelId}/transcript-summary`
    );
    return response.data;
  },
  batchUpdateVideoVisibility: async (channelId: string, visibility: string) => {
    const response = await axiosInstance.put(
      `/service/${channelId}/batch-visibility-update`,
      { visibility }
    );
    return response.data;
  },

  // Transcript filter related APIs
  saveTranscriptFilters: async (channelId: string, filters: string[]) => {
    const response = await axiosInstance.post(
      `/service/${channelId}/transcript-filters`,
      { filters }
    );
    return response.data;
  },

  getTranscriptFilters: async (channelId: string) => {
    const response = await axiosInstance.get(
      `/service/${channelId}/transcript-filters`
    );
    return response.data;
  },

  batchApplyFilters: async (
    channelId: string,
    videoIds: string[],
    filters: string[]
  ) => {
    const response = await axiosInstance.post(
      `/service/${channelId}/batch-apply-filters`,
      { video_ids: videoIds, filters }
    );
    return response.data;
  },

  // Single video apply filters
  applySingleVideoFilters: async (
    channelId: string,
    videoId: string,
    filters: string[]
  ) => {
    const response = await axiosInstance.post(
      `/service/${channelId}/${videoId}/apply-filters`,
      { filters }
    );
    return response.data;
  },

  // Video error report APIs
  submitVideoErrorReport: (reportData: {
    channelId: string;
    channelName?: string;
    videoId: string;
    videoTitle: string;
    errorType: string;
    description: string;
  }) => axiosInstance.post("/user/video-error-reports", reportData),

  getVideoErrorReports: (channelId?: string, videoId?: string) =>
    axiosInstance.get("/user/video-error-reports", {
      params: { channelId, videoId },
    }),

  getAllVideoErrorReports: () =>
    axiosInstance.get("/user/video-error-reports/admin"),

  updateVideoErrorReportStatus: (
    reportId: string,
    data: {
      status: string;
      adminResponse?: string;
    }
  ) => axiosInstance.put(`/user/video-error-reports/${reportId}`, data),

  // User usage statistics API
  getUserUsageStats: (days: number) =>
    axiosInstance.get(`/user/usage-stats`, { params: { days } }),

  recordVisit: (visit: { source: string; known: boolean }) => axiosInstance.post("/service/visit", visit),
  getFunnel: () => axiosInstance.get<Funnel>("/service/admin/analytics/funnel"),
  getListeningAnalytics: () => axiosInstance.get<ListeningAnalytics>("/service/admin/analytics/listening"),
  // Video analytics API
  getVideoAnalytics: () => axiosInstance.get("/service/admin/analytics/videos"),

  // Video refined status APIs
  markVideoRefined: async (
    channelId: string,
    videoId: string,
    isRefined: boolean,
    expected?: string
  ) => {
    const response = await axiosInstance.post<RefinementStatus>(
      `/service/${channelId}/${videoId}/mark-refined`,
      { is_refined: isRefined, expected }
    );
    return response.data;
  },

  // The places auto-refine wasn't sure of, to check by hand
  getReviewMarks: async (channelId: string, videoId: string) => {
    const response = await axiosInstance.get(
      `/service/${channelId}/${videoId}/review-marks`
    );
    return response.data as { marks: ReviewMark[] };
  },

  saveReviewMarks: async (
    channelId: string,
    videoId: string,
    marks: ReviewMark[]
  ) => {
    const response = await axiosInstance.put(
      `/service/${channelId}/${videoId}/review-marks`,
      { marks }
    );
    return response.data as { marks: ReviewMark[] };
  },

  getVideoRefinedStatus: async (channelId: string, videoId: string) => {
    const response = await axiosInstance.get<RefinementStatus>(
      `/service/${channelId}/${videoId}/mark-refined`
    );
    return response.data;
  },

  // Random video selection API
  getRandomVideo: () => axiosInstance.get("/service/random-video"),
};
