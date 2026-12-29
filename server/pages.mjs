// What each public address says to search engines and AI crawlers, most of which don't run JavaScript:
// title, description, structured data and a plain HTML version of the page. Every visitor gets the same
// HTML; the app replaces the plain version as soon as it starts.
import { articleLinks, articlePage, ARTICLES } from "./articles.mjs";
import {
  breadcrumbs,
  byLanguage,
  channelPath,
  chineseName,
  englishName,
  escapeHtml,
  joinNames,
  languagesOf,
  LEVELS,
  link,
  LIST_PATH,
  NAME,
  READING_LANGUAGES,
  TAG_NAMES,
  totalVideos,
  videoPath,
} from "./shared.mjs";

// For the pages with no picture of their own; the file is in public/
const SHARE_IMAGE = { path: "/og-image.png", width: 1200, height: 630, alt: `${NAME}: type what you hear` };

// Keep in step with the product: FREE_DICTATION_LIMIT in the backend's payments/plans.py, the
// dictation modes, and the minimum width in src/App.tsx
const faq = (languages) => [
  [
    "What is Dictation Studio?",
    "Dictation Studio is a website for practising listening in a foreign language by dictation. You play a real YouTube video sentence by sentence, type what you hear, and every word is checked at once.",
  ],
  [
    "Which languages can I practise?",
    `${
      languages.length ? `There are videos in ${joinNames("en", languages.map(englishName))} now. ` : ""
    }Dictation Studio is not limited to one language, and more are planned.`,
  ],
  [
    "Can I read the site and its AI explanations in my own language?",
    `Yes, in ${joinNames("en", READING_LANGUAGES.map(englishName))}. You choose the language of the interface and of the explanations separately from the language you practise, so you can, for example, practise German with explanations in Korean.`,
  ],
  [
    "Is Dictation Studio free?",
    "Yes, to start with: a free account can dictate 5 videos, with no card needed, and practise them as often as you like. A paid membership removes the limit.",
  ],
  [
    "Do I need an account?",
    "You can browse every channel and video without one. Dictating a video needs a free account.",
  ],
  [
    "How do I choose a video at my level?",
    "English videos are graded from level 1 (easiest) to level 5 (hardest), estimated from speaking speed, sentence length and how many rare words are used. Videos in other languages have the same five levels, estimated by AI from their titles and subtitles. Many also say in the title who they are for, such as A2, JLPT N5 or TOPIK 1.",
  ],
  [
    "What kinds of dictation are there?",
    "Two. In word-by-word dictation you type exactly what you hear. In meaning dictation you say what each sentence means in your own words, and AI scores how well you understood it.",
  ],
  [
    "Which devices does it work on?",
    "It runs in the browser on computers and tablets. Phone screens are too narrow for it.",
  ],
];

const faqZh = (languages) => [
  [
    "Dictation Studio 是什么？",
    "Dictation Studio 是一个用听写练外语听力的网站。你逐句播放真实的 YouTube 视频，写下听到的内容，每个词都会即时批改。",
  ],
  [
    "可以练哪些语言？",
    `${
      languages.length ? `目前有${joinNames("zh-CN", languages.map(chineseName))}视频。` : ""
    }Dictation Studio 不限于一种语言，后续会开放更多语言。`,
  ],
  [
    "界面和 AI 讲解可以用我的母语吗？",
    `可以，支持${joinNames("zh-CN", READING_LANGUAGES.map(chineseName))}。界面语言和讲解语言都与练习的语言分开选，比如可以练德语，用中文看讲解。`,
  ],
  [
    "Dictation Studio 免费吗？",
    "可以免费开始：免费账号一共可以听写 5 个视频，不需要绑定银行卡，这些视频可以反复练习。付费会员不限数量。",
  ],
  ["需要注册吗？", "浏览频道和视频不需要注册，开始听写需要一个免费账号。"],
  [
    "怎么选适合自己的视频？",
    "英语视频分为 1 级（最简单）到 5 级（最难），根据语速、句子长度和生僻词比例估算。其他语言的视频也分这 5 级，由 AI 根据标题和字幕估算。很多标题还写明了适合的水平，比如 A2、JLPT N5 或 TOPIK 1。",
  ],
  [
    "有哪些听写方式？",
    "有两种：逐词听写，写下听到的每个词；语义听写，用自己的话说出每句话的意思，由 AI 按理解程度打分。",
  ],
  ["支持哪些设备？", "在电脑和平板的浏览器里使用，手机屏幕太窄，暂不支持。"],
];

