// The dictation guide, the channels by level, the product page, the prices (pricing.mjs) and the policies (policies.mjs), in English and Chinese. Unlike the pages in pages.mjs, which
// the app replaces when it starts, these are finished pages: everyone reads this HTML, phones included.
// Counts, languages, speeds and channels come from the catalog; without it those sentences are left out.
import {
  AI_LANGUAGES,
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
  table,
  TAG_NAMES,
  TAG_NAMES_ZH,
  totalVideos,
  videoPath,
} from "./shared.mjs";
import { PRIVACY, privacyEn, privacyZh, REFUNDS, refundsEn, refundsZh, TERMS, termsEn, termsZh } from "./policies.mjs";
import { application, plansEn, plansZh, PRICING, pricingEn, pricingZh } from "./pricing.mjs";

const GUIDE = { en: "/guide/dictation", zh: "/zh/guide/dictation" };
const CHANNELS = { en: "/guide/channels", zh: "/zh/guide/channels" };
const ABOUT = { en: "/about", zh: "/zh/about" };
const HTML_LANG = { en: "en", zh: "zh-CN" };

// Set `updated` to the day the text changes; readers and the sitemap see it. `plain` pages, the prices and the
// policies, are no articles and don't end by sending the reader to the videos
export const ARTICLES = [
  { path: GUIDE.en, lang: "en", paths: GUIDE, updated: "2026-12-26", label: "How to practise dictation", page: guideEn },
  { path: GUIDE.zh, lang: "zh", paths: GUIDE, updated: "2026-12-26", label: "听写练习怎么做", page: guideZh },
  { path: CHANNELS.en, lang: "en", paths: CHANNELS, updated: "2026-12-26", label: "YouTube channels by level", page: channelsEn },
  { path: CHANNELS.zh, lang: "zh", paths: CHANNELS, updated: "2026-12-26", label: "按难度选频道", page: channelsZh },
  { path: ABOUT.en, lang: "en", paths: ABOUT, updated: "2026-12-26", label: `About ${NAME}`, page: aboutEn },
  { path: ABOUT.zh, lang: "zh", paths: ABOUT, updated: "2026-12-26", label: `关于 ${NAME}`, page: aboutZh },
  { path: PRICING.en, lang: "en", paths: PRICING, updated: "2026-12-26", plain: true, label: "Pricing", page: pricingEn },
  { path: PRICING.zh, lang: "zh", paths: PRICING, updated: "2026-12-26", plain: true, label: "价格", page: pricingZh },
  { path: TERMS.en, lang: "en", paths: TERMS, updated: "2026-12-25", plain: true, label: "Terms", page: termsEn },
  { path: TERMS.zh, lang: "zh", paths: TERMS, updated: "2026-12-25", plain: true, label: "服务条款", page: termsZh },
  { path: PRIVACY.en, lang: "en", paths: PRIVACY, updated: "2026-12-25", plain: true, label: "Privacy", page: privacyEn },
  { path: PRIVACY.zh, lang: "zh", paths: PRIVACY, updated: "2026-12-25", plain: true, label: "隐私政策", page: privacyZh },
  { path: REFUNDS.en, lang: "en", paths: REFUNDS, updated: "2026-12-25", plain: true, label: "Refunds", page: refundsEn },
  { path: REFUNDS.zh, lang: "zh", paths: REFUNDS, updated: "2026-12-25", plain: true, label: "退款政策", page: refundsZh },
];
const PUBLISHED = "2026-12-24";
const PLAIN_PUBLISHED = "2026-12-25";

export const isArticle = (path) => ARTICLES.some((article) => article.path === path.replace(/\/+$/, ""));

/** Whether the page is little without the catalog: the list of channels is what it's for. */
export const isCatalogArticle = (path) => Object.values(CHANNELS).includes(path.replace(/\/+$/, ""));

/** List items linking to the articles, all of them or those in one language. */
export const articleLinks = (lang) =>
  ARTICLES.filter((article) => !lang || article.lang === lang).map(
    (article) =>
      `<li lang="${HTML_LANG[article.lang]}">${link(article.path, article.label)}</li>`
  );

// --- Facts -----------------------------------------------------------------------------------------

const median = (numbers) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)];

/** [{ level, videos, wpm }] for the graded English videos, or null when a level has none. */
const levelTable = (catalog) => {
  const videos = (catalog ? catalog.channels : [])
    .filter((channel) => channel.language === "en")
    .flatMap((channel) => channel.videos)
    .filter((video) => video.level && video.wpm);
  const rows = Array.from({ length: LEVELS }, (_, index) => {
    const own = videos.filter((video) => video.level === index + 1);
    return { level: index + 1, videos: own.length, wpm: median(own.map((video) => video.wpm)) };
  });
  return rows.every((row) => row.videos > 0) ? rows : null;
};

// Channels that teach English, as opposed to ones for everyone. New ones have to be added by hand
const LEARNER_CHANNELS = new Set([
  "bbc_learning_english",
  "bob_the_canadian",
  "english_with_lucy",
  "speak_english_with_vanessa",
]);
// With fewer videos than this, an average says little
const MIN_VIDEOS = 5;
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

/** The English channels from the easiest to the hardest, by the average level of their videos. */
const rankedChannels = (catalog) =>
  (catalog ? catalog.channels : [])
    .filter((channel) => channel.language === "en")
    .map((channel) => {
      const videos = channel.videos.filter((video) => video.level && video.wpm);
      return {
        channel,
        videos: videos.length,
        // Rounded as it is shown, so no channel seems to be in the wrong group
        level: Math.round((videos.reduce((sum, video) => sum + video.level, 0) / videos.length) * 10) / 10,
        wpm: median(videos.map((video) => video.wpm)),
        topics: topicsOf(videos),
        easiest: [...videos].sort((a, b) => a.level - b.level || a.wpm - b.wpm)[0],
        forLearners: LEARNER_CHANNELS.has(channel.id),
      };
    })
    .filter(({ videos }) => videos >= MIN_VIDEOS)
    .sort((a, b) => a.level - b.level || a.wpm - b.wpm);

