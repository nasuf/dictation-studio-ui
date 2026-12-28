import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
} from "react";
import { message, Modal, Tag, Spin, Button, Tooltip } from "antd";
import {
  StepBackwardOutlined,
  StepForwardOutlined,
  RedoOutlined,
  RobotOutlined,
  PlayCircleOutlined,
  CheckCircleOutlined,
  LockOutlined,
  ShrinkOutlined,
  SwitcherOutlined,
} from "@ant-design/icons";
import YouTube, { YouTubePlayer } from "react-youtube";
import { useParams, useNavigate } from "react-router-dom";
import { DifficultyMeter } from "./VideoCard";
import ScrollingText from "@/components/ScrollingText";
import { baseKey, keyCodeToDisplayName, sameKey } from "@/utils/shortcutKeys";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import {
  ScoreChip,
  DualProgressBar,
} from "@/components/dictation/video/Widget";
import {
  ProgressData,
  SemanticSession,
  ShortcutKeys,
  TranscriptItem,
} from "@/utils/type";
import { useDispatch, useSelector } from "react-redux";
import {
  increaseRepeatCount,
  resetRepeatCount,
  setDictationAutoRepeat,
  setDictationPlaybackSpeed,
  updateDictationConfig,
  setDictationShortcutKeys,
  setIsDictationStarted,
  setIsSavingProgress,
} from "@/redux/userSlice";
import Timer from "./Timer";
import InsightsPanel from "./InsightsPanel";
import { createProgressWriter } from "@/utils/progressWriter";
import { coachEvent, type Clip } from "@/utils/coach";
import ReportHint from "./ReportHint";
import DictationGuide, { type GuideStep } from "./DictationGuide";
import { marksOf, tourStops, type TourStop } from "@/utils/guideTour";
import { CoachPractice, type Practice } from "./CoachPractice";
import JointPractice from "./JointPractice";
import DictationSummaryModal from "./DictationSummaryModal";
import EarlySummary from "./EarlySummary";
import VideoUnavailable from "./VideoUnavailable";
import ShortcutHints from "./ShortcutHints";
import { analyzeDictation, DictationAnalysis, diagnoseSentence, sentenceSkills } from "@/utils/weakPoints";
import AnswerComposer from "./AnswerComposer";
import { useVoiceInput } from "@/hooks/useVoiceInput";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { ResizeCorner, useFloatingPlayer } from "@/hooks/useFloatingPlayer";
import { useSemanticDictation } from "@/hooks/useSemanticDictation";
import { SemanticScore, SemanticSentenceBody } from "./SemanticSentence";
import SemanticSummaryModal from "./SemanticSummaryModal";
import { QuotaDots, UpgradeLink } from "./InsightsPanel";

const VOICE_AUTO_KEY = "voiceInputAuto";
// Word by word (graded against the subtitles) or semantic (retold in the learner's words, scored by the AI)
const DICTATION_MODE_KEY = "dictationMode";
type DictationMode = "words" | "semantic";
// Docked beside the subtitles, or floating over the page with the subtitles and answer box in one column
const SECOND_LISTEN_KEY = "dictationSecondListen";
const VIDEO_LAYOUT_KEY = "dictationVideoLayout";
const RESIZE_CORNERS: { corner: ResizeCorner; className: string }[] = [
  { corner: "nw", className: "top-0 left-0 cursor-nwse-resize" },
  { corner: "ne", className: "top-0 right-0 cursor-nesw-resize" },
  { corner: "sw", className: "bottom-0 left-0 cursor-nesw-resize" },
  { corner: "se", className: "bottom-0 right-0 cursor-nwse-resize" },
];
import { useVideoInsights } from "@/hooks/useVideoInsights";
import { useChannel } from "@/hooks/useChannel";
import ChannelBadge from "./ChannelBadge";
import { VideoInsights } from "@/utils/type";
import {
  SentenceInsightButton,
  SentenceInsightPopover,
  SentenceInsightTarget,
} from "./SentenceInsight";
import { store, type RootState } from "@/redux/store";
import { markVideoOpened } from "@/redux/videoCacheSlice";
import { detectLanguage } from "@/utils/languageUtils";
import { dictationProgress, gradeAnswer, GradeStatus, missedWords as missedWordsOf } from "@/utils/grading";
import {
  VideoPlaybackController,
  VideoPlaybackState,
  TranscriptSegment,
  YOUTUBE_PLAYER_STATE,
} from "@/utils/videoPlaybackUtils";

const GRADE_HIGHLIGHT: Record<GradeStatus, string> = {
  correct: "bg-green-200 dark:bg-green-700",
  near: "bg-yellow-200 dark:bg-yellow-600",
  missing: "bg-red-200 dark:bg-red-700",
  extra: "bg-red-200 dark:bg-red-700",
};
const GRADE_TEXT: Record<GradeStatus, string> = {
  correct: "text-green-600 dark:text-green-400",
  near: "text-yellow-600 dark:text-yellow-400",
  missing: "text-red-600 dark:text-red-400",
  extra: "text-red-600 dark:text-red-400 line-through",
};

// Whether the dictation can be ended with a summary yet, and whether this attempt's summary has
// been seen (the toolbar button reads "View summary" then, until another answer comes in)
export interface SummaryButtonState {
  available: boolean;
  viewed: boolean;
  // Not half way yet: the button opens the short one
  early: boolean;
}

interface VideoMainProps {
  onComplete: () => void;
  onSummaryStateChange?: (state: SummaryButtonState) => void;
}

// What the video vocabulary modal needs: the AI insights, the subtitles with their grading,
// and a way to play a sentence the user clicked on
export interface VocabularyContext {
  channelId: string;
  videoId: string;
  transcriptVersion?: string;
  videoTitle: string;
  insights: VideoInsights | null;
  sentences: { transcript: string; typed?: string; answered: boolean; missed: string[] }[];
  playSentence: (index: number) => void;
}

export interface VideoMainRef {
  saveProgress: () => Promise<void>;
  // Save on the way out: silent, and skipped entirely when nothing changed
  saveProgressOnExit: () => Promise<void>;
  getMissedWords: () => string[];
  getVocabulary: () => VocabularyContext;
  removeMissedWord: (word: string) => void;
  resetProgress: (transcriptData?: TranscriptItem[]) => void;
  openSummary: () => void;
  updateSpeedSetting: (speed: number) => void;
  updateAutoRepeatSetting: (repeat: number) => void;
  // The guide through one sentence, again
  startGuide: () => void;
}

const SHORTCUT_ACTIONS = ["repeat", "prev", "next"] as const;
type ShortcutAction = (typeof SHORTCUT_ACTIONS)[number];

// Completion (%) from which the dictation can be ended with a summary
export const SUMMARY_FROM_COMPLETION = 50;
// Before that, a short one from this many answered sentences
const EARLY_SUMMARY_FROM = 10;
const isMissing = (error: unknown) => (error as { response?: { status?: number } })?.response?.status === 404;
// Opening a video asks first from this many free videos left; before that the page only says how many there are
const QUOTA_ASK_FROM_LEFT = 2;
// The timer keeps running this long after the last keystroke (or the end of a sentence)
const TYPING_IDLE_MS = 5000;

// Add new interface for video dictation quota
interface QuotaResponse {
  used: number;
  limit: number;
  canProceed: boolean;
  notifyQuota: boolean;
}

// Retold sentences not scored yet (a batch is scored once this reaches its size)
const semanticPending = (session: SemanticSession) => session.answers.filter((a) => !a.result).length;

// The average meaning score (0-100) of the scored retellings
const semanticAverage = (session: SemanticSession | null) => {
  const scored = (session?.answers ?? []).filter((a) => a.result);
  return scored.length ? scored.reduce((sum, a) => sum + a.result!.score, 0) / scored.length : 0;
};

const VideoMain: React.ForwardRefRenderFunction<
  VideoMainRef,
  VideoMainProps
