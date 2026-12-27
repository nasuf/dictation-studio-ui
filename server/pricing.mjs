// The prices, in English and Chinese, for everyone, signed in or not. articles.mjs lists the page and draws it.
// Checkout shows what the backend asks (GET /payment/zpay/products); this page has to say the same.
import { link, NAME, table } from "./shared.mjs";
import { REFUND_DAYS, REFUNDS, SUPPORT_EMAIL, TERMS } from "./policies.mjs";

export const PRICING = { en: "/pricing", zh: "/zh/pricing" };
// Opens for everyone, but asks to sign in before it sells anything
export const BUY_PATH = "/profile/upgrade-plan";

// Keep in step with MEMBERSHIP_PRODUCTS, AI_PACK_PRODUCTS and LIFETIME_PROMO_ENDS_MS in the backend's
// payments/zpay_service.py. The allowances in the table are FREE_DICTATION_LIMIT (payments/plans.py),
// TRIAL_* and AI_LIMITS (payments/entitlements.py) and LIMITS (insights/semantic_review.py).
const OFFER_ENDS = Date.parse("2027-03-01T00:00:00+08:00");
const PRICES = {
  yearly: 239,
  lifetime: { offer: 369, regular: 499 },
  aiYearly: 79,
  aiLifetime: { offer: 169, regular: 229 },
};

// USD_MEMBERSHIP_PRODUCTS and USD_AI_PACK_PRODUCTS in the same file, before tax
const USD = {
  monthly: "5.99",
  yearly: "39",
  lifetime: { offer: "59", regular: "79" },
  aiMonthly: "2.99",
  aiYearly: "13",
  aiLifetime: { offer: "29", regular: "39" },
};

const current = ({ offer, regular }, now) => (now < OFFER_ENDS ? offer : regular);
const priceEn = (price, now, symbol = "¥") =>
  now < OFFER_ENDS ? `${symbol}${price.offer} until 28 February 2027, then ${symbol}${price.regular}` : `${symbol}${price.regular}`;
const priceZh = (price, now, symbol = "¥") =>
  now < OFFER_ENDS ? `${symbol}${price.offer}（截至 2027 年 2 月 28 日，之后 ${symbol}${price.regular}）` : `${symbol}${price.regular}`;

export const plansEn = (now) =>
  table(
    ["", "Free", "Yearly", "Lifetime"],
    [
      ["Price", "¥0", `¥${PRICES.yearly} a year`, priceEn(PRICES.lifetime, now)],
      ["Payment", "None", "Once, no automatic renewal", "Once"],
      ["Lasts", "No time limit", "365 days", `As long as we run ${NAME}`],
      ["Word-by-word dictation", "5 videos in total", "Unlimited", "Unlimited"],
      ["Meaning dictation (AI)", "2 videos every 30 days", "100 every 30 days", "100 every 30 days"],
      ["AI video overview", "3 videos every 30 days", "Every video", "Every video"],
      ["AI sentence analysis", "First 3 sentences of each video", "Every sentence", "Every sentence"],
      ["AI dictation summary", "3 every 30 days", "100 every 30 days", "100 every 30 days"],
      ["AI word meanings in the notebook", "3 words in total", "Every word", "Every word"],
      ["AI voice input", "5 times a day", "1500 times every 30 days", "1500 times every 30 days"],
      ["AI listening report across videos", "1 in total", "One for every 5 qualifying videos", "One for every 5 qualifying videos"],
      ["AI scoring when you retry a report’s sentence", "20 every 30 days", "100 every 30 days", "100 every 30 days"],
    ],
    { wide: true }
  );