const EASY_BELOW = 2.5;
const HARD_FROM = 4;
const STARTER_CHANNELS = 5;
const STARTER_MIN_VIDEOS = 10;

/** The English channels whose videos are easiest on average, with enough of them to stay with. */
const starterChannels = (catalog) =>
  rankedChannels(catalog)
    .filter(({ videos, level }) => videos >= STARTER_MIN_VIDEOS && level < EASY_BELOW)
    .slice(0, STARTER_CHANNELS)
    .map(({ channel }) => channel);

/** The languages besides English, which has levels and its own list. */
const otherLanguages = (catalog) => byLanguage(catalog).filter(({ language }) => language !== "en");
const LARGEST_CHANNELS = 4;

const channelLinks = (channels) => channels.map((channel) => link(channelPath(channel), channel.name.trim()));

// --- Markup ----------------------------------------------------------------------------------------

const PROSE = [
  "text-[17px] leading-[1.75] text-neutral-700 dark:text-neutral-300",
  "[&_h1]:mb-6 [&_h1]:text-[2rem] md:[&_h1]:text-[2.75rem] [&_h1]:font-bold [&_h1]:leading-[1.15] [&_h1]:tracking-tight [&_h1]:text-neutral-950 dark:[&_h1]:text-white [&_h1]:text-balance",
  "[&_h2]:mb-3 [&_h2]:mt-12 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:leading-snug [&_h2]:text-neutral-950 dark:[&_h2]:text-white [&_h2]:text-balance",
  "[&_p]:my-4 [&_strong]:font-semibold [&_strong]:text-neutral-950 dark:[&_strong]:text-white",
  "[&_a]:text-indigo-700 [&_a]:underline [&_a]:decoration-indigo-300 [&_a]:underline-offset-4 hover:[&_a]:decoration-indigo-700 dark:[&_a]:text-indigo-300 dark:[&_a]:decoration-indigo-700 dark:hover:[&_a]:decoration-indigo-300",
  "[&_ol]:my-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:my-4 [&_ul]:list-disc [&_ul]:pl-6 [&_li]:my-2 [&_li]:pl-1 marker:[&_li]:text-neutral-400",
  "[&_code]:rounded [&_code]:bg-neutral-100 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-[0.9em] dark:[&_code]:bg-neutral-800",
  "[&_table]:w-full [&_table]:border-collapse [&_table]:text-left [&_table]:text-[15px] [&_table]:leading-normal",
  "[&_th]:py-3 [&_th]:pr-3 md:[&_th]:pr-5 [&_th]:align-top [&_th]:font-semibold [&_th]:text-neutral-950 dark:[&_th]:text-white [&_td]:py-3 [&_td]:pr-3 md:[&_td]:pr-5 [&_td]:align-top [&_td]:tabular-nums",
  "[&_tr]:border-b [&_tr]:border-neutral-200 dark:[&_tr]:border-neutral-800",
].join(" ");

const TEXT = {
  en: {
    other: "中文",
    updated: "Updated",
    browse: "Choose a video to dictate",
    phone: "Dictation needs a tablet or computer screen.",
    date: (day) => new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(new Date(day)),
  },
  zh: {
    other: "English",
    updated: "更新于",
    browse: "挑一个视频开始听写",
    phone: "听写需要平板或电脑的屏幕。",
    date: (day) => new Intl.DateTimeFormat("zh-CN", { dateStyle: "long", timeZone: "UTC" }).format(new Date(day)),
  },
};

const FOCUS = "rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-500";

function layout(article, html) {
  const { lang, paths, updated, plain } = article;
  const text = TEXT[lang];
  const otherLang = lang === "en" ? "zh" : "en";
  const others = ARTICLES.filter((other) => other.lang === lang && other !== article);
  const quiet = `text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white ${FOCUS}`;
  const start = `<div class="mt-10">
<a href="${LIST_PATH}" class="inline-block rounded-xl bg-[#5438dc] px-6 py-3 font-semibold text-white hover:bg-[#4529c4] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-500">${text.browse}</a>
<p class="mt-3 text-[15px] text-neutral-600 dark:text-neutral-400 md:hidden">${text.phone}</p>
</div>
`;
  return `<div class="mx-auto max-w-[44rem] px-5 pb-20 font-sans antialiased md:px-8">
<header class="flex items-center justify-between py-6 text-[15px]">
<a href="/" class="flex items-center gap-3 font-semibold text-neutral-950 dark:text-white ${FOCUS}"><img src="/favicon.svg" alt="" width="32" height="32" class="h-8 w-8" />${NAME}</a>
<a href="${paths[otherLang]}" hreflang="${HTML_LANG[otherLang]}" lang="${HTML_LANG[otherLang]}" class="${quiet}">${text.other}</a>
</header>
<main class="pt-8 md:pt-14">
<article class="${PROSE}">
${html}
<p class="text-[15px]"><time datetime="${updated}">${text.updated} ${text.date(updated)}</time></p>
</article>
${plain ? "" : start}</main>
<footer class="mt-16 flex flex-wrap gap-x-6 gap-y-2 border-t border-neutral-200 pt-6 text-[15px] dark:border-neutral-800">
<a href="/" class="${quiet}">${NAME}</a>
${others.map((other) => `<a href="${other.path}" class="${quiet}">${other.label}</a>`).join("\n")}
</footer>
</div>`;
}

