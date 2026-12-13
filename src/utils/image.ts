// Channel avatars and video thumbnails, at the size they are shown at.

// The server gives channels two addresses: image_url at 2400px, for the cards, and image_url_small,
// the stored s800, for the 16-28px spots where the big one would only cost bandwidth
export const smallAvatar = (url: string) => url.replace("=s2400-", "=s800-") || url;

// A video's thumbnail: the name YouTube gives its jpg version (hq, sd or maxres)
export type ThumbnailSize = "mq" | "hq" | "sd" | "maxres";

const JPG_SIZE: Record<ThumbnailSize, string> = { mq: "mqdefault", hq: "hqdefault", sd: "sddefault", maxres: "maxresdefault" };

// HD first, then the next one down: YouTube leaves out the large sizes (sddefault and
// maxresdefault are 404) for many videos, and each size is cached after the first failure
export const THUMBNAIL_FALLBACK: Record<ThumbnailSize, ThumbnailSize | null> = {
  maxres: "sd",
  sd: "hq",
  hq: "mq",
  mq: null,
};

export const thumbnailUrl = (videoId: string, size: ThumbnailSize = "hq") =>
  `https://img.youtube.com/vi/${videoId}/${JPG_SIZE[size]}.jpg`;

// A 16:9 picture for a card about twice as wide as the 320x180 mqdefault, and a 16:9 one for the
// player-sized spots (the highest sddefault reaches is 640x480)
export const CARD_THUMBNAIL: ThumbnailSize = "hq";
export const WIDE_THUMBNAIL: ThumbnailSize = "sd";
// Small list rows (the sidebar's 36x24)
export const ROW_THUMBNAIL: ThumbnailSize = "mq";

// onError for a thumbnail <img>: steps down to the next size, and if the smallest one fails too
// hands over to onFail (to show a placeholder)
export const fallbackThumbnail =
  (videoId: string, size: ThumbnailSize, onFail?: (event: { currentTarget: HTMLImageElement }) => void) =>
  (event: { currentTarget: HTMLImageElement }) => {
    const next = THUMBNAIL_FALLBACK[size];
    if (next) event.currentTarget.src = thumbnailUrl(videoId, next);
    else onFail?.(event);
  };