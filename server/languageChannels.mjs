// The channels in each language besides English, from easy to hard: /guide/channels/japanese and so on, in
// English and Chinese. Those levels are estimated by AI from the titles and subtitles, on the scale in `scale`.
import { ABOUT, byLanguage, CHANNELS, chineseName, englishName, GUIDE, joinNames, LEVELS, link, LIST_PATH, NAME, table, TAG_NAMES, TAG_NAMES_ZH } from "./shared.mjs";
import { channelLinks, channelList, channelTable, EASY_BELOW, MIN_VIDEOS, rankedChannels } from "./ranking.mjs";

const CEFR = ["A1", "A2", "B1", "B2", "C1"];

// `scale`: what levels 1 to 5 stand for. `hear` and `write`: what is hard to hear in the language, and how an answer
// is checked. The second has to match src/utils/grading.ts, and server.test.mjs holds the two together
const PAGES = {
  ja: {
    slug: "japanese",
    scale: ["JLPT N5", "JLPT N4", "JLPT N3", "JLPT N2", "JLPT N1"],
    en: {
      hear: "Japanese is written without spaces, so you have to find the words yourself. Particles such as は, が and を are short and easy to miss, and the length of a sound can change the word: おばさん is an aunt, おばあさん a grandmother.",
      write: "Your answer is compared with the subtitles character by character. Spaces and punctuation don’t matter. Write kanji where the subtitles do: たべもの for 食べ物 loses points, although it sounds the same.",
    },
    zh: {
      hear: "日语书写时没有空格，要靠自己听出词的边界。は、が、を 这类助词很短，容易漏听；音的长短也会改变词义，比如 おばさん 是阿姨，おばあさん 是奶奶。",
      write: "答案和字幕逐字对比，空格和标点不影响得分。字幕写汉字的地方也要写汉字：把 食べ物 写成 たべもの，读音一样，也会扣分。",
    },
  },
  ko: {
    slug: "korean",
    scale: ["TOPIK 1", "TOPIK 2", "TOPIK 3", "TOPIK 4–5", "TOPIK 6"],
    en: {
      hear: "Korean is often not said the way it is spelled. A final consonant moves on to the next vowel, so 한국어 sounds like 한구거, and neighbouring consonants change each other, so 합니다 sounds like 함니다. Dictation makes you connect the sound with the spelling.",
      write: "Your answer is compared with the subtitles syllable by syllable. Spacing and punctuation don’t matter, so 오늘은날씨가 counts the same as 오늘은 날씨가. Endings do: 가요 for 갑니다 loses points.",
    },
    zh: {
      hear: "韩语的读音常常和写法不同。收音会连到后面的元音上，한국어 听起来像 한구거；相邻的辅音也会互相影响，합니다 听起来像 함니다。听写能帮你把声音和写法对上。",
      write: "答案和字幕逐个音节对比，空格和标点不影响得分，오늘은날씨가 和 오늘은 날씨가 一样。词尾要写对：把 갑니다 写成 가요 会扣分。",
    },
  },
  es: {
    slug: "spanish",
    scale: CEFR,
    en: {
      hear: "Vowels run together from one word to the next, so va a hablar can sound like one word. The letter h is silent, and b and v sound the same.",
      write: "Your answer is compared with the subtitles word by word. You don’t need accents, ñ or the opening ¿ and ¡: no se is accepted for No sé. Numbers can be figures or words, 25 or veinticinco.",
    },
    zh: {
      hear: "西班牙语相邻单词的元音会连在一起读，va a hablar 听起来像一个词。字母 h 不发音，b 和 v 读音相同。",
      write: "答案和字幕逐词对比。重音符号、ñ 和开头的 ¿ ¡ 都可以不打，No sé 写成 no se 也算对。数字写 25 或 veinticinco 都可以。",
    },
  },
  de: {
    slug: "german",
    scale: CEFR,
    en: {
      hear: "The endings that carry the grammar are short and unstressed, so den and dem, or kleine and kleinen, are easy to mix up. Part of the verb often comes last, so you have to hold the whole sentence in your head.",
      write: "Your answer is compared with the subtitles word by word. Capital letters don’t matter, and you can type a for ä and ss for ß, but not ae for ä. Write compound words as one word: Haus aufgaben for Hausaufgaben loses points.",
    },
    zh: {
      hear: "德语的语法词尾又短又轻，den 和 dem、kleine 和 kleinen 很容易听混。动词的一部分常常放在句末，要记住整句话才能写对。",
      write: "答案和字幕逐词对比，大小写不影响得分。ä 可以打成 a，ß 可以打成 ss，但 ä 不能打成 ae。复合词要连着写：把 Hausaufgaben 写成 Haus aufgaben 会扣分。",
    },
  },
  fr: {
    slug: "french",
    scale: CEFR,
    en: {
      hear: "Many letters are silent, so il parle and ils parlent sound the same and only the context tells you which it is. Words also run together: in les amis, the s is heard at the start of amis.",
      write: "Your answer is compared with the subtitles word by word. You don’t need accents: ecole is accepted for école. Endings you can’t hear still count, so il parlent for ils parlent loses points. Numbers can be figures or words, 80 or quatre-vingts.",
    },
    zh: {
      hear: "法语有很多字母不发音，il parle 和 ils parlent 读音相同，只能靠上下文判断。单词还会连读：les amis 里的 s 会读到 amis 的开头。",
      write: "答案和字幕逐词对比。重音符号可以不打，école 写成 ecole 也算对。听不出来的词尾也要写对，把 ils parlent 写成 il parlent 会扣分。数字写 80 或 quatre-vingts 都可以。",
    },
  },
};