const REFERENCES = `<ol>
<li id="ref-1">Kiany, G. R., &amp; Shiramiry, E. (2002). The Effect of Frequent Dictation on the Listening Comprehension Ability of Elementary EFL Learners. <cite>TESL Canada Journal, 20</cite>(1), 57–63. <a class="break-words" href="https://doi.org/10.18806/tesl.v20i1.938">doi.org/10.18806/tesl.v20i1.938</a></li>
<li id="ref-2">Sheppard, B., &amp; Butler, B. (2017). Insights Into Student Listening From Paused Transcription. <cite>The CATESOL Journal, 29</cite>(2). <a class="break-words" href="https://doi.org/10.5070/B5.35995">doi.org/10.5070/B5.35995</a></li>
</ol>`;
const ref = (number) => `<a href="#ref-${number}">[${number}]</a>`;

// --- The dictation guide ---------------------------------------------------------------------------

function guideEn({ catalog }) {
  const levels = levelTable(catalog);
  const starters = starterChannels(catalog);
  const others = otherLanguages(catalog);
  return {
    title: "How to practise dictation: method, frequency and how long it takes",
    description:
      "Dictation means listening sentence by sentence, writing what you hear and checking it against the transcript. Why it helps, how to do it, how to choose material, and how soon one study saw results.",
    heading: "How to practise dictation",
    html: `<h1>How to practise dictation</h1>
<p>Dictation practice means listening to a foreign language one sentence at a time, writing down what you hear, and checking it against the transcript to find what you missed. It trains you to hear separate words in continuous speech. Aim for 10 to 15 minutes, a few times a week, with material you can mostly follow without subtitles.</p>

<h2>Does dictation work?</h2>
<p>There is evidence that it does, though from small studies. In a 2002 study, 60 elementary learners of English took the same course, and half of them also did 11 dictations of 10 to 15 minutes over one term. On the listening test at the end, the dictation group had gained about 14 points on average and the other group 6. ${ref(1)}</p>
<p>Everyone in that study was an adult man in Iran, and both groups were taught by one of the researchers. It is a good reason to try dictation, not a promise that everyone improves by the same amount.</p>

<h2>What does dictation train?</h2>
<p>Often the problem is not that you don’t know a word, but that you didn’t hear it. In a 2017 study, 77 students at a language programme in the US wrote down the last few words they had heard. They got 76% of content words right, but only 54% of function words, such as prepositions, articles and auxiliary verbs. ${ref(2)} Students usually know these words. In speech they are often short and unstressed.</p>
<p>When you listen for the general meaning, it is easy to skip them. Dictation asks you to write them down, so the gaps show.</p>

<h2>How do you do dictation practice?</h2>
<ol>
<li><strong>Listen once all the way through.</strong> Don’t stop or write. Just find out what it is about.</li>
<li><strong>Play one sentence at a time and write what you hear.</strong> Split long sentences. Leave gaps for what you miss, and don’t stop to look words up.</li>
<li><strong>Replay a difficult sentence two or three times.</strong> If you still can’t hear it, move on. The answer will teach you more than a guess.</li>
<li><strong>Check against the transcript and look at each mistake.</strong> Did you not know the word, or did you know it and not hear it?</li>
<li><strong>Listen to the sentence again while reading it.</strong> Notice how the word is really said: joined to the next one, or shortened.</li>
<li><strong>Come back to missed sentences a few days later.</strong> You have learned one when you can hear it without the text.</li>
</ol>
<p>The 2002 study used nearly the same routine: listen to everything, write in short pieces, listen again to check, then compare with the transcript. ${ref(1)}</p>

<h2>How often should you practise, and when will you notice a difference?</h2>
<p>Start with 10 to 15 minutes, the length used in the 2002 study. Those students had 20 classes, five a week, so about four weeks, with 11 dictations in that time.</p>
<p>On your own, try three sessions a week for four weeks, then go back to something from week one. If you make clearly fewer mistakes, the method suits you. Your level, the material and your other practice all affect the pace, so nobody can promise a fixed date.</p>

<h2>How do you choose the right material?</h2>
<p>Choose something you can mostly follow without subtitles, with a word or two in each sentence you aren’t sure of. If you get nearly everything right, go harder. If you catch only a few words per sentence, go easier.</p>
<p>Speed is only part of it. Among ${NAME} learners, <strong>sentence length</strong> lowers accuracy the most, ahead of speaking speed. A longer sentence is more to hold in your head. When you start, short sentences matter more than slow speech.</p>
${
  levels
    ? `<p>This is how the ${levels.reduce((sum, level) => sum + level.videos, 0)} English videos in our library are graded, with level 1 the easiest:</p>
${table(["Level", "Videos", "Median speed (words per minute)"], levels.map((level) => [level.level, level.videos, level.wpm]))}`
    : ""
}
${starters.length ? `<p>Good channels to start with: ${joinNames("en", channelLinks(starters))}. See ${link(CHANNELS.en, "all channels by level")}.</p>` : ""}
${others.length ? `<p>The same method works for any language. The library also has videos in ${joinNames("en", others.map(({ language }) => escapeHtml(englishName(language))))}. Their levels are estimated by AI rather than measured, and many titles name one too, such as A2, JLPT N5 or TOPIK 1. ${link(`${CHANNELS.en}#other-languages`, "See the channels by language")}.</p>` : ""}

<h2>Should you write every word, or just the meaning?</h2>
<p>They train different things. <strong>Word-by-word dictation</strong> trains you to hear each word. It helps if you know the words but lose them in connected speech. <strong>Meaning dictation</strong> means listening to a sentence and saying what it means in your own words. It helps if you hear the words but don’t take in the message.</p>
<p>You can do both with one passage: retell the meaning first, then write it word by word.</p>

<h2>Common mistakes</h2>
<ul>
<li><strong>Writing with the subtitles on.</strong> That is reading practice, not listening practice.</li>
<li><strong>Material that is too hard.</strong> If every sentence takes ten replays, you won’t keep it up.</li>
<li><strong>Looking only at the score.</strong> What helps is knowing which words you missed and why.</li>
<li><strong>Stopping once you have checked.</strong> Listening again with the text is how you learn the way a word really sounds.</li>
</ul>

<h2>Dictation with YouTube videos</h2>
<p>On your own you need an accurate transcript, and you have to pause after every sentence. ${link(ABOUT.en, NAME)} plays YouTube videos sentence by sentence and checks every word as soon as you finish. A free account can dictate 8 videos every 30 days.</p>

<h2>References</h2>
${REFERENCES}`,
  };
}