const count = (n, noun) => `${n} ${noun}${n === 1 ? "" : "s"}`;
const languageName = (channel) => englishName(channel.language);

const youtubeUrl = (video) => `https://www.youtube.com/watch?v=${encodeURIComponent(video.id)}`;

const levelRange = (videos) => {
  const levels = videos.map((video) => video.level).filter(Boolean);
  if (levels.length === 0) return null;
  const [low, high] = [Math.min(...levels), Math.max(...levels)];
  return low === high ? `level ${low} of ${LEVELS}` : `levels ${low} to ${high} of ${LEVELS}`;
};

const videoFacts = (video) =>
  [
    video.level && `level ${video.level} of ${LEVELS}`,
    video.wpm && `${video.wpm} words per minute`,
  ].filter(Boolean);

const faqHtml = (questions) =>
  questions.map(([question, answer]) => `<h3>${escapeHtml(question)}</h3><p>${escapeHtml(answer)}</p>`).join("");

const channelsHtml = (channels) =>
  `<ul>${channels
    .map((channel) => {
      const levels = levelRange(channel.videos);
      return `<li>${link(channelPath(channel), channel.name)}: ${languageName(channel)}, ${count(channel.videos.length, "video")}${
        levels ? `, ${levels}` : ""
      }</li>`;
    })
    .join("")}</ul>`;

/** Every channel, under a heading for its language once there are several. */
const channelListHtml = (catalog, heading) => {
  const groups = byLanguage(catalog);
  if (groups.length < 2) return channelsHtml(catalog.channels);
  return groups
    .map(
      ({ language, channels, videos }) =>
        `<${heading}>${escapeHtml(englishName(language))}: ${count(videos, "video")} from ${count(channels.length, "channel")}</${heading}>${channelsHtml(channels)}`
    )
    .join("");
};

function homePage(site, catalog) {
  const languages = languagesOf(catalog);
  const questions = faq(languages);
  const questionsZh = faqZh(languages);
  const description = `Practise listening in a foreign language by dictation with real YouTube videos${
    languages.length ? `, now in ${joinNames("en", languages.map(englishName))}` : ""
  }. Type what you hear, sentence by sentence, and get every word checked instantly. Free to start.`;
  const library = catalog
    ? `<h2>Channels to practise with</h2><p>${count(totalVideos(catalog), "video")} from ${count(
        catalog.channels.length,
        "YouTube channel"
      )}.</p>${channelListHtml(catalog, "h3")}`
    : "";
  return {
    path: "/",
    title: `${NAME} – Foreign language listening practice by dictation`,
    description,
    jsonLd: [
      { "@type": "WebSite", name: NAME, url: `${site}/` },
      {
        "@type": "WebApplication",
        name: NAME,
        url: `${site}/`,
        description,
        applicationCategory: "EducationalApplication",
        operatingSystem: "Any (web browser)",
        inLanguage: READING_LANGUAGES,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD", description: "5 videos" },
      },
    ],
    body:
      `<h1>${NAME}</h1><p>${escapeHtml(description)}</p>` +
      `<p>${link(LIST_PATH, "Browse all channels and videos")}</p>` +
      `<ul>${articleLinks().join("")}</ul>` +
      `<h2>Questions and answers</h2>${faqHtml(questions)}` +
      `<section lang="zh-CN"><h2>常见问题</h2>${faqHtml(questionsZh)}</section>${library}`,
  };
}

const MAX_LANGUAGES_IN_TITLE = 3;

