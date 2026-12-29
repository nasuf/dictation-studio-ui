import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { Dropdown, Layout, message, Modal, Spin } from "antd";
import { Route, Routes, useLocation, useNavigate } from "react-router-dom";
import {
  CloudUploadOutlined,
  LoadingOutlined,
  ArrowLeftOutlined,
  BarChartOutlined,
  BookOutlined,
  FileTextOutlined,
  ReloadOutlined,
  ExclamationCircleOutlined,
  RedoOutlined,
  CheckCircleOutlined,
  CheckOutlined,
  DownOutlined,
  UnorderedListOutlined,
} from "@ant-design/icons";
import { useDispatch, useSelector } from "react-redux";
import { store, RootState } from "@/redux/store";
import { resetNavigation, setLanguageChosen, setSelectedLanguage } from "@/redux/navigationSlice";
import AppSider from "@/components/Sider";
import AppRail from "@/components/AppRail";
import type { SummaryButtonState, VideoMainRef } from "@/components/dictation/video/VideoMain";
import ChannelList from "@/components/dictation/video/ChannelList";
import VideoList from "@/components/dictation/video/VideoList";
import { useTranslation } from "react-i18next";
import AccountGate from "@/components/AccountGate";
import { OpenReportsContext } from "@/hooks/useOpenReports";
import { REPORTS_PATH } from "@/utils/reportBadge";
import { COMPONENT_STYLE } from "@/utils/const";
import VocabularyModal from "@/components/dictation/video/VocabularyModal";
import VideoErrorReportModal from "@/components/dictation/video/VideoErrorReportModal";
import SettingsModal from "@/components/dictation/video/SettingsModal";
import { api } from "@/api/api";
import { setIsLoginModalVisible, setMissedWords, updateDictationConfig } from "@/redux/userSlice";
import { isLearningLanguage, rememberLearningLanguage, savedLearningLanguage } from "@/utils/learningLanguage";
import { afterMistake, hadListenOn } from "@/utils/afterMistake";
import LanguageChooser from "@/components/dictation/video/LanguageChooser";
import { clearVideoCache, setCachedChannels } from "@/redux/videoCacheSlice";
import { DEFAULT_LANGUAGE, LANGUAGES, VISIBILITY_OPTIONS } from "@/utils/const";
import { Channel } from "@/utils/type";
import AdminScope from "@/components/admin/AdminScope";
import RandomVideoModal from "@/components/RandomVideoModal";
import SignInGate from "@/components/dictation/video/SignInGate";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { lazyWithReload } from "@/utils/lazyWithReload";

// Loaded when their page is opened, so a visitor doesn't download the admin pages and their charts
const loadVideoMain = () => import("@/components/dictation/video/VideoMain");
const VideoMain = lazy(loadVideoMain);
const Word = lazy(() => import("@/components/dictation/word/WordMain").then(({ Word }) => ({ default: Word })));
const UpgradePlan = lazy(() => import("@/components/profile/UpgradePlan").then(({ UpgradePlan }) => ({ default: UpgradePlan })));
const ChannelManagement = lazy(() => import("@/components/admin/ChannelManagement"));
const VideoManagement = lazy(() => import("@/components/admin/VideoManagement"));
const AdminPortal = lazy(() => import("@/components/admin/AdminPortal"));
const UserManagement = lazy(() => import("@/components/admin/UserManagement"));
const UserProgress = lazy(() => import("@/components/profile/Progress"));
const ListeningReports = lazyWithReload(() => import("@/components/profile/ListeningReports"));
const Information = lazy(() => import("@/components/profile/Information"));
const ChannelRecommendation = lazy(() => import("@/components/profile/ChannelRecommendation"));
const Feedback = lazy(() => import("@/components/profile/Feedback"));
const FeedbackManagement = lazy(() => import("@/components/admin/FeedbackManagement"));
const VideoErrorReportManagement = lazy(() => import("@/components/admin/VideoErrorReportManagement"));
const BillingManagement = lazy(() => import("@/components/admin/BillingManagement"));
const ListeningEffect = lazy(() => import("@/components/admin/ListeningEffect"));
const GuideReset = lazy(() => import("@/components/admin/GuideReset"));
const Visitors = lazy(() => import("@/components/admin/Visitors"));
const UserVideoErrorReports = lazy(() => import("@/components/profile/VideoErrorReports"));
const Reward = lazy(() => import("@/components/profile/Reward"));
const Radio = lazy(() => import("@/components/dictation/radio/RadioMain"));

const DEFAULT_SHORTCUTS = { repeat: "Tab", prev: "ControlLeft", next: "Enter" };

const { Content } = Layout;