function guideZh({ catalog }) {
  const levels = levelTable(catalog);
  const starters = starterChannels(catalog);
  const others = otherLanguages(catalog);
  return {
    title: "听写练习怎么做：方法、频率和见效时间",
    description:
      "听写就是逐句听、写下听到的内容，再对照原文找出没听清的地方。本文说明它为什么有用、每一步怎么做、怎么选材料，以及研究里多久看到效果。",
    heading: "听写练习怎么做",
    html: `<h1>听写练习怎么做</h1>
<p>听写练习是逐句听一段外语，写下听到的内容，再对照原文，找出没听清的地方。它练的是把连续的声音听成一个个词。建议每次 10 到 15 分钟，一周几次，选一段不看字幕也能听懂大半的材料。</p>

<h2>听写有用吗？</h2>
<p>有研究支持，但规模不大。2002 年的一项研究把 60 名初级英语学习者分成两组，上同样的课，其中一组在一个学期里多做了 11 次听写，每次 10 到 15 分钟。期末听力测试，听写组平均提高约 14 分，对照组提高 6 分。${ref(1)}</p>
<p>这项研究的参与者都是伊朗的成年男性，两组由同一位老师授课，而这位老师也是研究者之一。所以它能说明听写值得练，不能保证每个人都有同样的进步。</p>

<h2>听写练的是什么？</h2>
<p>很多人的问题不是不认识这个词，而是没听出来。2017 年的一项研究让 77 名在美国读语言课程的学生写下刚听到的几个词，他们写对了 76% 的实词，但只写对 54% 的虚词，比如介词、冠词和助动词。${ref(2)} 这些词学生大多认识，只是在口语里常常读得又轻又快。</p>
<p>泛听时很容易跳过这些词，因为大意已经懂了。听写要求把它们写下来，漏掉的地方就会显出来。</p>

<h2>听写怎么做？</h2>
<ol>
<li><strong>先完整听一遍。</strong>不停、不写，只弄清在讲什么。</li>
<li><strong>逐句播放，写下听到的内容。</strong>一句太长就分段。没听清的先空着，不要停下来查词。</li>
<li><strong>没听清的句子重听两三遍。</strong>还是听不出来就往下走，答案比硬猜更有用。</li>
<li><strong>对照原文，看清楚错在哪里。</strong>分清是不认识这个词，还是认识但没听出来。</li>
<li><strong>看着原文，再听一遍错的句子。</strong>注意那个词实际是怎么读的，比如连读、弱读。</li>
<li><strong>过几天重听错过的句子。</strong>能不看原文听出来，才算学会。</li>
</ol>
<p>2002 年那项研究里的做法基本相同：先完整听，再逐段写，再完整听一遍检查，最后对照原文。${ref(1)}</p>

<h2>每次练多久，多久见效？</h2>
<p>从每次 10 到 15 分钟开始，这也是 2002 年那项研究里的时长。那里的学生每周上 5 次课，共 20 次课，大约四周，其间做了 11 次听写。</p>
<p>自己练的话，可以先坚持四周，每周 3 次，再回头听第一周的材料。如果错得明显少了，说明方法适合你。水平、材料难度和其他练习都会影响进度，没有人能保证一个固定的时间。</p>

<h2>怎么选材料？</h2>
<p>选不看字幕能听懂大半、但每句总有一两个词没把握的材料。几乎全对就换难一点的，一句只能写出几个词就换容易的。</p>
<p>语速只是一部分。在 ${NAME} 的用户里，对正确率影响最大的是<strong>句子长度</strong>，其次才是语速。句子越长，要记住的内容越多。所以刚开始时，短句比慢速更重要。</p>
${
  levels
    ? `<p>下面是我们视频库里 ${levels.reduce((sum, level) => sum + level.videos, 0)} 个英语视频的分级，1 级最容易：</p>
${table(["级别", "视频数", "语速中位数（词/分钟）"], levels.map((level) => [level.level, level.videos, level.wpm]))}`
    : ""
}
${starters.length ? `<p>适合入门的频道：${channelLinks(starters).join("、")}。也可以看${link(CHANNELS.zh, "全部频道的难度排序")}。</p>` : ""}
${others.length ? `<p>这套方法适用于任何语言。视频库里还有${joinNames("zh-CN", others.map(({ language }) => escapeHtml(chineseName(language))))}视频。它们的级别由 AI 估算，不是实测；很多标题也写明了水平，比如 A2、JLPT N5 或 TOPIK 1。${link(`${CHANNELS.zh}#other-languages`, "按语言看频道")}。</p>` : ""}

<h2>要逐词写，还是听懂大意就行？</h2>
<p>两种练的不一样。<strong>逐词听写</strong>练的是听清每个词，适合“单词都认识，连起来就听不懂”的人。<strong>语义听写</strong>是听完一句，用自己的话说出意思，适合“每个词都听到了，却没明白在说什么”的人。</p>
<p>可以先复述大意，再逐词写同一段，两种问题都能发现。</p>

<h2>常见的错误</h2>
<ul>
<li><strong>一边看字幕一边写。</strong>这样练的是阅读，不是听力。</li>
<li><strong>材料太难。</strong>一句话要听十几遍，很快就练不下去了。</li>
<li><strong>只看分数。</strong>有用的是知道漏了哪些词、为什么漏。</li>
<li><strong>写完就结束。</strong>对照原文再听一遍，才会记住这个词实际的读音。</li>
</ul>

<h2>用 YouTube 视频练听写</h2>
<p>自己练需要准备准确的字幕，还要一句句暂停。${link(ABOUT.zh, NAME)} 会逐句播放 YouTube 视频，写完立刻逐词批改，免费账号每 30 天可以听写 8 个视频。</p>

<h2>参考资料</h2>
${REFERENCES}`,
  };
}