function listPage(site, catalog) {
  const languages = languagesOf(catalog).map(englishName);
  const few = languages.length <= MAX_LANGUAGES_IN_TITLE;
  const practice =
    languages.length === 0
      ? "foreign language dictation practice"
      : few
      ? `${joinNames("en", languages)} dictation practice`
      : `dictation practice in ${languages.length} languages`;
  const heading = `YouTube channels for ${practice}`;
  const graded = Boolean(catalog && levelRange(catalog.channels.flatMap((channel) => channel.videos)));
  return {
    path: LIST_PATH,
    title: `${heading} | ${NAME}`,
    description: catalog
      ? `${count(totalVideos(catalog), "video")} from ${count(catalog.channels.length, "YouTube channel")} for listening and dictation practice in ${joinNames("en", languages)}.`
      : "YouTube channels for listening and dictation practice in a foreign language.",
    jsonLd: catalog
      ? [
          {
            "@type": "ItemList",
            itemListElement: catalog.channels.map((channel, index) => ({
              "@type": "ListItem",
              position: index + 1,
              name: channel.name,
              url: site + channelPath(channel),
            })),
          },
        ]
      : [],
    body:
      `<h1>${escapeHtml(heading)}</h1>` +
      `<p>Pick a channel, then a video.${
        graded ? ` Where a level is shown, 1 is the easiest and ${LEVELS} the hardest.` : ""
      }</p>` +
      (catalog ? channelListHtml(catalog, "h2") : "") +
      `<ul>${articleLinks("en").join("")}</ul>`,
  };
}

function channelPage(site, channel) {
  const language = languageName(channel);
  const levels = levelRange(channel.videos);
  const description = `Practise ${language} listening with ${count(channel.videos.length, "video")} from ${channel.name}${
    levels ? `, ${levels}` : ""
  }. Type what you hear and get every word checked.`;
  const byLevel = [...channel.videos].sort((a, b) => (a.level || 99) - (b.level || 99));
  return {
    path: channelPath(channel),
    title: `${channel.name}: ${language} dictation practice | ${NAME}`,
    description,
    image: channel.image,
    jsonLd: [
      {
        "@type": "CollectionPage",
        name: `${channel.name}: ${language} dictation practice`,
        url: site + channelPath(channel),
        description,
        mainEntity: {
          "@type": "ItemList",
          itemListElement: byLevel.map((video, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: video.title,
            url: site + videoPath(channel, video),
          })),
        },
      },
      breadcrumbs(site, [
        [NAME, "/"],
        ["Channels", LIST_PATH],
        [channel.name, channelPath(channel)],
      ]),
    ],
    body:
      `<p>${link("/", NAME)} › ${link(LIST_PATH, "Channels")}</p>` +
      `<h1>${escapeHtml(channel.name)}: ${language} dictation practice</h1><p>${escapeHtml(description)}</p>` +
      (channel.link ? `<p>The videos are by ${link(channel.link, `${channel.name} on YouTube`)}.</p>` : "") +
      `<h2>${levels ? "Videos, easiest first" : "Videos"}</h2><ul>${byLevel
        .map((video) => {
          const facts = videoFacts(video);
          return `<li>${link(videoPath(channel, video), video.title)}${facts.length ? ` (${facts.join(", ")})` : ""}</li>`;
        })
        .join("")}</ul>`,
  };
}

const RELATED_VIDEOS = 8;

