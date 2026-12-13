import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { Channel, LibraryVideo, LibrarySort, Video } from "@/utils/type";

// What the pages have loaded already, so going back to a page shows it at once while a fresh copy
// loads behind it. In memory only: a reload starts empty.

export interface ChannelVideos {
  videos: Video[];
  progress: { [videoId: string]: number };
  locked: string[];
}

export interface LibraryPage {
  videos: LibraryVideo[];
  // How many videos have each tag in this language, whatever tags are chosen
  tags: Partial<Record<string, number>>;
  // How many videos the query has in all
  total: number;
  // Where the next page starts, or null when every video is there (by channel, where one fetch
  // holds the whole language, and for a query the cache has nothing more of)
  next: number | null;
}

export type LibraryQuery = LibraryPage;

interface LibraryCache {
  // The first page of every query loaded so far, for the tag counts and the load-more position
  pages: { [query: string]: LibraryQuery };
  // Every video of one language, by channel, in one order (the groupings are by channel there)
  byChannel: { [key: string]: LibraryPage };
  // The same, for any other order, in pages (groupings by level and progress span pages)
  paged: { [key: string]: LibraryQuery };
}

interface VideoCacheState {
  channels: Channel[] | null;
  channelVideos: { [channelId: string]: ChannelVideos };
  library: LibraryCache;
}

const initialState: VideoCacheState = {
  channels: null,
  channelVideos: {},
  library: { pages: {}, byChannel: {}, paged: {} },
};

// The query keys: language and sort, then tags and page start
export const libraryByChannelKey = (language: string) => `${language}|channel`;
export const libraryPagedKey = (language: string, sort: LibrarySort, tags: string[], offset: number) =>
  `${language}|${sort}|${[...tags].sort().join(",")}|${offset}`;
export const libraryFirstPageKey = (language: string, sort: LibrarySort, tags: string[]) =>
  libraryPagedKey(language, sort, tags, 0);

const videoCacheSlice = createSlice({
  name: "videoCache",
  initialState,
  reducers: {
    setCachedChannels: (state, action: PayloadAction<Channel[]>) => {
      state.channels = action.payload;
    },
    setCachedChannelVideos: (
      state,
      action: PayloadAction<{
        channelId: string;
        videos: Video[];
        progress: { [videoId: string]: number };
        locked: string[];
      }>
    ) => {
      const { channelId, videos, progress, locked } = action.payload;
      state.channelVideos[channelId] = { videos, progress, locked };
    },
    setLibraryFirstPage: (
      state,
      action: PayloadAction<{ query: string; page: LibraryQuery }>
    ) => {
      state.library.pages[action.payload.query] = action.payload.page;
    },
    setLibraryByChannel: (
      state,
      action: PayloadAction<{ key: string; page: LibraryPage }>
    ) => {
      state.library.byChannel[action.payload.key] = action.payload.page;
    },
    setLibraryPage: (
      state,
      action: PayloadAction<{ key: string; page: LibraryQuery }>
    ) => {
      state.library.paged[action.payload.key] = action.payload.page;
    },
    appendLibraryPage: (
      state,
      action: PayloadAction<{ key: string; videos: LibraryVideo[]; next: number | null }>
    ) => {
      const entry = state.library.paged[action.payload.key];
      if (!entry) return;
      entry.videos.push(...action.payload.videos);
      entry.next = action.payload.next;
    },
    // A video opened on the quota: its progress exists, and the quota decided whether it is locked.
    // Only the cache moves; the server is the one that records it.
    markVideoOpened: (state, action: PayloadAction<{ channelId: string; videoId: string }>) => {
      const { channelId, videoId } = action.payload;
      const cached = state.channelVideos[channelId];
      if (cached) {
        cached.progress[videoId] = cached.progress[videoId] ?? 0;
        cached.locked = cached.locked.filter((id) => id !== videoId);
      }
      for (const cache of [state.library.pages, state.library.paged]) {
        for (const entry of Object.values(cache)) {
          entry.videos = entry.videos.map((video) =>
            video.channel_id === channelId && video.video_id === videoId
              ? { ...video, started: true, locked: false }
              : video
          );
        }
      }
      Object.values(state.library.byChannel).forEach((page) => {
        page.videos = page.videos.map((video) =>
          video.channel_id === channelId && video.video_id === videoId ? { ...video, locked: false } : video
        );
      });
    },
    // Signing out leaves nothing of this account behind
    clearVideoCache: () => initialState,
  },
});

export const {
  setCachedChannels,
  setCachedChannelVideos,
  setLibraryFirstPage,
  setLibraryByChannel,
  setLibraryPage,
  appendLibraryPage,
  markVideoOpened,
  clearVideoCache,
} = videoCacheSlice.actions;

export default videoCacheSlice.reducer;