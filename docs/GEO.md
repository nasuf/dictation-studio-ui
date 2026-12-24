# GEO 计划与进度

最后更新：2026-12-24

GEO（Generative Engine Optimization，生成式引擎优化）的目标是：用户问 ChatGPT、Perplexity、Google AI 摘要、豆包、Kimi 这类 AI 时，回答里会提到并链接 Dictation Studio。它建立在 SEO 之上，因为 AI 大多先通过搜索索引或自己的爬虫读到网页，再决定引用谁。

## 进度总览

状态：✅ 已完成并上线　⬜ 未开始　🚫 决定不做

| 阶段 | 完成 | 还差什么 |
|---|---|---|
| 1. 技术基础 | 14 / 14 | 无 |
| 2. 站内内容 | 3 / 6 | 视频页内容、新语言介绍页、`llms.txt` |
| 3. 站外提及 | 0 / 3 | 全部 |
| 4. 效果衡量 | 1 / 4 | 固定问题测试、AI 来源流量、每月复查 |

**下一步：** 开始 3.1 和 3.2（站外提及），然后做 2.4（视频页内容）。2027 年 1 月上旬回站长平台看一次收录情况。

---

## 1. 技术基础

让搜索引擎和 AI 爬虫不执行 JavaScript 也能读到公开页面。