function videoPage(site, channel, video) {
  const language = languageName(channel);
  const facts = videoFacts(video);
  const topics = video.tags.map((tag) => TAG_NAMES[tag]).filter(Boolean);
  const description = `Practise ${language} listening with “${video.title}” by ${channel.name}${
    facts.length ? `: ${facts.join(", ")}` : ""
  }. Type what you hear and get every word checked.`;
  const distance = (other) => Math.abs((other.level || 99) - (video.level || 99));
  const related = channel.videos
    .filter((other) => other.id !== video.id)
    .sort((a, b) => distance(a) - distance(b))
    .slice(0, RELATED_VIDEOS);
  return {
    path: videoPath(channel, video),
    title: `${video.title} – ${language} dictation practice | ${NAME}`,
    description,
    image: `https://i.ytimg.com/vi/${encodeURIComponent(video.id)}/hqdefault.jpg`,
    showsVideo: true,
    jsonLd: [
      {
        // Not a VideoObject: the video is the creator's, this is an exercise based on it
        "@type": "LearningResource",
        name: `${video.title} – ${language} dictation practice`,
        url: site + videoPath(channel, video),
        description,
        learningResourceType: "Dictation exercise",
        teaches: `${language} listening`,
        inLanguage: channel.language,
        ...(video.level ? { educationalLevel: `Level ${video.level} of ${LEVELS}` } : {}),
        ...(topics.length ? { about: topics } : {}),
        isBasedOn: youtubeUrl(video),
        provider: { "@type": "Organization", name: NAME, url: `${site}/` },
      },
      breadcrumbs(site, [
        [NAME, "/"],
        ["Channels", LIST_PATH],
        [channel.name, channelPath(channel)],
        [video.title, videoPath(channel, video)],
      ]),
    ],
    body:
      `<p>${link("/", NAME)} › ${link(LIST_PATH, "Channels")} › ${link(channelPath(channel), channel.name)}</p>` +
      `<h1>${escapeHtml(video.title)}</h1><p>${escapeHtml(description)}</p><ul>` +
      `<li>Video by ${link(channel.link || youtubeUrl(video), channel.name)}, ${link(youtubeUrl(video), "watch the original on YouTube")}</li>` +
      (video.level ? `<li>Difficulty: level ${video.level} of ${LEVELS} (1 is the easiest${video.levelEstimated ? ", estimated by AI" : ""})</li>` : "") +
      (video.wpm ? `<li>Speaking speed: ${video.wpm} words per minute</li>` : "") +
      (topics.length ? `<li>Topics: ${escapeHtml(topics.join(", "))}</li>` : "") +
      `</ul><p>Sign in with a free account to dictate this video.</p>` +
      (related.length
        ? `<h2>More from ${escapeHtml(channel.name)}${video.level ? " at a similar level" : ""}</h2><ul>${related
            .map((other) => `<li>${link(videoPath(channel, other), other.title)}</li>`)
            .join("")}</ul>`
        : ""),
  };
}

/** The page at a decoded path, or null when it isn't one for search engines (account, admin, unknown). */
export function findPage(site, path, catalog, now = Date.now(), prices = undefined) {
  const parts = path.split("/").filter(Boolean);
  if (parts.length === 0) return homePage(site, catalog);
  const article = articlePage(site, `/${parts.join("/")}`, catalog, now, prices);
  if (article) return article;
  if (parts[0] !== "dictation") return null;
  if (parts.length === 1 || (parts.length === 2 && parts[1] === "video")) return listPage(site, catalog);
  if (parts[1] !== "video" || parts.length > 4 || !catalog) return null;
  const channel = catalog.channels.find((c) => c.id === parts[2]);
  if (!channel) return null;
  if (parts.length === 3) return channelPage(site, channel);
  const video = channel.videos.find((v) => v.id === parts[3]);
  return video ? videoPage(site, channel, video) : null;
}

/** Whether the path is a channel or a video, which can't be told from an unknown one without the catalog. */
export const needsCatalog = (path) => /^\/dictation\/video\/[^/]+/.test(path);

// With JavaScript the app is about to draw the page, so the plain version would only flash by
const PLAIN_PAGE_HEAD = [
  `<style>.js .plain-page{display:none}.plain-page{max-width:46rem;margin:0 auto;padding:2rem 1rem;font-family:system-ui,sans-serif;line-height:1.6}</style>`,
  `<script>document.documentElement.classList.add("js")</script>`,
];
// The app's own setting, see src/hooks/useThemeMode.ts
const THEME_SCRIPT = `<script>try{var m=localStorage.getItem("themeMode");if(m==="dark"||(m!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}</script>`;

