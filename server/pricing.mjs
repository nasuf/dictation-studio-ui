// The prices, in English and Chinese, for everyone, signed in or not. articles.mjs lists the page and draws it.
// They come from the backend (GET /payment/prices), where an admin can change them.
import { link, NAME, table } from "./shared.mjs";
import { REFUND_DAYS, REFUNDS, SUPPORT_EMAIL, TERMS } from "./policies.mjs";

export const PRICING = { en: "/pricing", zh: "/zh/pricing" };
// Opens for everyone, but asks to sign in before it sells anything
export const BUY_PATH = "/profile/upgrade-plan";

// The allowances in the table are FREE_DICTATION_LIMIT (payments/plans.py), AI_LIMITS and FREE_GLOSSARY_WORDS
// (payments/entitlements.py) in the backend; the plans page has them in
// PLAN_COMPARISON (src/utils/const.ts).

// What the pages say while the backend hasn't answered: DEFAULTS and LIFETIME_PROMO_ENDS_MS in its payments/prices.py.
// [list, plan, days, price, price during the lifetime offer]. USD_RENEWING: subscriptions. Dollars are before tax
export const DEFAULT_PRICES = {
  offerEndsAt: Date.parse("2027-03-01T00:00:00+08:00"),
  prices: [
    ["CNY", "Premium", 30, "39.00"],
    ["CNY", "Premium", 365, "239.00"],
    ["CNY", "Premium", 36500, "599.00", "499.00"],
    ["CNY", "AI", 30, "19.00"],
    ["CNY", "AI", 365, "129.00"],
    ["CNY", "AI", 36500, "299.00", "259.00"],
    ["USD", "Premium", 30, "6.99"],
    ["USD", "Premium", 365, "45.00"],
    ["USD", "Premium", 36500, "99.00", "79.00"],
    ["USD", "AI", 30, "3.99"],
    ["USD", "AI", 365, "25.00"],
    ["USD", "AI", 36500, "49.00", "39.00"],
    ["USD_RENEWING", "Premium", 30, "4.99"],
    ["USD_RENEWING", "Premium", 365, "32.00"],
    ["USD_RENEWING", "AI", 30, "2.49"],
    ["USD_RENEWING", "AI", 365, "18.00"],
  ].map(([list, plan, duration, price, offerPrice]) => ({ list, plan, duration, price, offerPrice })),
};
/** An answer of GET /payment/prices, if it has every price; an error otherwise. */
export function checkedPrices(answer) {
  for (const { list, plan, duration } of DEFAULT_PRICES.prices) {
    if (!(Number(find(answer, list, plan, duration).price) > 0)) throw new Error(`No price for ${list} ${plan} ${duration}`);
  }
  if (!Number.isFinite(answer.offerEndsAt)) throw new Error("No end of the offer");
  return answer;
}
const find = ({ prices }, list, plan, duration) =>
  prices.find((item) => item.list === list && item.plan === plan && item.duration === duration) || {};
const amount = (price) => (Number.isInteger(Number(price)) ? String(Number(price)) : Number(price).toFixed(2));
const SYMBOLS = { CNY: "¥", USD: "$" };
const CURRENCIES = ["CNY", "USD"];

// The offer ends at midnight in Beijing, so its last day is the one before
const lastDay = (locale, endsAt) =>
  new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "Asia/Shanghai" }).format(new Date(endsAt - 1));

const WORDS = {
  en: {
    plans: ["", "Monthly", "Yearly", "Lifetime"],
    heading: { CNY: "Prices in Chinese yuan", USD: "Prices in US dollars" },
    other: { CNY: "Show prices in US dollars", USD: "Show prices in Chinese yuan" },
    once: "Pay once",
    renewing: { CNY: "Subscribe, charged in US dollars", USD: "Subscribe" },
    month: (price) => `${price} for 30 days`,
    year: (price) => `${price} for 365 days`,
    monthly: (price) => `${price} a month`,
    yearly: (price) => `${price} a year`,
    offer: (price, regular, endsAt) => `${price} until ${lastDay("en-GB", endsAt)}, then ${regular}`,
  },
  zh: {
    plans: ["", "按月", "按年", "永久"],
    heading: { CNY: "人民币价格", USD: "美元价格" },
    other: { CNY: "查看美元价格", USD: "查看人民币价格" },
    once: "单次付款",
    renewing: { CNY: "连续包月、包年（按美元扣款）", USD: "连续包月、包年" },
    month: (price) => `${price} / 30 天`,
    year: (price) => `${price} / 365 天`,
    monthly: (price) => `${price} / 月`,
    yearly: (price) => `${price} / 年`,
    offer: (price, regular, endsAt) => `${price}（截至 ${lastDay("zh-CN", endsAt)}，之后 ${regular}）`,
  },
};

