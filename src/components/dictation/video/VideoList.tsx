import React, { useState, useEffect } from "react";
import { useParams, useLocation } from "react-router-dom";
import { Empty } from "antd";
import { api } from "@/api/api";
import { Video } from "@/utils/type";
import {
  ScrollableContainer,
  VideoCardGrid,
} from "./Widget";
import { motion } from "framer-motion";
import VideoCard, { DifficultyMeter } from "./VideoCard";
import { useDispatch, useSelector } from "react-redux";
import { setVideoName } from "@/redux/navigationSlice";
import { setChannelData } from "@/redux/videoProgressSlice";
import { useTranslation } from "react-i18next";
import { VISIBILITY_OPTIONS } from "@/utils/const";
import { RootState } from "@/redux/store";
import MobileHeader from "@/components/MobileHeader";

interface VideoListProps {
  progressFilter?: string;
}

const VideoList: React.FC<VideoListProps> = ({ progressFilter = "all" }) => {
  const { channelId } = useParams<{ channelId: string }>();
  const location = useLocation();
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const [videos, setVideos] = useState<Video[]>([]);
  const [progress, setProgress] = useState<{ [key: string]: number }>({});
  const [loadedImages, setLoadedImages] = useState<{ [key: string]: boolean }>(
    {}
  );
  const [isUnauthorized, setIsUnauthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searchValue, setSearchValue] = useState("");
  const [progressFilterState, setProgressFilterState] = useState(progressFilter);
  // null = all levels
  const [difficultyFilter, setDifficultyFilter] = useState<number | null>(null);

  // Update local filter state when prop changes
  useEffect(() => {
    setProgressFilterState(progressFilter);
  }, [progressFilter]);

  // Get channel name from Redux state
  const channelName = useSelector((state: RootState) => state.navigation.channelName) || location.state?.name;

  const fetchData = async () => {
    setLoading(true);
    try {
      const [videoResponse, progressResponse] = await Promise.all([
        api.getVideoList(channelId!, VISIBILITY_OPTIONS.Public),
        api.getChannelProgress(channelId!),
      ]);
      setVideos(videoResponse.data.videos);
      setProgress(progressResponse.data.progress);
      
      // Store data in Redux for other components to use
      dispatch(setChannelData({
        channelId: channelId!,
        videos: videoResponse.data.videos,
        progress: progressResponse.data.progress
      }));
      
      setLoadedImages(
        videoResponse.data.videos.reduce(
          (acc: { [key: string]: boolean }, video: Video) => {
            acc[video.video_id] = false;
            return acc;
          },
          {}
        )
      );
    } catch (error: any) {
      if (error.response && error.response.status === 401) {
        setIsUnauthorized(true);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [channelId]);

  const handleImageLoad = (videoId: string) => {
    setLoadedImages((prev) => ({ ...prev, [videoId]: true }));
  };


  if (loading) {
    return (
      <div className="flex justify-center items-center h-full">
        <div className="animate-spin rounded-full h-16 w-16 md:h-32 md:w-32 border-t-2 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  // Filter and sort videos
  const filteredAndSortedVideos = videos
    .filter((video) => {
      // Apply search filter
      const matchesSearch = video.title.toLowerCase().includes(searchValue.toLowerCase());
      if (!matchesSearch) return false;

      if (difficultyFilter !== null && video.difficulty?.level !== difficultyFilter) return false;

      // Apply progress filter
      const videoProgress = progress[video.video_id] || 0;
      switch (progressFilterState) {
        case "completed":
        case "done":
          return videoProgress >= 100;
        case "in_progress":
          return videoProgress > 0 && videoProgress < 100;
        case "not_started":
          return videoProgress === 0;
        default:
          return true;
      }
    })
    .sort((a, b) => {
      // Videos you have started come first, furthest along first; the rest by difficulty,
      // easiest first, with ungraded ones last and newest first within a level
      const progressA = progress[a.video_id] || 0;
      const progressB = progress[b.video_id] || 0;
      if (progressA > 0 || progressB > 0) return progressB - progressA;
      const levelA = a.difficulty?.level ?? 99;
      const levelB = b.difficulty?.level ?? 99;
      if (levelA !== levelB) return levelA - levelB;
      return b.created_at - a.created_at;
    });

  // Calculate status counts
  const videoStatusCounts = {
    completed: videos.filter(video => (progress[video.video_id] || 0) >= 100).length,
    in_progress: videos.filter(video => {
      const p = progress[video.video_id] || 0;
      return p > 0 && p < 100;
    }).length,
    not_started: videos.filter(video => (progress[video.video_id] || 0) === 0).length,
  };

  const difficultyCounts = [1, 2, 3, 4, 5].map(
    (level) => videos.filter((video) => video.difficulty?.level === level).length
  );
  const hasDifficulty = difficultyCounts.some((count) => count > 0);

  return (
    <div className="flex flex-col h-full">
      {/* Mobile Header - only visible on small screens */}
      <div className="md:hidden">
        <MobileHeader
          channelName={channelName}
          videoCount={videos.length}
          onRefresh={fetchData}
          onSearch={setSearchValue}
          searchValue={searchValue}
          isLoading={loading}
        />
      </div>

      {/* Mobile Status Filter Tabs - Flutter-style design */}
      <div className="md:hidden flex-shrink-0">
        <div className="mx-3 my-2 p-2 bg-gray-50/50 dark:bg-gray-800/50 rounded-2xl border border-gray-200/50 dark:border-gray-700/50">
          <div className="flex gap-2">
            <button
              onClick={() => setProgressFilterState(progressFilterState === 'done' ? 'all' : 'done')}
              className={`flex flex-col items-center px-1.5 py-1 text-xs font-medium rounded-lg transition-all duration-200 flex-1 min-h-[40px] ${
                progressFilterState === 'done'
                  ? 'bg-blue-500 text-white shadow-sm border-2 border-blue-600'
                  : videoStatusCounts.completed > 0
                    ? 'bg-blue-50/50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 border border-blue-200/60 dark:border-blue-800/60 hover:bg-blue-100/70 dark:hover:bg-blue-900/50'
                    : 'bg-gray-100/50 dark:bg-gray-700/50 text-gray-400 dark:text-gray-500 border border-gray-300/30 dark:border-gray-600/30'
              }`}
              disabled={videoStatusCounts.completed === 0}
            >
              <span className="font-semibold text-sm leading-none">{videoStatusCounts.completed}</span>
              <span className="text-[10px] mt-0.5 leading-none">{t('done')}</span>
            </button>
            <button
              onClick={() => setProgressFilterState(progressFilterState === 'in_progress' ? 'all' : 'in_progress')}
              className={`flex flex-col items-center px-1.5 py-1 text-xs font-medium rounded-lg transition-all duration-200 flex-1 min-h-[40px] ${
                progressFilterState === 'in_progress'
                  ? 'bg-orange-500 text-white shadow-sm border-2 border-orange-600'
                  : videoStatusCounts.in_progress > 0
                    ? 'bg-orange-50/50 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 border border-orange-200/60 dark:border-orange-800/60 hover:bg-orange-100/70 dark:hover:bg-orange-900/50'
                    : 'bg-gray-100/50 dark:bg-gray-700/50 text-gray-400 dark:text-gray-500 border border-gray-300/30 dark:border-gray-600/30'
              }`}
              disabled={videoStatusCounts.in_progress === 0}
            >
              <span className="font-semibold text-sm leading-none">{videoStatusCounts.in_progress}</span>
              <span className="text-[10px] mt-0.5 leading-none">{t('inProgress')}</span>
            </button>
            <button
              onClick={() => setProgressFilterState(progressFilterState === 'not_started' ? 'all' : 'not_started')}
              className={`flex flex-col items-center px-1.5 py-1 text-xs font-medium rounded-lg transition-all duration-200 flex-1 min-h-[40px] ${
                progressFilterState === 'not_started'
                  ? 'bg-gray-500 text-white shadow-sm border-2 border-gray-600'
                  : videoStatusCounts.not_started > 0
                    ? 'bg-gray-50/50 dark:bg-gray-700/50 text-gray-600 dark:text-gray-400 border border-gray-300/60 dark:border-gray-600/60 hover:bg-gray-100/70 dark:hover:bg-gray-600/50'
                    : 'bg-gray-100/50 dark:bg-gray-700/50 text-gray-400 dark:text-gray-500 border border-gray-300/30 dark:border-gray-600/30'
              }`}
              disabled={videoStatusCounts.not_started === 0}
            >
              <span className="font-semibold text-sm leading-none">{videoStatusCounts.not_started}</span>
              <span className="text-[10px] mt-0.5 leading-none">{t('notStarted')}</span>
            </button>
          </div>
        </div>
      </div>

      {hasDifficulty && (
        <div className="flex-shrink-0 flex flex-wrap items-center gap-3 mx-3 md:mx-5 my-2" title={t("difficultyHint")}>
          <span className="text-xs font-medium text-gray-500 dark:text-gray-400">{t("difficulty")}</span>
          {/* Glass segmented control: each level shows its meter and how many videos it has */}
          <div className="glass-segmented">
            {[null, 1, 2, 3, 4, 5].map((level) => {
              const count = level === null ? videos.length : difficultyCounts[level - 1];
              const active = difficultyFilter === level;
              return (
                <button
                  key={level ?? "all"}
                  type="button"
                  onClick={() => setDifficultyFilter(level)}
                  disabled={count === 0}
                  className="glass-segmented-item disabled:opacity-35 disabled:cursor-not-allowed"
                  data-active={active}
                >
                  {active && (
                    <motion.span
                      layoutId="difficulty-filter"
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      className="glass-segmented-pill"
                    />
                  )}
                  <span className="relative inline-flex items-center gap-1.5">
                    {level !== null && <DifficultyMeter level={level} />}
                    {level === null ? t("all") : t("difficultyLevel", { level })}
                    <span className="text-[11px] tabular-nums opacity-60">{count}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Video List */}
      <ScrollableContainer>
        {filteredAndSortedVideos.length === 0 ? (
          <div className="flex justify-center items-center h-full w-full">
            <Empty
              description={
                isUnauthorized 
                  ? t("unauthorized") 
                  : searchValue 
                    ? t("noSearchResults") 
                    : t("comingSoon")
              }
            />
          </div>
        ) : (
          <VideoCardGrid>
            {filteredAndSortedVideos
              .map((video) => (
                <VideoCard
                  key={video.video_id}
                  videoId={video.video_id}
                  videoTitle={video.title}
                  progress={progress[video.video_id] || 0}
                  isImageLoaded={loadedImages[video.video_id] || false}
                  onImageLoad={handleImageLoad}
                  onVideoClick={(_, videoTitle) => dispatch(setVideoName(videoTitle))}
                  linkPath={`/dictation/video/${channelId}/${video.video_id}`}
                  difficultyLevel={video.difficulty?.level}
                />
              ))}
          </VideoCardGrid>
        )}
      </ScrollableContainer>
    </div>
  );
};

export default VideoList;
