import React, { useCallback, useEffect, useRef, useState } from "react";
import { Empty, Spin } from "antd";
import { motion } from "framer-motion";
import { useDispatch, useSelector } from "react-redux";
import { RootState } from "@/redux/store";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import { setChannelName, setVideoName } from "@/redux/navigationSlice";
import { LibrarySort, LibraryVideo } from "@/utils/type";
import {
  libraryByChannelKey,
  libraryFirstPageKey,
  setLibraryByChannel,
  setLibraryPage,
} from "@/redux/videoCacheSlice";
import { VIDEO_TAGS, VideoTag } from "@/utils/const";
import { ScrollableContainer, VideoCardGrid } from "./Widget";
import VideoCard, { DifficultyMeter } from "./VideoCard";
import { smallAvatar } from "@/utils/image";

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
}

// A section's label with a hairline running to the edge
const SectionHeading: React.FC<{ section: Section }> = ({ section }) => {
  const { t } = useTranslation();
  const [kind, value] = section.key.split(":");
  const first = section.videos[0];
  let label: React.ReactNode;
  if (kind === "channel") {
    label = (
      <>
        {first.channel_image_url && (
          <img src={smallAvatar(first.channel_image_url)} alt="" className="w-5 h-5 rounded-full object-cover" />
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
    <div className="flex items-center gap-3 mb-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-800 dark:text-gray-100 whitespace-nowrap">
        {label}
      </h3>
      <span className="flex-1 h-px bg-gradient-to-r from-gray-300/80 to-transparent dark:from-white/15" />
    </div>
  );
};

// Every public video of every channel in the selected language, loaded page by page as the user
// scrolls
const AllVideos: React.FC<Props> = ({ language }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const library = useSelector((state: RootState) => state.videoCache.library);
  const [sort, setSort] = useState<LibrarySort>("progress");
  // Topic tags chosen: videos with any of them; none = every video
  const [tags, setTags] = useState<VideoTag[]>([]);
  // The pages loaded for the current query, from the cache when it has them: shown at once, and
  // refreshed from the top in the background
  const [videos, setVideos] = useState<LibraryVideo[]>([]);
  const [total, setTotal] = useState(0);
  const [tagCounts, setTagCounts] = useState<Partial<Record<VideoTag, number>>>({});
  const [nextOffset, setNextOffset] = useState<number | null>(0);
  // A page is on its way (to show a spinner when there is nothing yet)
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  // videoId -> whether its picture loaded or failed; unknown until then
  const [loadedImages, setLoadedImages] = useState<Record<string, boolean>>({});
  // A fresh grid (another language, sort or tags) starts with no answers
  const gridKey = `${language}|${sort}|${tags.join(",")}`;
  useEffect(() => {
    setLoadedImages({});
  }, [gridKey]);
  const sentinelRef = useRef<HTMLDivElement>(null);
  // The grid scrolls here, under the sort and topics; the next page loads when its end comes into it
  const scrollRef = useRef<HTMLDivElement>(null);
  // Responses for an older language, sort or tags are dropped
  const requestRef = useRef(0);
  const loadingRef = useRef(false);

  // Every video of one language in one fetch, grouped in the grid (the groupings by channel there)
  const wholeLanguage = sort === "channel";

  const load = useCallback(
    async (offset: number, reset: boolean) => {
      const request = ++requestRef.current;
      loadingRef.current = true;
      setLoading(true);
      setFailed(false);
      try {
        const { data } = await api.getLibraryVideos({
          language,
          sort,
          offset,
          limit: wholeLanguage && !offset ? PAGE_SIZE * 4 : PAGE_SIZE,
          ...(tags.length ? { tags: tags.join(",") } : {}),
        });
        if (request !== requestRef.current) return;
        const videos: LibraryVideo[] = data.videos;
        // The first page is kept whole: by channel for the whole language, otherwise page by page,
        // since the groupings by level and progress can't be joined across pages
        if (offset === 0 && wholeLanguage) {
          dispatch(
            setLibraryByChannel({
              key: libraryByChannelKey(language),
              page: { videos, tags: data.tags ?? {}, total: data.total, next: null },
            })
          );
        } else if (offset === 0) {
          const page = { videos, tags: data.tags ?? {}, total: data.total, next: data.next_offset };
          dispatch(setLibraryPage({ key: libraryFirstPageKey(language, sort, tags), page }));
        }
        setVideos((current) => (reset ? videos : [...current, ...videos]));
        if (offset === 0) {
          setTotal(data.total);
          setTagCounts(data.tags ?? {});
        }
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
    [language, sort, tags, wholeLanguage, dispatch]
  );

  // Start from what the cache has for this query: at once, then a fresh first page behind it
  useEffect(() => {
    const cached = wholeLanguage
      ? library.byChannel[libraryByChannelKey(language)]
      : library.pages[libraryFirstPageKey(language, sort, tags)];
    const known = cached?.videos ?? [];
    setVideos(known);
    // Keep the controls mounted while a new sort/topic query is loading. A query-specific
    // cache entry is optional, so clearing these values here made the topic bar disappear until
    // the response arrived. The response below replaces both values with the current totals.
    if (cached) {
      setTotal(cached.total);
      setTagCounts(cached.tags ?? {});
    }
    setNextOffset(known.length ? cached!.next : wholeLanguage ? null : 0);
    setLoading(!known.length);
    load(0, true);
    // library changes as pages land; re-running on it would restart the load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, sort, tags, wholeLanguage, load]);

  const toggleTag = (tag: VideoTag) =>
    setTags((current) => (current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag]));

  // Load the next page when the end of the grid is near
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || nextOffset === null || failed) return;
    const observer = new IntersectionObserver(
      (observed) => {
        if (observed[0].isIntersecting && !loadingRef.current && nextOffset) load(nextOffset, false);
      },
      { root: scrollRef.current, rootMargin: "600px 0px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [nextOffset, failed, load]);

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Sort and topics stay put under the tabs; only the grid below scrolls. Same 20px reach past
          the content edge as the tabs, so a selected pill's glow isn't clipped */}
      <div className="shrink-0 flex flex-col gap-4 px-5 pt-2 pb-3 md:-ml-5 max-[360px]:px-0.5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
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

        {/* Topic tags, any number at once; a tag no video in this language has is greyed out */}
        {Object.keys(tagCounts).length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTags([])}
              className={`library-tag ${tags.length === 0 ? "library-tag-active" : ""}`}
            >
              {t("libraryAllTopics")}
            </button>
            {VIDEO_TAGS.map((tag) => {
              const count = tagCounts[tag] ?? 0;
              const active = tags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={active}
                  disabled={count === 0 && !active}
                  onClick={() => toggleTag(tag)}
                  className={`library-tag ${active ? "library-tag-active" : ""}`}
                >
                  {t(`tag_${tag}`)}
                  <span className="ml-1 text-[11px] tabular-nums opacity-60">{count}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
      <ScrollableContainer ref={scrollRef} className="flex-1 min-h-0 md:-ml-5">
        {videos.length === 0 && !loading ? (
          <div className="py-16">
            <Empty description={failed ? t("libraryLoadFailed") : t("noVideosFound")} />
          </div>
        ) : (
          <div className="space-y-8">
            {toSections(sort, videos).map((section) => (
              <section key={section.key}>
                {sort !== "recent" && <SectionHeading section={section} />}
                <VideoCardGrid>
                  {section.videos.map((video) => (
                    <VideoCard
                      key={`${video.channel_id}:${video.video_id}`}
                      videoId={video.video_id}
                      videoTitle={video.title}
                      progress={video.progress}
                      locked={video.locked}
                      isImageLoaded={loadedImages[video.video_id] ?? null}
                      onImageLoad={(id) => setLoadedImages((current) => ({ ...current, [id]: true }))}
                      onImageFail={(id) => setLoadedImages((current) => ({ ...current, [id]: false }))}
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
      </ScrollableContainer>
    </div>
  );
};

export default AllVideos;