// What a lifetime plan costs now
const current = ({ price, offerPrice }, now, offerEndsAt) => (offerPrice && now < offerEndsAt ? offerPrice : price);

function priceRows(lang, currency, plan, now, prices) {
  const words = WORDS[lang];
  const money = (price, symbol = SYMBOLS[currency]) => `${symbol}${amount(price)}`;
  const of = (list, duration) => find(prices, list, plan, duration);
  const lifetime = of(currency, 36500);
  const regular = money(lifetime.price);
  const today = money(current(lifetime, now, prices.offerEndsAt));
  const rows = [
    [
      words.once,
      words.month(money(of(currency, 30).price)),
      words.year(money(of(currency, 365).price)),
      today === regular ? regular : words.offer(today, regular, prices.offerEndsAt),
    ],
    [
      words.renewing[currency],
      words.monthly(money(of("USD_RENEWING", 30).price, "$")),
      words.yearly(money(of("USD_RENEWING", 365).price, "$")),
      "–",
    ],
  ];
  return table(words.plans, currency === "USD" ? rows.reverse() : rows, { wide: true });
}

// Both currencies are in the page. This shows the reader's, by time zone like src/utils/plans.ts: many people in
// China reach the site through a proxy, so their address says nothing. Without scripts both stay
export const SHOW_ONE = `<script>
(function () {
  var zones = ["Asia/Shanghai", "Asia/Urumqi", "Asia/Chongqing", "Asia/Chungking", "Asia/Harbin", "Asia/Kashgar", "PRC"];
  var currency;
  try {
    currency = localStorage.getItem("ds_currency");
  } catch (e) {}
  if (currency !== "CNY" && currency !== "USD") currency = zones.indexOf(Intl.DateTimeFormat().resolvedOptions().timeZone) < 0 ? "USD" : "CNY";
  function show(next) {
    document.querySelectorAll("[data-currency]").forEach(function (part) {
      part.hidden = part.dataset.currency !== next;
    });
  }
  document.querySelectorAll("[data-show-currency]").forEach(function (button) {
    button.hidden = false;
    button.onclick = function () {
      try {
        localStorage.setItem("ds_currency", button.dataset.showCurrency);
      } catch (e) {}
      show(button.dataset.showCurrency);
    };
  });
  show(currency);
})();
</script>`;

const priceSections = (lang, plan, now, prices) =>
  CURRENCIES.map((currency) => {
    const other = CURRENCIES.find((c) => c !== currency);
    return `<section data-currency="${currency}">
<h3 class="mb-2 mt-6 text-lg font-semibold text-neutral-950 dark:text-white">${WORDS[lang].heading[currency]}</h3>
${priceRows(lang, currency, plan, now, prices)}
<p class="text-[15px]"><button type="button" hidden data-show-currency="${other}" class="text-indigo-700 underline underline-offset-4 dark:text-indigo-300">${WORDS[lang].other[currency]}</button></p>
</section>`;
  }).join("\n");

/** What a membership costs. A page with it ends with SHOW_ONE. */
export const pricesEn = (now, prices) => priceSections("en", "Premium", now, prices);
export const pricesZh = (now, prices) => priceSections("zh", "Premium", now, prices);

export const plansEn = () =>
  table(
    ["", "Free", "Membership"],
    [
      ["Word-by-word dictation", "5 videos in total", "Unlimited"],
      ["Meaning dictation (AI)", "The same 5 videos", "80 videos every 30 days"],
      ["AI video overview", "In your 5 videos", "Unlimited"],
      ["AI sentence analysis", "In your 5 videos", "Unlimited"],
      ["AI dictation summary", "5 in total", "100 every 30 days"],
      ["AI word meanings in the notebook", "50 words in total", "Unlimited"],
      ["AI voice input", "100 in total", "1500 times every 30 days"],
      ["AI listening report across videos", "1 in total", "1 for every 5 qualifying videos"],
      ["AI scoring when you retry a report’s sentence", "20 in total", "100 every 30 days"],
      ["Retelling and dictation combined", "In your 5 videos", "Included"],
      ["Listening profile and practice across videos", "–", "Included"],
    ],
    { wide: true }
  );

