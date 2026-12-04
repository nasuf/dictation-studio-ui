import React, { useCallback, useEffect, useRef, useState } from "react";
import { Empty, Spin } from "antd";
import { motion } from "framer-motion";
import { useDispatch } from "react-redux";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import { setChannelName, setVideoName } from "@/redux/navigationSlice";
import { LibraryVideo } from "@/utils/type";
import { VideoCardGrid } from "./Widget";
import VideoCard from "./VideoCard";

export type LibrarySort = "recent" | "channel" | "difficulty" | "progress";
const SORTS: LibrarySort[] = ["recent", "channel", "difficulty", "progress"];
const SORT_LABELS: Record<LibrarySort, string> = {
  recent: "sortRecent",
  channel: "sortChannel",
  difficulty: "sortDifficulty",
  progress: "sortProgress",
};
const PAGE_SIZE = 24;

interface Props {
  language: string;
  // The scrolling element; the next page loads when the end of the grid comes into it
  scrollRoot: React.RefObject<HTMLElement>;
}

// Every public video of every channel in the selected language, loaded page by page as the user
// scrolls
const AllVideos: React.FC<Props> = ({ language, scrollRoot }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const [sort, setSort] = useState<LibrarySort>("recent");
  const [videos, setVideos] = useState<LibraryVideo[]>([]);
  const [total, setTotal] = useState(0);
  const [nextOffset, setNextOffset] = useState<number | null>(0);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loadedImages, setLoadedImages] = useState<Record<string, boolean>>({});
  const sentinelRef = useRef<HTMLDivElement>(null);
  // Responses for an older language or sort are dropped
  const requestRef = useRef(0);
  const loadingRef = useRef(false);

  const load = useCallback(
    async (offset: number, reset: boolean) => {
      const request = ++requestRef.current;
      loadingRef.current = true;
      setLoading(true);
      setFailed(false);
      try {
        const { data } = await api.getLibraryVideos({ language, sort, offset, limit: PAGE_SIZE });
        if (request !== requestRef.current) return;
        setVideos((current) => (reset ? data.videos : [...current, ...data.videos]));
        setTotal(data.total);
        setNextOffset(data.next_offset);
      } catch {
        if (request === requestRef.current) setFailed(true);
      } finally {
        if (request === requestRef.current) {
          loadingRef.current = false;
          setLoading(false);
        }
      }
    },
    [language, sort]
  );

  // Start over when the language or the sort changes
  useEffect(() => {
    setVideos([]);
    setNextOffset(0);
    load(0, true);
  }, [load]);

  // Load the next page when the end of the grid is near
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || nextOffset === null || failed) return;
    const observer = new IntersectionObserver(
      (observed) => {
        if (observed[0].isIntersecting && !loadingRef.current && nextOffset) load(nextOffset, false);
      },
      { root: scrollRoot.current, rootMargin: "600px 0px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [nextOffset, failed, load, scrollRoot]);

  return (
    <div>
      <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
        <div className="glass-segmented">
          {SORTS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setSort(option)}
              className="glass-segmented-item"
              data-active={sort === option}
            >
              {sort === option && (
                <motion.span
                  layoutId="library-sort"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  className="glass-segmented-pill"
                />
              )}
              <span className="relative">{t(SORT_LABELS[option])}</span>
            </button>
          ))}
        </div>
        {total > 0 && (
          <span className="text-xs text-gray-500 dark:text-gray-400">{t("libraryVideoCount", { count: total })}</span>
        )}
      </div>

      {videos.length === 0 && !loading ? (
        <div className="py-16">
          <Empty description={failed ? t("libraryLoadFailed") : t("noVideosFound")} />
        </div>
      ) : (
        <VideoCardGrid>
          {videos.map((video) => (
            <VideoCard
              key={`${video.channel_id}:${video.video_id}`}
              videoId={video.video_id}
              videoTitle={video.title}
              progress={video.progress}
              isImageLoaded={loadedImages[video.video_id] || false}
              onImageLoad={(id) => setLoadedImages((current) => ({ ...current, [id]: true }))}
              onVideoClick={(_, title) => {
                dispatch(setChannelName(video.channel_name));
                dispatch(setVideoName(title));
              }}
              linkPath={`/dictation/video/${video.channel_id}/${video.video_id}`}
              difficultyLevel={video.difficulty?.level}
              channelName={video.channel_name}
              channelImageUrl={video.channel_image_url}
            />
          ))}
        </VideoCardGrid>
      )}

      <div ref={sentinelRef} className="h-px" />
      {loading && (
        <div className="flex justify-center py-6">
          <Spin />
        </div>
      )}
      {failed && videos.length > 0 && (
        <div className="flex justify-center py-6">
          <button type="button" className="glass-btn" onClick={() => nextOffset !== null && load(nextOffset, false)}>
            {t("libraryRetry")}
          </button>
        </div>
      )}
    </div>
  );
};

export default AllVideos;