// --- The channels by level -------------------------------------------------------------------------

/** The page's facts: the three groups, and the easiest channels for learners and for everyone. */
const channelFacts = (catalog) => {
  const ranked = rankedChannels(catalog);
  const easy = ranked.filter(({ level }) => level < EASY_BELOW);
  const levels = levelTable(catalog);
  return {
    ranked,
    groups: [easy, ranked.filter(({ level }) => level >= EASY_BELOW && level < HARD_FROM), ranked.filter(({ level }) => level >= HARD_FROM)],
    videos: ranked.reduce((sum, { videos }) => sum + videos, 0),
    learner: channelLinks(easy.filter(({ forLearners }) => forLearners).slice(0, 3).map(({ channel }) => channel)),
    general: channelLinks(easy.filter(({ forLearners }) => !forLearners).slice(0, 3).map(({ channel }) => channel)),
    easiestWpm: levels && levels[0].wpm,
  };
};

const channelList = (ranked) => (site) => ({
  "@type": "ItemList",
  itemListOrder: "https://schema.org/ItemListOrderAscending",
  itemListElement: ranked.map(({ channel }, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: channel.name.trim(),
    url: site + channelPath(channel),
  })),
});

const channelTable = (head, words, ranked) =>
  table(
    head,
    ranked.map(({ channel, videos, level, wpm, topics, easiest, forLearners }) => {
      const notes = [forLearners && words.forLearners, ...topics.map((tag) => words.topics[tag])].filter(Boolean);
      const small = 'class="mt-1 block text-sm font-normal text-neutral-600 dark:text-neutral-400"';
      return [
        `${link(channelPath(channel), channel.name.trim())}${
          notes.length ? `<span ${small}>${escapeHtml(notes.join(words.comma))}</span>` : ""
        }<span ${small}>${words.easiest} <span lang="en">${link(videoPath(channel, easiest), easiest.title)}</span></span>`,
        level.toFixed(1),
        wpm,
        videos,
      ];
    })
  );

const otherChannels = (catalog, intro, head, nameOf, comma) => {
  const others = otherLanguages(catalog);
  if (!others.length) return "";
  return `${intro}
${table(
  head,
  others.map(({ language, channels, videos }) => [
    escapeHtml(nameOf(language)),
    videos,
    channels.length,
    channelLinks(channels.slice(0, LARGEST_CHANNELS)).join(comma),
  ]),
  { wide: true }
)}`;
};

function channelsEn({ catalog }) {
  const { ranked, groups, videos, learner, general, easiestWpm } = channelFacts(catalog);
  const words = { topics: TAG_NAMES, comma: ", ", forLearners: "Made for learners", easiest: "Easiest video:" };
  const section = (heading, text, group) =>
    group.length
      ? `<h2>${heading}</h2>
<p>${text}</p>
${channelTable(["Channel", "Level", "WPM", "Videos"], words, group)}`
      : "";
  const heading = `${ranked.length ? `${ranked.length} ` : ""}YouTube channels for English listening practice, easiest first`;
  return {
    title: heading,
    description: `YouTube channels for English listening practice, ranked from easiest to hardest by measuring their videos: average level, speaking speed, topics and the easiest video to start with.`,
    heading,
    mainEntity: ranked.length ? channelList(ranked) : null,
    html: `<h1>${heading}</h1>
${
  learner.length && general.length
    ? `<p>If you are starting out, try a channel made for learners: ${joinNames("en", learner)}. If you would rather listen to something made for everyone, the easiest are ${joinNames("en", general)}.</p>`
    : ""
}
${
  ranked.length
    ? `<p>The list below ranks ${ranked.length} channels by the average level of ${videos} videos in the ${NAME} library. The order comes from measuring the videos, not from opinion, and it updates as videos are added. WPM is the typical speaking speed in words per minute.</p>`
    : ""
}

<h2>What do the levels mean?</h2>
<p>Each video gets a level from 1, the easiest, to ${LEVELS}. It is estimated from four things: how long the sentences are, how fast people speak, how many rare words they use and how clear the audio is.</p>
<p>The levels compare our videos with each other. They are not exam or CEFR levels.${
      easiestWpm
        ? ` Even level 1 is mostly natural speech, at about ${easiestWpm} words per minute, so it can feel hard if you have only heard slow recordings.`
        : ""
    }</p>

${section("Which channels are easiest?", `Average level below ${EASY_BELOW}. Start here if you are new to dictation, or if you often need subtitles.`, groups[0])}

${section("Which channels are in between?", `Average level from ${EASY_BELOW} to ${HARD_FROM}. Good when you follow the easier channels without subtitles and miss only a few words in each sentence.`, groups[1])}

${section("Which channels are hardest?", `Average level ${HARD_FROM} or more. Expect long sentences, fast speech or specialist words, and often all three.`, groups[2])}

<h2>How do you choose one?</h2>
<ol>
<li><strong>Begin one group lower than you think.</strong> Writing down every word is harder than following the general meaning.</li>
<li><strong>Try one video.</strong> If you can write most of each sentence after two or three plays, the level is right.</li>
<li><strong>Check the level of the video, not only the channel.</strong> Many channels have both easy and hard videos${ranked.length ? ", which is why the easiest one is linked above" : ""}.</li>
<li><strong>Prefer a subject you like.</strong> You will replay the same sentences many times.</li>
</ol>

<h2>Are channels made for learners better?</h2>
<p>They are a good first step, because they explain words and usually choose everyday ones. But most English you will hear is not made for learners, so move on to ordinary channels as soon as you can follow the easy ones. Being made for learners doesn’t always mean slow, either.</p>

${otherChannels(
      catalog,
      `<h2 id="other-languages">Which channels are there for other languages?</h2>
<p>These have the most videos in each language. They are not ranked by difficulty, because levels in other languages are estimated by AI, not measured. Each video shows its level, and many titles name one, such as A2, JLPT N5 or TOPIK 1.</p>`,
      ["Language", "Videos", "Channels", "Channels with the most videos"],
      englishName,
      ", "
    )}

<h2>How do you practise with these channels?</h2>
<p>Listen to a sentence, write what you hear, and check it against the transcript. Read ${link(GUIDE.en, "how to practise dictation")} for the steps. Every channel here can be dictated sentence by sentence on ${link(ABOUT.en, NAME)}.</p>
<p>The channels and videos belong to their creators. ${NAME} is not affiliated with them.</p>`,
  };
}