export const plansZh = (now) =>
  table(
    ["", "免费版", "年度会员", "永久会员"],
    [
      ["价格", "¥0", `¥${PRICES.yearly} / 年`, priceZh(PRICES.lifetime, now)],
      ["付款", "无需付款", "一次性付款，不自动续费", "一次性付款"],
      ["有效期", "不限时间", "365 天", `${NAME} 运营期间一直有效`],
      ["逐词听写", "一共 5 个视频", "不限", "不限"],
      ["语义听写（AI）", "每 30 天 2 个视频", "每 30 天 100 个", "每 30 天 100 个"],
      ["AI 视频概要", "每 30 天 3 个视频", "所有视频", "所有视频"],
      ["AI 逐句解析", "每个视频前 3 句", "所有句子", "所有句子"],
      ["AI 听写总结", "每 30 天 3 次", "每 30 天 100 次", "每 30 天 100 次"],
      ["单词本的 AI 释义", "共 3 个单词", "所有单词", "所有单词"],
      ["AI 语音输入", "每天 5 次", "每 30 天 1500 次", "每 30 天 1500 次"],
      ["跨视频的 AI 听力报告", "共 1 份", "每 5 个有效视频 1 份", "每 5 个有效视频 1 份"],
      ["重练报告里的句子时的 AI 评分", "每 30 天 20 次", "每 30 天 100 次", "每 30 天 100 次"],
    ],
    { wide: true }
  );

const usdEn = (now) => `<h2 id="usd">Paying in US dollars</h2>
${table(
  ["", "Monthly", "Yearly", "Lifetime"],
  [
    ["Membership", `$${USD.monthly} a month`, `$${USD.yearly} a year`, priceEn(USD.lifetime, now, "$")],
    ["AI pack, for earlier lifetime members", `$${USD.aiMonthly} a month`, `$${USD.aiYearly} a year`, priceEn(USD.aiLifetime, now, "$")],
    ["Payment", "Renews every month until you cancel", "Renews every year until you cancel", "Once"],
  ],
  { wide: true }
)}
<p>The memberships include the same as in the table above; a monthly one has the allowances of a yearly one. You pay by card, Apple Pay, Google Pay or another method offered for your country, on the payment page of Waffo, our reseller. Tax may be added, depending on where you live.</p>

`;

const usdZh = (now) => `<h2 id="usd">用美元付款</h2>
${table(
  ["", "按月", "按年", "永久"],
  [
    ["会员", `$${USD.monthly} / 月`, `$${USD.yearly} / 年`, priceZh(USD.lifetime, now, "$")],
    ["给早期永久会员的 AI 包", `$${USD.aiMonthly} / 月`, `$${USD.aiYearly} / 年`, priceZh(USD.aiLifetime, now, "$")],
    ["付款", "每月自动续费，直到你取消", "每年自动续费，直到你取消", "一次性付款"],
  ],
  { wide: true }
)}
<p>会员包含的内容与上表相同，月度会员的额度和年度会员一样。你在我们的经销商 Waffo 的付款页上，用银行卡、Apple Pay、Google Pay 或你所在地区可用的其他方式付款。根据你所在的国家或地区，可能另加税费。</p>

`;

const offers = (now, usd) =>
  [
    ["Free", 0],
    ["Yearly membership", PRICES.yearly],
    ["Lifetime membership", current(PRICES.lifetime, now)],
    ...(usd
      ? [
          ["Monthly membership", USD.monthly, "USD"],
          ["Yearly membership", USD.yearly, "USD"],
          ["Lifetime membership", current(USD.lifetime, now), "USD"],
        ]
      : []),
  ].map(([name, price, priceCurrency = "CNY"]) => ({ "@type": "Offer", name, price: String(price), priceCurrency }));

export const application = (site, now, description, usd) => ({
  "@type": "WebApplication",
  name: NAME,
  url: `${site}/`,
  description,
  applicationCategory: "EducationalApplication",
  operatingSystem: "Any (web browser)",
  offers: offers(now, usd),
});

// The models by the names their makers give them. Keep in step with MODEL in the backend's insights/generator.py
// and shadowing/upstream.py, and AI_MODEL in src/utils/const.ts. The privacy policy names them as well.
const MODELS = { text: "deepseek-flash", speech: "qwen3-asr-flash-realtime" };
const code = (name) => `<code>${name}</code>`;
const buy = (text) => `<a href="${BUY_PATH}" rel="nofollow">${text}</a>`;
const mail = link(`mailto:${SUPPORT_EMAIL}`, SUPPORT_EMAIL);