| # | 事项 | 状态 | 说明 |
|---|---|---|---|
| 1.1 | 公开页面输出可读的 HTML | ✅ | 首页、频道列表、33 个频道页、991 个视频页。所有访客拿到同一份 HTML，应用启动后再替换成正常界面 |
| 1.2 | 每页有自己的标题、描述和规范网址 | ✅ | 之前所有网址都是同一个空页面 |
| 1.3 | 分享标签（Open Graph） | ✅ | 频道页用频道头像，视频页用视频封面；首页和频道列表页用 1.12 的分享图 |
| 1.4 | 结构化数据（JSON-LD） | ✅ | `WebSite`、`WebApplication`、`ItemList`、`CollectionPage`、`LearningResource`、`BreadcrumbList` |
| 1.5 | `robots.txt` | ✅ | 点名欢迎 Google、Bing、百度、OpenAI、Anthropic、Perplexity 的爬虫；禁止抓取账号、支付和 AI 接口 |
| 1.6 | `sitemap.xml` 自动更新 | ✅ | 上线时 1026 个网址，见[新内容怎么自动更新](#新内容怎么自动更新) |
| 1.7 | 账号、后台、支付页面不收录 | ✅ | 返回 `noindex`，页面照常打开 |
| 1.8 | 文案不限于英语 | ✅ | 首页定位为外语听写；语言列表按公开频道自动生成 |
| 1.9 | 网页语言标记跟随界面语言 | ✅ | 切换界面语言时更新 `<html lang>` |
| 1.10 | 不带 `www` 的域名跳转到 `www` | ✅ | HTTP 和 HTTPS 都是 301，证书自动续期 |
| 1.11 | 向站长平台提交 sitemap | ✅ | Google 和 Bing 已提交并读取成功，百度决定先不做，见[提交 sitemap](#提交-sitemap) |
| 1.12 | 首页分享图 | ✅ | `public/og-image.png`，1200×630，图上不写视频数量和语言，不会过期。没有自己图片的页面都用它（`SHARE_IMAGE`） |
| 1.13 | 换掉默认图标 | ✅ | 小写 d 加一条待填的横线。`favicon.svg`、`favicon.ico`（16/32/48）、`apple-touch-icon.png`（180），都在 `public/` |
| 1.14 | 视频页未登录时显示基本信息 | ✅ | Google 会执行 JavaScript，之前最后看到的主要是登录提示。现在登录卡片上有标题、频道、难度、语速和主题（`SignInGate.tsx`） |
| – | 首页加用户可见的"常见问题"区块 | 🚫 | 2026-12-23 决定不加。因此也删掉了 `FAQPage` 结构化数据，因为 Google 要求这类内容对用户可见。问答文字仍保留在 HTML 里 |

### 提交 sitemap

每个平台只需要提交一次，之后它们会自己定期来读。地址是 `https://www.dictationstudio.com/sitemap.xml`。

- [x] [Google Search Console](https://search.google.com/search-console)：影响 Google 搜索和 AI 摘要。2026-12-24 提交，读到 1026 个网页
- [x] [Bing Webmaster Tools](https://www.bing.com/webmasters)：影响 Bing，也影响使用 Bing 结果的 AI 搜索。2026-12-24 从 Google Search Console 导入，读到约 1000 个网页
- 🚫 [百度站长平台](https://ziyuan.baidu.com)：影响百度搜索。2026-12-24 决定先不做：添加网站前要填真实姓名、QQ、微信等资料，而且国内用户一般打不开 YouTube 视频

`public/google37e8ee5a8e1a1e97.html` 是 Google 的验证文件，**不要删**，删了会失去 Search Console 的权限。Bing 的验证也依赖 Google 这边的授权。

提交一两周后，回来看收录数量和抓取报错。

---

## 2. 站内内容

AI 更愿意引用直接回答问题、事实清楚的页面。现在的频道页和视频页只有列表和数据，还缺能回答问题的文章。

| # | 事项 | 状态 | 优先级 | 说明 |
|---|---|---|---|---|
| 2.1 | 听写方法页 | ✅ | 高 | [`/guide/dictation`](https://www.dictationstudio.com/guide/dictation)、[`/zh/guide/dictation`](https://www.dictationstudio.com/zh/guide/dictation)。回答"听写练习是什么、怎么练、多久见效"，引用两篇论文，数字对照过原文 |
| 2.2 | 产品介绍页 | ✅ | 高 | [`/about`](https://www.dictationstudio.com/about)、[`/zh/about`](https://www.dictationstudio.com/zh/about)。适合谁、怎么用、支持哪些语言、价格、支持的设备，以及和其他工具的区别 |
| 2.3 | 按水平推荐频道 | ✅ | 中 | [`/guide/channels`](https://www.dictationstudio.com/guide/channels)、[`/zh/guide/channels`](https://www.dictationstudio.com/zh/guide/channels)。按视频的平均级别排序，列出语速、主题和最容易的视频，数据自动更新 |
| 2.4 | 视频页加自己写的内容 | ⬜ | 中 | 简介、重点词汇、听力难点。先从访问多的视频开始 |
| 2.5 | 新语言的介绍页 | ⬜ | 中 | 开放新语言时，写该语言的听写方法和推荐频道 |
| 2.6 | `llms.txt` | ⬜ | 低 | 成本很低，但目前没有证据说明有明显效果 |

写作要求：开头直接给结论；写具体数字和事实；标明更新日期；不写没有依据的效果承诺。

### 内容规则

- **公开页面不放完整字幕。** 例句最多一两句。完整字幕只在登录后的听写流程里显示。
- **每个视频都注明创作者，并链接到 YouTube 原视频。** 现在的视频页已经这样做。
- **公开一个版权联系邮箱**，收到反馈后及时处理。⬜ 还没有。

---

## 3. 站外提及

用户问"有什么好用的听写网站"时，AI 经常引用第三方的文章和讨论，所以站外内容往往比站内更关键。

| # | 事项 | 状态 | 渠道 |
|---|---|---|---|
| 3.1 | 中文渠道 | ⬜ | 知乎、小红书、B 站、微信公众号、V2EX、少数派 |
| 3.2 | 海外渠道 | ⬜ | Reddit（r/EnglishLearning、r/languagelearning）、Product Hunt |
| 3.3 | 被收录到工具清单 | ⬜ | GitHub 上的 awesome 列表、语言学习工具合集 |

做法：先认真回答问题，再说明自己是开发者并附上链接。遵守各社区的推广规则，不发虚假评价。

---

## 4. 效果衡量

| # | 事项 | 状态 | 说明 |
|---|---|---|---|
| 4.1 | 记录上线前的爬虫访问量 | ✅ | 见下表 |
| 4.2 | 固定问题测试 | ⬜ | 每月在 ChatGPT、Perplexity、Google、豆包、Kimi 里各问一遍下面的问题，记录有没有提到我们、链接到哪一页 |
| 4.3 | 统计 AI 带来的访问 | ⬜ | 网站现在没有接入统计工具。可以接入一个，或从服务器日志里看来源是 `chatgpt.com`、`perplexity.ai` 的访问 |
| 4.4 | 每月复查 | ⬜ | 对比爬虫访问量、收录数量和问题测试结果，更新本文档 |

**爬虫访问基线**（2026-12-09 至 2026-12-23 的服务器日志，15 天，几乎全部在上线之前）：

| 爬虫 | 请求数 |
|---|---|
| Googlebot | 284 |
| Bingbot | 105 |
| OAI-SearchBot | 36 |
| ClaudeBot | 21 |
| GPTBot | 9 |
| ChatGPT-User | 7 |
| PerplexityBot | 0 |
| Baiduspider | 0 |

这是按爬虫自报的名称统计的，日志不区分同一台服务器上的不同网站，只适合看趋势。

**固定问题：**

1. 有什么好用的英语听写网站？
2. 怎么用 YouTube 视频练英语听力？
3. 英语听写练习有用吗，应该怎么练？
4. What is the best website for English dictation practice?
5. How can I practise listening with YouTube videos?
6. Dictation Studio 是什么？/ What is Dictation Studio?

---

## 维护说明

### 代码位置

| 文件 | 作用 |
|---|---|
| [`server/pages.mjs`](../server/pages.mjs) | 页面标题、描述、问答、结构化数据、sitemap 和 robots 的内容 |
| [`server/articles.mjs`](../server/articles.mjs) | 听写方法页、按难度选频道页和产品介绍页，中英文。直接输出成品页面，不加载应用，手机也能看 |
| [`server/shared.mjs`](../server/shared.mjs) | 上面两个文件共用的工具 |
| [`server/catalog.mjs`](../server/catalog.mjs) | 读取公开的频道和视频。只保留需要的字段，字幕不会带出来 |
| [`server/app.mjs`](../server/app.mjs) | 网页服务：静态文件、缓存、压缩 |
| [`server/index.mjs`](../server/index.mjs) | 入口，`npm start` 运行它 |
| [`server/server.test.mjs`](../server/server.test.mjs) | 测试，`npm test` 运行 |

### 新内容怎么自动更新

`sitemap.xml` 和页面内容不是静态文件，由网页服务根据公开数据生成。数据大约每小时重新读取一次，所以新增频道、视频或语言后，**不用改代码，也不用重新部署**。

需要注意：

- 频道的语言要在后台设对，没设的会当成英语。
- 频道里至少有一个公开视频，才会进 sitemap。
- 服务刚启动的几秒内，sitemap 可能返回 503，数据读完就恢复。

### 什么时候要手动改

| 变化 | 要改的地方 |
|---|---|
| 免费额度、付费方案、支持的设备 | `pages.mjs` 里的 `faq`、`faqZh`，以及首页的 `offers`；`articles.mjs` 里的 `PRICES` 和 `aboutEn`、`aboutZh` 的价格表、设备说明。永久会员的优惠价到期后会自动切换 |
| 新增专门教英语的频道 | `articles.mjs` 里的 `LEARNER_CHANNELS`，频道页才会标注“为英语学习者制作” |
| 改了这几页的文字 | 同时改 `ARTICLES` 里那一页的 `updated` 日期 |
| 听写方式增减 | `faq`、`faqZh` |
| 新增主题标签 | `TAG_NAMES`，否则新标签不会显示 |
| 难度分级支持英语以外的语言 | `faq`、`faqZh` 里的难度说明 |

### 怎么检查线上效果

```bash
curl -A GPTBot https://www.dictationstudio.com/dictation/video/ted
curl https://www.dictationstudio.com/sitemap.xml
curl https://www.dictationstudio.com/robots.txt
```

第一条应该直接返回频道标题和视频列表，而不是空页面。也可以在 Chrome 地址栏输入 `view-source:` 加网址查看。

## 更新记录

- **2026-12-24**：首页分享图、网站图标、视频页未登录时的信息完成；sitemap 提交到 Google 和 Bing，技术基础全部完成；百度决定先不做；听写方法页、产品介绍页和按难度选频道页完成。
- **2026-12-23**：技术基础上线（`e061f0e`）；不带 `www` 的域名改为跳转到 `www`；决定首页不加问答区块。
