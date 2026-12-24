// What the pages in pages.mjs and articles.mjs are both built from
export const NAME = "Dictation Studio";
export const LEVELS = 5;
export const LIST_PATH = "/dictation/video";

export const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const link = (href, text) => `<a href="${escapeHtml(href)}">${escapeHtml(text)}</a>`;
export const channelPath = (channel) => `${LIST_PATH}/${encodeURIComponent(channel.id)}`;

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