const HARD_FROM = 3.5;
// Channels named in the introduction have enough videos to stay with
const NAMED_MIN_VIDEOS = 10;
const NAMED = 3;

/** The path of a language's page, or null for a language without one. */
export const languagePath = (lang, language) =>
  Object.hasOwn(PAGES, language) ? `${CHANNELS[lang]}/${PAGES[language].slug}` : null;

const facts = (catalog, language) => {
  const ranked = rankedChannels(catalog, language);
  const own = byLanguage(catalog).find((entry) => entry.language === language);
  const levels = own ? own.channels.flatMap((channel) => channel.videos).map((video) => video.level) : [];
  const groups = [
    ranked.filter(({ level }) => level < EASY_BELOW),
    ranked.filter(({ level }) => level >= EASY_BELOW && level < HARD_FROM),
    ranked.filter(({ level }) => level >= HARD_FROM),
  ];
  return {
    ranked,
    groups,
    named: groups.map((group) =>
      channelLinks(group.filter(({ videos }) => videos >= NAMED_MIN_VIDEOS).slice(0, NAMED).map(({ channel }) => channel))
    ),
    videos: ranked.reduce((sum, { videos }) => sum + videos, 0),
    small: own ? own.channels.length - ranked.length : 0,
    perLevel: Array.from({ length: LEVELS }, (_, index) => levels.filter((level) => level === index + 1).length),
  };
};

const otherPages = (lang, language, nameOf) =>
  Object.keys(PAGES)
    .filter((other) => other !== language)
    .map((other) => link(languagePath(lang, other), nameOf(other)));

function pageEn(language, { catalog }) {
  const { scale, en } = PAGES[language];
  const { ranked, groups, named, videos, small, perLevel } = facts(catalog, language);
  const name = englishName(language);
  const words = { topics: TAG_NAMES, comma: ", ", easiest: "Easiest video:" };
  const section = (heading, text, group) =>
    group.length ? `<h2>${heading}</h2>\n<p>${text}</p>\n${channelTable(["Channel", "Level", "Videos"], words, group, language)}` : "";
  const heading = `${ranked.length ? `${ranked.length} ` : ""}YouTube channels for ${name} listening practice, easiest first`;
  const [easy, middle, hard] = named.map((channels) => joinNames("en", channels));
  return {
    title: heading,
    description: `YouTube channels for ${name} listening practice, from beginner to advanced: the estimated level of each, its topics, and the easiest video to start with.`,
    heading,
    mainEntity: ranked.length ? channelList(ranked) : null,
    html: `<h1>${heading}</h1>
${easy ? `<p>If you are starting out in ${name}, try ${easy}.${middle ? ` If you already follow simple ${name}, try ${middle}.` : ""}${hard ? ` For harder listening, try ${hard}.` : ""}</p>` : ""}
${
  ranked.length
    ? `<p>The list below orders ${ranked.length} channels by the average level of ${videos} videos in the ${NAME} library, and it updates as videos are added.${
        small ? ` The library has ${small} more in ${name} with fewer than ${MIN_VIDEOS} videos, too few for an average.` : ""
      }</p>`
    : ""
}

<h2>What do the levels mean?</h2>
<p>Each video has a level from 1, the easiest, to ${LEVELS}. For ${name}, AI estimates it from the title and subtitles. It is a guide, not an exam result, and can be a level off.</p>
${ranked.length ? table(["Level", "Roughly", "Videos"], perLevel.map((count, index) => [index + 1, scale[index], count])) : ""}

${section(`Which ${name} channels are easiest?`, `Average level below ${EASY_BELOW}, roughly ${scale[0]} to ${scale[1]}. Start here if you often need subtitles.`, groups[0])}

${section(`Which ${name} channels are in between?`, `Average level from ${EASY_BELOW} to ${HARD_FROM}, around ${scale[2]}. Move here when you miss only a few words in each sentence of the easier channels.`, groups[1])}

${section(`Which ${name} channels are hardest?`, `Average level ${HARD_FROM} or more, roughly ${scale[3]} and up. Expect longer sentences and less common words.`, groups[2])}

<h2>What is hard to hear in ${name}?</h2>
<p>${en.hear}</p>

<h2>How is ${name} dictation checked?</h2>
<p>${en.write}</p>

<h2>How do you practise with these channels?</h2>
<p>Pick a video, listen to one sentence, write what you hear, and check it. If you can write most of each sentence after two or three plays, the level is right. A channel can have both easy and hard videos, so look at the level of the video too. Read ${link(GUIDE.en, "how to practise dictation")} for the steps.</p>
<p>Every channel here can be dictated sentence by sentence on ${link(ABOUT.en, NAME)}. You can ${link(LIST_PATH, "browse all channels")} without signing in.</p>
<p>Practising another language? See the channels for ${joinNames("en", [link(CHANNELS.en, "English"), ...otherPages("en", language, englishName)])}.</p>
<p>The channels and videos belong to their creators. ${NAME} is not affiliated with them.</p>`,
  };
}

