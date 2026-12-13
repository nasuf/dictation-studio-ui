import React, { useState, useEffect, useRef } from "react";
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
import { useDispatch, useSelector } from "react-redux";
import { RootState } from "@/redux/store";
import { setCachedChannelVideos } from "@/redux/videoCacheSlice";
import { nextLoadGeneration } from "@/redux/loadGenerationSlice";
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
  // Following the component's channel rather than its own: going to another channel shows that one's
  // cache straight away, never the last channel's
  const followChannel = useRef(channelId);
  followChannel.current = channelId;
  const [loadedImages, setLoadedImages] = useState<{ [key: string]: boolean }>(
    {}
  );
  const [isUnauthorized, setIsUnauthorized] = useState(false);
  // Shown from the cache at once when the channel was listed before; refreshed behind it. What the
  // cache has for THIS channel before anything renders, so switching channels never shows the last
  // one's videos or a spinner over them
  const channelVideos = useSelector((state: RootState) => state.videoCache.channelVideos);
  const cached = channelId ? channelVideos[channelId] : undefined;
  const [shown, setShown] = useState<string | undefined>(undefined);
  const [videos, setVideos] = useState<Video[]>(() => cached?.videos ?? []);
  const [progress, setProgress] = useState<{ [key: string]: number }>(() => cached?.progress ?? {});
  const [locked, setLocked] = useState<Set<string>>(() => new Set(cached?.locked ?? []));
  const [loading, setLoading] = useState(!cached);
  const [progressFilterState, setProgressFilterState] = useState(progressFilter);
  // null = all levels
  const [difficultyFilter, setDifficultyFilter] = useState<number | null>(null);

  // Update local filter state when prop changes
  useEffect(() => {
    setProgressFilterState(progressFilter);
  }, [progressFilter]);

  // What is on screen: another channel's cache, at once, or its fresh copy as it lands (shown guards
  // it, so a copy arriving late from a channel just left can never show)
  useEffect(() => {
    if (shown === channelId) return;
    setShown(channelId);
    setVideos(cached?.videos ?? []);
    setProgress(cached?.progress ?? {});
    setLocked(new Set(cached?.locked ?? []));
    setIsUnauthorized(false);
    setLoading(!cached);
  }, [channelId, cached, shown]);

  const fetchData = async () => {
    if (!cached) setLoading(true);
    try {
      const [videoResponse, progressResponse] = await Promise.all([
        api.getVideoList(channelId!, VISIBILITY_OPTIONS.Public),
        api.getChannelProgress(channelId!),
      ]);
      if (followChannel.current !== channelId) return;
      setVideos(videoResponse.data.videos);
      setProgress(progressResponse.data.progress);
      setLocked(new Set(progressResponse.data.locked ?? []));
      setIsUnauthorized(false);
      dispatch(
        setCachedChannelVideos({
          channelId: channelId!,
          videos: videoResponse.data.videos,
          progress: progressResponse.data.progress,
          locked: progressResponse.data.locked ?? [],
        })
      );
      
      // Store data in Redux for other components to use
      dispatch(setChannelData({
        channelId: channelId!,
        videos: videoResponse.data.videos,
        progress: progressResponse.data.progress
      }));
      
      // Shown from the cache first, then this fresh copy: the same pictures, so they stay as they are
      dispatch(nextLoadGeneration());
    } catch (error: any) {
      if (followChannel.current !== channelId) return;
      setIsUnauthorized(error.response?.status === 401);
    } finally {
      if (followChannel.current === channelId) setLoading(false);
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
      // Videos you have started come first, furthest along first; then the ones opened on the
      // quota; the rest by difficulty, easiest first, with ungraded ones last and newest first within a level
      const progressA = progress[a.video_id] || 0;
      const progressB = progress[b.video_id] || 0;
      if (progressA > 0 || progressB > 0) return progressB - progressA;
      const lockedA = locked.has(a.video_id);
      if (lockedA !== locked.has(b.video_id)) return lockedA ? 1 : -1;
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
                  locked={locked.has(video.video_id)}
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