function channelsZh({ catalog }) {
  const { ranked, groups, videos, learner, general, easiestWpm } = channelFacts(catalog);
  const words = { topics: TAG_NAMES_ZH, comma: "、", forLearners: "为英语学习者制作", easiest: "最容易的视频：" };
  const section = (heading, text, group) =>
    group.length
      ? `<h2>${heading}</h2>
<p>${text}</p>
${channelTable(["频道", "级别", "词/分钟", "视频"], words, group)}`
      : "";
  const heading = `练英语听力的${ranked.length ? ` ${ranked.length} 个 ` : " "}YouTube 频道，从易到难`;
  return {
    title: heading,
    description: "适合练英语听力的 YouTube 频道，按实际测量的视频难度从易到难排列，列出平均级别、语速、主题，以及每个频道最容易入门的视频。",
    heading,
    mainEntity: ranked.length ? channelList(ranked) : null,
    html: `<h1>${heading}</h1>
${
  learner.length && general.length
    ? `<p>刚开始练，可以先选为学习者制作的频道：${learner.join("、")}。想直接听面向大众的内容，最容易的是 ${general.join("、")}。</p>`
    : ""
}
${
  ranked.length
    ? `<p>下面按 ${NAME} 视频库里 ${videos} 个视频的平均级别，给 ${ranked.length} 个频道排了序。顺序来自对视频的测量，不是个人推荐，新增视频后会自动更新。</p>`
    : ""
}

<h2>级别是什么意思？</h2>
<p>每个视频分 1 到 ${LEVELS} 级，1 级最容易。级别根据四项估算：句子长度、语速、生僻词比例和声音清晰度。</p>
<p>这个级别是我们视频库内部的比较，不是考试等级，也不对应 CEFR。${
      easiestWpm
        ? `即使是 1 级，大多也是自然语速，每分钟约 ${easiestWpm} 个词。如果你以前只听过慢速录音，刚开始可能会觉得难。`
        : ""
    }</p>

${section("哪些频道最容易？", `平均级别低于 ${EASY_BELOW}。刚开始练听写，或者平时离不开字幕，就从这里选。`, groups[0])}

${section("哪些频道难度居中？", `平均级别在 ${EASY_BELOW} 到 ${HARD_FROM} 之间。前一组不看字幕能听懂，每句只漏几个词，就可以换到这里。`, groups[1])}

${section("哪些频道最难？", `平均级别 ${HARD_FROM} 及以上。句子长、语速快、专业词多，常常三样都有。`, groups[2])}

<h2>怎么选？</h2>
<ol>
<li><strong>先选比自己感觉低一组的。</strong>逐词写下来，比听懂大意难。</li>
<li><strong>先试一个视频。</strong>听两三遍后能写出每句的大部分，难度就合适。</li>
<li><strong>要看视频的级别，不只看频道。</strong>很多频道既有容易的视频，也有难的${ranked.length ? "，所以上面列出了每个频道最容易的一个" : ""}。</li>
<li><strong>选自己感兴趣的主题。</strong>同一句话你会反复听很多遍。</li>
</ol>

<h2>为学习者制作的频道更好吗？</h2>
<p>适合作为第一步，因为它们会解释词语，也多用日常词汇。但你以后听到的英语大多不是为学习者准备的，所以能听懂容易的内容后，就尽早换到普通频道。另外，为学习者制作也不一定就慢。</p>

${otherChannels(
      catalog,
      `<h2 id="other-languages">其他语言有哪些频道？</h2>
<p>下面是每种语言视频最多的频道。其他语言的级别由 AI 估算，不是实测，所以这里没有按难度排序。每个视频都标了级别，很多标题也写明了水平，比如 A2、JLPT N5 或 TOPIK 1。</p>`,
      ["语言", "视频", "频道", "视频最多的频道"],
      chineseName,
      "、"
    )}

<h2>怎么用这些频道练？</h2>
<p>听一句，写下听到的内容，再对照原文。具体步骤见${link(GUIDE.zh, "听写练习怎么做")}。这里的每个频道都可以在 ${link(ABOUT.zh, NAME)} 上逐句听写。</p>
<p>频道和视频的版权属于各个创作者，${NAME} 与它们没有隶属关系。</p>`,
  };
}

