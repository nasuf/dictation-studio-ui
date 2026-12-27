import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { api } from "@/api/api";
import { RootState } from "@/redux/store";
import { VISIBILITY_OPTIONS } from "@/utils/const";
import { Video } from "@/utils/type";

// The channel's public videos: from the list the visitor came from, or loaded when a page is opened directly.
// A video that isn't in the kept list is looked for in a fresh one before `missing` says it is gone.
export function useChannelVideos(channelId?: string, videoId?: string): { videos?: Video[]; missing: boolean } {
  const cached = useSelector((state: RootState) =>
    channelId ? state.videoCache.channelVideos[channelId]?.videos : undefined
  );
  const [loaded, setLoaded] = useState<{ channelId: string; videos: Video[] } | null>(null);
  const has = (list?: Video[]) => !!list?.some((video) => video.video_id === videoId);
  const lookAgain = !!channelId && (!cached || (!!videoId && !has(cached)));

  useEffect(() => {
    if (!lookAgain) return;
    let cancelled = false;
    api
      .getVideoList(channelId, VISIBILITY_OPTIONS.Public)
      .then((response) => {
        if (!cancelled && Array.isArray(response.data?.videos)) setLoaded({ channelId, videos: response.data.videos });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [lookAgain, channelId]);

  const fresh = loaded?.channelId === channelId ? loaded?.videos : undefined;
  return { videos: (lookAgain ? fresh : undefined) ?? cached ?? fresh, missing: lookAgain && !!fresh && !has(fresh) };
}
