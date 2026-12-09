import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
} from "react";
import { message, Modal, Tag, Spin, Button, Switch } from "antd";
import {
  StepBackwardOutlined,
  StepForwardOutlined,
  RedoOutlined,
  PlayCircleOutlined,
  AudioOutlined,
  CheckCircleOutlined,
} from "@ant-design/icons";
import YouTube, { YouTubePlayer } from "react-youtube";
import { useParams, useNavigate } from "react-router-dom";
import { DifficultyMeter } from "./VideoCard";
import ScrollingText from "@/components/ScrollingText";
import { baseKey, sameKey } from "@/utils/shortcutKeys";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import {
  ScoreChip,
  DualProgressBar,
} from "@/components/dictation/video/Widget";
import {
  ProgressData,
  ShortcutKeys,
  TranscriptItem,
} from "@/utils/type";
import { useDispatch, useSelector } from "react-redux";
import {
  increaseRepeatCount,
  resetRepeatCount,
  setDictationAutoRepeat,
  setDictationPlaybackSpeed,
  setDictationShortcutKeys,
  setIsDictationStarted,
  setIsSavingProgress,
} from "@/redux/userSlice";
import Timer from "./Timer";
import InsightsPanel from "./InsightsPanel";
import DictationSummaryModal from "./DictationSummaryModal";
import { analyzeDictation, DictationAnalysis } from "@/utils/weakPoints";
import AnswerComposer from "./AnswerComposer";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useVoiceInput } from "@/hooks/useVoiceInput";

const VOICE_AUTO_KEY = "voiceInputAuto";
import { useVideoInsights } from "@/hooks/useVideoInsights";
import { useChannel } from "@/hooks/useChannel";
import ChannelBadge from "./ChannelBadge";
import { VideoInsights } from "@/utils/type";
import {
  SentenceInsightButton,
  SentenceInsightPopover,
  SentenceInsightTarget,
} from "./SentenceInsight";
import { RootState } from "@/redux/store";
import { store } from "@/redux/store";
import { detectLanguage } from "@/utils/languageUtils";
import { dictationProgress, gradeAnswer, GradeStatus, missedWords as missedWordsOf } from "@/utils/grading";
import {
  VideoPlaybackController,
  VideoPlaybackState,
  TranscriptSegment,
  YOUTUBE_PLAYER_STATE,
} from "@/utils/videoPlaybackUtils";

// Colours for graded words: near is a close misspelling (half credit)
const GRADE_CHIP: Record<GradeStatus, string> = {
  correct: "bg-green-200 dark:bg-green-700/50 text-green-800 dark:text-green-200",
  near: "bg-yellow-200 dark:bg-yellow-600/50 text-yellow-900 dark:text-yellow-100",
  missing: "bg-red-200 dark:bg-red-700/50 text-red-800 dark:text-red-200",
  extra: "bg-red-200 dark:bg-red-700/50 text-red-800 dark:text-red-200 line-through",
};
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
}

interface VideoMainProps {
  onComplete: () => void;
  onSummaryStateChange?: (state: SummaryButtonState) => void;
}

// What the video vocabulary modal needs: the AI insights, the subtitles with their grading,
// and a way to play a sentence the user clicked on
export interface VocabularyContext {
  videoTitle: string;
  insights: VideoInsights | null;
  sentences: { transcript: string; answered: boolean; missed: string[] }[];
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
}

const SHORTCUT_ACTIONS = ["repeat", "prev", "next"] as const;
type ShortcutAction = (typeof SHORTCUT_ACTIONS)[number];

// Completion (%) from which the dictation can be ended with a summary
export const SUMMARY_FROM_COMPLETION = 50;
// The timer keeps running this long after the last keystroke (or the end of a sentence)
const TYPING_IDLE_MS = 5000;

