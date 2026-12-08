import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { api } from "@/api/api";
import { RootState } from "@/redux/store";
import { setChannels } from "@/redux/videoProgressSlice";
import { LANGUAGES, VISIBILITY_OPTIONS } from "@/utils/const";
import { Channel } from "@/utils/type";

// The channel a page belongs to. Taken from the channel list in the store; a page opened directly
// (a shared dictation link) loads that list itself, once, for the others to reuse.
export function useChannel(channelId?: string): Channel | undefined {
  const dispatch = useDispatch();
  const channels = useSelector((state: RootState) => state.videoProgress.channels);
  const channel = channels.find((c) => c.id === channelId);
  const missing = !!channelId && channels.length === 0;

  useEffect(() => {
    if (!missing) return;
    let cancelled = false;
    api
      .getChannels(VISIBILITY_OPTIONS.Public, LANGUAGES.All)
      .then((response) => {
        if (!cancelled && Array.isArray(response.data)) dispatch(setChannels(response.data));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [missing, dispatch]);

  return channel;
}
