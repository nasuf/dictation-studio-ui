// What the pages in pages.mjs and articles.mjs are both built from
export const NAME = "Dictation Studio";
export const LEVELS = 5;
// Whether everyone can pay in US dollars (WAFFO_OPEN in the backend). Until then only admins can, and the pages
// don't mention it. When it changes, so do the `updated` dates of these pages in articles.mjs
export const USD_OPEN = false;
export const LIST_PATH = "/dictation/video";
// The articles that link to each other, by the language they are written in
export const GUIDE = { en: "/guide/dictation", zh: "/zh/guide/dictation" };
export const CHANNELS = { en: "/guide/channels", zh: "/zh/guide/channels" };
export const ABOUT = { en: "/about", zh: "/zh/about" };

export const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const link = (href, text) => `<a href="${escapeHtml(href)}">${escapeHtml(text)}</a>`;
export const channelPath = (channel) => `${LIST_PATH}/${encodeURIComponent(channel.id)}`;
export const videoPath = (channel, video) => `${channelPath(channel)}/${encodeURIComponent(video.id)}`;

const row = (tag, cells) => `<tr>${cells.map((cell, index) => {
  const name = index === 0 ? "th" : tag;
  return `<${name}${name === "th" ? ` scope="${tag === "th" ? "col" : "row"}"` : ""}>${cell}</${name}>`;
}).join("")}</tr>`;

/** Wide tables scroll sideways on a phone rather than squeeze. */
export const table = (head, rows, { wide = false } = {}) =>
  `<div class="my-6 overflow-x-auto" tabindex="0"><table${wide ? ' class="min-w-[36rem]"' : ""}><thead>${row("th", head)}</thead><tbody>${rows
    .map((cells) => row("td", cells))
    .join("")}</tbody></table></div>`;

// The backend's content/tags.py, named as tag_<key> in src/utils/i18n.ts
export const TAG_NAMES = {
  science_tech: "Science & Tech",
  nature_animals: "Nature & Animals",
  health_body: "Health & Body",
  mind_brain: "Mind & Brain",
  history_culture: "History & Culture",
  society_people: "Society & Relationships",
  work_business: "Work & Business",
  education_learning: "Education & Learning",
  daily_life: "Daily Life",
  food: "Food",
  travel_geography: "Travel & Places",
  arts_entertainment: "Arts & Entertainment",
};
export const TAG_NAMES_ZH = {
  science_tech: "科学科技",
  nature_animals: "自然与动物",
  health_body: "健康与身体",
  mind_brain: "心理与大脑",
  history_culture: "历史与文化",
  society_people: "社会与人际",
  work_business: "职场与商业",
  education_learning: "教育与学习",
  daily_life: "日常生活",
  food: "美食",
  travel_geography: "旅行与地理",
  arts_entertainment: "艺术与娱乐",
};

// Names for any language code, so a channel in a new language needs no change here
const languageNames = (locale, fallback) => {
  const names = new Intl.DisplayNames([locale], { type: "language" });
  return (code) => {
    try {
      const name = names.of(code);
      return name === code ? fallback : name;
    } catch {
      return fallback;
    }
  };
};
export const englishName = languageNames("en", "foreign language");
export const chineseName = languageNames("zh-CN", "其他语言");

/** The languages there are public videos in, the one with the most videos first. */
export const languagesOf = (catalog) => {
  const videos = new Map();
  for (const { language, videos: own } of catalog ? catalog.channels : []) {
    videos.set(language, (videos.get(language) || 0) + own.length);
  }
  return [...videos.keys()].sort((a, b) => videos.get(b) - videos.get(a));
};
/** The catalog by language, the one with the most videos first: [{ language, channels, videos }], channels with
 * the most videos first. */
export const byLanguage = (catalog) =>
  languagesOf(catalog).map((language) => {
    const channels = catalog.channels
      .filter((channel) => channel.language === language)
      .sort((a, b) => b.videos.length - a.videos.length);
    return { language, channels, videos: channels.reduce((sum, channel) => sum + channel.videos.length, 0) };
  });
// The interface and the AI explanations, chosen separately: UI_LANGUAGES in src/utils/uiLanguage.ts and
// EXPLANATION_LANGUAGES in src/hooks/useExplanationLanguage.ts
export const READING_LANGUAGES = ["en", "zh-Hans", "zh-Hant", "ja", "ko", "es", "fr", "de"];
// Videos with AI overviews and sentence analysis: SUPPORTED_LANGUAGES in the backend's insights/generator.py
export const AI_LANGUAGES = ["en", "ja", "ko", "de", "es", "fr"];
export const joinNames = (locale, names) => new Intl.ListFormat(locale).format([...new Set(names)]);

export const totalVideos = (catalog) => catalog.channels.reduce((sum, channel) => sum + channel.videos.length, 0);

export const breadcrumbs = (site, trail) => ({
  "@type": "BreadcrumbList",
  itemListElement: trail.map(([name, path], index) => ({
    "@type": "ListItem",
    position: index + 1,
    name,
    item: site + path,
  })),
});