// --- The product page ------------------------------------------------------------------------------

const languageSection = (catalog, heading, head, nameOf, [yes, no], reading) =>
  `<h2 id="languages">${heading}</h2>
${
  catalog
    ? table(
        head,
        byLanguage(catalog).map(({ language, channels, videos }) => [
          escapeHtml(nameOf(language)),
          videos,
          channels.length,
          AI_LANGUAGES.includes(language) ? yes : no,
        ])
      )
    : ""
}
${reading}`;

function aboutEn({ catalog, now }) {
  const languages = joinNames("en", languagesOf(catalog).map(englishName));
  return {
    title: `What is ${NAME}? Features, prices and who it is for`,
    description: `${NAME} is a website for practising foreign language listening by dictation with YouTube videos${catalog ? ` in ${languages}` : ""}. How it works, AI explanations, free and paid plans, prices, and when another tool suits you better.`,
    heading: `What is ${NAME}?`,
    about: application,
    html: `<h1>What is ${NAME}?</h1>
<p>${NAME} is a website for practising listening in a foreign language by dictation. It plays YouTube videos one sentence at a time, you type what you hear, and every word is checked at once. ${
      catalog
        ? `There are ${totalVideos(catalog)} videos from ${catalog.channels.length} channels, in ${escapeHtml(languages)} now, with more languages planned. `
        : ""
    }It is free to start.</p>

<h2>Who is it for?</h2>
<ul>
<li>People who know plenty of words but can’t keep up when native speakers talk.</li>
<li>People who want to practise with real talks, science videos and interviews, not only textbook recordings.</li>
<li>People who want to know exactly what they missed.</li>
</ul>
<p><strong>It is less suitable</strong> if you are a complete beginner, in which case learn some basic vocabulary first; if you mainly want to practise conversation; or if you only study on a phone, because the site needs the width of a tablet or computer screen for now.</p>

<h2>How does it work?</h2>
<ol>
<li>${link(LIST_PATH, "Choose a channel and a video")}. English videos are graded from level 1 to ${LEVELS}, estimated from sentence length, speaking speed, rare words and how clear the audio is. In other languages AI estimates the level from the title and subtitles.</li>
<li>Play one sentence at a time and type what you hear. You can repeat it, and set the speed from 0.5x to 2x.</li>
<li>Submit, and see at once which words were right, missing or wrong. Capital letters, punctuation and accents don’t count against you. Different ways to write the same thing are treated as the same, such as <code>it’s</code> and <code>it is</code>, or <code>25</code> and <code>vingt-cinq</code>.</li>
<li>Save the words you missed to a notebook and review them later.</li>
</ol>

${languageSection(
      catalog,
      "Which languages can you practise?",
      ["Language", "Videos", "Channels", "AI explanations"],
      englishName,
      ["Yes", "Not yet"],
      `<p>AI explanations are a summary of the video, and for each sentence a translation, the useful words and what to listen for. You can read them, and the site itself, in ${joinNames("en", READING_LANGUAGES.map(englishName))}. This is separate from the language you practise: you can practise German with explanations in Korean, for example.</p>`
    )}

<h2>Two kinds of dictation</h2>
<ul>
<li><strong>Word by word:</strong> type every word you hear. It is compared with the subtitles word by word.</li>
<li><strong>Meaning:</strong> say what each sentence means in your own words, in the video’s language or the one you choose for explanations. AI looks at the main idea, the details and the accuracy, and points out what you missed or misunderstood.</li>
</ul>

<h2>How much does it cost?</h2>
${plansEn(now)}
<p>You can browse every channel and video without signing in. Dictating needs a free account, with no card. Repeating a video you have already dictated doesn’t use up your allowance. Prices are in Chinese yuan, paid by Alipay. You pay once, and can get a refund under the ${link(REFUNDS.en, "refund policy")}. ${link(PRICING.en, "Pricing")} has the details, and names the AI models we use.</p>

<h2>How is it different from other ways to practise?</h2>
${table(
  ["Method", "Good at", "The difference"],
  [
    ["YouTube with subtitles", "The most content, for free", "You pause and check by yourself, and it easily turns into reading"],
    ["Textbook and exam listening", "Structured, with rising difficulty", "Usually recorded for learners, which differs from everyday speech"],
    ["General language apps", "Vocabulary, grammar and speaking, good for beginners", "Listening is often one part of many, with short sentences"],
    ["A teacher or language partner", "Real conversation and explanations", "Needs scheduling, and usually costs more"],
  ],
  { wide: true }
)}
<p>${NAME} does one thing, listening. You can use it alongside any of these. To learn the method first, read ${link(GUIDE.en, "how to practise dictation")}.</p>

<h2>Where do the videos come from?</h2>
<p>The videos play in the YouTube player and belong to their creators. Every video page names the creator and links to the original on YouTube.</p>`,
  };
}

