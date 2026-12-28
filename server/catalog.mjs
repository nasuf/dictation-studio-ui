// The public channels and videos, read from the same API the app uses for signed-out visitors.
// Kept in memory and refreshed in the background, so new videos and prices show up without a deploy.
import http from "node:http";
import https from "node:https";
import { checkedPrices } from "./pricing.mjs";

const MAX_AGE_MS = 60 * 60 * 1000;
// A price an admin changes should be on the pricing page soon
export const PRICES_MAX_AGE_MS = 60 * 1000;
const RETRY_AFTER_MS = 60 * 1000;
const REQUEST_TIMEOUT_MS = 20 * 1000;
const PARALLEL_REQUESTS = 3;

// node:http rather than fetch, so it also runs on a server with an older Node
const getJson = (url) =>
  new Promise((resolve, reject) => {
    const client = url.startsWith("https:") ? https : http;
    const request = client.get(url, { headers: { Accept: "application/json" } }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("error", reject);
      response.on("end", () => {
        if (response.statusCode !== 200) return reject(new Error(`${url}: HTTP ${response.statusCode}`));
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
        } catch (error) {
          reject(error);
        }
      });
    });
    request.setTimeout(REQUEST_TIMEOUT_MS, () => request.destroy(new Error(`${url}: timed out`)));
    request.on("error", reject);
  });

// Only these fields go any further: no transcripts, whatever the API returns
const toVideo = (video) => ({
  id: video.video_id,
  title: video.title || video.video_id,
  level: (video.difficulty && video.difficulty.level) || null,
  levelEstimated: Boolean(video.difficulty && video.difficulty.estimated),
  wpm: (video.difficulty && video.difficulty.wpm) || null,
  tags: Array.isArray(video.tags) ? video.tags : [],
  updatedAt: Number(video.updated_at || video.created_at) || null,
});

export async function loadCatalog(apiBase) {
  const listed = (await getJson(`${apiBase}/service/channel?visibility=public`)).filter(
    (channel) => channel.id && channel.visibility === "public"
  );
  const channels = new Array(listed.length);
  let next = 0;
  const worker = async () => {
    while (next < listed.length) {
      const index = next++;
      const channel = listed[index];
      const { videos } = await getJson(
        `${apiBase}/service/video-list/${encodeURIComponent(channel.id)}?visibility=public`
      );
      channels[index] = {
        id: channel.id,
        name: channel.name || channel.id,
        link: channel.link || null,
        image: channel.image_url_small || channel.image_url || null,
        language: channel.language || "en",
        videos: videos.filter((video) => video.video_id && video.visibility === "public").map(toVideo),
      };
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_REQUESTS }, worker));
  return { channels: channels.filter((channel) => channel.videos.length > 0) };
}

export const loadPrices = async (apiBase) => checkedPrices(await getJson(`${apiBase}/payment/prices`));

/** Also keeps the prices, which are smaller and must be newer. */
export function createCatalogStore(load, now = Date.now, { maxAge = MAX_AGE_MS, name = "public catalog" } = {}) {
  let catalog = null;
  let loadedAt = 0;
  let failedAt = -Infinity;
  let loading = null;

  const refresh = () => {
    if (loading) return loading;
    loading = load()
      .then((fresh) => {
        catalog = fresh;
        loadedAt = now();
      })
      .catch((error) => {
        // Keep serving the previous one
        failedAt = now();
        console.error(`Could not load the ${name}:`, error.message);
      })
      .then(() => {
        loading = null;
      });
    return loading;
  };

  return {
    /** The catalog, or null if it has never loaded. Waits at most waitMs, and only for the first load. */
    async get(waitMs = 0) {
      const stale = !catalog || now() - loadedAt > maxAge;
      if (stale && now() - failedAt > RETRY_AFTER_MS) refresh();
      if (!catalog && loading && waitMs > 0) {
        let timer;
        await Promise.race([loading, new Promise((resolve) => (timer = setTimeout(resolve, waitMs)))]);
        clearTimeout(timer);
      }
      return catalog;
    },
  };
}