> = ({ onComplete, onSummaryStateChange }, ref) => {
  const { videoId, channelId } = useParams<{
    videoId: string;
    channelId: string;
  }>();
  const { t } = useTranslation();
  const playerRef = useRef<YouTubePlayer | null>(null);
  const subtitlesRef = useRef<HTMLDivElement>(null);
  const [userInput, setUserInput] = useState("");
  const [transcript, setTranscript] = useState<TranscriptItem[]>([]);
  const [edition, setEdition] = useState<{
    channelId: string; videoId: string; version?: string; owner?: string; writer: ReturnType<typeof createProgressWriter>;
  }>();
  const loaded = !!edition && edition.channelId === channelId && edition.videoId === videoId;
  const transcriptVersion = loaded ? edition?.version : undefined;
  const [isLoadingTranscript, setIsLoadingTranscript] = useState(true);
  const [videoTitle, setVideoTitle] = useState("");
  // Word by word (graded against the subtitles) or semantic (retold in the learner's words, scored by
  // the AI). Each mode keeps its own sentence, so switching never moves the other one: five
  // sentences answered one way leave the other on the sixth.
  const [mode, setMode] = useState<DictationMode>(() =>
    localStorage.getItem(DICTATION_MODE_KEY) === "semantic" ? "semantic" : "words"
  );
  const semanticMode = mode === "semantic";
  const [wordsSentenceIndex, setWordsSentenceIndex] = useState(0);
  const [semanticSentenceIndex, setSemanticSentenceIndex] = useState(0);
  const currentSentenceIndex = semanticMode ? semanticSentenceIndex : wordsSentenceIndex;
  const setCurrentSentenceIndex = semanticMode ? setSemanticSentenceIndex : setWordsSentenceIndex;
  const [revealedSentences, setRevealedSentences] = useState<number[]>([]);
  // The vocabulary modal reads these through the ref, outside of React's render
  const revealedSentencesRef = useRef<number[]>([]);
  revealedSentencesRef.current = revealedSentences;
  const insightsRef = useRef<VideoInsights | null>(null);
  const jumpToSentenceRef = useRef<(index: number) => void>(() => {});
  const [overallCompletion, setOverallCompletion] = useState(0);
  const [overallAccuracy, setOverallAccuracy] = useState(0);
  const dispatch = useDispatch();
  const [isFirstEnterAfterRestore, setIsFirstEnterAfterRestore] =
    useState(true);
  const [isCompleted, setIsCompleted] = useState(false);
  const [missedWords, setMissedWords] = useState<string[]>([]);
  // The end-of-dictation summary, analysed when it opens. It stays mounted once shown so reopening it
  // keeps the AI review of an unchanged attempt instead of asking for a new one.
  const userInfo = useSelector((state: RootState) => state.user.userInfo);
  const [summaryRows, setSummaryRows] = useState<TranscriptItem[]>([]);
  // An early Send advances playback, but no answer is committed until recognition finishes.
  const voiceSubmitRef = useRef<{ index: number; base: string; review: boolean } | null>(null);
  const [jointOpen, setJointOpen] = useState(false);
  const [practice, setPractice] = useState<Practice>();
  const [fullAI, setFullAI] = useState(false);
  const syncWarning = useRef(false);
  useEffect(() => {
    if (!loaded || !userInfo?.email) return;
    let live = true;
    api.getAiAccess().then(r => {if (live) setFullAI(!!r.data.full);})
      .catch(() => {if (live) setFullAI(false);});
    return () => { live = false; };
  }, [loaded, userInfo?.email, channelId, videoId]);
  const [summaryAnalysis, setSummaryAnalysis] = useState<DictationAnalysis | null>(null);
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  // Seen since the last answer
  const [summaryViewed, setSummaryViewed] = useState(false);
  const [isEarlySummaryOpen, setIsEarlySummaryOpen] = useState(false);
  const stopOnMistake = useSelector((state: RootState) => !!state.user.userInfo?.dictation_config?.stop_on_mistake);
  // The sentence whose result is being looked at, with that setting on
  const [pausedAt, setPausedAt] = useState<number | null>(null);
  useEffect(() => setPausedAt(null), [currentSentenceIndex, mode, channelId, videoId]);
  // Removed, or made private for good
  const [unavailable, setUnavailable] = useState(false);
  const [playbackController, setPlaybackController] =
    useState<VideoPlaybackController | null>(null);
  // An active session includes a pending seek and the gap between repetitions.
  const [sessionActive, setSessionActive] = useState(false);
  const controllerRef = useRef<VideoPlaybackController | null>(null);
  const nextFrame = useRef<number | null>(null);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  // The YouTube player itself, also when started from its own controls
  const [isPlayerPlaying, setIsPlayerPlaying] = useState(false);
  const [isPageVisible, setIsPageVisible] = useState(!document.hidden);
  const [totalTime, setTotalTime] = useState(0);
  const lastActivityRef = useRef<number>(Date.now());
  // Typed (or paused the video) in the last few seconds
  const [isUserTyping, setIsUserTyping] = useState(false);
  const userTypingTimerRef = useRef<NodeJS.Timeout | null>(null);
  const activeRepeatTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const playbackSessionIdRef = useRef<number>(0);
  const channel = useChannel(channelId);
  // The video's difficulty level, from the channel's video list (loaded by the sidebar)
  const videoDifficulty = useSelector(
    (state: RootState) =>
      state.videoProgress.videos[channelId ?? ""]?.find((video) => video.video_id === videoId)?.difficulty?.level
  );
  // settings
  const autoRepeat = useSelector(
    (state: RootState) => state.user.userInfo?.dictation_config.auto_repeat || 0
  );
  const playbackSpeed = useSelector(
    (state: RootState) =>
      state.user.userInfo?.dictation_config.playback_speed || 1
  );
  const shortcuts: ShortcutKeys = useSelector(
    (state: RootState) =>
      state.user.userInfo?.dictation_config.shortcuts || {
        repeat: "Tab",
        prev: "ControlLeft",
        next: "Enter",
      }
  );
  const isDictationStarted = useSelector(
    (state: RootState) => state.user.isDictationStarted || false
  );
  const writer = loaded ? edition.writer : undefined;
  const isImeComposingRef = useRef(false);
  const [autoSaveInputCount, setAutoSaveInputCount] = useState(0);
  // How often each sentence was played, and the slowest speed, since its last recorded answer
  const listensRef = useRef(new Map<number, { plays: number; rate: number }>());
  const playbackSpeedRef = useRef(playbackSpeed);
  playbackSpeedRef.current = playbackSpeed;
  // Optional: hear a sentence once more, and correct the answer, before the subtitle is shown. The first
  // answer is recorded by then; it waits here until the second one is in.
  const [secondListen, setSecondListen] = useState(() => localStorage.getItem(SECOND_LISTEN_KEY) === "1");
  const [firstAnswer, setFirstAnswer] = useState<{ index: number; text: string } | null>(null);
  const firstAnswerRef = useRef(firstAnswer);
  firstAnswerRef.current = firstAnswer;
  const [revision, setRevision] = useState(0);
  const autoSaveProgressRef = useRef<() => Promise<void>>();
  const [quotaInfo, setQuotaInfo] = useState<QuotaResponse | null>(null);
  const [isCheckingQuota, setIsCheckingQuota] = useState(true);
  const [hasRegisteredVideo, setHasRegisteredVideo] = useState(false);
  // Set once the transcript is in: the player and answer box stay locked until then
  const [hasAccess, setHasAccess] = useState(false);
  const [showTextareaScrollbar, setShowTextareaScrollbar] = useState(false);
  const desktopLeftRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  // The guide through the first sentence: its step, and the sentence it is done on. Then the tour:
  // the features shown after that, and which one is on
  const [guide, setGuide] = useState<{ step: GuideStep; index: number; semantic: boolean; tour?: { stops: TourStop[]; at: number } } | null>(null);
  const guideRef = useRef(guide);
  guideRef.current = guide;
  const desktopRightRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const [floatingPreferred, setFloatingPreferred] = useState(
    () => localStorage.getItem(VIDEO_LAYOUT_KEY) === "floating"
  );
  // Narrower than lg the page already stacks the video above the answer box
  const isWide = useMediaQuery("(min-width: 1024px)");
  const floating = floatingPreferred && isWide;
  const floatingPlayer = useFloatingPlayer(floating);
  const setVideoFloating = (on: boolean) => {
    setFloatingPreferred(on);
    localStorage.setItem(VIDEO_LAYOUT_KEY, on ? "floating" : "docked");
  };

  const semantic = useSemanticDictation(channelId, videoId, semanticMode && loaded && !isLoadingTranscript, transcriptVersion);
  const semanticSession = semantic.session;
  const semanticAnswers = new Map((semanticSession?.answers ?? []).map((a) => [a.index, a]));
  const [isSemanticSummaryOpen, setIsSemanticSummaryOpen] = useState(false);
  // Answered on this visit: finishing opens the summary, reopening a finished video doesn't
  const semanticAnsweredRef = useRef(false);
  const semanticSummaryAvailable =
    !!semanticSession && semanticSession.answers.length >= semanticSession.summaryFrom;
  const semanticLocked = semanticMode && !!semanticSession && !semanticSession.quota.canProceed;
  // The sentences answered in the current mode
  const isAnswered = (index: number) =>
    semanticMode ? semanticAnswers.has(index) : revealedSentences.includes(index);
  // Switching mode leaves the other one exactly where it was: its own sentence, answers and
  // scores. Playback stops; playing a sentence seeks to it, so the player is left where it is
  // (seekTo on a player that hasn't started yet starts it, and nothing would stop it).
  const changeMode = (next: DictationMode) => {
    if (next === mode) return;
    if (voiceSubmitRef.current) {
      message.info(t("voiceInputRecognizing"));
      return;
    }
    autoAnswerRef.current = null;
    voiceSubmitRef.current = null;
    voice.cancel();
    stopCurrentSentence();
    setMode(next);
    localStorage.setItem(DICTATION_MODE_KEY, next);
    setUserInput("");
  };

  // Semantic dictation resumes at the first sentence not retold yet, once its answers are in
  const semanticSeatedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!semanticMode || !semanticSession || isLoadingTranscript || transcript.length === 0) return;
    const key = `${channelId}:${videoId}`;
    if (semanticSeatedRef.current === key) return;
    semanticSeatedRef.current = key;
    const answered = new Set(semanticSession.answers.map((a) => a.index));
    const next = transcript.findIndex((_, index) => !answered.has(index));
    const index = next === -1 ? transcript.length - 1 : next;
    setSemanticSentenceIndex(index);
  }, [semanticMode, semanticSession, isLoadingTranscript, transcript, channelId, videoId]);

  // 更新播放器选项
  const youtubeOpts = {
    width: "100%",
    height: "100%",
    playerVars: {
      autoplay: 0,
      modestbranding: 1,
      rel: 0,
      showinfo: 0,
      controls: 1,
      disablekb: 1,
      iv_load_policy: 3,
      fs: 0,
      // 0 leaves captions to the viewer's YouTube setting (1 would force them on; nothing forces
      // them off), so they are also switched off once the player loads them: see hideCaptions
      cc_load_policy: 0,
      hl: "en",
    },
  };

  // Check user's dictation quota
  const checkQuota = async () => {
    try {
      const quotaResponse = await api.checkDictationQuota(channelId!, videoId!);
      if (quotaResponse.data) {
        setQuotaInfo(quotaResponse.data);
        return quotaResponse.data;
      }
      return null;
    } catch (error) {
      console.error("Error checking quota:", error);
      return null;
    }
  };

  // The channel's video list. Not history -1: after a Google sign-in that is this same page.
  const backToVideoList = () => navigate(`/dictation/video/${channelId}`);
  const quotaModalRef = useRef<{ destroy: () => void } | null>(null);

  // If user cannot proceed (exceeded quota), show prompt and don't load content
  const handleQuotaExceeded = (quotaData: QuotaResponse) => {
    const modal = Modal.info({
      title: t("dictationQuotaExceeded"),
      content: (
        <div className="space-y-4">
          <div className="text-lg">{t("basicPlanLimitMessage")}</div>
          <div className="mt-4 p-3 bg-gray-50 rounded-lg dark:bg-gray-800/30 dark:border-blue-400">
            <div className="font-medium">
              {t("freeUserQuotaHeader", {
                used: quotaData.used,
                limit: quotaData.limit,
              })}
            </div>
          </div>
        </div>
      ),
      footer: (
        <div className="flex justify-end space-x-2 mt-4">
          <Button
            onClick={() => {
              modal.destroy();
              backToVideoList();
            }}
          >
            {t("iKnow")}
          </Button>
          <Button
            type="primary"
            onClick={() => {
              modal.destroy();
              navigate("/profile/upgrade-plan");
            }}
          >
            {t("upgradeNow")}
          </Button>
        </div>
      ),
    });
    quotaModalRef.current = modal;
  };

  // The last free videos are not spent by accident: resolves true once the user agrees
  const confirmQuotaUse = (quotaData: QuotaResponse) =>
    new Promise<boolean>((resolve) => {
      quotaModalRef.current = Modal.confirm({
        title: t("quotaLow", { count: quotaData.limit - quotaData.used }),
        content: (
          <div>
            <p>{t("quotaLowText")}</p>
            <p>
              {t("quotaRenewalInfo")}
            </p>
            <p>{t("proceedWithDictation")}</p>
          </div>
        ),
        okText: t("proceed"),
        cancelText: t("goBack"),
        onOk: () => resolve(true),
        onCancel: () => resolve(false),
      });
    });

  useEffect(() => {
    // Answers for a video the user already left are dropped
    let cancelled = false;
    const fetchData = async () => {
      setEdition(undefined);
      setTranscript([]);
      setRevision(0);
      setIsLoadingTranscript(true);
      setIsCheckingQuota(true);
      setHasAccess(false);
      setUnavailable(false);
      setHasRegisteredVideo(false);
      // The component stays mounted from one video to the next
      setIsCompleted(false);
      setSummaryViewed(false);
      setTotalTime(0);
      setAutoSaveInputCount(0);
      setIsUserTyping(false);

      try {
        // Check quota first. Nothing of the video loads until the user may dictate it.
        const quotaData = await checkQuota();
        if (cancelled) return;
        if (quotaData && !quotaData.canProceed) {
          handleQuotaExceeded(quotaData);
          return;
        }
        // notifyQuota: a free plan, and this video isn't on the quota yet
        if (quotaData?.notifyQuota) {
          const proceed = quotaData.limit - quotaData.used > QUOTA_ASK_FROM_LEFT || await confirmQuotaUse(quotaData);
          if (cancelled) return;
          if (!proceed) {
            backToVideoList();
            return;
          }
          try {
            await api.registerDictationVideo(channelId!, videoId!);
            // The lists show it as opened, not locked, once they are next shown
            dispatch(markVideoOpened({ channelId: channelId!, videoId: videoId! }));
          } catch (error) {
            if (cancelled) return;
            if (isMissing(error)) return setUnavailable(true);
            console.error("Error registering video:", error);
            message.error(t("failedToRegisterVideo"));
            backToVideoList();
            return;
          }
          if (cancelled) return;
          setHasRegisteredVideo(true);
          checkQuota();
        }

        // 获取视频字幕和用户进度
        const [transcriptResponse, progressResponse] = await Promise.all([
          api.getVideoTranscript(channelId!, videoId!),
          api.getUserProgress(channelId!, videoId!),
        ]);
        if (cancelled) return;
        const version = transcriptResponse.data.transcriptVersion;
        const saved = progressResponse.data?.transcriptVersion;
        if (saved && saved !== version) {
          message.error(t("failedToLoadDictation"));
          backToVideoList();
          return;
        }
        setEdition({ channelId: channelId!, videoId: videoId!, version, owner: userInfo?.email, writer: createProgressWriter() });
        setHasAccess(true);
        setTranscript(transcriptResponse.data.transcript);
        setVideoTitle(transcriptResponse.data.title);

        if (
          progressResponse.data &&
          progressResponse.data.userInput &&
          Object.keys(progressResponse.data.userInput).length > 0
        ) {
          // Already has progress, already counted in quota
          setHasRegisteredVideo(true);
          restoreUserProgress(
            progressResponse.data,
            transcriptResponse.data.transcript
          );
        } else {
          // New video, not yet counted in quota - reset all relevant states (the saved progress is
          // word-by-word only, so is the position it leaves)
          setWordsSentenceIndex(0);
          setRevealedSentences([]);
          setUserInput("");
          setOverallCompletion(0);
          setOverallAccuracy(0);
          dispatch(setIsDictationStarted(false));
        }
      } catch (error) {
        if (cancelled) return;
        // The server checks the quota too, e.g. when it ran out in another tab
        const failure = error as { response?: { status?: number; data?: { quota?: QuotaResponse } } };
        if (failure?.response?.status === 403 && failure.response.data?.quota) {
          const quota = failure.response.data.quota;
          if (quota.canProceed) backToVideoList();
          else handleQuotaExceeded(quota);
          return;
        }
        if (isMissing(error)) return setUnavailable(true);
        console.error("Error fetching progress:", error);
        message.error(t("failedToLoadDictation"));
      } finally {
        if (!cancelled) {
          setIsLoadingTranscript(false);
          setIsCheckingQuota(false);
        }
      }
    };

    const loadDictationConfig = async () => {
      const dictationConfig = userInfo?.dictation_config;
      if (dictationConfig) {
        dispatch(setDictationAutoRepeat(dictationConfig.auto_repeat));
        dispatch(setDictationPlaybackSpeed(dictationConfig.playback_speed));
        dispatch(
          setDictationShortcutKeys({
            repeat: dictationConfig.shortcuts.repeat,
            prev: dictationConfig.shortcuts.prev,
            next: dictationConfig.shortcuts.next,
          })
        );
      }
    };

    fetchData();
    loadDictationConfig();
    return () => {
      cancelled = true;
      quotaModalRef.current?.destroy();
      quotaModalRef.current = null;
    };
  }, [videoId, channelId, userInfo?.email]);

  useEffect(() => {
    populateMissedWords();
  }, [transcript]);

  // A late voice result on the previous line must not overwrite typing on the next one.
  const currentSavedInput = transcript[currentSentenceIndex]?.userInput ?? "";
  useEffect(() => {
    if (!semanticMode) setUserInput(currentSavedInput);
  }, [currentSentenceIndex, currentSavedInput, semanticMode, channelId, videoId]);

  const restoreUserProgress = (
    progress: ProgressData,
    transcriptData: TranscriptItem[]
  ) => {
    if (!progress || !progress.userInput || transcriptData.length === 0) return;

    const newTranscript = transcriptData.map((item, index) => ({
      ...item,
      userInput: progress.userInput[index] || "",
    }));
    setTranscript(newTranscript);

    const lastInputIndex = Math.max(
      ...Object.keys(progress.userInput).map(Number)
    );
    setWordsSentenceIndex(lastInputIndex);

    setRevealedSentences(Object.keys(progress.userInput).map(Number));

    // The first deliberate play seeks to the saved row. A bare seek can
    // start an unstarted YouTube player without a sentence-end monitor.

    setIsFirstEnterAfterRestore(true);

    dispatch(setIsDictationStarted(true));

    setTimeout(() => {
      scrollToCurrentSentence();
    }, 1000);

    if (progress.overallCompletion === 100) {
      populateMissedWords();
      setIsCompleted(true);
      onComplete();
      Modal.confirm({
        title: t("dictationCompleted"),
        content: t("startOverOrNot"),
        onOk() {
          resetProgress(transcriptData);
        },
        onCancel() {},
      });
    }

    // 恢复进度后清除未保存标记，因为恢复的数据已经是保存过的
    setRevision(0);
    // 恢复进度时，Timer从0开始计时
    setTotalTime(0);
    setAutoSaveInputCount(0);
  };

  const resetProgress = (transcriptData?: TranscriptItem[]) => {
    voiceSubmitRef.current = null;
    autoAnswerRef.current = null;
    voice.cancel();
    setUserInput("");
    stopCurrentSentence();
    if (transcriptData) {
      setTranscript(transcriptData.map((item) => ({ ...item, userInput: "" })));
    } else {
      setTranscript(transcript.map((item) => ({ ...item, userInput: "" })));
    }
    setRevealedSentences([]);
    setWordsSentenceIndex(0);
    setOverallCompletion(0);
    setOverallAccuracy(0);
    setIsCompleted(false);
    setSummaryViewed(false);
    // 重置进度时，重置计时器相关状态
    setTotalTime(0);
    setAutoSaveInputCount(0);
    writer?.resetClock();
    setRevision((value) => value + 1);
  };

  const scrollToCurrentSentence = useCallback(() => {
    if (subtitlesRef.current) {
      const sentenceElements =
        subtitlesRef.current.getElementsByClassName("subtitle-item");
      if (sentenceElements[currentSentenceIndex]) {
        const sentenceElement = sentenceElements[
          currentSentenceIndex
        ] as HTMLElement;
        const containerRect = subtitlesRef.current.getBoundingClientRect();
        const sentenceRect = sentenceElement.getBoundingClientRect();

        const scrollPosition =
          sentenceRect.top +
          subtitlesRef.current.scrollTop -
          containerRect.top -
          containerRect.height / 2 +
          sentenceRect.height / 2;

        subtitlesRef.current.scrollTo({
          top: Math.max(0, scrollPosition),
          behavior: "smooth",
        });
      }
    }
  }, [currentSentenceIndex]);

  useLayoutEffect(() => {
    const timer = setTimeout(() => {
      scrollToCurrentSentence();
    }, 1000);
    return () => clearTimeout(timer);
    // Also on a mode switch: both modes may sit on the same sentence, but the list is drawn afresh
  }, [currentSentenceIndex, mode, scrollToCurrentSentence]);

  // A delayed IFrame ready callback can arrive after A → B → A.
  const playerScope = useMemo(() => ({ channelId, videoId, hasAccess }), [channelId, videoId, hasAccess]);
  const activeScope = useRef<typeof playerScope | null>(null);
  const onVideoReady = (event: { target: YouTubePlayer }) => {
    if (activeScope.current !== playerScope || !hasAccess || playerRef.current === event.target) return;
    if (controllerRef.current) {
      stopCurrentSentence();
      playerRef.current?.removeEventListener("onApiChange", hideCaptions);
    }
    playerRef.current = event.target;
    // Initialize playback controller
    const controller = new VideoPlaybackController(playerRef.current, {
      playbackSpeed: playbackSpeed,
      onInterrupted: () => {
        if (controllerRef.current === controller) stopCurrentSentence();
      },
      onStateChange: (state: VideoPlaybackState) => {
        if (controllerRef.current !== controller) return;
        setIsVideoPlaying(state.isPlaying);
      },
    });
    controllerRef.current = controller;
    setPlaybackController(controller);

    // The player loads its captions module once a video starts, and turns it on if the viewer's
    // YouTube account shows captions: switch it off then, and again on every play
    hideCaptions();
    event.target.addEventListener("onApiChange", hideCaptions);
  };

  // The answer is on screen otherwise. unloadModule and setOption are undocumented but have
  // long been how embeds turn captions off.
  const hideCaptions = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    try {
      player.unloadModule("captions");
      player.setOption("captions", "track", {});
    } catch (e) {
      console.log("Error disabling captions:", e);
    }
  }, []);

  // Update playback controller when speed changes
  useEffect(() => {
    if (playbackController && controllerRef.current === playbackController) {
      playbackController.setPlaybackSpeed(playbackSpeed);
    }
  }, [playbackSpeed, playbackController]);

  // The timer counts practice time: while the video plays or the user typed in the last few
  // seconds, and only while the page is in view
  const isTimerRunning = (isPlayerPlaying || isUserTyping) && isPageVisible;
  useEffect(() => {
    if (!isTimerRunning) return;
    const interval = setInterval(() => setTotalTime((prev) => prev + 1), 1000);
    return () => clearInterval(interval);
  }, [isTimerRunning]);

  useEffect(() => {
    const onVisibilityChange = () => setIsPageVisible(!document.hidden);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  const previewRate = useRef<number>();
  const resetPreviewSpeed = () => {
    if (previewRate.current !== undefined) {
      controllerRef.current?.setPlaybackSpeed(previewRate.current);
      previewRate.current = undefined;
    }
  };
  const stopCurrentSentence = useCallback(() => {
    resetPreviewSpeed();
    ++playbackSessionIdRef.current;
    if (activeRepeatTimeoutRef.current !== null) {
      clearTimeout(activeRepeatTimeoutRef.current);
      activeRepeatTimeoutRef.current = null;
    }
    if (nextFrame.current !== null) {
      cancelAnimationFrame(nextFrame.current);
      nextFrame.current = null;
    }
    setSessionActive(false);
    setIsVideoPlaying(false);
    dispatch(resetRepeatCount());
    void controllerRef.current?.stop().catch(console.error);
  }, [dispatch]);

  // The same route mounts multiple videos. A stopped, replaced or unmounted
  // player must never seek back to the old video or start its next repeat.
  useLayoutEffect(() => {
    activeScope.current = playerScope;
    setPlaybackController(null);
    setIsPlayerPlaying(false);
    return () => {
      activeScope.current = null;
      stopCurrentSentence();
      controllerRef.current = null;
      playerRef.current?.removeEventListener("onApiChange", hideCaptions);
      playerRef.current = null;
    };
  }, [playerScope, stopCurrentSentence, hideCaptions]);

  // Called when a sentence has finished playing (after its last repeat); auto voice mode starts
  // listening then
  const playbackDoneRef = useRef<() => void>(() => {});

  const playSentence = useCallback(
    async (sentence: TranscriptItem, onComplete?: () => void) => {
      if (!playbackController || controllerRef.current !== playbackController || !sentence) return;
      setSessionActive(true);
      const heard = listensRef.current.get(sentence.start) ?? { plays: 0, rate: playbackSpeedRef.current };
      listensRef.current.set(sentence.start, {
        plays: heard.plays + 1, rate: Math.min(heard.rate, playbackSpeedRef.current),
      });

      // Capture current session ID
      const sessionId = playbackSessionIdRef.current;

      const segment: TranscriptSegment = {
        start: sentence.start,
        end: sentence.end,
        transcript: sentence.transcript,
      };

      try {
        await playbackController.playSegment(segment, () => {
          // Only call onComplete if this is still the active session
          if (sessionId !== playbackSessionIdRef.current) return;
          if (onComplete) onComplete();
          else {
            setSessionActive(false);
            playbackDoneRef.current();
          }
        });
      } catch (error) {
        console.error("Playback failed:", error);
        // A failed seek is not a completed listen. Don't start the mic or
        // auto-repeat a failed request after the learner has moved on.
        if (sessionId === playbackSessionIdRef.current) stopCurrentSentence();
      }
    },
    [playbackController, stopCurrentSentence]
  );

  const repeatLimit = useRef(autoRepeat);
  useLayoutEffect(() => {
    repeatLimit.current = autoRepeat;
  }, [autoRepeat]);

  const playWithRepeats = useCallback(
    (sentence: TranscriptItem) => {
      const sessionId = playbackSessionIdRef.current;
      const finish = () => {
        setSessionActive(false);
        playbackDoneRef.current();
      };
      const play = (completedRepeats: number) => {
        if (sessionId !== playbackSessionIdRef.current) return;
        if (completedRepeats > repeatLimit.current) {
          finish();
          return;
        }
        if (completedRepeats > 0) dispatch(increaseRepeatCount());
        void playSentence(sentence, () => {
          if (sessionId !== playbackSessionIdRef.current) return;
          if (completedRepeats >= repeatLimit.current) {
            finish();
            return;
          }
          activeRepeatTimeoutRef.current = setTimeout(() => {
            activeRepeatTimeoutRef.current = null;
            play(completedRepeats + 1);
          }, 1000);
        });
      };
      play(0);
    },
    [dispatch, playSentence]
  );

  const playCurrentSentence = useCallback(() => {
    if (!playbackController || transcript.length === 0) return;
    
    // Stop any current playback and clear repeat timers
    stopCurrentSentence();
    
    // Play current sentence immediately
    const currentSentence = transcript[currentSentenceIndex];
    playWithRepeats(currentSentence);
    lastActivityRef.current = Date.now();
  }, [
    playbackController,
    currentSentenceIndex,
    playWithRepeats,
    transcript,
    stopCurrentSentence,
  ]);

  const playNextSentence = useCallback(() => {
    if (!playbackController || transcript.length === 0) return;
    
    // Stop any current playback and clear repeat timers
    stopCurrentSentence();
    
    const nextIndex = currentSentenceIndex + 1;
    // Past the last sentence there is nothing to play. The dictation is complete once every
    // sentence is answered (updateOverallProgress), not when the last one is reached.
    if (nextIndex >= transcript.length) return;
    {
      // Update state and play immediately
      setCurrentSentenceIndex(nextIndex);
      const nextSentence = transcript[nextIndex];
      playWithRepeats(nextSentence);
      lastActivityRef.current = Date.now();
    }
  }, [
    transcript,
    currentSentenceIndex,
    playbackController,
    playWithRepeats,
    stopCurrentSentence,
    setCurrentSentenceIndex,
  ]);

  // Go to a sentence the user picked (from the vocabulary modal) and play just that one sentence,
  // stopping at its end rather than running on into the rest of the video.
  jumpToSentenceRef.current = (index: number) => {
    if (index < 0 || index >= transcript.length) return;
    stopCurrentSentence();
    setCurrentSentenceIndex(index);
    playSentence(transcript[index]);
    lastActivityRef.current = Date.now();
  };

  const playPreviousSentence = useCallback(() => {
    if (!playbackController || transcript.length === 0) return;
    if (currentSentenceIndex === 0) return;

    // Stop any current playback and clear repeat timers
    stopCurrentSentence();

    const prevIndex = currentSentenceIndex - 1;
    // Update state and play immediately
    setCurrentSentenceIndex(prevIndex);
    const prevSentence = transcript[prevIndex];
    playWithRepeats(prevSentence);
    lastActivityRef.current = Date.now();
  }, [
    transcript,
    currentSentenceIndex,
    playbackController,
    playWithRepeats,
    stopCurrentSentence,
    setCurrentSentenceIndex,
  ]);

  const isKnown = (index: number) => !!transcript[index]?.userInput || revealedSentencesRef.current.includes(index);

  // Only final recognition text is a measurement. Never block a normal save on analytics.
  const recordAnswer = (index: number, text: string, review: boolean) => {
    const item = transcript[index];
    if (!item || !channelId || !videoId || !transcriptVersion) return;
    const heard = listensRef.current.get(item.start);
    listensRef.current.delete(item.start);
    const observation = coachEvent(index, { ...item, language: channel?.language, userInput: text }, review, {
      ...heard, ...(firstAnswerRef.current?.index === index && { second: true }),
    });
    void api.recordPractice(channelId, videoId, transcriptVersion, [observation]).catch(() => {
      if (!syncWarning.current && fullAI) message.warning(t("coachUnsaved"));
      syncWarning.current = true;
    });
  };

  // Voice answers are saved for the sentence they were spoken for, which may no longer be the
  // current one, and must not clear what the user has started on the next sentence
  const saveUserInput = (
    text = userInput,
    index = currentSentenceIndex,
    clearInput = true,
    review = isKnown(index),
    measured = true
  ) => {
    if (text.trim() !== "" && semanticMode) {
      semantic.submit(index, text);
      semanticAnsweredRef.current = true;
      // Practice time is still saved with the word-by-word progress (whose answers stay as they were)
      setRevision((value) => value + 1);
    } else if (text.trim() !== "") {
      if (measured) recordAnswer(index, text, review);
      if (firstAnswerRef.current?.index === index) setFirstAnswer(null);
      setTranscript((prevTranscript) => {
        const newTranscript = [...prevTranscript];
        newTranscript[index] = {
          ...newTranscript[index],
          userInput: text,
        };
        return newTranscript;
      });
      setRevealedSentences((prev) =>
        prev.includes(index) ? prev : [...prev, index]
      );
      setSummaryViewed(false);

      // 标记有未保存的更改
      setRevision((value) => value + 1);

      setAutoSaveInputCount((prev) => prev + 1);
    }
    if (clearInput) setUserInput("");
    dispatch(
      setIsDictationStarted(
        Object.values(transcript).some(
          (item) => item.userInput !== "" && item.userInput !== null
        )
      )
    );
    lastActivityRef.current = Date.now();
  };

  const revealCurrentSentence = () => {
    // A semantic answer must not give away the subtitle in word-by-word mode
    if (semanticMode) return;
    setRevealedSentences((prev) =>
      prev.includes(currentSentenceIndex) ? prev : [...prev, currentSentenceIndex]
    );
  };

  // The first answer stands when no second one is given
  const keepFirstAnswer = () => {
    const first = firstAnswerRef.current;
    if (first) saveUserInput(first.text, first.index, true, false, false);
  };
  const keepFirstAnswerRef = useRef(keepFirstAnswer);
  keepFirstAnswerRef.current = keepFirstAnswer;
  // Moving on without a second answer. One that is still being recognized will replace the first.
  useEffect(() => {
    const first = firstAnswerRef.current;
    if (first && voiceSubmitRef.current?.index !== first.index) keepFirstAnswerRef.current();
  }, [currentSentenceIndex, mode]);
  useEffect(() => {
    listensRef.current.clear();
    setFirstAnswer(null);
  }, [channelId, videoId]);

  const toggleSecondListen = () => {
    localStorage.setItem(SECOND_LISTEN_KEY, secondListen ? "0" : "1");
    setSecondListen(!secondListen);
  };

  // Records a first answer that differs and plays the sentence again instead of revealing it
  const holdForSecondListen = () => {
    const index = currentSentenceIndex;
    if (guide || !secondListen || semanticMode || firstAnswer || !userInput.trim() || isKnown(index)) return false;
    if (!compareInputWithTranscript(userInput, transcript[index].transcript).edits.length) return false;
    recordAnswer(index, userInput, false);
    setFirstAnswer({ index, text: userInput });
    setRevision((value) => value + 1);
    playCurrentSentence();
    return true;
  };

  // The typed answer: on to the next sentence, unless this one gets a second listen first
  const submitTyped = () => {
    // The result has been looked at: this is only to go on
    if (pausedAt === currentSentenceIndex) {
      setPausedAt(null);
      setUserInput("");
      scheduleNextSentence();
      return;
    }
    if (holdForSecondListen()) return;
    if (firstAnswer && !userInput.trim()) keepFirstAnswer();
    else saveUserInput();
    revealCurrentSentence();
    if (isFirstEnterAfterRestore) setIsFirstEnterAfterRestore(false);
    // The guide explains the result first; closing it plays the next sentence
    if (guide) stopCurrentSentence();
    else if (stopOnMistake && !semanticMode &&
      compareInputWithTranscript(userInput.trim() || firstAnswer?.text || "", transcript[currentSentenceIndex].transcript).completionPercentage < 100) {
      stopCurrentSentence();
      setPausedAt(currentSentenceIndex);
    } else scheduleNextSentence();
  };

  const compareInputWithTranscript = (input: string, transcript: string) =>
    gradeAnswer(input, transcript, channel?.language);

  const populateMissedWords = () => {
    const missedWords = transcript.flatMap((item, index) =>
      item.userInput && revealedSentences.includes(index)
        ? missedWordsOf(compareInputWithTranscript(item.userInput, item.transcript))
        : []
    );
    setMissedWords([...new Set(missedWords)]);
  };

  // Only the sentences whose answer was checked count, as for the missed words
  const openSummary = () => {
    if (voiceSubmitRef.current) {
      message.info(t("voiceInputRecognizing"));
      return;
    }
    stopCurrentSentence();
    if (semanticMode) {
      if (semanticSummaryAvailable) setIsSemanticSummaryOpen(true);
      return;
    }
    const rows = transcript.map((item, index) => revealedSentences.includes(index) 
      ? { ...item, language: channel?.language } : { ...item, language: channel?.language, userInput: "" });
    setSummaryRows(rows);
    setSummaryAnalysis(analyzeDictation(rows));
    if (dictationProgress(transcript, channel?.language).completion < SUMMARY_FROM_COMPLETION) {
      setIsEarlySummaryOpen(true);
      return;
    }
    setIsSummaryOpen(true);
    setSummaryViewed(true);
  };
  const openSummaryRef = useRef(openSummary);
  openSummaryRef.current = openSummary;

  // Completion and accuracy weigh each sentence by its words (CJK: characters), as grading does
  const updateOverallProgress = useCallback(() => {
    const { completion, accuracy } = dictationProgress(transcript, channel?.language);
    setOverallCompletion(completion);
    setOverallAccuracy(accuracy);

    // Restoring a finished dictation marks it completed itself (and asks about starting over)
    if (completion === 100 && !isCompleted && !isFirstEnterAfterRestore) {
      populateMissedWords();
      setIsCompleted(true);
      onComplete();
      openSummaryRef.current();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transcript, channel?.language, revealedSentences, isCompleted, isFirstEnterAfterRestore, onComplete]);

  useEffect(() => {
    updateOverallProgress();
  }, [revealedSentences, transcript, updateOverallProgress]);

  // The manual button, timed saves, Back and both links to reports share the same queue.
  const saveProgress = useCallback(async (silent = false, automatic = false) => {
    if (!writer || !writer.isDirty(revision)) {
      if (!silent) message.info(t("progressAlreadySaved"));
      return;
    }
    const userInput: ProgressData["userInput"] = {};
    transcript.forEach((item, index) => {
      const answer = item.userInput?.trim();
      if (answer) userInput[index] = answer;
    });
    const first = firstAnswerRef.current;
    if (first && !userInput[first.index]) userInput[first.index] = first.text.trim();
    if (automatic && !Object.keys(userInput).length) return;
    const currentTime = Date.now();
    lastActivityRef.current = currentTime;
    try {
      dispatch(setIsSavingProgress(true));
      await writer.save(revision, totalTime, (duration) => {
        // A later snapshot can be waiting for the first request when the account changes.
        if (!edition?.owner || store.getState().user.userInfo?.email !== edition.owner) {
          throw new Error("Practice session ended");
        }
        return api.saveProgress({
          channelId: edition.channelId, videoId: edition.videoId, transcriptVersion: edition.version, userInput,
          currentTime, overallCompletion: dictationProgress(transcript, channel?.language).completion, duration,
        });
      });
      if (!silent) message.success(t("progressSaved"));
    } catch {
      if (!silent) message.error(t("progressSaveFailed"));
    } finally {
      if (!writer.saving()) dispatch(setIsSavingProgress(false));
    }
  }, [edition, transcript, channel?.language, totalTime, revision, writer, t, dispatch]);

  useLayoutEffect(() => {
    autoSaveProgressRef.current = () => saveProgress(true, true);
  }, [saveProgress]);

  useEffect(() => {
    if (!autoSaveInputCount || autoSaveInputCount % 5 !== 0) return;
    // Read the committed answers, never the pre-submit closure. Cancel when leaving the page.
    const timer = window.setTimeout(() => void autoSaveProgressRef.current?.(), 100);
    return () => window.clearTimeout(timer);
  }, [autoSaveInputCount, channelId, videoId]);

  const removeMissedWord = (word: string) => {
    setMissedWords((prev) => prev.filter((w) => w !== word));
  };

  const semanticSummaryViewed =
    !!semanticSession?.summary?.content && semanticSession.summary.scored === semanticSession.answers.length;
  // Answered and checked, as openSummary counts them
  const checkedCount = transcript.filter((item, index) => item.userInput && revealedSentences.includes(index)).length;
  const summaryAvailable = !voiceSubmitRef.current &&
    (semanticMode ? semanticSummaryAvailable
      : overallCompletion >= SUMMARY_FROM_COMPLETION || checkedCount >= EARLY_SUMMARY_FROM);
  const summaryEarly = summaryAvailable && !semanticMode && overallCompletion < SUMMARY_FROM_COMPLETION;
  const summaryWasViewed = semanticMode ? semanticSummaryViewed : summaryViewed;
  useEffect(() => {
    onSummaryStateChange?.({ available: summaryAvailable, viewed: summaryWasViewed, early: summaryEarly });
  }, [summaryAvailable, summaryWasViewed, summaryEarly, onSummaryStateChange]);

  // The first time someone reaches ten sentences, the short summary opens by itself
  const checkedBefore = useRef(checkedCount);
  useEffect(() => {
    const before = checkedBefore.current;
    checkedBefore.current = checkedCount;
    // One more answer, not saved answers coming in
    if (checkedCount !== EARLY_SUMMARY_FROM || before !== EARLY_SUMMARY_FROM - 1 || guide || !summaryEarly) return;
    if (!userInfo || userInfo.dictation_config?.early_summary_seen) return;
    dispatch(updateDictationConfig({ early_summary_seen: true }));
    void api.saveUserConfig({ dictation_config: { early_summary_seen: true } }).catch(() => undefined);
    openSummaryRef.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkedCount, summaryEarly]);
  // The next sentence may or may not have been reached when it opened
  const leaveEarlySummary = () => {
    setIsEarlySummaryOpen(false);
    if (isAnswered(wordsSentenceIndex)) scheduleNextSentence();
    else playCurrentSentence();
  };

  // Every sentence retold: the summary opens by itself, once
  const semanticDoneRef = useRef<string | null>(null);
  useEffect(() => {
    if (!semanticMode || !semanticSession || semanticSession.total === 0) return;
    const key = `${channelId}:${videoId}`;
    const done = semanticSession.answers.length >= semanticSession.total;
    if (!done) {
      if (semanticDoneRef.current === key) semanticDoneRef.current = null;
      return;
    }
    if (semanticDoneRef.current === null && semanticAnsweredRef.current) {
      semanticDoneRef.current = key;
      setIsSemanticSummaryOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [semanticMode, semanticSession?.answers.length, semanticSession?.total]);
  useEffect(() => {
    setIsSemanticSummaryOpen(false);
    semanticDoneRef.current = null;
    semanticAnsweredRef.current = false;
    // Another video's retellings seat the semantic mode again
    semanticSeatedRef.current = null;
    setSemanticSentenceIndex(0);
  }, [channelId, videoId]);

  useImperativeHandle(ref, () => ({
    openSummary: () => openSummaryRef.current(),
    saveProgress: () => saveProgress(false), // 这里使用手动保存函数，会显示提示框
    saveProgressOnExit: () => saveProgress(true),
    getMissedWords: () => missedWords,
    getVocabulary: () => ({
      channelId: channelId ?? "", videoId: videoId ?? "", transcriptVersion,
      videoTitle,
      insights: insightsRef.current,
      sentences: transcript.map((item, index) => {
        const answered = !!item.userInput && revealedSentencesRef.current.includes(index);
        return {
          transcript: item.transcript,
          answered,
          typed: answered ? item.userInput : undefined,
          missed: answered ? missedWordsOf(gradeAnswer(item.userInput!, item.transcript, channel?.language)) : [],
        };
      }),
      playSentence: (index: number) => jumpToSentenceRef.current(index),
    }),
    removeMissedWord,
    resetProgress,
    updateSpeedSetting: handleSpeedChange,
    updateAutoRepeatSetting: handleAutoRepeatChange,
    startGuide,
  }));

  const handleUserInput = (e: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => {
    const newValue = e.target.value;
    setUserInput(newValue);

    // Check if content exceeds 3 lines to show/hide scrollbar (only for textarea)
    if (e.target.tagName === 'TEXTAREA') {
      const textarea = e.target as HTMLTextAreaElement;

      const lineHeight = 1.6; // em
      const fontSize = 16; // px
      const padding = 32; // py-4 = 1rem * 2 = 32px (consistent padding)
      const maxHeightFor3Lines = lineHeight * fontSize * 3 + padding;

      // Reset height to auto to get accurate scrollHeight
      textarea.style.height = "auto";
      const scrollHeight = textarea.scrollHeight;

      // Determine if scrollbar should be shown (only when content exceeds 3 lines)
      const needsScrollbar = scrollHeight > maxHeightFor3Lines;
      setShowTextareaScrollbar(needsScrollbar);
    }

    resetUserTypingTimer();
    // 更新最后活跃时间
    lastActivityRef.current = Date.now();
  };

  const resetUserTypingTimer = useCallback(() => {
    if (userTypingTimerRef.current) {
      clearTimeout(userTypingTimerRef.current);
    }
    setIsUserTyping(true);
    userTypingTimerRef.current = setTimeout(() => setIsUserTyping(false), TYPING_IDLE_MS);
  }, []);

  const onVideoStateChange = useCallback(
    (event: { data: number; target: YouTubePlayer }) => {
      if (playerRef.current !== event.target) return;
      const playing = event.data === YOUTUBE_PLAYER_STATE.PLAYING;
      setIsPlayerPlaying(playing);
      if (playing) hideCaptions();
      // A sentence just ended: the time spent writing it down counts too
      if (!playing) resetUserTypingTimer();
    },
    [resetUserTypingTimer, hideCaptions]
  );

  useEffect(() => {
    const timer = window.setInterval(() => void autoSaveProgressRef.current?.(), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    return () => {
      if (userTypingTimerRef.current) {
        clearTimeout(userTypingTimerRef.current);
      }
    };
  }, []);

  const handleSpeedChange = useCallback(
    (newSpeed: number) => {
      dispatch(setDictationPlaybackSpeed(newSpeed));
    },
    [dispatch]
  );

  const handleAutoRepeatChange = useCallback(
    (value: number) => {
      dispatch(setDictationAutoRepeat(value));
    },
    [dispatch]
  );

  // Wait for the answer to render, unless another playback command won.
  const scheduleNextSentence = () => {
    stopCurrentSentence();
    const sessionId = playbackSessionIdRef.current;
    nextFrame.current = requestAnimationFrame(() => {
      nextFrame.current = null;
      if (sessionId === playbackSessionIdRef.current) playNextSentence();
    });
  };

  // The sentence to do the guide on: the current one, or the next one still open. -1 when all are answered.
  const guideSentence = () => {
    const open = (from: number) => transcript.findIndex((_, index) => index >= from && !isKnown(index));
    const ahead = open(wordsSentenceIndex);
    return ahead < 0 ? open(0) : ahead;
  };
  const startGuide = () => {
    const index = guideSentence();
    if (index < 0) {
      message.info(t("guideNothingLeft"));
      return;
    }
    if (semanticMode) changeMode("words");
    else stopCurrentSentence();
    setWordsSentenceIndex(index);
    setUserInput("");
    setGuide({ step: 1, index, semantic: semanticMode });
  };
  const startGuideRef = useRef(startGuide);
  startGuideRef.current = startGuide;

  const endGuide = () => {
    const finished = guide?.step === 4;
    setGuide(null);
    dispatch(updateDictationConfig({ guide_seen: true }));
    void api.saveUserConfig({ dictation_config: { guide_seen: true } }).catch(() => undefined);
    // Back to the way of practising the learner had chosen
    if (guide?.semantic) changeMode("semantic");
    else if (finished) scheduleNextSentence();
  };

  const guideMark = (mark: string) => document.querySelector(`[data-guide="${mark}"]`);
  const startTour = () => {
    if (!guide) return;
    // A mark can be there and hidden, as the rail in a narrow window
    const stops = tourStops((mark) => !!guideMark(mark)?.getClientRects().length);
    setGuide({ ...guide, tour: { stops, at: 0 } });
  };
  const moveTour = (by: 1 | -1) => {
    if (!guide?.tour) return;
    const at = guide.tour.at + by;
    if (at >= guide.tour.stops.length) endGuide();
    else setGuide({ ...guide, tour: at < 0 ? undefined : { ...guide.tour, at } });
  };
  const nextInGuide = () => (guide?.tour ? moveTour(1) : startTour());
  const guideTargets = (): Element[] => {
    if (!guide) return [];
    const one = (element: Element | null | undefined) => (element ? [element] : []);
    if (guide.step === 1) return one(floatingPlayer.frameRef.current);
    if (guide.step < 4) return one(composerRef.current);
    const answered = subtitlesRef.current?.querySelectorAll(".subtitle-item")[guide.index];
    if (!guide.tour) return one(answered);
    const stop = guide.tour.stops[guide.tour.at];
    // The analysis of a sentence can take a moment to arrive: its row until then
    if (stop === "sentence") return one(answered?.querySelector("[data-sentence-insight-anchor]") ?? answered);
    return marksOf(stop).flatMap((mark) => one(guideMark(mark)));
  };
  const guideCard = () => {
    if (!guide) return null;
    const { step, tour } = guide;
    const skip = { label: t(step === 4 ? "guideStart" : "guideSkip"), onClick: endGuide };
    if (tour) {
      const stop = tour.stops[tour.at];
      const last = tour.at === tour.stops.length - 1;
      return (
        <DictationGuide id={stop} target={guideTargets} locked label={t("tourTitle")} at={tour.at + 1} total={tour.stops.length}
          head={t("tourHead_" + stop)} icon={stop === "sentence" ? <RobotOutlined /> : undefined} text={t("tourText_" + stop)} back={() => moveTour(-1)}
          next={{ label: t(last ? "startDictation" : "guideNext"), onClick: nextInGuide }}
          skip={last ? undefined : skip} />
      );
    }
    return (
      <DictationGuide id={String(step)} target={guideTargets} locked={step === 1 || step === 4} label={t("guideTitle")} at={step} total={4}
        head={t("guideHead" + step)} text={t("guideStep" + step)} keyCode={step < 3 ? shortcuts.repeat : shortcuts.next}
        legend={step === 4} next={step === 4 ? { label: t("guideDone"), onClick: nextInGuide } : undefined} skip={skip} />
    );
  };

  // Offered to everyone once, on the first video with a sentence left to write. The account remembers it, so it
  // comes back on no other device, and an admin can have it again (admin/GuideReset.tsx).
  const guideReady = loaded && hasAccess && !isLoadingTranscript && !isCheckingQuota && transcript.length > 0;
  const guideDue = !!userInfo && !userInfo.dictation_config?.guide_seen;
  useEffect(() => {
    if (guideReady && guideDue && !guideRef.current && guideSentence() >= 0) startGuideRef.current();
    // Only when the page gets ready: writing the first word must not ask again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guideReady, guideDue, channelId, videoId]);
  useEffect(() => setGuide(null), [channelId, videoId]);

  // The steps follow what the learner does
  const guideAnswered = !!guide && !!transcript[guide.index]?.userInput && revealedSentences.includes(guide.index);
  useEffect(() => {
    if (!guide || guide.step === 4) return;
    const step = guideAnswered ? 4
      : guide.step === 1 && sessionActive ? 2
      : guide.step === 2 && userInput.trim().length >= 3 ? 3
      : guide.step;
    if (step !== guide.step) setGuide({ ...guide, step });
  }, [guide, guideAnswered, sessionActive, userInput]);
  useEffect(() => {
    if (!guide) return;
    const column = desktopLeftRef.current;
    const part = guideTargets()[0];
    // A low window cuts the column off below
    if (column && part && column.contains(part) && !floating) {
      const [outer, inner] = [column.getBoundingClientRect(), part.getBoundingClientRect()];
      if (inner.bottom > outer.bottom) column.scrollTop += inner.bottom - outer.bottom;
      else if (inner.top < outer.top) column.scrollTop -= outer.top - inner.top;
    }
    composerRef.current?.querySelector("textarea")?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guide?.step, guide?.tour?.at]);

  // What a shortcut does, with the current state
  const runShortcutRef = useRef<(action: ShortcutAction) => void>(() => {});
  runShortcutRef.current = (action) => {
    if (!playerRef.current || transcript.length === 0) return;
    lastActivityRef.current = Date.now();
    if (guide) {
      if (guide.step === 4 && action === "next") return nextInGuide();
      if (guide.tour && action === "prev") return moveTour(-1);
      if (guide.tour) return;
      // Nothing to go back to, and nothing written yet
      if (action === "prev" || (action === "next" && !voiceActiveRef.current && !userInput.trim())) return;
    }
    switch (action) {
      case "repeat":
        playCurrentSentence();
        break;
      case "prev":
        playPreviousSentence();
        break;
      case "next":
        if (semanticLocked) {
          semanticLockedWarning();
          break;
        }
        if (voiceActiveRef.current) {
          sendVoiceRef.current();
          break;
        }
        submitTyped();
        break;
    }
  };

  // A shortcut acts when its key is released, and only if it was pressed on its own: holding ⌘
  // to switch windows (⌘-Tab) or Ctrl to copy must not replay the sentence. Pressing another key
  // meanwhile, or the window losing focus, cancels it.
  useEffect(() => {
    let pressed: { code: string; action: ShortcutAction } | null = null;
    const inPopup = (e: KeyboardEvent) => Boolean((e.target as Element | null)?.closest?.(".ant-modal-wrap"));

    const onKeyDown = (e: KeyboardEvent) => {
      if (pressed && pressed.code !== e.code) pressed = null;
      // Keys pressed in a popup (settings, vocabulary) belong to it
      if (inPopup(e)) return;
      const action = SHORTCUT_ACTIONS.find((key) => sameKey(e.code, shortcuts?.[key]));
      if (!action) return;
      // Held down: one action on release, but the key still must not type
      if (e.repeat) {
        if (pressed) e.preventDefault();
        return;
      }
      const key = baseKey(e.code);
      const otherModifier =
        (e.ctrlKey && key !== "Control") || (e.metaKey && key !== "Meta") || (e.altKey && key !== "Alt");
      if (otherModifier) return;
      // While an IME is composing, its keys are its own; Enter still submits
      if ((e.isComposing || isImeComposingRef.current) && action !== "next") return;
      // Tab must not move focus, nor Enter add a line
      e.preventDefault();
      pressed = { code: e.code, action };
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (!pressed || pressed.code !== e.code) return;
      const { action } = pressed;
      pressed = null;
      if (inPopup(e)) return;
      e.preventDefault();
      runShortcutRef.current(action);
    };

    const cancel = () => {
      pressed = null;
    };
    const onVisibilityChange = () => document.hidden && cancel();

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", cancel);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", cancel);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [shortcuts]);

  const handleCompositionStart = () => {
    isImeComposingRef.current = true;
  };

  const handleCompositionEnd = () => {
    isImeComposingRef.current = false;
  };


  // Add listener for user's first input to register video to quota
  useEffect(() => {
    // Only register when user starts typing and the video hasn't been registered yet
    if (
      hasAccess &&
      userInput &&
      userInput.length > 0 &&
      !hasRegisteredVideo &&
      quotaInfo?.canProceed
    ) {
      const registerVideo = async () => {
        try {
          await api.registerDictationVideo(channelId!, videoId!);
          dispatch(markVideoOpened({ channelId: channelId!, videoId: videoId! }));
          setHasRegisteredVideo(true);

          // Update quota information
          checkQuota();
        } catch (error) {
          console.error("Error registering video:", error);
        }
      };

      registerVideo();
    }
  }, [hasAccess, userInput, hasRegisteredVideo, channelId, videoId, quotaInfo]);

  // Add periodic refresh of quota information
  useEffect(() => {
    if (!isLoadingTranscript) {
      checkQuota();
    }
  }, [isLoadingTranscript]);

  // Voice input: speech fills the answer box live; submitting and grading stay the same.
  // Each recording replaces what is in the box.
  const voiceBaseRef = useRef("");
  // Auto mode: listen after each sentence plays and submit when the user pauses
  const [voiceAuto, setVoiceAuto] = useState(() => localStorage.getItem(VOICE_AUTO_KEY) === "1");
  const voiceAutoRef = useRef(voiceAuto);
  voiceAutoRef.current = voiceAuto;
  // The sentence an auto-mode answer is being listened for
  const autoAnswerRef = useRef<number | null>(null);
  const joinVoiceText = (base: string, text: string) =>
    base && text ? `${base} ${text}` : base || text;
  const voice = useVoiceInput({
    // The script alone cannot tell German, Spanish or French from English
    language: semanticMode ? "auto"
      : ["de", "es", "fr"].includes(channel?.language ?? "") ? channel!.language
      : detectLanguage(transcript[currentSentenceIndex]?.transcript || ""),
    onText: (text, final) => {
      const submitted = voiceSubmitRef.current;
      if (!final) {
        if (!submitted) setUserInput(joinVoiceText(voiceBaseRef.current, text));
        return;
      }
      const autoIndex = autoAnswerRef.current;
      autoAnswerRef.current = null;
      if (submitted) {
        // Commit the final answer once, with the first-attempt status at the time of Send.
        voiceSubmitRef.current = null;
        const answer = joinVoiceText(submitted.base, text);
        if (answer.trim()) saveUserInput(answer, submitted.index, false, submitted.review);
        else keepFirstAnswer();
        return;
      }
      const answer = joinVoiceText(voiceBaseRef.current, text);
      setUserInput(answer);
      // Auto mode: the pause ended the answer, so submit it and play the next sentence
      if (autoIndex !== null && text.trim()) submitAutoRef.current(answer, autoIndex);
    },
    onError: (text) => {
      voiceSubmitRef.current = null;
      autoAnswerRef.current = null;
      message.warning(text);
    },
  });
  const voiceActive = voice.status !== "idle";
  const voiceActiveRef = useRef(voiceActive);
  voiceActiveRef.current = voiceActive;

  const startVoice = (auto: boolean) => {
    voiceBaseRef.current = "";
    voiceSubmitRef.current = null;
    autoAnswerRef.current = auto ? currentSentenceIndex : null;
    voice.start(auto);
  };

  // Sentences played to the end at least once: answering by voice needs the sentence heard first
  const [heardSentences, setHeardSentences] = useState<Set<number>>(() => new Set());
  useEffect(() => setHeardSentences(new Set()), [channelId, videoId]);
  const micReady = heardSentences.has(currentSentenceIndex) || isAnswered(currentSentenceIndex);

  const toggleVoiceInput = () => {
    lastActivityRef.current = Date.now();
    if (voice.status === "recording") {
      voice.stop();
    } else if (voice.status === "idle" && micReady) {
      // The microphone would pick up the video
      stopCurrentSentence();
      startVoice(voiceAuto);
    }
  };

  const toggleVoiceAuto = (on: boolean) => {
    setVoiceAuto(on);
    localStorage.setItem(VOICE_AUTO_KEY, on ? "1" : "0");
    // Stop waiting for an answer that hasn't started
    if (!on && autoAnswerRef.current !== null && !voice.heard) voice.cancel();
  };

  // Auto mode: once the sentence has played, listen for the answer
  playbackDoneRef.current = () => {
    setHeardSentences((prev) => (prev.has(currentSentenceIndex) ? prev : new Set(prev).add(currentSentenceIndex)));
    if (!voiceAutoRef.current || voiceActiveRef.current) return;
    if (voice.quota && !voice.quota.canProceed) return;
    startVoice(true);
  };
  // Replaying while waiting for an answer: listen again after it plays
  useEffect(() => {
    if (isVideoPlaying && autoAnswerRef.current !== null && !voiceSubmitRef.current) voice.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVideoPlaying]);

  // ASR can revise the final words. Interim text must never reach progress, analytics or AI reports.
  const sendVoiceAnswer = () => {
    if (voiceSubmitRef.current) return;
    lastActivityRef.current = Date.now();
    const index = currentSentenceIndex;
    if (voice.status === "connecting" || (autoAnswerRef.current !== null && !voice.heard)) {
      // Nothing said yet: submit what is typed, if anything
      voice.cancel();
      autoAnswerRef.current = null;
      if (!userInput.trim()) return;
      submitTyped();
      return;
    }
    autoAnswerRef.current = null;
    voiceSubmitRef.current = {
      index,
      base: voiceBaseRef.current,
      review: !!transcript[index]?.userInput || revealedSentencesRef.current.includes(index),
    };
    setUserInput("");
    voice.stop();
    if (isFirstEnterAfterRestore) setIsFirstEnterAfterRestore(false);
    scheduleNextSentence();
  };
  const sendVoiceRef = useRef(sendVoiceAnswer);
  sendVoiceRef.current = sendVoiceAnswer;

  const semanticLockedWarning = () =>
    message.warning(t("semanticQuotaUsed", { limit: semanticSession?.quota.limit ?? 0 }));

  const submitAnswer = () => {
    if (semanticLocked) return semanticLockedWarning();
    if (voiceActive) return sendVoiceAnswer();
    if (!userInput.trim()) return;
    lastActivityRef.current = Date.now();
    submitTyped();
  };

  // An auto-mode answer has finished: grade it and play the next sentence
  const submitAutoAnswer = (answer: string, index: number) => {
    if (index !== currentSentenceIndex) return;
    lastActivityRef.current = Date.now();
    saveUserInput(answer, index);
    revealCurrentSentence();
    if (isFirstEnterAfterRestore) setIsFirstEnterAfterRestore(false);
    scheduleNextSentence();
  };
  const submitAutoRef = useRef(submitAutoAnswer);
  submitAutoRef.current = submitAutoAnswer;

  useEffect(() => {
    // A sent answer keeps its recognition running; anything else is abandoned
    if (!voiceSubmitRef.current) voice.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSentenceIndex]);
  const cancelRecording = voice.cancel;
  useEffect(() => {
    voiceSubmitRef.current = null;
    autoAnswerRef.current = null;
    cancelRecording();
  }, [channelId, videoId, cancelRecording]);

  const voiceWaiting = voice.status === "recording" && autoAnswerRef.current !== null && !voice.heard;
  // Esc: drop the recording and what it has transcribed
  const cancelVoice = useCallback(() => {
    autoAnswerRef.current = null;
    voiceSubmitRef.current = null;
    voice.cancel();
    setUserInput("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice.cancel]);

  // AI insights: the overview floats over the video; each revealed subtitle has its own analysis button
  const { insights, setInsights, requestInsights } = useVideoInsights(
    channelId, videoId, loaded && !isLoadingTranscript, transcriptVersion,
    semanticMode ? semanticAnswers.size > 0 : revealedSentences.length > 0
  );
  insightsRef.current = insights;
  const [sentenceInsight, setSentenceInsight] = useState<SentenceInsightTarget | null>(null);
  const closeSentenceInsight = useCallback(() => setSentenceInsight(null), []);
  // The analysis open belongs to the mode it was opened in
  useEffect(() => setSentenceInsight(null), [channelId, videoId, mode]);
  useEffect(() => {
    setSummaryAnalysis(null);
    setSummaryRows([]);
    setIsSummaryOpen(false);
    setIsSemanticSummaryOpen(false);
    setJointOpen(false);
    setPractice(undefined);
    setFullAI(false);
    syncWarning.current = false;
  }, [channelId, videoId]);
  const pauseForExercise = () => {
    stopCurrentSentence();
    autoAnswerRef.current = null;
    if (!voiceSubmitRef.current) voice.cancel();
    closeSentenceInsight();
  };
  const previewSentence = (index: number, slow = false) => {
    if (!transcript[index] || !playbackController) return;
    stopCurrentSentence();
    autoAnswerRef.current = null;
    if (!voiceSubmitRef.current) voice.cancel();
    previewRate.current = playbackSpeed;
    playbackController.setPlaybackSpeed(slow ? 0.75 : 1);
    void playSentence(transcript[index], () => {
      resetPreviewSpeed();
      setSessionActive(false);
    });
  };
  const retrySentences = (indexes: number[]) => {
    if (!channelId || !videoId || !transcriptVersion) return;
    pauseForExercise();
    const clips: Clip[] = indexes.filter(index => !!transcript[index]).map(index => ({
      ...transcript[index], language: channel?.language, index, title: videoTitle, channelId, videoId, transcriptVersion,
    }));
    // On a single-sentence retry, offer transfer to another unrevealed example in the
    // same edition. It is tracked separately and never overwrites a normal answer.
    if (fullAI && clips.length === 1 && !semanticMode) {
      const source = clips[0];
      const errors = sentenceSkills(source).errors;
      const next = errors.length ? transcript.findIndex((item, index) =>
        !item.userInput && !revealedSentences.includes(index) && item.end > item.start &&
        item.transcript !== source.transcript && sentenceSkills({ ...item, language: channel?.language }).keys.some(k => errors.includes(k))
      ) : -1;
      if (next !== -1) clips.push({...transcript[next], language: channel?.language, index: next, title: videoTitle,
        channelId, videoId, transcriptVersion, fresh: true});
    }
    if (clips.length) setPractice({clips});
  };
  // The shared sentence analysis (translation, words, note) on every answered sentence, in either mode:
  // it was generated once for the video, so semantic dictation shows it at no extra cost
  const sentenceInsightButton = (index: number) =>
    isAnswered(index) ? (
      <SentenceInsightButton
        insights={insights}
        index={index}
        active={sentenceInsight?.index === index}
        onToggle={(anchor) =>
          setSentenceInsight((current) => (current?.index === index ? null : { index, anchor }))
        }
      />
    ) : null;

  // From half way through the user can stop and see the summary; at 100% it opens by itself
  const summaryButton = (className = "") =>
    summaryAvailable ? (
      <button
        type="button"
        onClick={openSummary}
        className={`glass-btn glass-btn-accent !px-3 !py-1.5 !text-xs gap-1.5 whitespace-nowrap ${className}`}
      >
        <CheckCircleOutlined />
        {t(summaryEarly ? "earlySummary" : summaryWasViewed ? "viewSummary" : "finishAndSummarize")}
      </button>
    ) : null;

  // A window too low for even the smallest video shows the end of the column: the keys and the answer box
  useEffect(() => {
    const column = desktopLeftRef.current;
    if (!column || floating) return;
    const observer = new ResizeObserver(() => { column.scrollTop = column.scrollHeight; });
    observer.observe(column);
    if (composerRef.current) observer.observe(composerRef.current);
    return () => observer.disconnect();
  }, [floating, loaded, unavailable]);

  const showsQuota = !!quotaInfo && quotaInfo.limit !== -1;
  if (unavailable) return <VideoUnavailable channelId={channelId} />;
  return (
    <>
      {guideCard()}
      {jointOpen && channelId && videoId && transcriptVersion && (
        <JointPractice channelId={channelId} videoId={videoId} transcript={transcript} language={channel?.language} version={transcriptVersion}
          revealed={revealedSentences} onClose={() => setJointOpen(false)}
          onSaved={() => { if (semanticMode) void semantic.reload(); }} />
      )}
      {practice && <CoachPractice plan={practice} onClose={() => setPractice(undefined)} />}
      {summaryAnalysis && channelId && videoId && (
        <DictationSummaryModal
          open={isSummaryOpen}
          onClose={() => setIsSummaryOpen(false)}
          channelId={channelId}
          videoId={videoId}
          analysis={summaryAnalysis}
          rows={summaryRows} transcriptVersion={transcriptVersion}
          language={channel?.language} level={videoDifficulty}
          onPractice={retrySentences} onReplay={previewSentence}
          onDrill={skill => { pauseForExercise(); setPractice({minutes:5, skill, language:channel?.language}); }}
        />
      )}
      {summaryAnalysis && (
        <EarlySummary open={isEarlySummaryOpen} analysis={summaryAnalysis} onContinue={leaveEarlySummary}
          onRetry={(indexes) => {
            setIsEarlySummaryOpen(false);
            retrySentences(indexes);
            // Dictation goes on with the next sentence afterwards
            if (isAnswered(wordsSentenceIndex) && transcript[wordsSentenceIndex + 1]) setWordsSentenceIndex(wordsSentenceIndex + 1);
          }} />
      )}
      {semanticMode && semanticSession && (
        <SemanticSummaryModal
          open={isSemanticSummaryOpen}
          onClose={() => setIsSemanticSummaryOpen(false)}
          session={semanticSession}
          onRequest={semantic.requestSummary}
          onPractice={retrySentences} onReplay={previewSentence}
        />
      )}
      <style>
        {`
          .dictation-textarea {
            line-height: 1.6;
            min-height: calc(1.6em * 2 + 2rem); /* 2 lines + padding for consistent height */
            max-height: calc(1.6em * 3 + 2rem); /* 3 lines + padding */
          }
          .dictation-textarea::-webkit-scrollbar {
            width: 6px;
          }
          .dictation-textarea::-webkit-scrollbar-track {
            background: transparent;
          }
          .dictation-textarea::-webkit-scrollbar-thumb {
            background: rgba(156, 163, 175, 0.5);
            border-radius: 3px;
          }
          .dictation-textarea::-webkit-scrollbar-thumb:hover {
            background: rgba(156, 163, 175, 0.7);
          }
          .dictation-textarea::placeholder {
            text-align: center;
            opacity: 0.6;
          }
          .hide-scrollbar {
            scrollbar-width: none;
            -ms-overflow-style: none;
          }
          .hide-scrollbar::-webkit-scrollbar {
            display: none;
          }
          .dictation-textarea.hide-scrollbar {
            scrollbar-width: none;
            -ms-overflow-style: none;
          }
          .dictation-textarea.hide-scrollbar::-webkit-scrollbar {
            display: none;
          }
        `}
      </style>

      <div
        className="flex justify-center items-start h-full w-full p-5"
        // The empty margins scroll the video column (the subtitles with a floating video), the only
        // part that can scroll there
        onWheel={(event) => {
          const target = event.target as Node;
          const scroller = floating ? subtitlesRef.current : desktopLeftRef.current;
          if (!scroller || desktopLeftRef.current?.contains(target) || desktopRightRef.current?.contains(target)) return;
          scroller.scrollTop += event.deltaY;
        }}
      >
        {/* Side by side from lg; narrower, the video and answer box sit above the subtitles. With a
            floating video the left column dissolves (display: contents) and its parts are ordered
            around the subtitles, so the player keeps its place in the tree and never reloads. */}
        <div
          className={
            floating
              ? "flex flex-col items-stretch gap-3 w-full max-w-2xl h-full"
              : "flex flex-col lg:flex-row lg:justify-between items-center lg:items-stretch w-full max-w-7xl h-full"
          }
        >
          <div
            ref={desktopLeftRef}
            className={
              floating
                ? "contents"
                : "flex-shrink-0 lg:flex-1 flex flex-col items-center [justify-content:safe_center] gap-3 lg:pr-5 pb-4 lg:py-1 w-full max-w-2xl lg:h-full min-h-0 overflow-hidden lg:overflow-y-auto hide-scrollbar"
            }
          >
            {/* The video gives up height first, so the answer box and its buttons stay in view */}
            <div className={`${floating ? "order-1 flex-shrink-0" : `max-w-xl flex-shrink-0 lg:flex-shrink ${showsQuota ? "lg:min-h-[14.5rem] [@media(max-height:779px)]:!min-h-[12rem]" : "lg:min-h-[12rem]"}`} w-full min-h-0 flex flex-col gap-2`}>
              {/* Desktop quota info */}
              {showsQuota && (
                  <div className="flex-shrink-0 [@media(max-height:779px)]:hidden bg-blue-50 border-l-4 border-blue-500 px-3 py-1.5 rounded-md shadow-sm dark:bg-blue-900/30 dark:border-blue-400">
                    <p className="text-sm text-blue-700 dark:text-blue-300">
                      {t("quotaLeft", {
                        count: Math.max(0, quotaInfo!.limit - quotaInfo!.used),
                      })}
                    </p>
                  </div>
                )}

              {videoTitle && (
                <div className="flex-shrink-0 w-full flex items-center gap-2.5 min-w-0">
                  {channel && <ChannelBadge channel={channel} />}
                  <h1 className="flex-1 min-w-0 text-left text-base lg:text-lg font-bold text-gray-800 dark:text-gray-200">
                    <ScrollingText text={videoTitle} />
                  </h1>
                  {/* In a low window the line above has no room */}
                  {showsQuota && (
                    <span className="hidden [@media(max-height:779px)]:block max-w-[45%] flex-shrink-0 truncate text-xs text-blue-700 dark:text-blue-300"
                      title={t("quotaLeft", { count: Math.max(0, quotaInfo!.limit - quotaInfo!.used) })}>
                      {t("quotaLeft", { count: Math.max(0, quotaInfo!.limit - quotaInfo!.used) })}
                    </span>
                  )}
                  {videoDifficulty && (
                    <span
                      className="flex-shrink-0 inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full text-[11px] font-semibold text-gray-600 dark:text-gray-300 glass"
                      title={t("difficultyHint")}
                    >
                      <DifficultyMeter level={videoDifficulty} />
                      {t("difficultyLevel", { level: videoDifficulty })}
                    </span>
                  )}
                </div>
              )}

              <div className={floating ? "relative min-h-0"
                : "relative w-full aspect-video max-h-[min(30vh,20rem)] lg:max-h-[min(45vh,20rem)] lg:min-h-[9.5rem]"}>
              {/* Docked, the player keeps its 16:9 shape in the height that is left. Floating, it is fixed to the viewport and
                  placed by useFloatingPlayer. */}
              <div
                ref={floatingPlayer.frameRef}
                style={floatingPlayer.frameStyle}
                // Dragging or resizing the floating player leaves the focus in the answer box
                onMouseDown={floating ? (event) => event.preventDefault() : undefined}
                className={
                  floating
                    ? "video-stage group fixed z-50 bg-black rounded-xl overflow-hidden shadow-2xl ring-1 ring-black/10 dark:ring-white/10"
                    : "video-stage relative aspect-video h-full max-w-full mx-auto bg-black rounded-xl overflow-hidden"
                }
              >
                {/* Keeps clicks off the YouTube player; floating, it is the handle that moves it */}
                <div
                  className={`absolute top-0 left-0 w-full h-full z-20 ${floating ? "cursor-move touch-none" : ""}`}
                  onPointerDown={floating ? floatingPlayer.startDrag : undefined}
                />
                {hasAccess ? (
                  <YouTube
                    key={`${channelId}:${videoId}`}
                    videoId={videoId}
                    opts={youtubeOpts}
                    onReady={onVideoReady}
                    onStateChange={onVideoStateChange}
                    className="absolute top-0 left-0 w-full h-full z-10"
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-white/60 text-3xl">
                    <LockOutlined />
                  </div>
                )}
                {floating && (
                  <>
                    {RESIZE_CORNERS.map(({ corner, className }) => (
                      <div
                        key={corner}
                        className={`absolute z-30 w-4 h-4 touch-none ${className}`}
                        onPointerDown={floatingPlayer.startResize(corner)}
                      />
                    ))}
                    <button
                      type="button"
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={() => setVideoFloating(false)}
                      title={t("dockVideo")}
                      className="absolute top-4 right-4 z-30 w-7 h-7 rounded-full flex items-center justify-center text-white bg-black/55 hover:bg-black/75 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                    >
                      <ShrinkOutlined />
                    </button>
                  </>
                )}
              </div>
              </div>
            </div>
            <div className={`${floating ? "order-3" : "max-w-xl"} w-full flex-shrink-0 space-y-3 [@media(max-height:779px)]:space-y-2`}>
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs [@media(max-height:779px)]:gap-1">
                <div data-guide="semantic" className="glass inline-flex rounded-full p-0.5" role="radiogroup">
                  {(["words", "semantic"] as const).map((key) => (
                    // What the mode asks for, shown on hover instead of a line that takes up the column's height
                    <Tooltip
                      key={key}
                      title={
                        key === "semantic"
                          ? t("semanticIntro", { batch: semanticSession?.batch ?? 5 })
                          : t("dictationMode_wordsHint")
                      }
                      mouseEnterDelay={0.3}
                    >
                      <button
                        type="button"
                        role="radio"
                        aria-checked={mode === key}
                        onClick={() => changeMode(key)}
                        className={`px-3 py-1 rounded-full transition-colors ${
                          mode === key
                            ? "bg-blue-500 text-white shadow-sm"
                            : "text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
                        }`}
                      >
                        {t(`dictationMode_${key}`)}
                      </button>
                    </Tooltip>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setVideoFloating(!floating)}
                  aria-pressed={floating}
                  title={t(floating ? "dockVideoHint" : "floatVideoHint")}
                  className={`hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass transition-colors ${
                    floating
                      ? "text-blue-600 dark:text-blue-300"
                      : "text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
                  }`}
                >
                  <SwitcherOutlined />
                  {t(floating ? "dockVideo" : "floatVideo")}
                </button>
                {channelId && videoId && !isLoadingTranscript && (
                  <InsightsPanel
                    channelId={channelId}
                    videoId={videoId}
                    insights={insights}
                    onChange={setInsights}
                    onGenerate={requestInsights}
                    answered={semanticMode ? [...semanticAnswers.keys()] : revealedSentences}
                    onPlaySentence={previewSentence}
                    playerRef={floatingPlayer.frameRef}
                    floating={floating}
                  />
                )}
                {fullAI && transcriptVersion && (
                  <button type="button" data-guide="joint" className="glass-btn !px-3 !py-1.5 !text-xs text-indigo-700 dark:text-indigo-300"
                    onClick={() => {pauseForExercise(); setJointOpen(true);}}>
                    {t("coachJoint")}
                  </button>
                )}
                {!semanticMode && (
                  <button
                    type="button"
                    data-guide="secondListen"
                    onClick={toggleSecondListen}
                    aria-pressed={secondListen}
                    title={t("secondListenHint")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass transition-colors ${
                      secondListen
                        ? "text-blue-600 dark:text-blue-300"
                        : "text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
                    }`}
                  >
                    <RedoOutlined />
                    {t("secondListen")}
                  </button>
                )}
                {channelId && videoId && userInfo?.email && loaded && !isLoadingTranscript && (
                  // Good to know, but the first thing to go in a low window
                  <span className="contents [@media(max-height:779px)]:hidden">
                  <ReportHint key={`${channelId}:${videoId}`} channelId={channelId} videoId={videoId}
                    answered={new Set([
                      ...revealedSentences.filter((index) => transcript[index]?.userInput), ...semanticAnswers.keys(),
                    ]).size} />
                  </span>
                )}
                {semanticMode && semanticSession && !semanticSession.quota.videoUnlocked && semanticSession.quota.limit <= 10 && (
                  <span className="inline-flex items-center gap-2 text-gray-500 dark:text-gray-400">
                    <QuotaDots used={semanticSession.quota.used} limit={semanticSession.quota.limit} />
                    {semanticSession.quota.canProceed
                      ? t("semanticTrialLeft", {
                          left: Math.max(0, semanticSession.quota.limit - semanticSession.quota.used),
                          limit: semanticSession.quota.limit,
                        })
                      : t("semanticQuotaUsed", { limit: semanticSession.quota.limit })}
                    <UpgradeLink label={t("upgradeShort")} />
                  </span>
                )}
                {semanticMode && semanticLocked && (semanticSession?.quota.limit ?? 0) > 10 && (
                  <span className="inline-flex items-center gap-2 text-gray-500 dark:text-gray-400">
                    {t("semanticQuotaUsed", { limit: semanticSession!.quota.limit })}
                    <UpgradeLink label={t("upgradeShort")} />
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 [@media(max-height:779px)]:gap-x-3 [@media(max-height:779px)]:gap-y-1.5">
              <div className="flex justify-center space-x-3 [@media(max-height:779px)]:space-x-1.5">
                <button
                  onClick={() => {
                    lastActivityRef.current = Date.now();
                    playPreviousSentence();
                  }}
                  disabled={currentSentenceIndex === 0}
                  aria-label={t("playPreviousSentence")}
                  title={t("playPreviousSentence")}
                  className="glass-round-btn [@media(max-height:779px)]:!h-9 [@media(max-height:779px)]:!w-9"
                >
                  <StepBackwardOutlined className="text-lg" />
                </button>
                <button
                  onClick={() => {
                    lastActivityRef.current = Date.now();
                    if (sessionActive) {
                      stopCurrentSentence();
                    } else {
                      playCurrentSentence();
                    }
                  }}
                  aria-label={t(sessionActive ? "pauseSentence" : "repeatCurrentSentence")}
                  title={t(sessionActive ? "pauseSentence" : "repeatCurrentSentence")}
                  className="glass-round-btn [@media(max-height:779px)]:!h-9 [@media(max-height:779px)]:!w-9"
                >
                  {sessionActive ? (
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM7 8a1 1 0 012 0v4a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v4a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                    </svg>
                  ) : isDictationStarted ? (
                    <RedoOutlined className="text-lg" />
                  ) : (
                    <PlayCircleOutlined className="text-lg" />
                  )}
                </button>
                <button
                  onClick={() => {
                    lastActivityRef.current = Date.now();
                    playNextSentence();
                  }}
                  disabled={currentSentenceIndex === transcript.length - 1}
                  aria-label={t("playNextSentence")}
                  title={t("playNextSentence")}
                  className="glass-round-btn [@media(max-height:779px)]:!h-9 [@media(max-height:779px)]:!w-9"
                >
                  <StepForwardOutlined className="text-lg" />
                </button>
              </div>
              <ShortcutHints shortcuts={shortcuts} />
              </div>
              {firstAnswer?.index === currentSentenceIndex && (
                <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-indigo-500/10 px-4 py-2 text-sm text-indigo-900 dark:text-indigo-100">
                  <span>{t("secondListenPrompt")}</span>
                  <button type="button" className="glass-btn !px-3 !py-1 !text-xs" onClick={() => {
                    keepFirstAnswer();
                    revealCurrentSentence();
                    if (isFirstEnterAfterRestore) setIsFirstEnterAfterRestore(false);
                    stopCurrentSentence();
                  }}>
                    {t("secondListenShow")}
                  </button>
                </div>
              )}
              {pausedAt === currentSentenceIndex && (
                <p role="status" className="rounded-xl bg-indigo-500/10 px-4 py-2 text-center text-sm text-indigo-900 dark:text-indigo-100">
                  {t("stopOnMistakePrompt", { key: keyCodeToDisplayName(shortcuts.next) })}
                </p>
              )}
              <div ref={composerRef}>
              <AnswerComposer
                value={userInput}
                onChange={handleUserInput}
                onCompositionStart={handleCompositionStart}
                onCompositionEnd={handleCompositionEnd}
                showScrollbar={showTextareaScrollbar}
                voice={{
                  status: voice.status,
                  waiting: voiceWaiting,
                  slow: voice.slow,
                  startedAt: voice.startedAt,
                  quota: voice.quota,
                  // While speaking, the box shows the live transcript instead of the text field
                  live: voiceActive && !voiceSubmitRef.current,
                  getAnalyser: voice.getAnalyser,
                  getSilenceMs: voice.getSilenceMs,
                }}
                auto={voiceAuto}
                onAutoChange={toggleVoiceAuto}
                onMic={toggleVoiceInput}
                micReady={micReady}
                onCancel={cancelVoice}
                onSubmit={submitAnswer}
                placeholder={semanticMode ? t("semanticPlaceholder") : undefined}
              />
              </div>
            </div>
          </div>

          {/* Desktop Right Column */}
          <div
            ref={desktopRightRef}
            className={`${floating ? "order-2" : "lg:h-full max-w-2xl"} flex-1 flex flex-col min-h-0 w-full`}
          >
            {isLoadingTranscript || isCheckingQuota ? (
              <div className="flex items-center justify-center h-full">
                <Spin size="large" />
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex-grow mr-4">
                    {semanticMode ? (
                      <DualProgressBar
                        completionPercentage={
                          semanticSession?.total ? (semanticSession.answers.length / semanticSession.total) * 100 : 0
                        }
                        accuracyPercentage={semanticAverage(semanticSession)}
                        isCompleted={!!semanticSession?.total && semanticSession.answers.length >= semanticSession.total}
                        accuracyLabel={t("semanticMeaningScore")}
                      />
                    ) : (
                      <DualProgressBar
                        completionPercentage={overallCompletion}
                        accuracyPercentage={overallAccuracy}
                        isCompleted={isCompleted}
                      />
                    )}
                  </div>
                  <Timer
                    time={totalTime}
                    isRunning={isTimerRunning}
                  />
                  {summaryButton("ml-3")}
                </div>
                <div className="flex-grow mt-4 flex flex-col subtitle-container overflow-hidden">
                  <div
                    ref={subtitlesRef}
                    className="flex-grow overflow-y-auto hide-scrollbar"
                  >
                    <div className="p-4 pb-20">
                      {transcript.map((item, index) => (
                        <div
                          key={index}
                          className={`subtitle-item ${
                            isAnswered(index) ? "revealed" : ""
                          } ${
                            !isAnswered(index) ? "blurred" : ""
                          } ${index === currentSentenceIndex ? "current" : ""}`}
                        >
                          <div className="flex justify-between items-start p-2">
                            <div className="flex-1 mr-4">
                              {semanticMode ? (
                                semanticAnswers.has(index) ? (
                                  <SemanticSentenceBody
                                    original={item.transcript}
                                    answer={semanticAnswers.get(index)!}
                                    waiting={!!semanticSession && semanticPending(semanticSession) < semanticSession.batch}
                                  />
                                ) : (
                                  <p className="text-gray-800 dark:text-gray-200">{item.transcript}</p>
                                )
                              ) : revealedSentences.includes(index) ? (
                                <>
                                  <p className="flex flex-wrap gap-1 text-gray-800 dark:text-gray-200 mb-2">
                                    {compareInputWithTranscript(
                                      item.userInput || "",
                                      item.transcript
                                    ).transcriptResult.map(
                                      (word, wordIndex) => (
                                        <span
                                          key={wordIndex}
                                          className={`${GRADE_HIGHLIGHT[word.status]} px-1 py-0.5 rounded leading-snug`}
                                        >
                                          {word.word}
                                        </span>
                                      )
                                    )}
                                  </p>
                                  <p className="text-gray-600 dark:text-gray-400 text-sm mt-2">
                                    <Tag color="blue">{t("yourInput")}</Tag>{" "}
                                    {item.userInput &&
                                      compareInputWithTranscript(
                                        item.userInput,
                                        item.transcript
                                      ).originalInputResult.map(
                                        (word, wordIndex) => (
                                          <React.Fragment key={wordIndex}>
                                            <span className={GRADE_TEXT[word.status]}>{word.word}</span>{" "}
                                          </React.Fragment>
                                        )
                                      )}
                                  </p>
                                </>
                              ) : (
                                <p className="text-gray-800 dark:text-gray-200">
                                  {item.transcript}
                                </p>
                              )}
                            </div>
                            {semanticMode && semanticAnswers.has(index) && (
                              <div className="flex-shrink-0 flex items-center gap-1 p-1 rounded-full bg-gray-900/[0.04] dark:bg-white/[0.06]">
                                <SemanticScore answer={semanticAnswers.get(index)!} />
                                <button
                                  type="button"
                                  onClick={() => {
                                    lastActivityRef.current = Date.now();
                                    stopCurrentSentence();
                                    setCurrentSentenceIndex(index);
                                    playSentence(transcript[index]);
                                  }}
                                  title={t("playThisSentence")}
                                  className="w-7 h-7 rounded-full flex items-center justify-center text-blue-600 hover:bg-blue-500/15 dark:text-blue-300 dark:hover:bg-blue-400/20 transition-colors"
                                >
                                  <PlayCircleOutlined />
                                </button>
                                {sentenceInsightButton(index)}
                              </div>
                            )}
                            {!semanticMode && revealedSentences.includes(index) && (
                              // One compact row: the sentence's score, replay, and the AI analysis
                              <div className="flex-shrink-0 flex items-center gap-1 p-1 rounded-full bg-gray-900/[0.04] dark:bg-white/[0.06]">
                                <ScoreChip
                                  percentage={
                                    compareInputWithTranscript(
                                      item.userInput || "",
                                      item.transcript
                                    ).completionPercentage
                                  }
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    lastActivityRef.current = Date.now();
                                    stopCurrentSentence();
                                    setCurrentSentenceIndex(index);
                                    playSentence(transcript[index]);
                                  }}
                                  title={t("playThisSentence")}
                                  className="w-7 h-7 rounded-full flex items-center justify-center text-blue-600 hover:bg-blue-500/15 dark:text-blue-300 dark:hover:bg-blue-400/20 transition-colors"
                                >
                                  <PlayCircleOutlined />
                                </button>
                                {sentenceInsightButton(index)}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      <SentenceInsightPopover
        insights={insights}
        target={sentenceInsight}
        language={channel?.language}
        originals={transcript.map((item) => item.transcript)}
        diagnosis={
          // The word-by-word check compares the answer with the subtitle word by word: meaningless for a
          // retelling in the learner's own words
          !semanticMode && sentenceInsight && revealedSentences.includes(sentenceInsight.index) && transcript[sentenceInsight.index]
            ? diagnoseSentence({ ...transcript[sentenceInsight.index], language: channel?.language })
            : null
        }
        onClose={closeSentenceInsight}
        onReplay={sentenceInsight ? slow => previewSentence(sentenceInsight.index, slow) : undefined}
        onPractice={sentenceInsight ? () => retrySentences([sentenceInsight.index]) : undefined}
      />
    </>
  );
};

export default forwardRef(VideoMain);