interface AppContentProps {
  siderCollapsed?: boolean;
  setSiderCollapsed?: (collapsed: boolean) => void;
  // The user's saved interface language
  language?: string;
}

const AppContent: React.FC<AppContentProps> = ({
  siderCollapsed: propSiderCollapsed,
  setSiderCollapsed: propSetSiderCollapsed,
  language = DEFAULT_LANGUAGE,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();

  // Extract video information from URL for error reporting
  const pathParts = location.pathname.split("/");
  const currentChannelId = pathParts[3]; // /dictation/video/channelId/videoId
  const currentVideoId = pathParts[4];
  const [currentVideoTitle, setCurrentVideoTitle] = useState("");
  const [currentChannelName, setCurrentChannelName] = useState("");
  const videoMainRef = useRef<VideoMainRef>(null);
  const [summaryState, setSummaryState] = useState<SummaryButtonState>({ available: false, viewed: false, early: false });
  const { t } = useTranslation();
  const isDictationStarted = useSelector(
    (state: RootState) => state.user.isDictationStarted
  );
  const isSavingProgress = useSelector(
    (state: RootState) => state.user.isSavingProgress
  );
  const [isVocabularyModalVisible, setIsVocabularyModalVisible] =
    useState(false);
  const [isVideoErrorReportModalVisible, setIsVideoErrorReportModalVisible] =
    useState(false);
  const [isSettingsModalVisible, setIsSettingsModalVisible] = useState(false);
  const [isRandomVideoModalVisible, setIsRandomVideoModalVisible] = useState(false);
  const [isWordEditing, setIsWordEditing] = useState(false);
  const [wordsToDelete, setWordsToDelete] = useState<Set<string>>(new Set());
  const [shouldResetWords, setShouldResetWords] = useState(false);
  const [isSavingWords, setIsSavingWords] = useState(false);
  
  // Video list state for status filtering
  const [progressFilter, setProgressFilter] = useState('all');
  // Counted from what the list page loaded for this channel (it keeps the cache fresh), so a click
  // on a channel asks the server once, not twice
  const cachedChannelVideos = useSelector((state: RootState) => state.videoCache.channelVideos);
  const videoStatusCounts = useMemo(() => {
    const counts = { completed: 0, in_progress: 0, not_started: 0 };
    const cached = currentChannelId ? cachedChannelVideos[currentChannelId] : undefined;
    cached?.videos.forEach((video) => {
      const videoProgress = cached.progress[video.video_id] || 0;
      if (videoProgress >= 100) counts.completed++;
      else if (videoProgress > 0) counts.in_progress++;
      else counts.not_started++;
    });
    return counts;
  }, [cachedChannelVideos, currentChannelId]);
  
  // Use props if provided, otherwise fallback to local state
  const [localSiderCollapsed, setLocalSiderCollapsed] = useState(false);
  
  const siderCollapsed = propSiderCollapsed !== undefined ? propSiderCollapsed : localSiderCollapsed;
  const setSiderCollapsed = propSetSiderCollapsed || setLocalSiderCollapsed;

  // 检测当前是否是VideoMain页面，并设置默认的Sider状态
  useEffect(() => {
    const pathSegments = location.pathname.split("/");
    const isVideoMainPage = pathSegments.length === 5 && 
                            pathSegments[1] === "dictation" && 
                            pathSegments[2] === "video" && 
                            pathSegments[3] && // channelId exists
                            pathSegments[4]; // videoId exists
    
    // 如果是VideoMain页面，默认隐藏Sider；其他页面默认显示
    if (propSetSiderCollapsed === undefined) {
      setLocalSiderCollapsed(Boolean(isVideoMainPage));
    }
  }, [location.pathname, propSiderCollapsed]);

  // 频道列表状态
  const [allChannels, setAllChannels] = useState<Channel[]>([]);
  const [filteredChannels, setFilteredChannels] = useState<Channel[]>([]);
  const [isLoadingChannels, setIsLoadingChannels] = useState(false);

  // 从Redux中获取当前选择的语言
  const selectedLanguage = useSelector(
    (state: RootState) => state.navigation.selectedLanguage
  );

  const hasChosenLanguage = useSelector((state: RootState) => state.navigation.languageChosen);
  const isRestoring = useSelector((state: RootState) => state.user.authStatus === "restoring");

  // 从Redux中获取用户信息
  const userInfo = useSelector((state: RootState) => state.user.userInfo);

  // Channels once loaded, kept here in Redux so coming back to this page shows them at once
  const cachedChannels = useSelector((state: RootState) => state.videoCache.channels);
  // Signed-out visitors may browse the video lists; opening a video asks them to sign in
  const isSignedOut = useSelector((state: RootState) => state.user.authStatus === "anonymous");
  const signIn = () => dispatch(setIsLoginModalVisible(true));
  const progressPage = (
    <AccountGate icon={<BarChartOutlined />} title={t("progress")} description={t("progressGuest")} signIn={signIn}>
      <UserProgress />
    </AccountGate>
  );
  const openRandomVideo = () =>
    isSignedOut ? dispatch(setIsLoginModalVisible(true)) : setIsRandomVideoModalVisible(true);
  // The settings modal reads these straight from the store: values read through the video's
  // ref during this render are one change behind
  const dictationConfig = userInfo?.dictation_config;

  const isChannelListPage =
    location.pathname === "/" ||
    location.pathname === "/dictation" ||
    location.pathname === "/dictation/video";

  const isVideoListPage =
    location.pathname.includes("/dictation/video/") &&
    location.pathname.split("/").length === 4;

  const isProfilePage = location.pathname.startsWith("/profile");

  const isVideoPage =
    location.pathname.includes("/dictation/video/") &&
    location.pathname.split("/").length > 4;

  const isWordPage = location.pathname === "/dictation/word";

  // The progress page draws its own channel list, whose selected row glows past its left edge
  const isProgressPage = location.pathname === "/dictation/progress";

  // On tablet widths the side list (videos, channels, profile sub-nav) opens over the page
  // from a button instead of sitting beside it. The dictation page needs room up to 1280px.
  const isLargeScreen = useMediaQuery("(min-width: 1024px)");
  const isWideScreen = useMediaQuery("(min-width: 1280px)");
  const hasSideList =
    isVideoPage || isVideoListPage || isProfilePage || location.pathname.startsWith("/admin");
  const sideListOverlay =
    hasSideList && (isVideoPage ? !isWideScreen : !isLargeScreen);

  // The list beside the page (channels, videos, profile sub-nav) stays open on desktop
  // whatever the rail is doing; only small screens hide it
  useEffect(() => {
    setSiderCollapsed(sideListOverlay);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, sideListOverlay]);


  // 获取所有频道数据: already loaded channels show at once; only the first load shows a spinner
  const fetchAllChannels = async () => {
    if (!allChannels.length) setIsLoadingChannels(true);
    try {
      const response = await api.getChannels(
        VISIBILITY_OPTIONS.Public,
        LANGUAGES.All
      );
      setAllChannels(response.data);
      filterChannelsByLanguage(response.data, selectedLanguage);
      
      // Kept in Redux for this page and the sidebar
      dispatch(setCachedChannels(response.data));
    } catch (error) {
      console.error("Error fetching channels:", error);
    } finally {
      setIsLoadingChannels(false);
    }
  };

  // 根据语言过滤频道
  const filterChannelsByLanguage = (channels: Channel[], language: string) => {
    if (language === LANGUAGES.All) {
      setFilteredChannels(channels);
    } else {
      const filtered = channels.filter(
        (channel) => channel.language === language
      );
      setFilteredChannels(filtered);
    }
  };

  // Signing out drops what this account loaded
  useEffect(() => {
    if (!userInfo) dispatch(clearVideoCache());
  }, [dispatch, userInfo]);

  useEffect(() => {
    const pathParts = location.pathname.split("/");
    if (pathParts[1] !== "dictation" || pathParts[2] !== "video") {
      dispatch(resetNavigation());
    }

    // 如果是频道列表页面，加载频道数据
    if (isChannelListPage) {
      fetchAllChannels();
    }

    // 如果是视频页面，获取视频标题和频道名称用于错误报告
    if (isVideoPage && currentChannelId && currentVideoId) {
      fetchVideoTitle();
      fetchChannelName();
    }

  }, [
    location.pathname,
    dispatch,
    isChannelListPage,
    isVideoPage,
    isVideoListPage,
    currentChannelId,
    currentVideoId,
  ]);

  // 获取视频标题
  const fetchVideoTitle = async () => {
    try {
      const response = await api.getVideoTranscript(
        currentChannelId,
        currentVideoId
      );
      setCurrentVideoTitle(response.data.title || "");
    } catch (error) {
      // A video not yet opened on the quota: the server sends its title without the transcript
      const title = (error as { response?: { data?: { title?: string } } })?.response?.data?.title;
      if (title) setCurrentVideoTitle(title);
      else console.error("Error fetching video title:", error);
    }
  };

  // 获取频道名称
  const fetchChannelName = async () => {
    try {
      const response = await api.getChannels("all", "all");
      const channel = response.data.find(
        (ch: Channel) => ch.id === currentChannelId
      );
      if (channel && channel.name) {
        setCurrentChannelName(channel.name);
      }
    } catch (error) {
      console.error("Error fetching channel name:", error);
    }
  };

  useEffect(() => {
    if (cachedChannels) setAllChannels(cachedChannels);
  }, [cachedChannels]);

  useEffect(() => {
    if (allChannels.length > 0) {
      filterChannelsByLanguage(allChannels, selectedLanguage);
    }
  }, [selectedLanguage, allChannels]);

  const handleSaveProgress = () => {
    if (videoMainRef.current) {
      videoMainRef.current.saveProgress();
    }
  };

  const openReports = () => {
    if (location.pathname === REPORTS_PATH) return;
    if (isVideoPage) void videoMainRef.current?.saveProgressOnExit();
    navigate(REPORTS_PATH);
  };

  const handleResetProgress = () => {
    if (!videoMainRef.current) return;
    Modal.confirm({
      title: t("resetProgress"),
      content: t("resetProgressConfirm"),
      okText: t("resetProgress"),
      cancelText: t("cancel"),
      okButtonProps: { danger: true },
      onOk() {
        videoMainRef.current?.resetProgress();
      },
    });
  };

  const showVocabularyModal = () => {
    if (videoMainRef.current) {
      setIsVocabularyModalVisible(true);
    }
  };

  const handleGoBack = async () => {
    // if is video page, save progress
    if (isVideoPage && videoMainRef.current) {
      try {
        await videoMainRef.current.saveProgressOnExit();
        console.log("Progress saved before navigation");
      } catch (error) {
        console.error("Failed to save progress before navigation:", error);
      }
    }
    navigate(-1);
  };

  const handleDeleteMissedWords = async () => {
    try {
      setIsSavingWords(true);

      // 获取当前Redux中的missed_words
      const currentMissedWords = userInfo?.missed_words || {};

      // 创建一个新的对象来存储更新后的missed_words
      const updatedMissedWords = { ...currentMissedWords };

      // 从所有语言类别中删除选中的单词
      Array.from(wordsToDelete).forEach((word) => {
        Object.keys(updatedMissedWords).forEach((lang) => {
          if (updatedMissedWords[lang]) {
            updatedMissedWords[lang] = updatedMissedWords[lang].filter(
              (w: string) => w !== word
            );
          }
        });
      });

      // 调用API删除单词
      await api.deleteMissedWords(Array.from(wordsToDelete));
      message.success(t("wordsDeletedSuccess"));

      // 直接使用我们更新的missed_words数据更新Redux
      dispatch(setMissedWords(updatedMissedWords));

      setWordsToDelete(new Set());
      setIsWordEditing(false);
    } catch (error) {
      console.error("Error deleting words:", error);
      message.error(t("wordsDeleteFailed"));
    } finally {
      setIsSavingWords(false);
    }
  };

  const handleMissedWordCancelDelete = () => {
    setWordsToDelete(new Set());
    setIsWordEditing(false);
    setShouldResetWords(true);
    setTimeout(() => {
      setShouldResetWords(false);
    }, 0);
  };

  const handleLanguageChange = (value: string) => {
    dispatch(setSelectedLanguage(value));
    rememberLearningLanguage(value);
    dispatch(setLanguageChosen(true));
    if (!userInfo) return;
    dispatch(updateDictationConfig({ learning_language: value }));
    // Kept on this device in any case
    void api.saveUserConfig({ dictation_config: { learning_language: value } }).catch(() => undefined);
  };

  // Someone looking through the videos opens one next: have its page ready
  useEffect(() => {
    if (!isChannelListPage && !isVideoListPage) return;
    const timer = setTimeout(() => void loadVideoMain().catch(() => undefined), 2000);
    return () => clearTimeout(timer);
  }, [isChannelListPage, isVideoListPage]);

  // The account's choice counts on every device. One made before signing in goes to the account.
  const accountEmail = userInfo?.email;
  useEffect(() => {
    if (!accountEmail) return;
    const kept = store.getState().user.userInfo?.dictation_config?.learning_language;
    if (isLearningLanguage(kept)) {
      dispatch(setSelectedLanguage(kept));
      rememberLearningLanguage(kept);
      dispatch(setLanguageChosen(true));
      return;
    }
    const here = savedLearningLanguage();
    if (!here) return;
    dispatch(updateDictationConfig({ learning_language: here }));
    void api.saveUserConfig({ dictation_config: { learning_language: here } }).catch(() => undefined);
  }, [accountEmail, dispatch]);

  const languageOptions = [
    { label: t("allLanguages"), value: LANGUAGES.All },
    { label: "English", value: LANGUAGES.English },
    { label: "中文", value: LANGUAGES.Chinese },
    { label: "日本語", value: LANGUAGES.Japanese },
    { label: "한국어", value: LANGUAGES.Korean },
    { label: "Deutsch", value: LANGUAGES.German },
    { label: "Español", value: LANGUAGES.Spanish },
    { label: "Français", value: LANGUAGES.French },
  ];

  // Same glass menu as the sidebar's interface-language dropdown
  const languageDropdown = (triggerClassName: string) => (
    <Dropdown
      trigger={["click"]}
      placement="bottomRight"
      rootClassName="rail-dropdown"
      // This menu is tall enough that the shared scaleY entrance motion looks like a wobble.
      // Open it at its final geometry so the trigger and menu stay visually stable.
      transitionName=""
      menu={{
        selectedKeys: [selectedLanguage],
        onClick: ({ key }) => handleLanguageChange(key),
        items: languageOptions.map((option) => ({
          key: option.value,
          label: (
            <span className="flex items-center justify-between gap-6">
              {option.label}
              {selectedLanguage === option.value && <CheckOutlined className="text-indigo-500" />}
            </span>
          ),
        })),
      }}
    >
      <button type="button" className={triggerClassName}>
        <span>{languageOptions.find((option) => option.value === selectedLanguage)?.label ?? t("allLanguages")}</span>
        <DownOutlined className="text-[10px] opacity-60" />
      </button>
    </Dropdown>
  );

  return (
    <div className="h-full flex overflow-hidden">
      <div className="hidden md:flex relative z-10 h-full">
        <AppRail
          language={language}
          showLoginModal={() => dispatch(setIsLoginModalVisible(true))}
          onOpenReports={openReports}
          compact={isVideoPage || isProfilePage || !isLargeScreen}
        />
      </div>
      <div className={`app-main flex-1 min-w-0 h-full flex flex-col overflow-hidden ${isVideoPage ? "app-main-video" : ""}`}>
      <div className="flex-shrink-0 p-6">
        <div className={`flex justify-between gap-4 ${isVideoPage ? "flex-row items-center" : "flex-col lg:flex-row items-start lg:items-center"}`}>
          <div className="flex items-center gap-2 w-full md:w-auto">
            {sideListOverlay && (
              <button
                onClick={() => setSiderCollapsed(!siderCollapsed)}
                className="glass-btn !px-3"
                title={t("toggleSidebar")}
                aria-label={t("toggleSidebar")}
              >
                <UnorderedListOutlined />
              </button>
            )}
            <button
              onClick={handleGoBack}
              className="group glass-btn flex whitespace-nowrap"
            >
              <ArrowLeftOutlined className="mr-2 transition-transform duration-300 group-hover:-translate-x-0.5" />
              <span>{t("goBack")}</span>
            </button>

          </div>

          <div className="flex flex-col lg:flex-row items-end lg:items-center gap-4 w-full lg:w-auto ml-auto">
            {isWordPage && isWordEditing && (
              <div className="flex gap-2 w-full md:w-auto">
                <button
                  onClick={handleMissedWordCancelDelete}
                  className="flex-1 md:flex-none flex items-center justify-center px-4 py-2 bg-gray-500 text-white shadow-md rounded-md hover:bg-gray-600 transition-colors duration-300 focus:outline-none focus:ring-2 focus:ring-gray-600 focus:ring-opacity-50
                  dark:bg-gray-700 dark:text-white dark:hover:bg-gray-600"
                >
                  {t("cancel")}
                </button>
                <button
                  onClick={handleDeleteMissedWords}
                  disabled={wordsToDelete.size === 0 || isSavingWords}
                  className="flex-1 md:flex-none flex items-center justify-center px-4 py-2 bg-blue-500 text-white shadow-md rounded-md hover:bg-blue-600 transition-colors duration-300 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-opacity-50
                  dark:bg-blue-700 dark:text-white dark:hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSavingWords ? <LoadingOutlined className="mr-2" /> : null}
                  {t("submit")}
                </button>
              </div>
            )}

            {/* 语言选择器和随机视频按钮; the word page filters the learner's own words */}
            {(isChannelListPage || (isWordPage && !isSignedOut)) && (
              <div className="flex items-center gap-3 whitespace-nowrap">
                <span className="text-gray-600 dark:text-gray-300 text-sm lg:text-base flex-shrink-0">
                  {t("dictationLanguage")}:
                </span>
                {languageDropdown("glass-btn !h-[38px] !py-0 min-w-[150px] justify-between gap-3")}
                {/* 随机视频按钮 */}
                <button
                  onClick={openRandomVideo}
                  className="group glass-btn glass-btn-accent !h-[38px] !py-0"
                  title={t("randomDictation")}
                >
                  <RedoOutlined className="mr-2 transition-transform duration-500 group-hover:rotate-180" />
                  <span>{t("randomDictation")}</span>
                </button>
              </div>
            )}

            {/* Video Status Filter Tabs */}
            {isVideoListPage && (
              <div className="w-full flex justify-center md:justify-end">
                <div>
                  <div className="flex gap-3">
                    <button
                      onClick={() => setProgressFilter(progressFilter === 'completed' ? 'all' : 'completed')}
                      className={`flex flex-col items-center px-3 py-2 text-xs font-medium rounded-lg transition-all duration-200 min-w-[60px] min-h-[50px] ${
                        progressFilter === 'completed'
                          ? 'bg-blue-500 text-white shadow-sm border-2 border-blue-600'
                          : videoStatusCounts.completed > 0
                            ? 'bg-blue-50/50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 border border-blue-200/60 dark:border-blue-800/60 hover:bg-blue-100/70 dark:hover:bg-blue-900/50'
                            : 'bg-gray-100/50 dark:bg-gray-700/50 text-gray-400 dark:text-gray-500 border border-gray-300/30 dark:border-gray-600/30'
                      }`}
                      disabled={videoStatusCounts.completed === 0}
                    >
                      <span className="font-semibold text-base leading-none">{videoStatusCounts.completed}</span>
                      <span className="text-[11px] mt-1 leading-none">{t('done')}</span>
                    </button>
                    <button
                      onClick={() => setProgressFilter(progressFilter === 'in_progress' ? 'all' : 'in_progress')}
                      className={`flex flex-col items-center px-3 py-2 text-xs font-medium rounded-lg transition-all duration-200 min-w-[60px] min-h-[50px] ${
                        progressFilter === 'in_progress'
                          ? 'bg-orange-500 text-white shadow-sm border-2 border-orange-600'
                          : videoStatusCounts.in_progress > 0
                            ? 'bg-orange-50/50 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 border border-orange-200/60 dark:border-orange-800/60 hover:bg-orange-100/70 dark:hover:bg-orange-900/50'
                            : 'bg-gray-100/50 dark:bg-gray-700/50 text-gray-400 dark:text-gray-500 border border-gray-300/30 dark:border-gray-600/30'
                      }`}
                      disabled={videoStatusCounts.in_progress === 0}
                    >
                      <span className="font-semibold text-base leading-none">{videoStatusCounts.in_progress}</span>
                      <span className="text-[11px] mt-1 leading-none">{t('inProgress')}</span>
                    </button>
                    <button
                      onClick={() => setProgressFilter(progressFilter === 'not_started' ? 'all' : 'not_started')}
                      className={`flex flex-col items-center px-3 py-2 text-xs font-medium rounded-lg transition-all duration-200 min-w-[60px] min-h-[50px] ${
                        progressFilter === 'not_started'
                          ? 'bg-gray-500 text-white shadow-sm border-2 border-gray-600'
                          : videoStatusCounts.not_started > 0
                            ? 'bg-gray-50/50 dark:bg-gray-700/50 text-gray-600 dark:text-gray-400 border border-gray-300/60 dark:border-gray-600/60 hover:bg-gray-100/70 dark:hover:bg-gray-600/50'
                            : 'bg-gray-100/50 dark:bg-gray-700/50 text-gray-400 dark:text-gray-500 border border-gray-300/30 dark:border-gray-600/30'
                      }`}
                      disabled={videoStatusCounts.not_started === 0}
                    >
                      <span className="font-semibold text-base leading-none">{videoStatusCounts.not_started}</span>
                      <span className="text-[11px] mt-1 leading-none">{t('notStarted')}</span>
                    </button>
                    <button
                      onClick={() => setProgressFilter('all')}
                      className={`flex flex-col items-center px-3 py-2 text-xs font-medium rounded-lg transition-all duration-200 min-w-[60px] min-h-[50px] ${
                        progressFilter === 'all'
                          ? 'bg-blue-600 text-white shadow-sm border-2 border-blue-700'
                          : 'bg-blue-50/50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 border border-blue-200/60 dark:border-blue-800/60 hover:bg-blue-100/70 dark:hover:bg-blue-900/50'
                      }`}
                    >
                      <span className="font-semibold text-base leading-none">{videoStatusCounts.completed + videoStatusCounts.in_progress + videoStatusCounts.not_started}</span>
                      <span className="text-[11px] mt-1 leading-none">{t('all')}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {isVideoPage && !isSignedOut && (
              <div className="flex flex-row gap-2 lg:gap-4 w-auto button-container">
                {/* Mobile: Icon-only buttons, Desktop: Full buttons */}
                <button
                  onClick={() => setIsVideoErrorReportModalVisible(true)}
                  className="glass-btn !p-2 lg:!px-4 lg:!py-2 text-red-600 dark:text-red-400 disabled:opacity-50 disabled:cursor-not-allowed"
                  title={t("reportError")}
                >
                  <ExclamationCircleOutlined className="lg:mr-2" />
                  <span className="hidden lg:inline">{t("reportError")}</span>
                </button>
                <button
                  data-guide="vocabulary"
                  onClick={showVocabularyModal}
                  disabled={!isDictationStarted}
                  className="glass-btn !p-2 lg:!px-4 lg:!py-2 text-purple-600 dark:text-purple-300 disabled:opacity-50 disabled:cursor-not-allowed"
                  title={t("videoVocabulary")}
                >
                  <BookOutlined className="lg:mr-2" />
                  <span className="hidden lg:inline">{t("videoVocabulary")}</span>
                </button>
                <button
                  onClick={handleResetProgress}
                  disabled={!isDictationStarted}
                  className="glass-btn !p-2 lg:!px-4 lg:!py-2 text-amber-600 dark:text-amber-400 disabled:opacity-50 disabled:cursor-not-allowed"
                  title={t("resetProgress")}
                >
                  <ReloadOutlined className="lg:mr-2" />
                  <span className="hidden lg:inline">{t("resetProgress")}</span>
                </button>
                <button
                  onClick={handleSaveProgress}
                  disabled={!isDictationStarted}
                  className="glass-btn !p-2 lg:!px-4 lg:!py-2 text-emerald-600 dark:text-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed"
                  title={t("saveProgressBtnText")}
                >
                  {isSavingProgress ? (
                    <LoadingOutlined className="lg:mr-2" />
                  ) : (
                    <CloudUploadOutlined className="lg:mr-2" />
                  )}
                  <span className="hidden lg:inline">
                    {t("saveProgressBtnText")}
                  </span>
                </button>
                <button
                  data-guide="summary"
                  onClick={() => videoMainRef.current?.openSummary()}
                  disabled={!summaryState.available}
                  className="glass-btn glass-btn-accent !p-2 lg:!px-4 lg:!py-2 disabled:opacity-50 disabled:cursor-not-allowed"
                  title={summaryState.available ? undefined : t("summaryFromTen")}
                >
                  <CheckCircleOutlined className="lg:mr-2" />
                  <span className="hidden lg:inline">
                    {t(summaryState.early ? "earlySummary" : summaryState.viewed ? "viewSummary" : "finishAndSummarize")}
                  </span>
                </button>
                <button
                  data-guide="settings"
                  onClick={() => setIsSettingsModalVisible(true)}
                  className="glass-btn !p-2 lg:!px-4 lg:!py-2 text-gray-700 dark:text-gray-200 disabled:opacity-50 disabled:cursor-not-allowed"
                  title={t("playerSettings")}
                >
                  <svg className="w-4 h-4 lg:mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  <span className="hidden lg:inline">{t("settings")}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="flex-grow overflow-hidden mx-2 sm:mx-4 md:mx-0 md:px-6 mb-2 sm:mb-4 md:mb-6">
        <Layout className="relative h-full bg-transparent">
          <AppSider collapsed={siderCollapsed} onCollapse={setSiderCollapsed} overlay={sideListOverlay} />
          {sideListOverlay && !siderCollapsed && (
            <div className="absolute inset-0 z-30" onClick={() => setSiderCollapsed(true)} aria-hidden />
          )}
          {/* The channel list scrolls in its own container, which reaches past this edge (see ChannelList) */}
          <Content className={`${isProgressPage || isChannelListPage ? "overflow-visible" : "overflow-hidden"} bg-transparent custom-scrollbar`}>
            <OpenReportsContext.Provider value={openReports}>
            <Suspense fallback={<div className="grid h-full place-items-center"><Spin size="large" /></div>}>
            <Routes>
              <Route
                path="/"
                element={
                  <ChannelList
                    channels={filteredChannels}
                    isLoading={isLoadingChannels}
                  />
                }
              />
              <Route
                path="/dictation"
                element={
                  <ChannelList
                    channels={filteredChannels}
                    isLoading={isLoadingChannels}
                  />
                }
              />
              <Route
                path="/dictation/video"
                element={
                  <ChannelList
                    channels={filteredChannels}
                    isLoading={isLoadingChannels}
                  />
                }
              />
              <Route path="/dictation/progress" element={progressPage} />
              <Route
                path={REPORTS_PATH}
                element={
                  <AccountGate icon={<FileTextOutlined />} title={t("listeningReports")} description={t("reportGuest")} signIn={signIn}>
                    <ListeningReports />
                  </AccountGate>
                }
              />
              <Route
                path="/dictation/video/:channelId"
                element={<VideoList progressFilter={progressFilter} />}
              />
              <Route
                path="/dictation/video/:channelId/:videoId"
                element={
                  isSignedOut ? (
                    <SignInGate />
                  ) : (
                    <VideoMain ref={videoMainRef} onComplete={() => {}} onSummaryStateChange={setSummaryState} />
                  )
                }
              />
              <Route
                path="/dictation/word"
                element={
                  <AccountGate icon={<BookOutlined />} title={t("wordCollection")} description={t("wordCollectionGuest")} signIn={signIn}>
                    <Word
                      style={COMPONENT_STYLE}
                      onEditingChange={setIsWordEditing}
                      onWordsToDeleteChange={setWordsToDelete}
                      shouldReset={shouldResetWords}
                    />
                  </AccountGate>
                }
              />
              <Route path="/collection/video" element={<div>文章收藏</div>} />
              <Route path="/collection/word" element={<div>单词收藏</div>} />
              <Route
                path="/radio"
                element={<Radio style={COMPONENT_STYLE} />}
              />
              <Route path="/admin/portal" element={<AdminScope><AdminPortal /></AdminScope>} />
              <Route path="/admin/channel" element={<AdminScope><ChannelManagement /></AdminScope>} />
              <Route path="/admin/video" element={<AdminScope><VideoManagement /></AdminScope>} />
              <Route path="/admin/user" element={<AdminScope><UserManagement /></AdminScope>} />
              <Route path="/admin/feedback" element={<AdminScope><FeedbackManagement /></AdminScope>} />
              <Route path="/admin/listening" element={<AdminScope><ListeningEffect /></AdminScope>} />
              <Route path="/admin/visitors" element={<AdminScope><Visitors /></AdminScope>} />
              <Route path="/admin/guide" element={<AdminScope><GuideReset /></AdminScope>} />
              <Route path="/admin/billing" element={<AdminScope><BillingManagement /></AdminScope>} />
              <Route
                path="/admin/video-error-reports"
                element={<AdminScope><VideoErrorReportManagement /></AdminScope>}
              />
              <Route path="/profile" element={<Information />} />
              <Route path="/profile/information" element={<Information />} />
              <Route path="/profile/progress" element={progressPage} />
              <Route path="/profile/upgrade-plan" element={<UpgradePlan />} />
              <Route
                path="/profile/channel-recommendation"
                element={<ChannelRecommendation />}
              />
              <Route path="/profile/feedback" element={<Feedback />} />
              <Route
                path="/profile/video-error-reports"
                element={<UserVideoErrorReports />}
              />
              <Route path="/profile/reward-developer" element={<Reward />} />
            </Routes>
            </Suspense>
            </OpenReportsContext.Provider>
          </Content>
        </Layout>
      </div>
      </div>
      <VocabularyModal
        visible={isVocabularyModalVisible}
        onClose={() => setIsVocabularyModalVisible(false)}
        videoMainRef={videoMainRef}
      />
      {isVideoPage && currentChannelId && currentVideoId && (
        <VideoErrorReportModal
          visible={isVideoErrorReportModalVisible}
          onClose={() => setIsVideoErrorReportModalVisible(false)}
          channelId={currentChannelId}
          videoId={currentVideoId}
          videoTitle={currentVideoTitle}
          channelName={currentChannelName}
        />
      )}
      {isVideoPage && videoMainRef.current && (
        <SettingsModal
          visible={isSettingsModalVisible}
          onClose={() => setIsSettingsModalVisible(false)}
          playbackSpeed={dictationConfig?.playback_speed || 1}
          onMistake={afterMistake(dictationConfig, hadListenOn())}
          autoRepeat={dictationConfig?.auto_repeat || 0}
          shortcuts={dictationConfig?.shortcuts || DEFAULT_SHORTCUTS}
          handleSpeedChange={(speed) => videoMainRef.current?.updateSpeedSetting(speed)}
          handleAutoRepeatChange={(repeat) => videoMainRef.current?.updateAutoRepeatSetting(repeat)}
          onShowGuide={() => videoMainRef.current?.startGuide()}
        />
      )}
      {isChannelListPage && !hasChosenLanguage && !isRestoring && allChannels.length > 0 && (
        <LanguageChooser channels={allChannels} onPick={handleLanguageChange} />
      )}
      <RandomVideoModal
        visible={isRandomVideoModalVisible}
        onCancel={() => setIsRandomVideoModalVisible(false)}
      />
    </div>
  );
};

export default AppContent;
