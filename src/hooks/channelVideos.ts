import { useCallback } from "react";
import { useDispatch } from "react-redux";
import { api } from "@/api/api";
import { VISIBILITY_OPTIONS } from "@/utils/const";
import { Video } from "@/utils/type";
import { setCachedChannelVideos } from "@/redux/videoCacheSlice";

export interface ChannelVideosResponse {
  videos: Video[];
  progress: { [videoId: string]: number };
  locked: string[];
}

// A channel's videos and progress, one request at a time per channel: hovering a channel starts it
// and the click that follows waits on the same one. A finished one is reused for a few seconds, so
// the page that click opens does not ask again. Each request is a round trip of about 0.3s on a
// warm connection and 1-3s on a new one, so starting it on hover hides most of it.
const REUSE_MS = 10_000;
const requests = new Map<string, { promise: Promise<ChannelVideosResponse>; doneAt?: number }>();

export const loadChannelVideos = (channelId: string): Promise<ChannelVideosResponse> => {
  const known = requests.get(channelId);
  if (known && (known.doneAt === undefined || Date.now() - known.doneAt < REUSE_MS)) return known.promise;

  const entry: { promise: Promise<ChannelVideosResponse>; doneAt?: number } = {
    promise: Promise.all([
      api.getVideoList(channelId, VISIBILITY_OPTIONS.Public),
      api.getChannelProgress(channelId),
    ]).then(([videoResponse, progressResponse]) => ({
      videos: videoResponse.data.videos,
      progress: progressResponse.data.progress,
      locked: progressResponse.data.locked ?? [],
    })),
  };
  requests.set(channelId, entry);
  entry.promise.then(
    () => {
      entry.doneAt = Date.now();
    },
    () => {
      // A failed one is not kept: the next call asks again
      if (requests.get(channelId) === entry) requests.delete(channelId);
    }
  );
  return entry.promise;
};

// Signing in or out changes the progress and locks: nothing loaded before is reused
export const forgetChannelVideos = () => requests.clear();

// For a channel link's onMouseEnter / onFocus / onTouchStart: loads the channel into the cache, so
// its page shows at once when the click comes
export const usePrefetchChannel = () => {
  const dispatch = useDispatch();
  return useCallback(
    (channelId: string) => {
      loadChannelVideos(channelId)
        .then((data) => dispatch(setCachedChannelVideos({ channelId, ...data })))
        .catch(() => {
          // The page itself asks again and shows the error
        });
    },
    [dispatch]
  );
};