function aboutZh({ catalog, now }) {
  const languages = joinNames("zh-CN", languagesOf(catalog).map(chineseName));
  return {
    title: `${NAME} 是什么：功能、价格和适合的人`,
    description: `${NAME} 是用 YouTube 视频练外语听写的网站${catalog ? `，现有${languages}视频` : ""}。这里说明怎么用、AI 讲解、免费版和会员的区别、价格，以及什么情况下更适合用别的工具。`,
    heading: `${NAME} 是什么？`,
    about: application,
    html: `<h1>${NAME} 是什么？</h1>
<p>${NAME} 是一个用听写练外语听力的网站。它逐句播放 YouTube 视频，你写下听到的内容，每个词立刻批改。${
      catalog
        ? `目前有 ${catalog.channels.length} 个频道的 ${totalVideos(catalog)} 个视频，语言是${escapeHtml(languages)}，以后会增加更多语言。`
        : ""
    }可以免费开始。</p>

<h2>适合谁？</h2>
<ul>
<li>单词认识不少，但听母语者说话时跟不上的人。</li>
<li>想用真实的演讲、科普和访谈来练，而不是只听教材录音的人。</li>
<li>想知道自己具体漏听了什么的人。</li>
</ul>
<p><strong>不太适合：</strong>完全零基础的人，建议先学一些基础词汇；主要想练口语对话的人；只用手机学习的人，因为网站目前需要平板或电脑的屏幕宽度。</p>

<h2>怎么用？</h2>
<ol>
<li>${link(LIST_PATH, "选一个频道和视频")}。英语视频分 1 到 ${LEVELS} 级，根据句子长度、语速、生僻词比例和声音清晰度自动估算。其他语言的级别由 AI 根据标题和字幕估算。</li>
<li>逐句播放，写下听到的内容。可以重复播放，速度可调到 0.5 至 2 倍。</li>
<li>提交后马上看到哪些词对了、漏了或写错了。大小写、标点和重音符号不扣分。同一个意思的不同写法视为相同，比如 <code>it’s</code> 和 <code>it is</code>，<code>25</code> 和 <code>vingt-cinq</code>。</li>
<li>漏掉的词可以存进单词本，以后复习。</li>
</ol>

${languageSection(
      catalog,
      "可以练哪些语言？",
      ["语言", "视频", "频道", "AI 讲解"],
      chineseName,
      ["有", "暂无"],
      `<p>AI 讲解包括视频概要，以及每句话的翻译、重点词和听力提示。讲解和网站界面都支持${joinNames("zh-CN", READING_LANGUAGES.map(chineseName))}，和练习的语言分开选，比如可以练德语，用中文看讲解。</p>`
    )}

<h2>两种听写方式</h2>
<ul>
<li><strong>逐词听写：</strong>写下听到的每个词，和字幕逐词对比打分。</li>
<li><strong>语义听写：</strong>用自己的话说出每句的意思，可以用视频的语言，也可以用你选的解释语言。AI 判断主旨、细节和准确性，并指出漏掉或误解的地方。</li>
</ul>

<h2>价格是多少？</h2>
${plansZh(now)}
<p>不登录就能浏览所有频道和视频，开始听写需要免费账号，不需要绑定银行卡。已经听写过的视频可以重复练，不再占用次数。会员用支付宝支付，一次性付款，退款见${link(REFUNDS.zh, "退款政策")}。更多说明和使用的 AI 模型见${link(PRICING.zh, "价格")}页。</p>

<h2>和其他方法比，有什么区别？</h2>
${table(
  ["方法", "擅长", `和 ${NAME} 的区别`],
  [
    ["直接看 YouTube 加字幕", "内容最多，免费", "要自己暂停、自己对答案，也容易变成看字幕"],
    ["教材或考试听力", "有系统，难度循序渐进", "录音通常是专门录制的，和日常说话有差别"],
    ["综合语言学习 App", "词汇、语法、口语都有，适合零基础", "听力往往只是其中一部分，句子较短"],
    ["老师或语伴", "能对话，能得到讲解", "需要约时间，费用通常更高"],
  ],
  { wide: true }
)}
<p>${NAME} 只专注听力，可以和上面任何一种一起用。想先了解方法，可以看${link(GUIDE.zh, "听写练习怎么做")}。</p>

<h2>视频来自哪里？</h2>
<p>视频由 YouTube 播放器播放，版权属于各个创作者。每个视频页都注明创作者，并链接到 YouTube 原视频。</p>`,
  };
}

/** The article at a path, as a page for renderHtml, or null. */
export function articlePage(site, path, catalog, now) {
  const article = ARTICLES.find((candidate) => candidate.path === path);
  if (!article) return null;
  const { title, description, heading, about, mainEntity, html } = article.page({ catalog, now });
  const organization = { "@type": "Organization", name: NAME, url: `${site}/` };
  return {
    standalone: true,
    lang: HTML_LANG[article.lang],
    path,
    title: about ? title : `${title} | ${NAME}`,
    description,
    alternates: [
      ["en", article.paths.en],
      ["zh-CN", article.paths.zh],
      ["x-default", article.paths.en],
    ],
    jsonLd: [
      {
        "@type": about ? "AboutPage" : article.plain ? "WebPage" : "Article",
        [about || article.plain ? "name" : "headline"]: heading,
        description,
        url: site + path,
        inLanguage: HTML_LANG[article.lang],
        datePublished: article.plain ? PLAIN_PUBLISHED : PUBLISHED,
        dateModified: article.updated,
        ...(about
          ? { mainEntity: about(site, now, description), publisher: organization }
          : article.plain
          ? { publisher: organization }
          : { author: organization, publisher: organization, image: `${site}/og-image.png` }),
        ...(mainEntity ? { mainEntity: mainEntity(site) } : {}),
      },
      breadcrumbs(site, [
        [NAME, "/"],
        [article.label, path],
      ]),
    ],
    body: layout(article, html),
  };
}
