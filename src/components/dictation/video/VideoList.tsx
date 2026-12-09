import React, { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { Empty } from "antd";
import { api } from "@/api/api";
import { Video } from "@/utils/type";
import {
  ScrollableContainer,
  VideoCardGrid,
} from "./Widget";
import { motion } from "framer-motion";
import VideoCard, { DifficultyMeter } from "./VideoCard";
import { useDispatch } from "react-redux";
import { setVideoName } from "@/redux/navigationSlice";
import { setChannelData } from "@/redux/videoProgressSlice";
import { useTranslation } from "react-i18next";
import { VISIBILITY_OPTIONS } from "@/utils/const";

interface VideoListProps {
  progressFilter?: string;
}

const VideoList: React.FC<VideoListProps> = ({ progressFilter = "all" }) => {
  const { channelId } = useParams<{ channelId: string }>();
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const [videos, setVideos] = useState<Video[]>([]);
  const [progress, setProgress] = useState<{ [key: string]: number }>({});
  // Videos with a progress record, also at 0% when opened on the quota
  const [started, setStarted] = useState<Set<string>>(new Set());
  const [loadedImages, setLoadedImages] = useState<{ [key: string]: boolean }>(
    {}
  );
  const [isUnauthorized, setIsUnauthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [progressFilterState, setProgressFilterState] = useState(progressFilter);
  // null = all levels
  const [difficultyFilter, setDifficultyFilter] = useState<number | null>(null);

  // Update local filter state when prop changes
  useEffect(() => {
    setProgressFilterState(progressFilter);
  }, [progressFilter]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [videoResponse, progressResponse] = await Promise.all([
        api.getVideoList(channelId!, VISIBILITY_OPTIONS.Public),
        api.getChannelProgress(channelId!),
      ]);
      setVideos(videoResponse.data.videos);
      setProgress(progressResponse.data.progress);
      setStarted(new Set(progressResponse.data.started ?? []));
      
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
      if (difficultyFilter !== null && video.difficulty?.level !== difficultyFilter) return false;

      // Apply progress filter
      const videoProgress = progress[video.video_id] || 0;
      const opened = videoProgress > 0 || started.has(video.video_id);
      switch (progressFilterState) {
        case "completed":
        case "done":
          return videoProgress >= 100;
        case "in_progress":
          return opened && videoProgress < 100;
        case "not_started":
          return !opened;
        default:
          return true;
      }
    })
    .sort((a, b) => {
      // Videos you have started come first, furthest along first, then those opened at 0%; the
      // rest by difficulty, easiest first, with ungraded ones last and newest first within a level
      const progressA = progress[a.video_id] || 0;
      const progressB = progress[b.video_id] || 0;
      if (progressA > 0 || progressB > 0) return progressB - progressA;
      const startedA = started.has(a.video_id);
      if (startedA !== started.has(b.video_id)) return startedA ? -1 : 1;
      const levelA = a.difficulty?.level ?? 99;
      const levelB = b.difficulty?.level ?? 99;
      if (levelA !== levelB) return levelA - levelB;
      return b.created_at - a.created_at;
    });

  const difficultyCounts = [1, 2, 3, 4, 5].map(
    (level) => videos.filter((video) => video.difficulty?.level === level).length
  );
  const hasDifficulty = difficultyCounts.some((count) => count > 0);

  return (
    <div className="flex flex-col h-full">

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
                isUnauthorized ? t("unauthorized") : t("comingSoon")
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
                  started={started.has(video.video_id)}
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