export function pricingEn({ now, usd }) {
  const description = `What ${NAME} costs: the free plan, the yearly and the lifetime membership, what each includes, how to pay, refunds, and the AI models behind the AI features.`;
  return {
    title: "Pricing",
    description,
    heading: "Pricing",
    mainEntity: (site) => application(site, now, description, usd),
    html: `<h1>Pricing</h1>
<p>Start free, without a card. A membership removes the limit on dictation and adds more AI feedback. ${link("/", "Create a free account")}, or ${buy("sign in and buy a membership")}.</p>

<h2>Plans</h2>
${plansEn(now)}
<p>${usd ? `Prices in this table are in Chinese yuan (CNY). ${link("#usd", "Prices in US dollars")} are below.` : "Prices are in Chinese yuan (CNY)."} Allowances for 30 days count the last 30 days, not a calendar month. Repeating a video you have already dictated doesn’t use up your allowance. AI video overviews and sentence analysis are available for English, Japanese, Korean, German, Spanish and French videos. A video counts towards a listening report once you have worked on 5 different sentences of it, and the first report needs 50 sentences in one language.</p>
<p><strong>A membership pays for the practice tools and the AI features.</strong> We don’t sell videos or subtitles. The videos play in YouTube’s own player and belong to their creators.</p>

<h2>AI pack for earlier lifetime members</h2>
<p>If you bought a lifetime membership that doesn’t include AI, you can add the AI features of the table: ¥${PRICES.aiYearly} for 365 days, or once for good at ${priceEn(PRICES.aiLifetime, now)}. Your membership stays as it is.</p>

${usd ? usdEn(now) : ""}<h2>Payment and refunds</h2>
<ul>
${usd
    ? `<li>In Chinese yuan you pay with Alipay, once. Nothing renews by itself.</li>
<li>In US dollars, the monthly and yearly plans are subscriptions. You can cancel at any time on the page where you bought them, and keep what you have paid for.</li>`
    : `<li>You pay with Alipay.</li>
<li>You pay once. Nothing renews by itself, and we don’t charge you again.</li>`}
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

export function pricingZh({ now, usd }) {
  const description = `${NAME} 的价格：免费版、年度会员和永久会员各包含什么，怎么付款和退款，以及 AI 功能使用的模型。`;
  return {
    title: "价格",
    description,
    heading: "价格",
    mainEntity: (site) => application(site, now, description, usd),
    html: `<h1>价格</h1>
<p>可以免费开始，不需要绑定银行卡。会员的听写次数不限，AI 反馈的额度也更多。${link("/", "注册免费账号")}，或${buy("登录购买会员")}。</p>

<h2>方案</h2>
${plansZh(now)}
<p>${usd ? `上表价格以人民币计，${link("#usd", "美元价格")}见下方。` : "价格以人民币计。"}“每 30 天”按最近 30 天计算，不是自然月。已经听写过的视频可以重复练，不再占用次数。AI 视频概要和逐句解析支持英语、日语、韩语、德语、西班牙语和法语视频。一个视频完成 5 个不同的句子，就算听力报告的有效视频，第一份报告还需要同一语言共 50 句。</p>
<p><strong>会员费用购买的是练习工具和 AI 功能。</strong>我们不出售视频或字幕。视频由 YouTube 官方播放器播放，版权属于各个创作者。</p>

<h2>给早期永久会员的 AI 包</h2>
<p>如果你的永久会员不包含 AI，可以加购上表中的 AI 功能：365 天 ¥${PRICES.aiYearly}，或一次买断 ${priceZh(PRICES.aiLifetime, now)}。原有会员权益不变。</p>

${usd ? usdZh(now) : ""}<h2>付款与退款</h2>
<ul>
${usd
    ? `<li>人民币用支付宝一次性付款，不会自动续费。</li>
<li>美元的按月和按年方案是订阅，会自动续费。你可以随时在购买页取消，已付款的时间会保留。</li>`
    : `<li>支持支付宝。</li>
<li>一次性付款，不会自动续费，我们也不会再次扣款。</li>`}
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
