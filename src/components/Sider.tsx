import { Menu } from "antd";
import Sider from "antd/es/layout/Sider";
import React, { useEffect, useState, useMemo, useCallback } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useSelector, useDispatch } from "react-redux";
import { RootState } from "@/redux/store";
import { setChannelData } from "@/redux/videoProgressSlice";
import { MenuItem, Channel, Video } from "@/utils/type";
import { api } from "@/api/api";
import { VISIBILITY_OPTIONS, LANGUAGES } from "@/utils/const";
import {
  BarChartOutlined,
  BookOutlined,
  CrownOutlined,
  ExclamationCircleOutlined,
  HeartOutlined,
  IdcardOutlined,
  MessageOutlined,
  PlaySquareOutlined,
  SearchOutlined,
  StarOutlined,
  TeamOutlined,
  VideoCameraOutlined,
  YoutubeOutlined,
} from "@ant-design/icons";

// Scrolling text component for truncated content
interface ScrollingTextProps {
  text: string;
  className?: string;
  title?: string;
  // The selected item reveals its full title once without the user having to hover
  autoScroll?: boolean;
}

// A title too long for the sidebar. The selected one scrolls to its end once, so the user can
// read the video they are on; any title scrolls while hovered. Nothing loops.
const ScrollingText: React.FC<ScrollingTextProps> = ({ text, className = "", title, autoScroll = false }) => {
  const [shift, setShift] = useState(0);
  const textRef = React.useRef<HTMLDivElement>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const overflow = () => {
    const overflowBy = (textRef.current?.scrollWidth ?? 0) - (containerRef.current?.clientWidth ?? 0);
    return overflowBy > 2 ? overflowBy : 0;
  };

  // The selected item scrolls once, shortly after it becomes selected, then stays put
  useEffect(() => {
    if (!autoScroll) {
      setShift(0);
      return;
    }
    const start = window.setTimeout(() => setShift(overflow()), 700);
    return () => window.clearTimeout(start);
  }, [autoScroll, text]);

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden ${className}`}
      onMouseEnter={() => setShift(overflow())}
      onMouseLeave={() => setShift(0)}
      title={title || text}
    >
      <div
        ref={textRef}
        className="whitespace-nowrap transition-transform ease-linear"
        // A steady reading pace (about 45px a second) however long the title is
        style={{
          transform: `translateX(-${shift}px)`,
          transitionDuration: shift ? `${Math.max(1500, (shift / 45) * 1000)}ms` : "400ms",
          transitionDelay: shift ? "250ms" : "0ms",
        }}
      >
        {text}
      </div>
    </div>
  );
};

interface AppSiderProps {
  collapsed?: boolean;
  onCollapse?: (collapsed: boolean) => void;
}

const AppSider: React.FC<AppSiderProps> = ({
  collapsed = false,
  onCollapse,
}) => {
  const location = useLocation();
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const userInfo = useSelector((state: RootState) => state.user.userInfo);
  const videoProgressState = useSelector((state: RootState) => state.videoProgress);
  const [siderItems, setSiderItems] = useState<MenuItem[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [isMobile, setIsMobile] = useState(false);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [videos, setVideos] = useState<Video[]>([]);
  const [isChannelListMode, setIsChannelListMode] = useState(false);
  const [isVideoListMode, setIsVideoListMode] = useState(false);
  const [isLoadingChannels, setIsLoadingChannels] = useState(false);
  const [isLoadingVideos, setIsLoadingVideos] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const [userIsScrolling, setUserIsScrolling] = useState(false);
  const [hasAutoScrolledOnce, setHasAutoScrolledOnce] = useState(false);
  const scrollTimeoutRef = React.useRef<NodeJS.Timeout | null>(null);
  const autoScrollTimeoutRef = React.useRef<NodeJS.Timeout | null>(null);
  const lastPathRef = React.useRef<string>("");

  // Loading component for Sider
  const SiderLoading: React.FC = () => (
    <div className="flex items-center justify-center h-32 py-8">
      <div className="w-8 h-8 border-2 border-gray-300 dark:border-gray-600 border-t-blue-500 dark:border-t-blue-400 rounded-full animate-spin"></div>
    </div>
  );

  // 滚动到当前选中的项目
  const scrollToSelectedItem = useCallback((selectedKey: string, forceScroll: boolean = false) => {
    if (!selectedKey || !menuRef.current || userIsScrolling) {
      console.log('Auto-scroll skipped:', { selectedKey, hasMenuRef: !!menuRef.current, userIsScrolling });
      return;
    }
    
    // 检查是否已经自动滚动过，除非强制滚动
    if (!forceScroll && hasAutoScrolledOnce) {
      console.log('Auto-scroll skipped: already scrolled once for this session');
      return;
    }
    
    // 清除之前的自动滚动定时器
    if (autoScrollTimeoutRef.current) {
      clearTimeout(autoScrollTimeoutRef.current);
    }
    
    const scrollToElement = () => {
      if (!menuRef.current || userIsScrolling) return;
      
      console.log('Attempting to scroll to:', selectedKey);
      
      // 尝试找到选中的菜单项
      const allMenuItems = menuRef.current.querySelectorAll('li.ant-menu-item');
      console.log('Total menu items found:', allMenuItems.length);
      
      let selectedElement: HTMLElement | null = null;
      
      // 方法1: 查找包含选中样式的元素
      selectedElement = menuRef.current.querySelector('li.ant-menu-item-selected') as HTMLElement;
      
      // 方法2: 如果没找到，通过 key 属性查找
      if (!selectedElement) {
        allMenuItems.forEach((item) => {
          const itemKey = item.getAttribute('data-key') || item.getAttribute('key');
          if (itemKey === selectedKey) {
            selectedElement = item as HTMLElement;
          }
        });
      }
      
      // 方法3: 如果还是没找到，查找链接内容匹配的元素
      if (!selectedElement) {
        allMenuItems.forEach((item) => {
          const link = item.querySelector('a');
          if (link && link.getAttribute('href')?.includes(selectedKey)) {
            selectedElement = item as HTMLElement;
          }
        });
      }
      
      console.log('Selected element found:', selectedElement);
      
      if (selectedElement && !userIsScrolling) {
        selectedElement.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
          inline: 'nearest'
        });
        console.log('Scroll initiated for element:', selectedElement);
        // 标记已经执行过自动滚动
        setHasAutoScrolledOnce(true);
      }
    };
    
    // 只执行一次，延迟确保DOM更新完成
    autoScrollTimeoutRef.current = setTimeout(scrollToElement, 800);
  }, [userIsScrolling, hasAutoScrolledOnce]);

  // 检测屏幕尺寸
  useEffect(() => {
    const checkScreenSize = () => {
      const mobile = window.innerWidth < 768; // md breakpoint
      setIsMobile(mobile);
    };

    checkScreenSize();
    window.addEventListener("resize", checkScreenSize);
    return () => window.removeEventListener("resize", checkScreenSize);
  }, []);

  // 获取频道数据 - 优先从Redux获取，如果没有则从API获取
  const fetchChannels = async () => {
    try {
      console.log('Fetching channels');
      setIsLoadingChannels(true);
      
      // 首先尝试从Redux获取数据
      const reduxChannels = videoProgressState.channels;
      
      if (reduxChannels && reduxChannels.length > 0) {
        console.log('Using channels from Redux store');
        setChannels(reduxChannels);
        setIsLoadingChannels(false);
        return;
      }
      
      // 如果Redux中没有数据，则从API获取
      console.log('Redux channels not available, fetching from API');
      const response = await api.getChannels(
        VISIBILITY_OPTIONS.Public,
        LANGUAGES.All
      );
      console.log('Channel API response:', response);
      
      // Ensure we always set an array
      if (response && response.data && Array.isArray(response.data)) {
        setChannels(response.data);
      } else {
        console.warn('Invalid channel data received:', response);
        setChannels([]);
      }
    } catch (error) {
      console.error("Error fetching channels:", error);
      setChannels([]);
    } finally {
      setIsLoadingChannels(false);
    }
  };

  // 获取视频数据 - 优先从Redux获取，如果没有则从API获取
  const fetchVideos = async (channelId: string) => {
    try {
      console.log('Fetching videos for channel:', channelId);
      setIsLoadingVideos(true);
      
      // 首先尝试从Redux获取数据
      const reduxVideos = videoProgressState.videos[channelId];
      const reduxProgress = videoProgressState.videoProgress[channelId];
      
      if (reduxVideos && reduxProgress) {
        console.log('Using data from Redux store');
        setVideos(reduxVideos);
        setIsLoadingVideos(false);
        return;
      }
      
      // 如果Redux中没有数据，则从API获取
      console.log('Redux data not available, fetching from API');
      const [videoResponse, progressResponse] = await Promise.all([
        api.getVideoList(channelId, VISIBILITY_OPTIONS.Public),
        api.getChannelProgress(channelId),
      ]);
      console.log('Video API response:', videoResponse);
      console.log('Progress API response:', progressResponse);
      
      // Check if response and response.data exist and are valid
      if (videoResponse && videoResponse.data && videoResponse.data.videos && Array.isArray(videoResponse.data.videos)) {
        setVideos(videoResponse.data.videos);
        
        // Store data in Redux for consistent access
        if (progressResponse && progressResponse.data && progressResponse.data.progress) {
          dispatch(setChannelData({
            channelId: channelId,
            videos: videoResponse.data.videos,
            progress: progressResponse.data.progress
          }));
        }
      } else {
        console.warn('Invalid video data received:', videoResponse);
        setVideos([]);
      }
    } catch (error) {
      console.error("Error fetching videos:", error);
      setVideos([]);
    } finally {
      setIsLoadingVideos(false);
    }
  };

  const mainSiderItems: MenuItem[] = [
    {
      key: "Video Dictation",
      icon: <PlaySquareOutlined />,
      label: t("videoDictation"),
      path: "/dictation/video",
    },
    {
      key: "Word Collection",
      icon: <BookOutlined />,
      label: t("wordCollection"),
      path: "/dictation/word",
    },
    {
      key: "DictationProgress",
      icon: <BarChartOutlined />,
      label: t("progress"),
      path: "/dictation/progress",
    },
  ];

  const profileSiderItems: MenuItem[] = [
    {
      key: "Information",
      icon: <IdcardOutlined />,
      label: t("information"),
      path: "/profile/information",
    },
    // {
    //   key: "DictationProgress",
    //   icon: <CustomerServiceTwoTone />,
    //   label: t("dictationProgress"),
    //   path: "/profile/progress",
    // },
    {
      key: "UpgradePlan",
      icon: <CrownOutlined />,
      label: t("upgradePlan"),
      path: "/profile/upgrade-plan",
    },
    {
      key: "ChannelRecommendation",
      icon: <StarOutlined />,
      label: t("channelRecommendation"),
      path: "/profile/channel-recommendation",
    },
    {
      key: "Feedback",
      icon: <MessageOutlined />,
      label: t("feedback"),
      path: "/profile/feedback",
    },
    {
      key: "VideoErrorReports",
      icon: <ExclamationCircleOutlined />,
      label: t("videoErrorReports"),
      path: "/profile/video-error-reports",
    },
    {
      key: "SupportDeveloper",
      icon: <HeartOutlined />,
      label: t("supportDeveloper"),
      path: "/profile/reward-developer",
    },
  ];

  const adminSiderItems: MenuItem[] = [
    {
      key: "UserManagement",
      label: "User",
      path: "/admin/user",
      icon: <TeamOutlined />,
    },
    {
      key: "ChannelManagement",
      label: "Channel",
      path: "/admin/channel",
      icon: <YoutubeOutlined />,
    },
    {
      key: "VideoManagement",
      label: "Video",
      path: "/admin/video",
      icon: <VideoCameraOutlined />,
    },
    {
      key: "FeedbackManagement",
      label: "Feedback",
      path: "/admin/feedback",
      icon: <MessageOutlined />,
    },
    {
      key: "VideoErrorReportManagement",
      label: "Video Error Reports",
      path: "/admin/video-error-reports",
      icon: <ExclamationCircleOutlined />,
    },
  ];

  useEffect(() => {
    const getSiderItems = async () => {
      const currentPath = location.pathname;
      const pathSegments = currentPath.split("/");
      
      // 检查是否是新的页面路径，如果是则重置自动滚动标记
      if (lastPathRef.current !== currentPath) {
        console.log('Path changed, resetting auto-scroll flag:', { 
          from: lastPathRef.current, 
          to: currentPath 
        });
        setHasAutoScrolledOnce(false);
        lastPathRef.current = currentPath;
      }
      const isVideoListPage = pathSegments.length === 4 && 
                              pathSegments[1] === "dictation" && 
                              pathSegments[2] === "video" && 
                              pathSegments[3]; // channelId exists
      const isVideoMainPage = pathSegments.length === 5 && 
                              pathSegments[1] === "dictation" && 
                              pathSegments[2] === "video" && 
                              pathSegments[3] && // channelId exists
                              pathSegments[4]; // videoId exists
      
      if (isVideoMainPage) {
        // 进入视频列表模式
        setIsChannelListMode(false);
        setIsVideoListMode(true);
        setChannels([]); // Clear channels when switching modes
        setIsLoadingChannels(false); // Reset loading state
        const currentChannelId = pathSegments[3];
        const currentVideoId = pathSegments[4];
        await fetchVideos(currentChannelId);
        
        // 设置当前选中的视频
        setSelectedKeys([currentVideoId]);
      } else if (isVideoListPage) {
        // 进入频道列表模式
        setIsChannelListMode(true);
        setIsVideoListMode(false);
        setVideos([]); // Clear videos when switching modes
        setIsLoadingVideos(false); // Reset loading state
        await fetchChannels();
        
        // 设置当前选中的频道
        const currentChannelId = pathSegments[3];
        setSelectedKeys([currentChannelId]);
      } else {
        // 正常的侧边栏模式
        setIsChannelListMode(false);
        setIsVideoListMode(false);
        setChannels([]); // Clear data when switching to normal mode
        setVideos([]);
        setIsLoadingChannels(false); // Reset loading states
        setIsLoadingVideos(false);
        let items: MenuItem[] = [];
        if (location.pathname.includes("/profile")) {
          items = profileSiderItems;
        } else if (location.pathname.includes("/admin")) {
          items = adminSiderItems;
        } else {
          items = mainSiderItems;
        }
        setSiderItems(items);
        const currentKey =
          items.find((item) => item.path === location.pathname)?.key ||
          pathSegments[2] ||
          "Video Dictation";
        setSelectedKeys([currentKey]);
      }
    };
    getSiderItems();
  }, [location.pathname, userInfo, t]);

  // 自动滚动到选中项目
  useEffect(() => {
    if (selectedKeys.length > 0) {
      const selectedKey = selectedKeys[0];
      console.log('Auto-scroll effect triggered:', {
        selectedKey,
        isChannelListMode,
        isVideoListMode,
        channelsCount: channels.length,
        videosCount: videos.length
      });
      
      // 只有在有数据时才滚动
      if ((isChannelListMode && channels.length > 0) || (isVideoListMode && videos.length > 0)) {
        console.log('Triggering scroll to:', selectedKey);
        scrollToSelectedItem(selectedKey);
      }
    }
  }, [selectedKeys, channels, videos, isChannelListMode, isVideoListMode, scrollToSelectedItem]);

  // 额外的滚动触发器 - 当模式变化时
  useEffect(() => {
    if (selectedKeys.length > 0) {
      const selectedKey = selectedKeys[0];
      // 延迟更长时间确保渲染完成
      const timer = setTimeout(() => {
        if ((isChannelListMode && channels.length > 0) || (isVideoListMode && videos.length > 0)) {
          console.log('Mode change scroll trigger for:', selectedKey);
          scrollToSelectedItem(selectedKey);
        }
      }, 1000);
      
      return () => clearTimeout(timer);
    }
  }, [isChannelListMode, isVideoListMode, selectedKeys, channels.length, videos.length, scrollToSelectedItem]);

  // 用户滚动检测
  useEffect(() => {
    const handleUserScroll = () => {
      setUserIsScrolling(true);
      
      // 清除之前的定时器
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }
      
      // 10秒后重置用户滚动状态（延长时间避免用户操作被打断）
      scrollTimeoutRef.current = setTimeout(() => {
        setUserIsScrolling(false);
      }, 10000);
    };

    const container = menuRef.current;
    if (container) {
      container.addEventListener('scroll', handleUserScroll);
      container.addEventListener('wheel', handleUserScroll);
      container.addEventListener('touchmove', handleUserScroll);
      
      return () => {
        container.removeEventListener('scroll', handleUserScroll);
        container.removeEventListener('wheel', handleUserScroll);
        container.removeEventListener('touchmove', handleUserScroll);
      };
    }
  }, [isChannelListMode, isVideoListMode]);

  // 清理定时器
  useEffect(() => {
    return () => {
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }
      if (autoScrollTimeoutRef.current) {
        clearTimeout(autoScrollTimeoutRef.current);
      }
    };
  }, []);

  const renderMenuItems = (items: MenuItem[]) => {
    return items.map((item) => {
      if (item.children) {
        return (
          <Menu.SubMenu key={item.key} icon={item.icon} title={item.label}>
            {renderMenuItems(item.children)}
          </Menu.SubMenu>
        );
      }
      return (
        <Menu.Item
          key={item.key}
          icon={item.icon}
          className="modern-menu-item-sider"
        >
          <Link to={item.path || ""}>
          <ScrollingText text={item.label} />
        </Link>
        </Menu.Item>
      );
    });
  };

  // 过滤频道列表
  const filteredChannels = useMemo(() => {
    if (!Array.isArray(channels)) return [];
    if (!searchTerm) return channels;
    
    return channels.filter((channel) =>
      channel.name.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [channels, searchTerm]);

  const renderChannelItems = () => {
    return filteredChannels.map((channel) => (
      <Menu.Item
        key={channel.id}
        className="modern-menu-item-sider sider-video-item"
      >
        <Link to={`/dictation/video/${channel.id}`} className="flex items-center gap-3 min-w-0">
          <img 
            src={channel.image_url} 
            alt={channel.name}
            className="w-6 h-6 rounded-full object-cover flex-shrink-0"
            onError={(e) => {
              // Fallback to a default icon if image fails to load
              const target = e.target as HTMLImageElement;
              target.style.display = 'none';
              target.nextElementSibling?.classList.remove('hidden');
            }}
          />
          <div className="w-6 h-6 rounded-full bg-gray-300 dark:bg-gray-600 flex items-center justify-center flex-shrink-0 hidden">
            <span className="text-xs text-gray-600 dark:text-gray-400 font-medium">
              {channel.name.charAt(0).toUpperCase()}
            </span>
          </div>
          <ScrollingText text={channel.name} className="flex-1 min-w-0" />
        </Link>
      </Menu.Item>
    ));
  };

  // 过滤视频列表
  const filteredVideos = useMemo(() => {
    if (!Array.isArray(videos)) return [];
    if (!searchTerm) return videos;
    
    return videos.filter((video) =>
      video.title.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [videos, searchTerm]);

  const renderVideoItems = () => {
    const pathSegments = location.pathname.split("/");
    const currentChannelId = pathSegments[3]; // Get channelId from current path
    
    return filteredVideos.map((video) => {
      // 从Redux获取进度数据
      const channelProgress = videoProgressState.videoProgress[currentChannelId] || {};
      const progress = channelProgress[video.video_id] || 0;
      const progressPercentage = Math.min(Math.max(progress, 0), 100);
      
      return (
        <Menu.Item
          key={video.video_id}
          className="modern-menu-item-sider sider-video-item relative overflow-hidden"
        >
          {/* Progress: the item fills with green as the video is dictated */}
          <div
            className="absolute inset-y-0 left-0 rounded-[inherit] bg-green-200/50 dark:bg-green-600/25 transition-all duration-300 pointer-events-none"
            style={{ width: `${progressPercentage}%` }}
          />
          <Link to={`/dictation/video/${currentChannelId}/${video.video_id}`} className="relative z-10 flex items-center gap-3 min-w-0">
            <img 
              src={`https://img.youtube.com/vi/${video.video_id}/mqdefault.jpg`}
              alt={video.title}
              className="w-9 h-6 rounded-md object-cover flex-shrink-0"
              onError={(e) => {
                // Fallback to a default icon if image fails to load
                const target = e.target as HTMLImageElement;
                target.style.display = 'none';
                target.nextElementSibling?.classList.remove('hidden');
              }}
            />
            <div className="w-9 h-6 rounded-md bg-gray-300 dark:bg-gray-600 flex items-center justify-center flex-shrink-0 hidden">
              <svg className="w-3 h-3 text-gray-600 dark:text-gray-400" fill="currentColor" viewBox="0 0 20 20">
                <path d="M8 5v10l8-5z"/>
              </svg>
            </div>
            <span className="flex-1 min-w-0">
              <ScrollingText
                text={video.title}
                title={video.title}
                autoScroll={selectedKeys[0] === video.video_id}
              />
            </span>
          </Link>
        </Menu.Item>
      );
    });
  };

  const defaultOpenKeys = [location.pathname.split("/")[1] || "Dictation"];

  // The app rail holds the main sections, so on those pages the sider has nothing to show
  const isMainMenuMode = !isChannelListMode && !isVideoListMode;
  const hasSubNav = location.pathname.includes("/profile") || location.pathname.includes("/admin");
  if (isMainMenuMode && !hasSubNav) return null;

  return (
    <Sider
      className={`modern-sider ${
        isMobile
          ? "shadow-xl border-r border-slate-300 dark:border-slate-600"
          : ""
      }`}
      width={200}
      collapsedWidth={0}
      collapsed={collapsed}
      onCollapse={onCollapse}
      collapsible={false}
      trigger={null}
      style={{
        overflow: "hidden",
        height: isMobile ? "calc(100vh - 3rem)" : "100%", // 3rem = h-12 header height
        position: isMobile ? "fixed" : "relative",
        top: isMobile ? "3rem" : "auto", // Align with header bottom
        left: isMobile && collapsed ? -200 : 0,
        zIndex: isMobile ? 1000 : "auto",
        transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
      }}
    >
      {/* Fixed custom search box at top */}
      {(isChannelListMode || isVideoListMode) && (
        <div className="flex-shrink-0 px-3 pt-3 pb-2 relative z-10">
          <label className="sider-search">
            <SearchOutlined className="sider-search-icon" />
            <input
              ref={searchInputRef}
              type="text"
              placeholder={isChannelListMode ? t("searchChannels") : t("searchVideos")}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              autoComplete="off"
            />
          </label>
        </div>
      )}

      {/* Scrollable content area */}
      <div
        ref={menuRef}
        className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar relative z-10"
        style={{ 
          height: (isChannelListMode || isVideoListMode) ? "calc(100% - 4rem)" : "calc(100% - 2rem)", 
          padding: "1rem 0" 
        }}
      >
        <Menu
          mode="inline"
          selectedKeys={selectedKeys}
          defaultOpenKeys={defaultOpenKeys}
          style={{
            background: "transparent",
            border: "none",
            minHeight: "auto",
          }}
          className="sider-menu bg-transparent"
          inlineCollapsed={collapsed}
          theme="light"
        >
          {isVideoListMode 
            ? (isLoadingVideos ? <SiderLoading /> : renderVideoItems())
            : isChannelListMode 
              ? (isLoadingChannels ? <SiderLoading /> : renderChannelItems())
              : renderMenuItems(siderItems)}
        </Menu>
      </div>

      {/* Mobile overlay to close sider when clicking outside */}
      {isMobile && !collapsed && (
        <div
          className="modern-sider-overlay"
          onClick={() => onCollapse?.(true)}
        />
      )}
    </Sider>
  );
};

export default AppSider;