// Add new interface for video dictation quota
interface QuotaResponse {
  used: number;
  limit: number;
  canProceed: boolean;
  notifyQuota: boolean;
  startDate?: string;
  endDate?: string;
}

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
  const [isLoadingTranscript, setIsLoadingTranscript] = useState(true);
  const [videoTitle, setVideoTitle] = useState("");
  const [currentSentenceIndex, setCurrentSentenceIndex] = useState(0);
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
  const [summaryAnalysis, setSummaryAnalysis] = useState<DictationAnalysis | null>(null);
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  // Seen since the last answer
  const [summaryViewed, setSummaryViewed] = useState(false);
  const [playbackController, setPlaybackController] =
    useState<VideoPlaybackController | null>(null);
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
  const userInfo = useSelector((state: RootState) => state.user.userInfo);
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
  const [lastSavedTotalTime, setLastSavedTotalTime] = useState<number>(0);
  const isImeComposingRef = useRef(false);
  const [autoSaveInputCount, setAutoSaveInputCount] = useState(0);
  const autoSaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const autoSaveProgressRef = useRef<() => Promise<void>>();
  const [quotaInfo, setQuotaInfo] = useState<QuotaResponse | null>(null);
  const [isCheckingQuota, setIsCheckingQuota] = useState(true);
  const [hasRegisteredVideo, setHasRegisteredVideo] = useState(false);
  const [showTextareaScrollbar, setShowTextareaScrollbar] = useState(false);
  const desktopLeftRef = useRef<HTMLDivElement>(null);
  const desktopRightRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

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
            <div className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              {t("quotaRenewalInfo", {
                endDate: quotaData.endDate
                  ? new Date(quotaData.endDate).toLocaleDateString()
                  : "",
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
              navigate(-1);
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
  };

  // Add this new function to show quota confirmation modal
  const showQuotaConfirmationModal = (quotaData: QuotaResponse) => {
    if (!quotaData.notifyQuota) {
      return;
    }

    // Only show confirmation if:
    // 1. Modal hasn't been shown before
    // 2. User is on free plan
    // 3. Video hasn't been registered (not in this month's quota)
    // 4. User still has available quota
    if (!hasRegisteredVideo && quotaData.notifyQuota) {
      Modal.confirm({
        title: t("quotaConfirmation"),
        content: (
          <div>
            <p>
              {t("currentQuotaStatus", {
                used: quotaData.used,
                limit: quotaData.limit,
              })}
            </p>
            <p>
              {t("quotaRenewalInfo", {
                endDate: new Date(quotaData.endDate!).toLocaleDateString(),
              })}
            </p>
            <p>{t("proceedWithDictation")}</p>
          </div>
        ),
        okText: t("proceed"),
        cancelText: t("goBack"),
        onOk: async () => {
          try {
            // Register video to quota
            await api.registerDictationVideo(channelId!, videoId!);
            setHasRegisteredVideo(true);

            // Update quota information
            const newQuotaData = await checkQuota();
            if (newQuotaData) {
              setQuotaInfo(newQuotaData);
            }
          } catch (error) {
            console.error("Error registering video:", error);
            message.error(t("failedToRegisterVideo"));
            navigate(-1);
          }
        },
        onCancel() {
          navigate(-1);
        },
      });
    } else if (!quotaData.canProceed) {
      handleQuotaExceeded(quotaData);
    }
  };

  useEffect(() => {
    const fetchData = async () => {
      setIsLoadingTranscript(true);
      setIsCheckingQuota(true);
      // The component stays mounted from one video to the next
      setIsCompleted(false);
      setSummaryViewed(false);
      setTotalTime(0);
      setLastSavedTotalTime(0);
      setIsUserTyping(false);

      try {
        // Check quota first
        const quotaData = await checkQuota();
        if (quotaData) {
          if (!quotaData.canProceed) {
            handleQuotaExceeded(quotaData);
            return;
          } else {
            // Show confirmation modal for free users
            showQuotaConfirmationModal(quotaData);
          }
        }

        // 获取视频字幕和用户进度
        const [transcriptResponse, progressResponse] = await Promise.all([
          api.getVideoTranscript(channelId!, videoId!),
          api.getUserProgress(channelId!, videoId!),
        ]);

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
          // New video, not yet counted in quota - reset all relevant states
          setCurrentSentenceIndex(0);
          setRevealedSentences([]);
          setUserInput("");
          setOverallCompletion(0);
          setOverallAccuracy(0);
          dispatch(setIsDictationStarted(false));
        }
      } catch (error: any) {
        // The server checks the quota too, e.g. when it ran out in another tab
        if (error?.response?.status === 403 && error.response.data?.quota) {
          handleQuotaExceeded(error.response.data.quota);
          return;
        }
        console.error("Error fetching progress:", error);
      } finally {
        setIsLoadingTranscript(false);
        setIsCheckingQuota(false);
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
  }, [videoId, channelId]);

  useEffect(() => {
    if (playerRef.current) {
      playerRef.current.setPlaybackRate(playbackSpeed);
    }
  }, [playbackSpeed]);

  useEffect(() => {
    populateMissedWords();
  }, [transcript]);

  // Auto-fill user input when navigating to a sentence with existing input
  useEffect(() => {
    if (transcript.length > 0 && currentSentenceIndex < transcript.length) {
      const currentSentence = transcript[currentSentenceIndex];
      const existingInput = currentSentence.userInput || "";
      
      // Only update userInput if it's different from existing to avoid unnecessary re-renders
      if (existingInput !== userInput) {
        setUserInput(existingInput);
      }
    }
  }, [currentSentenceIndex, transcript]);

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
    setCurrentSentenceIndex(lastInputIndex);

    setRevealedSentences(Object.keys(progress.userInput).map(Number));

    if (playerRef.current && transcriptData[lastInputIndex]) {
      playerRef.current.seekTo(transcriptData[lastInputIndex].start, true);
    }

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
    playerRef.current?.pauseVideo();

    // 恢复进度后清除未保存标记，因为恢复的数据已经是保存过的
    setHasUnsavedChanges(false);
    // 恢复进度时，Timer从0开始计时
    setTotalTime(0);
    setLastSavedTotalTime(0);
  };

  const resetProgress = (transcriptData?: TranscriptItem[]) => {
    if (transcriptData) {
      setTranscript(transcriptData.map((item) => ({ ...item, userInput: "" })));
    } else {
      setTranscript(transcript.map((item) => ({ ...item, userInput: "" })));
    }
    setRevealedSentences([]);
    setCurrentSentenceIndex(0);
    setOverallCompletion(0);
    setOverallAccuracy(0);
    setIsCompleted(false);
    setSummaryViewed(false);
    // 重置进度时，重置计时器相关状态
    setTotalTime(0);
    setLastSavedTotalTime(0);
    setHasUnsavedChanges(true);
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
  }, [currentSentenceIndex, scrollToCurrentSentence]);

  // The mobile and desktop layouts are both in the page, one hidden by CSS. Only the shown one gets
  // a player: with two, whichever loaded last was the one played, and when that was the hidden one
  // the sound played while the video on screen stood still. md is 744px.
  const isDesktop = useMediaQuery("(min-width: 744px)");

  // Crossing the breakpoint replaces the player: drop the old one until the new one is ready
  const layoutRef = useRef(isDesktop);
  useEffect(() => {
    if (layoutRef.current === isDesktop) return;
    layoutRef.current = isDesktop;
    stopCurrentSentence();
    playerRef.current = null;
    setPlaybackController(null);
    setIsVideoPlaying(false);
    setIsPlayerPlaying(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDesktop]);

  const onVideoReady = (event: { target: YouTubePlayer }) => {
    playerRef.current = event.target;
    playerRef.current.setPlaybackRate(playbackSpeed);

    // Initialize playback controller
    const controller = new VideoPlaybackController(playerRef.current, {
      playbackSpeed: playbackSpeed,
      onStateChange: (state: VideoPlaybackState) => {
        setIsVideoPlaying(state.isPlaying);
        console.log("Playback state changed:", state);
      },
    });
    setPlaybackController(controller);

    // The player loads its captions module once a video starts, and turns it on if the viewer's
    // YouTube account shows captions: switch it off then, and again on every play
    hideCaptions();
    event.target.addEventListener("onApiChange", hideCaptions);
  };

  // The answer is on screen otherwise. unloadModule and setOption are undocumented but have
  // long been how embeds turn captions off.
  const hideCaptions = () => {
    const player = playerRef.current;
    if (!player) return;
    try {
      player.unloadModule("captions");
      player.setOption("captions", "track", {});
    } catch (e) {
      console.log("Error disabling captions:", e);
    }
  };

  // Update playback controller when speed changes
  useEffect(() => {
    if (playbackController) {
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

  const stopCurrentSentence = useCallback(() => {
    if (playbackController) {
      playbackController.stop().catch(console.error);
    }
    // Clear any active repeat timeout
    if (activeRepeatTimeoutRef.current) {
      clearTimeout(activeRepeatTimeoutRef.current);
      activeRepeatTimeoutRef.current = null;
    }
    // Invalidate current playback session
    playbackSessionIdRef.current++;
    // Reset repeat count when stopping
    dispatch(resetRepeatCount());
  }, [playbackController, dispatch]);

  // Called when a sentence has finished playing (after its last repeat); auto voice mode starts
  // listening then
  const playbackDoneRef = useRef<() => void>(() => {});

  const playSentence = useCallback(
    async (sentence: TranscriptItem, onComplete?: () => void) => {
      if (!playbackController) return;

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
          else playbackDoneRef.current();
        });
      } catch (error) {
        console.error("Playback failed:", error);
        if (sessionId === playbackSessionIdRef.current && onComplete) {
          setTimeout(onComplete, 100);
        }
      }
    },
    [playbackController]
  );

  const playCurrentSentence = useCallback(() => {
    if (!playbackController || transcript.length === 0) return;
    
    // Stop any current playback and clear repeat timers
    stopCurrentSentence();
    
    // Play current sentence immediately
    const currentSentence = transcript[currentSentenceIndex];
    if (autoRepeat > 0) {
      repeatSentence(currentSentence);
    } else {
      playSentence(currentSentence);
    }
    lastActivityRef.current = Date.now();
  }, [
    playbackController,
    currentSentenceIndex,
    playSentence,
    transcript,
    autoRepeat,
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
      if (autoRepeat > 0) {
        repeatSentence(nextSentence);
      } else {
        playSentence(nextSentence);
      }
      lastActivityRef.current = Date.now();
    }
  }, [
    transcript,
    currentSentenceIndex,
    playbackController,
    playSentence,
    autoRepeat,
    stopCurrentSentence,
  ]);

  // Go to a sentence the user picked (from the vocabulary modal). It is not played: the user
  // asked for the sentence, not for audio, and can press play once there.
  jumpToSentenceRef.current = (index: number) => {
    if (index < 0 || index >= transcript.length) return;
    stopCurrentSentence();
    setCurrentSentenceIndex(index);
    playerRef.current?.seekTo(transcript[index].start, true);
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
    if (autoRepeat > 0) {
      repeatSentence(prevSentence);
    } else {
      playSentence(prevSentence);
    }
    lastActivityRef.current = Date.now();
  }, [
    transcript,
    currentSentenceIndex,
    playbackController,
    playSentence,
    autoRepeat,
    stopCurrentSentence,
  ]);

  const repeatSentence = useCallback(
    (transcriptItem: TranscriptItem) => {
      // Clear any existing repeat timeout
      if (activeRepeatTimeoutRef.current) {
        clearTimeout(activeRepeatTimeoutRef.current);
        activeRepeatTimeoutRef.current = null;
      }

      // Generate new session ID for this repeat sequence
      const sessionId = ++playbackSessionIdRef.current;

      dispatch(resetRepeatCount());
      const repeat = () => {
        // Only continue if this is still the active session
        if (sessionId !== playbackSessionIdRef.current) return;

        const currentRepeatCount = (store.getState() as RootState).user
          .repeatCount;
        if (currentRepeatCount > autoRepeat) {
          playbackDoneRef.current();
        } else {
          playSentence(transcriptItem, () => {
            // Only continue if this is still the active session
            if (sessionId !== playbackSessionIdRef.current) return;

            dispatch(increaseRepeatCount());
            activeRepeatTimeoutRef.current = setTimeout(() => {
              activeRepeatTimeoutRef.current = null;
              repeat();
            }, 1000);
          });
        }
      };
      repeat();
    },
    [autoRepeat, playSentence]
  );

  // Voice answers are saved for the sentence they were spoken for, which may no longer be the
  // current one, and must not clear what the user has started on the next sentence
  const saveUserInput = (
    text = userInput,
    index = currentSentenceIndex,
    clearInput = true
  ) => {
    if (text.trim() !== "") {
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
      setHasUnsavedChanges(true);

      // 增加自动保存输入计数
      setAutoSaveInputCount((prev) => {
        const newCount = prev + 1;
        console.log(
          `Auto-save input count: ${newCount}/5 (current: ${autoSaveInputCount})`
        );
        // 每5次输入后自动保存
        if (newCount >= 5) {
          setTimeout(() => {
            autoSaveProgress();
          }, 100); // 稍微延迟确保状态更新完成
          return 0; // 重置计数
        }
        return newCount;
      });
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
    setRevealedSentences((prev) =>
      prev.includes(currentSentenceIndex) ? prev : [...prev, currentSentenceIndex]
    );
  };

  const compareInputWithTranscript = (input: string, transcript: string) =>
    gradeAnswer(input, transcript);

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
    setSummaryAnalysis(
      analyzeDictation(
        transcript.map((item, index) => (revealedSentences.includes(index) ? item : { ...item, userInput: "" }))
      )
    );
    setIsSummaryOpen(true);
    setSummaryViewed(true);
  };
  const openSummaryRef = useRef(openSummary);
  openSummaryRef.current = openSummary;

  // Completion and accuracy weigh each sentence by its words (CJK: characters), as grading does
  const updateOverallProgress = useCallback(() => {
    const { completion, accuracy } = dictationProgress(transcript);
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
  }, [transcript, revealedSentences, isCompleted, isFirstEnterAfterRestore, onComplete]);

  useEffect(() => {
    updateOverallProgress();
  }, [revealedSentences, transcript, updateOverallProgress]);

  const getTimeSinceLastSave = () => {
    // 计算自上次保存以来的实际活跃时间（基于totalTime）
    return totalTime - lastSavedTotalTime;
  };

  const resetLastSaveTime = () => {
    // 记录当前的totalTime作为基准
    setLastSavedTotalTime(totalTime);
    // 同时更新最后活跃时间
    lastActivityRef.current = Date.now();
  };

  // 自动保存函数（无提示框）
  const autoSaveProgress = useCallback(async () => {
    console.log(
      "autoSaveProgress called, hasUnsavedChanges:",
      hasUnsavedChanges
    );
    // 如果没有未保存的更改，不进行保存
    if (!hasUnsavedChanges) {
      console.log("No unsaved changes, skipping auto-save");
      return;
    }

    const userInputJson: { [key: number]: string } = {};
    transcript.forEach((item, index) => {
      if (item.userInput && item.userInput.trim() !== "") {
        userInputJson[index] = item.userInput.trim();
      }
    });

    // 如果没有任何输入，不进行保存
    if (Object.keys(userInputJson).length === 0) {
      setHasUnsavedChanges(false); // 清除未保存标记
      return;
    }

    const timeSinceLastSave = getTimeSinceLastSave();
    resetLastSaveTime();

    const progressData: ProgressData = {
      channelId: channelId!,
      videoId: videoId!,
      userInput: userInputJson,
      currentTime: new Date().getTime(),
      overallCompletion: Number(overallCompletion.toFixed(2)),
      duration: timeSinceLastSave,
    };

    try {
      dispatch(setIsSavingProgress(true));
      await api.saveProgress(progressData);
      // 自动保存成功后清除未保存标记
      setHasUnsavedChanges(false);
      console.log("Auto-saved progress");
    } catch (error) {
      console.error("Auto-save failed:", error);
      // 自动保存失败也不显示错误提示，避免打扰用户
      // 保持 hasUnsavedChanges 为 true，下次继续尝试保存
    } finally {
      dispatch(setIsSavingProgress(false));
    }
  }, [
    channelId,
    videoId,
    transcript,
    overallCompletion,
    totalTime,
    lastSavedTotalTime,
    hasUnsavedChanges,
  ]);

  // 保存最新的 autoSaveProgress 函数引用
  useEffect(() => {
    autoSaveProgressRef.current = autoSaveProgress;
    console.log("autoSaveProgressRef updated");
  }, [autoSaveProgress]);

  // 手动保存函数（有提示框）
  const saveProgress = useCallback(async (silent = false) => {
    if (!hasUnsavedChanges) {
      if (!silent) message.info(t("progressAlreadySaved"));
      return;
    }
    const userInputJson: { [key: number]: string } = {};
    transcript.forEach((item, index) => {
      if (item.userInput && item.userInput.trim() !== "") {
        userInputJson[index] = item.userInput.trim();
      }
    });
    const timeSinceLastSave = getTimeSinceLastSave();
    resetLastSaveTime();

    const progressData: ProgressData = {
      channelId: channelId!,
      videoId: videoId!,
      userInput: userInputJson,
      currentTime: new Date().getTime(),
      overallCompletion: Number(overallCompletion.toFixed(2)),
      duration: timeSinceLastSave,
    };

    try {
      dispatch(setIsSavingProgress(true));
      await api.saveProgress(progressData);
      // 手动保存成功后清除未保存标记
      setHasUnsavedChanges(false);
      if (!silent) message.success(t("progressSaved"));
    } catch (error) {
      if (!silent) message.error(t("progressSaveFailed"));
    } finally {
      dispatch(setIsSavingProgress(false));
    }
  }, [
    channelId,
    videoId,
    transcript,
    overallCompletion,
    t,
    totalTime,
    lastSavedTotalTime,
  ]);

  const removeMissedWord = (word: string) => {
    setMissedWords((prev) => prev.filter((w) => w !== word));
  };

  useEffect(() => {
    onSummaryStateChange?.({ available: overallCompletion >= SUMMARY_FROM_COMPLETION, viewed: summaryViewed });
  }, [overallCompletion, summaryViewed, onSummaryStateChange]);

  useImperativeHandle(ref, () => ({
    openSummary: () => openSummaryRef.current(),
    saveProgress: () => saveProgress(false), // 这里使用手动保存函数，会显示提示框
    saveProgressOnExit: () => saveProgress(true),
    getMissedWords: () => missedWords,
    getVocabulary: () => ({
      videoTitle,
      insights: insightsRef.current,
      sentences: transcript.map((item, index) => {
        const answered = !!item.userInput && revealedSentencesRef.current.includes(index);
        return {
          transcript: item.transcript,
          answered,
          missed: answered ? missedWordsOf(gradeAnswer(item.userInput!, item.transcript)) : [],
        };
      }),
      playSentence: (index: number) => jumpToSentenceRef.current(index),
    }),
    removeMissedWord,
    resetProgress,
    updateSpeedSetting: handleSpeedChange,
    updateAutoRepeatSetting: handleAutoRepeatChange,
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
    (event: { data: number }) => {
      const playing = event.data === YOUTUBE_PLAYER_STATE.PLAYING;
      setIsPlayerPlaying(playing);
      if (playing) hideCaptions();
      // A sentence just ended: the time spent writing it down counts too
      if (!playing) resetUserTypingTimer();
    },
    [resetUserTypingTimer]
  );

  // 30秒自动保存定时器
  useEffect(() => {
    console.log("Setting up auto-save timer");

    const intervalId = setInterval(() => {
      console.log("10s timer triggered, checking for unsaved changes...");
      console.log("Current timestamp:", new Date().toLocaleTimeString());
      console.log(
        "autoSaveProgressRef.current exists:",
        !!autoSaveProgressRef.current
      );

      if (autoSaveProgressRef.current) {
        console.log("Calling autoSaveProgressRef.current()...");
        autoSaveProgressRef.current();
      } else {
        console.warn("autoSaveProgressRef.current is not available");
      }
    }, 30000);

    autoSaveTimerRef.current = intervalId;
    console.log("Auto-save timer started with interval ID:", intervalId);

    return () => {
      if (autoSaveTimerRef.current) {
        clearInterval(autoSaveTimerRef.current);
        console.log("Auto-save timer cleared");
      }
    };
  }, []); // 移除依赖，只在组件挂载时启动一次

  useEffect(() => {
    return () => {
      if (userTypingTimerRef.current) {
        clearTimeout(userTypingTimerRef.current);
      }
      // Clear repeat timeout when component unmounts
      if (activeRepeatTimeoutRef.current) {
        clearTimeout(activeRepeatTimeoutRef.current);
      }
      // Remove auto-save timer cleanup from here - it's handled in the timer setup useEffect
    };
  }, []);

  const handleSpeedChange = useCallback(
    (newSpeed: number) => {
      dispatch(setDictationPlaybackSpeed(newSpeed));
      if (playerRef.current) {
        playerRef.current.setPlaybackRate(newSpeed);
      }
      if (playbackController) {
        playbackController.setPlaybackSpeed(newSpeed);
      }
    },
    [playerRef, playbackController]
  );

  const handleAutoRepeatChange = useCallback(
    (value: number) => {
      dispatch(setDictationAutoRepeat(value));
    },
    [autoRepeat]
  );

  // What a shortcut does, with the current state
  const runShortcutRef = useRef<(action: ShortcutAction) => void>(() => {});
  runShortcutRef.current = (action) => {
    if (!playerRef.current || transcript.length === 0) return;
    lastActivityRef.current = Date.now();
    switch (action) {
      case "repeat":
        playCurrentSentence();
        break;
      case "prev":
        playPreviousSentence();
        break;
      case "next":
        if (voiceActiveRef.current) {
          sendVoiceRef.current();
          break;
        }
        saveUserInput();
        revealCurrentSentence();
        if (isFirstEnterAfterRestore) setIsFirstEnterAfterRestore(false);
        stopCurrentSentence();
        requestAnimationFrame(() => playNextSentence());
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
      userInput &&
      userInput.length > 0 &&
      !hasRegisteredVideo &&
      quotaInfo?.canProceed
    ) {
      const registerVideo = async () => {
        try {
          await api.registerDictationVideo(channelId!, videoId!);
          setHasRegisteredVideo(true);

          // Update quota information
          checkQuota();
        } catch (error) {
          console.error("Error registering video:", error);
        }
      };

      registerVideo();
    }
  }, [userInput, hasRegisteredVideo, channelId, videoId, quotaInfo]);

  // Add periodic refresh of quota information
  useEffect(() => {
    if (!isLoadingTranscript) {
      checkQuota();
    }
  }, [isLoadingTranscript]);

  // Voice input: speech fills the answer box live; submitting and grading stay the same.
  // Each recording replaces what is in the box.
  const voiceBaseRef = useRef("");
  // Set when the answer was sent before recognition finished: the sentence it belongs to
  const voiceSubmitRef = useRef<{ index: number; base: string } | null>(null);
  // Auto mode: listen after each sentence plays and submit when the user pauses
  const [voiceAuto, setVoiceAuto] = useState(() => localStorage.getItem(VOICE_AUTO_KEY) === "1");
  const voiceAutoRef = useRef(voiceAuto);
  voiceAutoRef.current = voiceAuto;
  // The sentence an auto-mode answer is being listened for
  const autoAnswerRef = useRef<number | null>(null);
  const joinVoiceText = (base: string, text: string) =>
    base && text ? `${base} ${text}` : base || text;
  const voice = useVoiceInput({
    language: detectLanguage(transcript[currentSentenceIndex]?.transcript || ""),
    onText: (text, final) => {
      const submitted = voiceSubmitRef.current;
      if (!final) {
        if (!submitted) setUserInput(joinVoiceText(voiceBaseRef.current, text));
        return;
      }
      const autoIndex = autoAnswerRef.current;
      autoAnswerRef.current = null;
      if (submitted) {
        // Regrade the sent sentence with the finished transcript
        voiceSubmitRef.current = null;
        const answer = joinVoiceText(submitted.base, text);
        if (answer.trim()) saveUserInput(answer, submitted.index, false);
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
  const micReady =
    heardSentences.has(currentSentenceIndex) || revealedSentences.includes(currentSentenceIndex);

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

  // Send while speaking: reveal and grade the sentence with what has been recognised so far,
  // move on to the next one, and regrade with the finished transcript when it arrives.
  const sendVoiceAnswer = () => {
    lastActivityRef.current = Date.now();
    const index = currentSentenceIndex;
    if (voice.status === "connecting" || (autoAnswerRef.current !== null && !voice.heard)) {
      // Nothing said yet: submit what is typed, if anything
      voice.cancel();
      autoAnswerRef.current = null;
      if (!userInput.trim()) return;
      saveUserInput();
      revealCurrentSentence();
      if (isFirstEnterAfterRestore) setIsFirstEnterAfterRestore(false);
      stopCurrentSentence();
      requestAnimationFrame(() => playNextSentence());
      return;
    }
    autoAnswerRef.current = null;
    voiceSubmitRef.current = { index, base: voiceBaseRef.current };
    voice.stop();
    saveUserInput(userInput, index);
    revealCurrentSentence();
    if (isFirstEnterAfterRestore) setIsFirstEnterAfterRestore(false);
    stopCurrentSentence();
    requestAnimationFrame(() => playNextSentence());
  };
  const sendVoiceRef = useRef(sendVoiceAnswer);
  sendVoiceRef.current = sendVoiceAnswer;

  const submitAnswer = () => {
    if (voiceActive) return sendVoiceAnswer();
    if (!userInput.trim()) return;
    lastActivityRef.current = Date.now();
    saveUserInput();
    revealCurrentSentence();
    if (isFirstEnterAfterRestore) setIsFirstEnterAfterRestore(false);
    stopCurrentSentence();
    requestAnimationFrame(() => playNextSentence());
  };

  // An auto-mode answer has finished: grade it and play the next sentence
  const submitAutoAnswer = (answer: string, index: number) => {
    if (index !== currentSentenceIndex) return;
    lastActivityRef.current = Date.now();
    saveUserInput(answer, index);
    revealCurrentSentence();
    if (isFirstEnterAfterRestore) setIsFirstEnterAfterRestore(false);
    stopCurrentSentence();
    requestAnimationFrame(() => playNextSentence());
  };
  const submitAutoRef = useRef(submitAutoAnswer);
  submitAutoRef.current = submitAutoAnswer;

  useEffect(() => {
    // A sent answer keeps its recognition running; anything else is abandoned
    if (!voiceSubmitRef.current) voice.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSentenceIndex]);
  useEffect(() => {
    voiceSubmitRef.current = null;
  }, [channelId, videoId]);

  const voiceButton = (size: "sm" | "md") => {
    // Auto mode waiting for the user to start: listening, but nothing heard yet
    const waiting = voice.status === "recording" && autoAnswerRef.current !== null && !voice.heard;
    const recording = voice.status === "recording" && !waiting;
    const busy = voice.status === "connecting" || voice.status === "finishing";
    const quotaUsedUp = voice.quota !== null && !voice.quota.canProceed;
    return (
      <button
        type="button"
        onClick={toggleVoiceInput}
        disabled={busy || (!recording && !waiting && (quotaUsedUp || !micReady))}
        title={
          quotaUsedUp
            ? t("voiceInputQuotaUsed")
            : !micReady && !recording && !waiting
            ? t("voiceInputListenFirst")
            : recording
            ? t("voiceInputStop")
            : t("voiceInputStart")
        }
        className={`relative flex-shrink-0 ${
          size === "sm" ? "w-8 h-8" : "w-9 h-9"
        } flex items-center justify-center rounded-md text-white transition-colors duration-200 disabled:cursor-not-allowed ${
          recording
            ? "bg-red-500 hover:bg-red-600"
            : waiting
            ? "bg-purple-500 hover:bg-purple-600 ring-2 ring-purple-300 dark:ring-purple-700"
            : "bg-purple-500 hover:bg-purple-600 disabled:bg-gray-300 dark:disabled:bg-gray-600"
        }`}
      >
        {recording && <span className="absolute inset-0 rounded-md bg-red-500 animate-ping opacity-40" />}
        {waiting && <span className="absolute inset-0 rounded-md bg-purple-400 animate-pulse opacity-50" />}
        {busy ? (
          <Spin size="small" />
        ) : recording ? (
          <span className="relative w-3 h-3 rounded-sm bg-white" />
        ) : (
          <AudioOutlined className="relative" />
        )}
      </button>
    );
  };

  // Submit and go to the next sentence. While speaking it sends right away.
  const sendButton = (size: "sm" | "md") => (
    <button
      type="button"
      onClick={submitAnswer}
      disabled={!voiceActive && !userInput.trim()}
      className={`flex-shrink-0 ${
        size === "sm" ? "w-8 h-8" : "w-9 h-9"
      } flex items-center justify-center rounded-md text-white transition-colors duration-200 disabled:cursor-not-allowed bg-blue-500 hover:bg-blue-600 disabled:bg-gray-300 dark:disabled:bg-gray-600`}
      title={t(voiceActive ? "voiceInputSend" : "submitAndNext")}
    >
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
      </svg>
    </button>
  );

  const voiceWaiting = voice.status === "recording" && autoAnswerRef.current !== null && !voice.heard;
  // Esc: drop the recording and what it has transcribed
  const cancelVoice = useCallback(() => {
    autoAnswerRef.current = null;
    voiceSubmitRef.current = null;
    voice.cancel();
    setUserInput("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice.cancel]);
  const voiceStatusText =
    voice.status === "connecting" ? (
      t("voiceInputConnecting")
    ) : voice.status === "finishing" ? (
      t("voiceInputRecognizing")
    ) : voiceWaiting ? (
      <span className="text-purple-600 dark:text-purple-300">● {t("voiceInputWaiting")}</span>
    ) : voice.status === "recording" ? (
      <>
        <span className="text-red-500">● {t("voiceInputListening")}</span>
        <span className="ml-2">
          {voice.slow ? t("voiceInputSlow") : t(voiceAuto ? "voiceInputAutoHint" : "voiceInputSendHint")}
        </span>
      </>
    ) : null;

  // Under the answer box: what the microphone is doing, the auto-mode switch and the quota
  const voiceStatusLine = (
    <div className="mt-1.5 space-y-1">
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
        {voiceStatusText && <span>{voiceStatusText}</span>}
        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none" title={t("voiceInputAutoTip")}>
          <Switch size="small" checked={voiceAuto} onChange={toggleVoiceAuto} />
          {t("voiceInputAuto")}
        </label>
        {voice.quota && (
          <span>
            {t(voice.quota.period === "day" ? "voiceInputQuotaToday" : "voiceInputQuotaMonth", {
              used: voice.quota.used,
              limit: voice.quota.limit,
            })}
          </span>
        )}
      </div>
    </div>
  );

  // AI insights: the overview floats over the video; each revealed subtitle has its own analysis button
  const { insights, setInsights } = useVideoInsights(channelId, videoId, !isLoadingTranscript);
  insightsRef.current = insights;
  const [sentenceInsight, setSentenceInsight] = useState<SentenceInsightTarget | null>(null);
  const closeSentenceInsight = useCallback(() => setSentenceInsight(null), []);
  useEffect(() => setSentenceInsight(null), [channelId, videoId]);
  useEffect(() => {
    setSummaryAnalysis(null);
    setIsSummaryOpen(false);
  }, [channelId, videoId]);
  const sentenceInsightButton = (index: number) =>
    revealedSentences.includes(index) ? (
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
    overallCompletion >= SUMMARY_FROM_COMPLETION ? (
      <button
        type="button"
        onClick={openSummary}
        className={`glass-btn glass-btn-accent !px-3 !py-1.5 !text-xs gap-1.5 whitespace-nowrap ${className}`}
      >
        <CheckCircleOutlined />
        {summaryViewed ? t("viewSummary") : t("finishAndSummarize")}
      </button>
    ) : null;

  return (
    <>
      {summaryAnalysis && channelId && videoId && (
        <DictationSummaryModal
          open={isSummaryOpen}
          onClose={() => setIsSummaryOpen(false)}
          channelId={channelId}
          videoId={videoId}
          analysis={summaryAnalysis}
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
      {/* Mobile Layout (< md) - Following Flutter Structure */}
      <div className="md:hidden h-full w-full flex flex-col overflow-hidden">
        {/* Video Player Section */}
        <div className="flex-shrink-0">
          {/* Quota Info */}
          {quotaInfo &&
            quotaInfo.limit !== -1 && (
              <div className="mx-4 mt-4 mb-2 bg-blue-50 border-l-4 border-blue-500 p-2 rounded-md shadow-sm dark:bg-blue-900/30 dark:border-blue-400">
                <p className="text-sm text-blue-700 dark:text-blue-300">
                  {t("freeUserQuotaHeader", {
                    used: quotaInfo.used,
                    limit: quotaInfo.limit === -1 ? "∞" : quotaInfo.limit,
                  })}
                  <span className="mx-1">•</span>
                  <span className="text-xs text-blue-600 dark:text-blue-200">
                    {t("freeUserQuotaRenewal", {
                      endDate: quotaInfo.endDate,
                    })}
                  </span>
                </p>
              </div>
            )}


          {/* Video Player with Controls */}
          <div className="px-4 pt-3">
            {videoTitle && (
              <div className="mb-2 flex items-center gap-2 min-w-0">
                {channel && <ChannelBadge channel={channel} size={24} />}
                <h1 className="min-w-0 truncate text-sm font-semibold text-gray-800 dark:text-gray-200">{videoTitle}</h1>
              </div>
            )}
            <div className="relative">
              {channelId && videoId && !isLoadingTranscript && (
                <InsightsPanel
                  channelId={channelId}
                  videoId={videoId}
                  insights={insights}
                  onChange={setInsights}
                />
              )}
            <div className="relative pt-[42%] md:pt-[56.25%] bg-black rounded-lg overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-full z-20" />
              {/* One player only: see isDesktop */}
              {!isDesktop && (
                <YouTube
                  videoId={videoId}
                  opts={youtubeOpts}
                  onReady={onVideoReady}
                  onStateChange={onVideoStateChange}
                  className="absolute top-0 left-0 w-full h-full z-10"
                />
              )}

              {/* Video Control Buttons Overlay */}
              <div className="absolute bottom-2 left-1/2 transform -translate-x-1/2 z-30">
                <div className="flex justify-center space-x-3">
                  <button
                    onClick={() => {
                      lastActivityRef.current = Date.now();
                      playPreviousSentence();
                    }}
                    disabled={currentSentenceIndex === 0}
                    className="p-2 w-10 h-10 rounded-full bg-black/50 hover:bg-black/70 disabled:bg-black/30 text-white transition duration-300 ease-in-out shadow-md flex items-center justify-center backdrop-blur-sm"
                  >
                    <StepBackwardOutlined className="text-base" />
                  </button>
                  <button
                    onClick={() => {
                      lastActivityRef.current = Date.now();
                      if (isVideoPlaying && playbackController?.isPlaying()) {
                        playbackController.stop();
                      } else {
                        playCurrentSentence();
                      }
                    }}
                    className="p-2 w-10 h-10 rounded-full bg-black/50 hover:bg-black/70 text-white transition duration-300 ease-in-out shadow-md flex items-center justify-center backdrop-blur-sm"
                  >
                    {isVideoPlaying ? (
                      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM7 8a1 1 0 012 0v4a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v4a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                      </svg>
                    ) : isDictationStarted ? (
                      <RedoOutlined className="text-base" />
                    ) : (
                      <PlayCircleOutlined className="text-base" />
                    )}
                  </button>
                  <button
                    onClick={() => {
                      lastActivityRef.current = Date.now();
                      playNextSentence();
                    }}
                    disabled={currentSentenceIndex === transcript.length - 1}
                    className="p-2 w-10 h-10 rounded-full bg-black/50 hover:bg-black/70 disabled:bg-black/30 text-white transition duration-300 ease-in-out shadow-md flex items-center justify-center backdrop-blur-sm"
                  >
                    <StepForwardOutlined className="text-base" />
                  </button>
                </div>
              </div>
            </div>
            </div>
          </div>
        </div>

        {/* Compact Progress Bar - Following Flutter Design */}
        <div className="flex-shrink-0 mx-4 my-3">
          <div className="glass rounded-2xl p-5">
            <div className="flex justify-between items-center">
              {/* Progress */}
              <div className="flex-1 text-center">
                <div className="flex items-center justify-center gap-1 mb-1">
                  <svg className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                  </svg>
                  <span className="text-lg font-bold text-gray-800 dark:text-gray-200">
                    {Math.round(overallCompletion)}%
                  </span>
                </div>
                <div className="text-xs text-gray-600 dark:text-gray-400 font-medium">
                  Progress
                </div>
              </div>

              {/* Accuracy */}
              <div className="flex-1 text-center">
                <div className="flex items-center justify-center gap-1 mb-1">
                  <svg className="w-3.5 h-3.5 text-green-600 dark:text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span className={`text-lg font-bold ${
                    overallAccuracy >= 90 ? 'text-green-600 dark:text-green-400' :
                    overallAccuracy >= 80 ? 'text-yellow-600 dark:text-yellow-400' :
                    overallAccuracy >= 70 ? 'text-orange-600 dark:text-orange-400' :
                    'text-red-600 dark:text-red-400'
                  }`}>
                    {Math.round(overallAccuracy)}%
                  </span>
                </div>
                <div className="text-xs text-gray-600 dark:text-gray-400 font-medium">
                  Accuracy
                </div>
              </div>

              {/* Time */}
              <div className="flex-1 text-center">
                <div className="flex items-center justify-center gap-1 mb-1">
                  <svg className="w-3.5 h-3.5 text-gray-600 dark:text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span className="text-lg font-bold text-gray-800 dark:text-gray-200">
                    {Math.floor(totalTime / 60)}:{(totalTime % 60).toString().padStart(2, '0')}
                  </span>
                </div>
                <div className="text-xs text-gray-600 dark:text-gray-400 font-medium">
                  Time
                </div>
              </div>
            </div>
            {overallCompletion >= SUMMARY_FROM_COMPLETION && (
              <div className="flex justify-center mt-3">{summaryButton()}</div>
            )}
          </div>
        </div>

        {/* Main Content Area - Following Flutter Structure */}
        <div className="flex-1 overflow-y-auto hide-scrollbar px-4 py-4">
          
          {/* Loading state for mobile subtitle area */}
          {isLoadingTranscript || isCheckingQuota ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <Spin size="large" />
                <p className="mt-4 text-gray-600 dark:text-gray-400">
                  {isLoadingTranscript ? t("loadingTranscript") : t("checkingQuota")}
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Current Sentence Display with Toggle */}
              {transcript.length > 0 && currentSentenceIndex < transcript.length && (
            <div className="mb-4">
              <div className="glass rounded-xl p-4">
                {/* Header with sentence info and toggle */}
                <div className="flex justify-between items-center mb-3">
                  <span className="text-sm font-medium text-gray-600 dark:text-gray-400">
                    Sentence {currentSentenceIndex + 1} / {transcript.length}
                  </span>
                  <button
                    onClick={() => {
                      // Save current input before hiding/showing
                      saveUserInput();
                      setRevealedSentences(prev => 
                        prev.includes(currentSentenceIndex)
                          ? prev.filter(i => i !== currentSentenceIndex)
                          : [...prev, currentSentenceIndex]
                      );
                    }}
                    className="p-1 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                  >
                    {revealedSentences.includes(currentSentenceIndex) ? (
                      <span className="text-blue-600 dark:text-blue-400 text-sm flex items-center gap-1">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.878 9.878L8.464 8.464M9.878 9.878a3 3 0 004.242 4.242M21.035 12a9.97 9.97 0 01-1.563 3.029" />
                        </svg>
                        Hide
                      </span>
                    ) : (
                      <span className="text-blue-600 dark:text-blue-400 text-sm flex items-center gap-1">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        </svg>
                        Show
                      </span>
                    )}
                  </button>
                </div>

                {/* Comparison Content - Following Flutter SimpleComparisonWidget */}
                {revealedSentences.includes(currentSentenceIndex) && (
                  <div className="space-y-3">
                    {/* Original Text Section */}
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <svg className="w-4 h-4 text-blue-600 dark:text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                        <span className="text-sm font-medium text-blue-700 dark:text-blue-300">
                          Original Text
                        </span>
                        <span className="ml-auto">{sentenceInsightButton(currentSentenceIndex)}</span>
                      </div>
                      <div className="bg-gray-50 dark:bg-gray-800 rounded-md p-3 border border-gray-200 dark:border-gray-700">
                        <div className="flex flex-wrap gap-1 break-words overflow-hidden">
                          {compareInputWithTranscript(
                            transcript[currentSentenceIndex].userInput || "",
                            transcript[currentSentenceIndex].transcript
                          ).transcriptResult.map((word, wordIndex) => (
                            <span
                              key={wordIndex}
                              className={`${GRADE_CHIP[word.status]} px-1 py-0.5 rounded text-sm break-words`}
                            >
                              {word.word}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* User Input Section */}
                    {transcript[currentSentenceIndex].userInput && (
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          <svg className="w-4 h-4 text-green-600 dark:text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                          <span className="text-sm font-medium text-green-700 dark:text-green-300">
                            Your Input
                          </span>
                        </div>
                        <div className="bg-gray-50 dark:bg-gray-800 rounded-md p-3 border border-gray-200 dark:border-gray-700">
                          <div className="flex flex-wrap gap-1 break-words overflow-hidden">
                            {compareInputWithTranscript(
                              transcript[currentSentenceIndex].userInput || "",
                              transcript[currentSentenceIndex].transcript
                            ).originalInputResult.map((word, wordIndex) => (
                              <span
                                key={wordIndex}
                                className={`${GRADE_CHIP[word.status]} px-1 py-0.5 rounded text-sm break-words`}
                              >
                                {word.word}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
            </>
          )}
        </div>

        {/* Input Area at Bottom - Fixed Position */}
        <div className="flex-shrink-0 p-4 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-700">
          <div className="relative">
            {/* Mobile: Single line input */}
            <div className="md:hidden">
              <input
                type="text"
                value={userInput}
                onChange={handleUserInput}
                onCompositionStart={handleCompositionStart}
                onCompositionEnd={handleCompositionEnd}
                placeholder={t("inputPlaceHolder")}
                className="w-full text-base px-4 py-3 pr-28 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-800 dark:text-white dark:focus:ring-blue-400 transition-all duration-300 ease-in-out"
              />
            </div>
            {/* Desktop: Multi-line textarea */}
            <div className="hidden md:block">
              <textarea
                value={userInput}
                onChange={handleUserInput}
                onCompositionStart={handleCompositionStart}
                onCompositionEnd={handleCompositionEnd}
                placeholder={t("inputPlaceHolder")}
                className={`dictation-textarea w-full text-base leading-relaxed px-4 py-3 pr-28 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-800 dark:text-white dark:focus:ring-blue-400 transition-all duration-300 ease-in-out resize-none whitespace-pre-wrap break-words overflow-auto ${
                  showTextareaScrollbar ? "" : "hide-scrollbar"
                }`}
                rows={3}
              />
            </div>
            {/* Input Action Buttons - Following Flutter suffixIcon Design */}
            <div className="absolute right-2 top-1/2 transform -translate-y-1/2 flex items-center gap-1">
              {voiceButton("sm")}
              {userInput.trim() && !voiceActive && (
                <button
                  onClick={() => setUserInput("")}
                  className="w-8 h-8 flex items-center justify-center bg-gray-400 hover:bg-gray-500 text-white rounded-md transition-colors duration-200"
                  title="Clear"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
              {sendButton("sm")}
            </div>
          </div>
          {voiceStatusLine}
        </div>
      </div>

      {/* Desktop Layout (≥ md) */}
      <div
        className="hidden md:flex justify-center items-start h-full w-full p-5"
        // The empty margins scroll the video column, which is the only part that can scroll there
        onWheel={(event) => {
          const target = event.target as Node;
          const left = desktopLeftRef.current;
          if (!left || left.contains(target) || desktopRightRef.current?.contains(target)) return;
          left.scrollTop += event.deltaY;
        }}
      >
        {/* Side by side from lg; narrower, the video and answer box sit above the subtitles */}
        <div className="flex flex-col lg:flex-row lg:justify-between items-center lg:items-stretch w-full max-w-7xl h-full">
          <div
            ref={desktopLeftRef}
            className="flex-shrink-0 lg:flex-1 flex flex-col items-center justify-center gap-3 lg:pr-5 pb-4 lg:py-4 w-full max-w-2xl lg:h-full min-h-0 overflow-hidden"
          >
            <div className="w-full max-w-xl flex-shrink-0 min-h-0 flex flex-col gap-2">
              {/* Desktop quota info */}
              {quotaInfo &&
                quotaInfo.limit !== -1 && (
                  <div className="mb-4 bg-blue-50 border-l-4 border-blue-500 p-3 rounded-md shadow-sm dark:bg-blue-900/30 dark:border-blue-400">
                    <p className="text-md text-blue-700 dark:text-blue-300">
                      {t("freeUserQuotaHeader", {
                        used: quotaInfo.used,
                        limit: quotaInfo.limit === -1 ? "∞" : quotaInfo.limit,
                      })}
                      <span className="mx-1">•</span>
                      <span className="text-sm text-blue-600 dark:text-blue-200">
                        {t("freeUserQuotaRenewal", {
                          endDate: quotaInfo.endDate,
                        })}
                      </span>
                    </p>
                  </div>
                )}

              {videoTitle && (
                <div className="flex-shrink-0 w-full flex items-center gap-2.5 min-w-0">
                  {channel && <ChannelBadge channel={channel} />}
                  <h1 className="flex-1 min-w-0 text-left text-base lg:text-lg font-bold text-gray-800 dark:text-gray-200">
                    <ScrollingText text={videoTitle} />
                  </h1>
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

              <div className="relative min-h-0">
                {channelId && videoId && !isLoadingTranscript && (
                  <InsightsPanel
                    channelId={channelId}
                    videoId={videoId}
                    insights={insights}
                    onChange={setInsights}
                  />
                )}
              {/* The player keeps its 16:9 shape but is capped by the viewport height, so the
                  answer box below it never needs scrolling */}
              <div className="video-stage relative aspect-video w-full max-h-[min(30vh,20rem)] lg:max-h-[min(45vh,20rem)] mx-auto bg-black rounded-xl overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-full z-20" />
                {isDesktop && (
                  <YouTube
                    videoId={videoId}
                    opts={youtubeOpts}
                    onReady={onVideoReady}
                    onStateChange={onVideoStateChange}
                    className="absolute top-0 left-0 w-full h-full z-10"
                  />
                )}
              </div>
              </div>
            </div>
            <div className="w-full max-w-xl flex-shrink-0 space-y-3">
              <div className="flex justify-center space-x-4">
                <button
                  onClick={() => {
                    lastActivityRef.current = Date.now();
                    playPreviousSentence();
                  }}
                  disabled={currentSentenceIndex === 0}
                  className="glass-round-btn"
                >
                  <StepBackwardOutlined className="text-lg" />
                </button>
                <button
                  onClick={() => {
                    lastActivityRef.current = Date.now();
                    if (isVideoPlaying && playbackController?.isPlaying()) {
                      playbackController.stop();
                    } else {
                      playCurrentSentence();
                    }
                  }}
                  className="glass-round-btn"
                >
                  {isVideoPlaying ? (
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
                  className="glass-round-btn"
                >
                  <StepForwardOutlined className="text-lg" />
                </button>
              </div>
              <AnswerComposer
                value={userInput}
                onChange={handleUserInput}
                onCompositionStart={handleCompositionStart}
                onCompositionEnd={handleCompositionEnd}
                showScrollbar={showTextareaScrollbar}
                shortcuts={shortcuts}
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
              />
            </div>
          </div>

          {/* Desktop Right Column */}
          <div ref={desktopRightRef} className="flex-1 flex flex-col min-h-0 w-full lg:h-full max-w-2xl">
            {isLoadingTranscript || isCheckingQuota ? (
              <div className="flex items-center justify-center h-full">
                <Spin size="large" />
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex-grow mr-4">
                    <DualProgressBar
                      completionPercentage={overallCompletion}
                      accuracyPercentage={overallAccuracy}
                      isCompleted={isCompleted}
                    />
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
                            revealedSentences.includes(index) ? "revealed" : ""
                          } ${
                            !revealedSentences.includes(index) ? "blurred" : ""
                          } ${index === currentSentenceIndex ? "current" : ""}`}
                        >
                          <div className="flex justify-between items-start p-2">
                            <div className="flex-1 mr-4">
                              {revealedSentences.includes(index) ? (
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
                            {revealedSentences.includes(index) && (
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
        originals={transcript.map((item) => item.transcript)}
        onClose={closeSentenceInsight}
      />
    </>
  );
};

export default forwardRef(VideoMain);