function headHtml(site, page) {
  const url = escapeHtml(site + page.path);
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);
  const jsonLd = { "@context": "https://schema.org", "@graph": page.jsonLd };
  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<link rel="canonical" href="${url}" />`,
    ...(page.alternates || []).map(
      ([language, path]) => `<link rel="alternate" hreflang="${language}" href="${escapeHtml(site + path)}" />`
    ),
    `<meta property="og:type" content="${page.standalone ? "article" : "website"}" />`,
    `<meta property="og:site_name" content="${NAME}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${url}" />`,
    ...(page.image
      ? [`<meta property="og:image" content="${escapeHtml(page.image)}" />`]
      : [
          `<meta property="og:image" content="${escapeHtml(site + SHARE_IMAGE.path)}" />`,
          `<meta property="og:image:width" content="${SHARE_IMAGE.width}" />`,
          `<meta property="og:image:height" content="${SHARE_IMAGE.height}" />`,
          `<meta property="og:image:alt" content="${escapeHtml(SHARE_IMAGE.alt)}" />`,
        ]),
    // Where Google looks for a video's thumbnail; it doesn't take og:image for that
    page.showsVideo ? `<meta property="og:video:image" content="${escapeHtml(page.image)}" />` : "",
    `<meta name="twitter:card" content="${page.image ? "summary" : "summary_large_image"}" />`,
    page.jsonLd.length
      ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>`
      : "",
    ...(page.standalone ? [THEME_SCRIPT] : PLAIN_PAGE_HEAD),
  ]
    .filter(Boolean)
    .join("\n    ");
}

const DEFAULT_HEAD = /<!-- page-head -->[\s\S]*?<!-- \/page-head -->/;
const EMPTY_ROOT = '<div id="root"></div>';
const APP_CODE = /\s*<(?:script type="module"[^>]*><\/script>|link rel="modulepreload"[^>]*>)/g;

/** index.html with the page filled in. `index: false` keeps an address out of search results. */
export function renderHtml(template, site, page, { index = true } = {}) {
  if (!page) {
    return index ? template : template.replace("</head>", () => `  <meta name="robots" content="noindex" />\n  </head>`);
  }
  // Finished pages: the app's stylesheet without the app, which fixes the page to the window's height
  if (page.standalone) {
    return template
      .replace(APP_CODE, "")
      .replace(/<html[^>]*>/, `<html lang="${page.lang}" class="h-auto overflow-auto [&.dark]:bg-neutral-950">`)
      .replace(DEFAULT_HEAD, () => headHtml(site, page))
      .replace("<body>", '<body class="h-auto overflow-visible bg-white dark:bg-none dark:bg-neutral-950">')
      .replace(EMPTY_ROOT, () => page.body);
  }
  // Replacer functions: a "$&" in a video title must stay as it is
  return template
    .replace(DEFAULT_HEAD, () => headHtml(site, page))
    .replace(EMPTY_ROOT, () => `<div id="root"><main class="plain-page">${page.body}</main></div>`);
}

export function sitemapXml(site, catalog) {
  const day = (ms) => new Date(ms).toISOString().slice(0, 10);
  const newest = (videos) => Math.max(0, ...videos.map((video) => video.updatedAt || 0));
  const entry = (path, updatedAt) =>
    `<url><loc>${escapeHtml(site + path)}</loc>${updatedAt ? `<lastmod>${day(updatedAt)}</lastmod>` : ""}</url>`;
  const urls = [
    entry("/"),
    ...ARTICLES.map((article) => entry(article.path, Date.parse(article.updated))),
    entry(LIST_PATH, newest(catalog.channels.flatMap((channel) => channel.videos))),
  ];
  for (const channel of catalog.channels) {
    urls.push(entry(channelPath(channel), newest(channel.videos)));
    for (const video of channel.videos) urls.push(entry(videoPath(channel, video), video.updatedAt));
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

// Named so it's clear they are welcome; "*" already lets them in
const WELCOME_BOTS = [
  "Googlebot",
  "Google-Extended",
  "Bingbot",
  "Baiduspider",
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
];

// /ds/service stays open: Google runs the app, which reads the channel and video lists from it
export const robotsTxt = (site) =>
  `${[...WELCOME_BOTS, "*"].map((bot) => `User-agent: ${bot}`).join("\n")}
Allow: /
Disallow: /ds/auth/
Disallow: /ds/user/
Disallow: /ds/payment/
Disallow: /ds/ai/

Sitemap: ${site}/sitemap.xml
`;