function pageZh(language, { catalog }) {
  const { scale, zh } = PAGES[language];
  const { ranked, groups, named, videos, small, perLevel } = facts(catalog, language);
  const name = chineseName(language);
  const words = { topics: TAG_NAMES_ZH, comma: "、", easiest: "最容易的视频：" };
  const section = (heading, text, group) =>
    group.length ? `<h2>${heading}</h2>\n<p>${text}</p>\n${channelTable(["频道", "级别", "视频"], words, group, language)}` : "";
  const heading = `练${name}听力的${ranked.length ? ` ${ranked.length} 个 ` : " "}YouTube 频道，从易到难`;
  const [easy, middle, hard] = named.map((channels) => channels.join("、"));
  return {
    title: heading,
    description: `适合练${name}听力的 YouTube 频道，从入门到进阶排列，列出每个频道的估算级别、主题，以及最容易入门的视频。`,
    heading,
    mainEntity: ranked.length ? channelList(ranked) : null,
    html: `<h1>${heading}</h1>
${easy ? `<p>${name}刚入门，可以先听 ${easy}。${middle ? `简单的${name}已经能听懂，可以听 ${middle}。` : ""}${hard ? `想听更难的，可以选 ${hard}。` : ""}</p>` : ""}
${
  ranked.length
    ? `<p>下面按 ${NAME} 视频库里 ${videos} 个视频的平均级别，给 ${ranked.length} 个频道排了序，新增视频后会自动更新。${
        small ? `另有 ${small} 个${name}频道的视频不到 ${MIN_VIDEOS} 个，算平均级别不准，没有列入。` : ""
      }</p>`
    : ""
}

<h2>级别是什么意思？</h2>
<p>每个视频分 1 到 ${LEVELS} 级，1 级最容易。${name}视频的级别由 AI 根据标题和字幕估算，只供选材参考，不是考试成绩，可能有一级左右的误差。</p>
${ranked.length ? table(["级别", "大致相当于", "视频"], perLevel.map((count, index) => [index + 1, scale[index], count])) : ""}

${section(`哪些${name}频道最容易？`, `平均级别低于 ${EASY_BELOW}，大致在 ${scale[0]} 到 ${scale[1]}。平时离不开字幕，就从这里选。`, groups[0])}

${section(`哪些${name}频道难度居中？`, `平均级别在 ${EASY_BELOW} 到 ${HARD_FROM} 之间，大致是 ${scale[2]}。听前一组每句只漏几个词，就可以换到这里。`, groups[1])}

${section(`哪些${name}频道最难？`, `平均级别 ${HARD_FROM} 及以上，大致是 ${scale[3]} 及以上。句子更长，少见的词也更多。`, groups[2])}

<h2>${name}听力难在哪里？</h2>
<p>${zh.hear}</p>

<h2>${name}听写怎么批改？</h2>
<p>${zh.write}</p>

<h2>怎么用这些频道练？</h2>
<p>选一个视频，听一句，写下听到的内容，再对照原文。听两三遍后能写出每句的大部分，难度就合适。同一个频道里也有难有易，所以还要看视频自己的级别。具体步骤见${link(GUIDE.zh, "听写练习怎么做")}。</p>
<p>这里的每个频道都可以在 ${link(ABOUT.zh, NAME)} 上逐句听写，不登录也能${link(LIST_PATH, "浏览所有频道")}。</p>
<p>想练其他语言，可以看${[link(CHANNELS.zh, "英语"), ...otherPages("zh", language, chineseName)].join("、")}的频道。</p>
<p>频道和视频的版权属于各个创作者，${NAME} 与它们没有隶属关系。</p>`,
  };
}

/** The entries for ARTICLES in articles.mjs. */
export const languageArticles = Object.keys(PAGES).flatMap((language) => {
  const paths = { en: languagePath("en", language), zh: languagePath("zh", language) };
  const shared = { paths, parent: CHANNELS, published: "2026-12-26", updated: "2026-12-26" };
  return [
    { ...shared, path: paths.en, lang: "en", label: `${englishName(language)} YouTube channels by level`, page: (context) => pageEn(language, context) },
    { ...shared, path: paths.zh, lang: "zh", label: `按难度选${chineseName(language)}频道`, page: (context) => pageZh(language, context) },
  ];
});