export const plansZh = () =>
  table(
    ["", "免费", "会员"],
    [
      ["逐词听写", "一共 5 个视频", "不限"],
      ["语义听写（AI）", "就是这 5 个视频", "每 30 天 80 个视频"],
      ["AI 视频概要", "5 个视频内全部开放", "不限"],
      ["AI 逐句解析", "5 个视频内全部开放", "不限"],
      ["AI 听写总结", "一共 5 次", "每 30 天 100 次"],
      ["单词本的 AI 释义", "共 50 个单词", "不限"],
      ["AI 语音输入", "一共 100 次", "每 30 天 1500 次"],
      ["跨视频的 AI 听力报告", "共 1 份", "每 5 个有效视频 1 份"],
      ["重练报告里的句子时的 AI 评分", "一共 20 次", "每 30 天 100 次"],
      ["复述和听写结合练习", "5 个视频内全部开放", "包含"],
      ["听力档案和跨视频练习", "–", "包含"],
    ],
    { wide: true }
  );

const offers = (now, prices) => [
  { "@type": "Offer", name: "Free", price: "0", priceCurrency: "CNY" },
  ...CURRENCIES.flatMap((currency) =>
    [["Monthly membership", 30], ["Yearly membership", 365], ["Lifetime membership", 36500]].map(([name, duration]) => ({
      "@type": "Offer",
      name,
      price: amount(current(find(prices, currency, "Premium", duration), now, prices.offerEndsAt)),
      priceCurrency: currency,
    }))
  ),
];

export const application = (site, now, description, prices) => ({
  "@type": "WebApplication",
  name: NAME,
  url: `${site}/`,
  description,
  applicationCategory: "EducationalApplication",
  operatingSystem: "Any (web browser)",
  offers: offers(now, prices),
});

// The models by the names their makers give them. Keep in step with MODEL in the backend's insights/generator.py
// and shadowing/upstream.py, and AI_MODEL in src/utils/const.ts. The privacy policy names them as well.
const MODELS = { text: "deepseek-flash", speech: "qwen3-asr-flash-realtime" };
const code = (name) => `<code>${name}</code>`;
const buy = (text) => `<a href="${BUY_PATH}" rel="nofollow">${text}</a>`;
const mail = link(`mailto:${SUPPORT_EMAIL}`, SUPPORT_EMAIL);

export function pricingEn({ now, prices }) {
  const description = `What ${NAME} costs: the free plan, and a monthly, yearly or lifetime membership, what each includes, how to pay, refunds, and the AI models behind the AI features.`;
  return {
    title: "Pricing",
    description,
    heading: "Pricing",
    mainEntity: (site) => application(site, now, description, prices),
    html: `<h1>Pricing</h1>
<p>Start free, without a card. A membership removes the limit on dictation and adds more AI feedback. ${link("/", "Create a free account")}, or ${buy("sign in and buy a membership")}.</p>

<h2>Membership</h2>
${pricesEn(now, prices)}
<p>Every membership includes the same. A lifetime membership lasts as long as we run ${NAME}. Tax may be added to prices in US dollars, depending on where you live.</p>

<h2>What’s included</h2>
${plansEn()}
<p>The free part is a total and doesn’t come back. You choose 5 videos and can practise them both ways, as often as you like. A member’s allowances start again every 30 days, counted from the day the membership began. A meaning video counts once, and practising it again is free. AI video overviews and sentence analysis are available for English, Japanese, Korean, German, Spanish and French videos. A video counts towards a listening report once you have worked on 5 different sentences of it, and the first report needs 5 videos and 50 sentences in one language. If the 5 videos of a free account are in several languages, all of those in one language are enough, from 3.</p>
<p><strong>A membership pays for the practice tools and the AI features.</strong> We don’t sell videos or subtitles. The videos play in YouTube’s own player and belong to their creators.</p>

<h2>AI pack for earlier lifetime members</h2>
<p>If you bought a lifetime membership that doesn’t include AI, you can add all the AI features of the table. Your membership stays as it is.</p>
${priceSections("en", "AI", now, prices)}
${SHOW_ONE}

<h2>Payment and refunds</h2>
<ul>
<li>You pay on the page of Waffo, our reseller: in Chinese yuan with Alipay or WeChat Pay, or in US dollars by card, Apple Pay, Google Pay or another method offered for your country.</li>
<li>What you pay once doesn’t renew. A subscription renews until you cancel it. You can do that at any time on the page where you bought it, and keep what you have paid for.</li>
<li>You can get a full refund within ${REFUND_DAYS} days of paying, without giving a reason. See the ${link(REFUNDS.en, "Refund Policy")}.</li>
<li>The ${link(TERMS.en, "Terms of Service")} apply. Questions? Write to ${mail}.</li>
</ul>

<h2 id="ai-models">The AI models we use</h2>
${table(
  ["Used for", "Model", "Provider"],
  [
    ["Video overviews, sentence analysis, word meanings, scores and feedback for meaning dictation, summaries and listening reports", code(MODELS.text), "DeepSeek"],
    ["Turning your speech into text when you use the microphone", code(MODELS.speech), "Alibaba Cloud (Qwen)"],
  ]
)}
<p>These texts and scores are generated by AI, and are marked that way in the app. They can be wrong or incomplete. Word-by-word dictation is checked against the subtitles, without an AI model.</p>`,
  };
}

