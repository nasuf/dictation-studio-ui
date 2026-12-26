// The channels ranked by the level of their videos, for the pages in articles.mjs and languageChannels.mjs
import { channelPath, escapeHtml, link, table, TAG_NAMES, videoPath } from "./shared.mjs";

export const median = (numbers) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)];

// Channels that teach English, as opposed to ones for everyone. New ones have to be added by hand
const LEARNER_CHANNELS = new Set([
  "bbc_learning_english",
  "bob_the_canadian",
  "english_with_lucy",
  "speak_english_with_vanessa",
]);
// With fewer videos than this, an average says little
export const MIN_VIDEOS = 5;
const MAX_TOPICS = 3;
const TOPIC_SHARE = 0.3;

/** Topics on a fair share of the videos, most common first; none while most videos have no tags yet. */
const topicsOf = (videos) => {
  if (videos.filter((video) => video.tags.length).length < videos.length / 2) return [];
  const counts = new Map();
  for (const tag of videos.flatMap((video) => video.tags)) counts.set(tag, (counts.get(tag) || 0) + 1);
  return [...counts]
    .filter(([tag, count]) => TAG_NAMES[tag] && count >= videos.length * TOPIC_SHARE)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_TOPICS)
    .map(([tag]) => tag);
};

const bySpeed = (a, b) => (a.wpm || 0) - (b.wpm || 0);

/** The channels in a language from the easiest to the hardest, by the average level of their videos. English
 * videos are measured, so they have a speed too; the level of the others is an estimate. */
export const rankedChannels = (catalog, language = "en") =>
  (catalog ? catalog.channels : [])
    .filter((channel) => channel.language === language)
    .map((channel) => {
      const videos = channel.videos.filter((video) => video.level && (video.wpm || language !== "en"));
      return {
        channel,
        videos: videos.length,
        // Rounded as it is shown, so no channel seems to be in the wrong group
        level: Math.round((videos.reduce((sum, video) => sum + video.level, 0) / videos.length) * 10) / 10,
        wpm: language === "en" ? median(videos.map((video) => video.wpm)) : null,
        topics: topicsOf(videos),
        easiest: [...videos].sort((a, b) => a.level - b.level || bySpeed(a, b))[0],
        forLearners: LEARNER_CHANNELS.has(channel.id),
      };
    })
    .filter(({ videos }) => videos >= MIN_VIDEOS)
    .sort((a, b) => a.level - b.level || bySpeed(a, b) || b.videos - a.videos);

/** Channels with a lower average level are the easy ones. */
export const EASY_BELOW = 2.5;

export const channelLinks = (channels) => channels.map((channel) => link(channelPath(channel), channel.name.trim()));

export const channelList = (ranked) => (site) => ({
  "@type": "ItemList",
  itemListOrder: "https://schema.org/ItemListOrderAscending",
  itemListElement: ranked.map(({ channel }, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: channel.name.trim(),
    url: site + channelPath(channel),
  })),
});

/** Channels with their topics and easiest video. `head` names the columns: channel, level, speed when it's
 * known, and videos. `language` is the videos'. */
export const channelTable = (head, words, ranked, language = "en") =>
  table(
    head,
    ranked.map(({ channel, videos, level, wpm, topics, easiest, forLearners }) => {
      const notes = [forLearners && words.forLearners, ...topics.map((tag) => words.topics[tag])].filter(Boolean);
      const small = 'class="mt-1 block text-sm font-normal text-neutral-600 dark:text-neutral-400"';
      return [
        `${link(channelPath(channel), channel.name.trim())}${
          notes.length ? `<span ${small}>${escapeHtml(notes.join(words.comma))}</span>` : ""
        }<span ${small}>${words.easiest} <span lang="${escapeHtml(language)}">${link(videoPath(channel, easiest), easiest.title)}</span></span>`,
        level.toFixed(1),
        ...(wpm ? [wpm] : []),
        videos,
      ];
    })
  );
