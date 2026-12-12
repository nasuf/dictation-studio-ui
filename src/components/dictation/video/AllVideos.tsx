import React, { useCallback, useEffect, useRef, useState } from "react";
import { Empty, Spin } from "antd";
import { motion } from "framer-motion";
import { useDispatch } from "react-redux";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import { setChannelName, setVideoName } from "@/redux/navigationSlice";
import { LibraryVideo } from "@/utils/type";
import { VideoCardGrid } from "./Widget";
import VideoCard, { DifficultyMeter } from "./VideoCard";

export type LibrarySort = "recent" | "channel" | "difficulty" | "progress";
const SORTS: LibrarySort[] = ["progress", "channel", "difficulty", "recent"];
const SORT_LABELS: Record<LibrarySort, string> = {
  recent: "sortRecent",
  channel: "sortChannel",
  difficulty: "sortDifficulty",
  progress: "sortProgress",
};
const PAGE_SIZE = 24;

interface Section {
  key: string;
  videos: LibraryVideo[];
}

// The heading a video falls under in the chosen order; recent has none. The server sorts by the
// same key, so a section's videos are always next to each other.
const sectionKey = (sort: LibrarySort, video: LibraryVideo): string | null => {
  if (sort === "channel") return `channel:${(video.channel_name || video.channel_id).toLowerCase()}`;
  if (sort === "difficulty") return `level:${video.difficulty?.level ?? "none"}`;
  if (sort === "progress") {
    if (video.progress >= 100) return "progress:completed";
    return video.progress > 0 ? "progress:inProgress" : "progress:notStarted";
  }
  return null;
};

const toSections = (sort: LibrarySort, videos: LibraryVideo[]): Section[] => {
  const sections: Section[] = [];
  for (const video of videos) {
    const key = sectionKey(sort, video) ?? "all";
    const last = sections[sections.length - 1];
    if (last?.key === key) last.videos.push(video);
    else sections.push({ key, videos: [video] });
  }
  return sections;
};

const PROGRESS_DOTS: Record<string, string> = {
  completed: "bg-green-500",
  inProgress: "bg-blue-500",
  notStarted: "bg-gray-400",
};

interface Props {
  language: string;
  // The scrolling element; the next page loads when the end of the grid comes into it
  scrollRoot: React.RefObject<HTMLElement>;
}

// A section's label with a hairline running to the edge. It sticks to the top of the scrolling list
// while its section scrolls by, and the next section's label pushes it off. top is minus the list's
// top padding, so it sticks flush to the edge; once stuck it gets the backdrop that hides the cards
// sliding under it.
const SectionHeading: React.FC<{ section: Section; scrollRoot: React.RefObject<HTMLElement> }> = ({
  section,
  scrollRoot,
}) => {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);

  // Stuck: at (or pushed past) the top edge, so no longer wholly inside the list shrunk by 1px there
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) =>
        setStuck(
          entry.intersectionRatio < 1 && !!entry.rootBounds && entry.boundingClientRect.top <= entry.rootBounds.top
        ),
      { root: scrollRoot.current, rootMargin: "-1px 0px 0px 0px", threshold: [1] }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [scrollRoot]);

  const [kind, value] = section.key.split(":");
  const first = section.videos[0];
  let label: React.ReactNode;
  if (kind === "channel") {
    label = (
      <>
        {first.channel_image_url && (
          <img src={first.channel_image_url} alt="" className="w-5 h-5 rounded-full object-cover" />
        )}
        {first.channel_name}
      </>
    );
  } else if (kind === "level") {
    label =
      value === "none" ? (
        t("difficultyUngraded")
      ) : (
        <>
          <DifficultyMeter level={Number(value)} size="md" />
          {t("difficultyLevel", { level: value })}
        </>
      );
  } else {
    label = (
      <>
        <span className={`w-2 h-2 rounded-full ${PROGRESS_DOTS[value]}`} />
        {t(value)}
      </>
    );
  }
  return (
    // Edge to edge of the list (it has no left padding from md up), so the backdrop has no sides
    <div
      ref={ref}
      className="sticky top-[-8px] z-20 -mt-2 mb-2 -mx-5 px-5 md:ml-0 md:pl-0 max-[360px]:-mx-0.5 max-[360px]:px-0.5 pt-[18px] pb-2.5 flex items-center gap-3"
    >
      <span
        aria-hidden
        className={`library-heading-backdrop pointer-events-none absolute inset-x-0 top-0 -bottom-4 transition-opacity duration-200 ${
          stuck ? "opacity-100" : "opacity-0"
        }`}
      />
      <h3 className="relative flex items-center gap-2 text-sm font-semibold text-gray-800 dark:text-gray-100 whitespace-nowrap">
        {label}
      </h3>
      <span className="relative flex-1 h-px bg-gradient-to-r from-gray-300/80 to-transparent dark:from-white/15" />
    </div>
  );
};

// Every public video of every channel in the selected language, loaded page by page as the user
// scrolls
const AllVideos: React.FC<Props> = ({ language, scrollRoot }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const [sort, setSort] = useState<LibrarySort>("progress");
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
        <div className="space-y-8">
          {toSections(sort, videos).map((section) => (
            <section key={section.key}>
              {sort !== "recent" && <SectionHeading section={section} scrollRoot={scrollRoot} />}
              <VideoCardGrid>
                {section.videos.map((video) => (
                  <VideoCard
                    key={`${video.channel_id}:${video.video_id}`}
                    videoId={video.video_id}
                    videoTitle={video.title}
                    progress={video.progress}
                    locked={video.locked}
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
            </section>
          ))}
        </div>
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