export function pricingZh({ now, prices }) {
  const description = `${NAME} 的价格：免费版，以及按月、按年和永久会员各包含什么，怎么付款和退款，以及 AI 功能使用的模型。`;
  return {
    title: "价格",
    description,
    heading: "价格",
    mainEntity: (site) => application(site, now, description, prices),
    html: `<h1>价格</h1>
<p>可以免费开始，不需要绑定银行卡。会员的听写次数不限，AI 反馈的额度也更多。${link("/", "注册免费账号")}，或${buy("登录购买会员")}。</p>

<h2>会员价格</h2>
${pricesZh(now, prices)}
<p>各种会员包含的内容相同。永久会员在 ${NAME} 运营期间一直有效。美元价格根据你所在的国家或地区，可能另加税费。</p>

<h2>包含的内容</h2>
${plansZh()}
<p>免费额度是一次性的总数，用完不恢复。你可以任选 5 个视频，两种听写方式都能用，也可以反复练。会员额度从开通那天起，每 30 天恢复一次。语义听写按视频计算，同一个视频再练不重复扣。AI 视频概要和逐句解析支持英语、日语、韩语、德语、西班牙语和法语视频。一个视频完成 5 个不同的句子，就算听力报告的有效视频，第一份报告需要同一语言的 5 个视频、共 50 句。如果免费账号的 5 个视频分属几种语言，练完其中一种语言的视频（至少 3 个）即可。</p>
<p><strong>会员费用购买的是练习工具和 AI 功能。</strong>我们不出售视频或字幕。视频由 YouTube 官方播放器播放，版权属于各个创作者。</p>

<h2>给早期永久会员的 AI 包</h2>
<p>如果你的永久会员不包含 AI，可以加购上表中的全部 AI 功能，原有会员权益不变。</p>
${priceSections("zh", "AI", now, prices)}
${SHOW_ONE}

<h2>付款与退款</h2>
<ul>
<li>付款在我们的经销商 Waffo 的页面完成：人民币用支付宝或微信支付，美元用银行卡、Apple Pay、Google Pay 或你所在地区可用的其他方式。</li>
<li>单次付款不会自动续费。连续包月和连续包年会自动续费，直到你取消。你可以随时在购买页取消，已付款的时间会保留。</li>
<li>付款后 ${REFUND_DAYS} 天内可以全额退款，不需要说明理由。见${link(REFUNDS.zh, "退款政策")}。</li>
<li>购买适用${link(TERMS.zh, "服务条款")}。有问题请发邮件到 ${mail}。</li>
</ul>

<h2 id="ai-models">我们使用的 AI 模型</h2>
${table(
  ["用途", "模型", "提供方"],
  [
    ["视频概要、逐句解析、单词释义、语义听写的评分和反馈、总结和听力报告", code(MODELS.text), "DeepSeek"],
    ["使用麦克风时，把语音转成文字", code(MODELS.speech), "阿里云（通义千问）"],
  ]
)}
<p>这些文字和评分由 AI 生成，应用里也有标注，可能有错误或遗漏。逐词听写是和字幕对比批改的，不使用 AI 模型。</p>`,
  };
}
