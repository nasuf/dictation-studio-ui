import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { gunzipSync } from "node:zlib";
import { createApp } from "./app.mjs";
import { articlePage, ARTICLES } from "./articles.mjs";
import { findPage } from "./pages.mjs";
import { BUY_PATH, checkedPrices, DEFAULT_PRICES } from "./pricing.mjs";
import { READING_LANGUAGES } from "./shared.mjs";
import { AI_MODEL } from "../src/utils/const.ts";
import { gradeAnswer } from "../src/utils/grading.ts";
import { createCatalogStore, loadCatalog, loadPrices } from "./catalog.mjs";

const SITE = "https://www.example.com";
const TITLE = `Cats & "Dogs" </script><b>$&`;
const SECRET = "a line of the transcript";

const API = {
  "/service/channel?visibility=public": [
    { id: "ted", name: "TED", visibility: "public", language: "en", link: "https://www.youtube.com/@TED", image_url: "https://img/ted" },
    { id: "secret", name: "Hidden", visibility: "user:1", language: "en" },
  ],
  "/service/video-list/ted?visibility=public": {
    videos: [
      { video_id: "v1", title: TITLE, visibility: "public", difficulty: { level: 2, wpm: 164 }, tags: ["food"], updated_at: 1797831376727, transcript: [{ transcript: SECRET }] },
      { video_id: "v2", title: "Harder", visibility: "public", difficulty: { level: 5, wpm: 200 }, tags: [], created_at: 1749713973310 },
      { video_id: "v3", title: "Not out yet", visibility: "hidden", tags: [] },
    ],
  },
};

const listen = (server) =>
  new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${server.address().port}`)));

// Sends the path as it is; fetch would tidy up "/../"
const get = (base, pathname, { method = "GET", headers = {} } = {}) =>
  new Promise((resolve, reject) => {
    const { hostname, port } = new URL(base);
    http
      .request({ hostname, port, path: pathname, method, headers }, (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => {
          const raw = Buffer.concat(chunks);
          resolve({ status: response.statusCode, headers: response.headers, raw, body: raw.toString() });
        });
      })
      .on("error", reject)
      .end();
  });

let root, dist, api, app, down, base, downBase;

before(async () => {
  root = mkdtempSync(path.join(os.tmpdir(), "ds-server-"));
  dist = path.join(root, "dist");
  mkdirSync(path.join(dist, "assets"), { recursive: true });
  const template = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  writeFileSync(path.join(dist, "index.html"), template);
  writeFileSync(path.join(dist, "assets", "app-abc.js"), "console.log(1);".repeat(100));
  writeFileSync(path.join(root, "outside.txt"), "private");

  api = http.createServer((request, response) => {
    response.writeHead(API[request.url] ? 200 : 404, { "Content-Type": "application/json" });
    response.end(JSON.stringify(API[request.url] || {}));
  });
  const apiBase = await listen(api);
  app = createApp({ dist, site: SITE, store: createCatalogStore(() => loadCatalog(apiBase)) });
  base = await listen(app);
  down = createApp({ dist, site: SITE, store: { get: async () => null } });
  downBase = await listen(down);
});

after(() => {
  for (const server of [api, app, down]) server.close();
  rmSync(root, { recursive: true });
});

const jsonLd = (html) => JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);

test("the home page explains the product without JavaScript", async () => {
  const { status, body } = await get(base, "/");
  assert.equal(status, 200);
  assert.match(body, /<meta name="description" content="Practise listening in a foreign language by dictation with real YouTube videos, now in English\./);
  assert.match(body, /<link rel="canonical" href="https:\/\/www\.example\.com\/" \/>/);
  assert.match(body, /a free account can dictate 5 videos/);
  assert.match(body, /<section lang="zh-CN">/);
  assert.match(body, /href="\/dictation\/video\/ted">TED<\/a>: English, 2 videos, levels 2 to 5 of 5/);
  assert.deepEqual(jsonLd(body)["@graph"].map((item) => item["@type"]), ["WebSite", "WebApplication"]);
  assert.match(body, /src="\/src\/main\.tsx"/);
  assert.equal(body.match(/<title>/g).length, 1);
});

test("every public page has a share picture, and the site's own files exist", async () => {
  const imageOf = async (path) => (await get(base, path)).body.match(/<meta property="og:image" content="([^"]*)"/)[1];
  assert.equal(await imageOf("/"), `${SITE}/og-image.png`);
  assert.equal(await imageOf("/dictation/video"), `${SITE}/og-image.png`);
  assert.equal(await imageOf("/dictation/video/ted"), "https://img/ted");
  assert.match((await get(base, "/")).body, /twitter:card" content="summary_large_image"/);
  assert.match((await get(base, "/dictation/video/ted")).body, /twitter:card" content="summary"/);
  const icons = [...(await get(base, "/")).body.matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]*href="\/([^"]+)"/g)];
  assert.equal(icons.length, 3);
  for (const file of ["og-image.png", ...icons.map((icon) => icon[1])]) {
    assert.ok(existsSync(new URL(`../public/${file}`, import.meta.url)), file);
  }
});

test("only video pages name a video thumbnail, the same picture as their share picture", async () => {
  const { body } = await get(base, "/dictation/video/ted/v1");
  const image = body.match(/<meta property="og:image" content="([^"]*)"/)[1];
  assert.match(image, /^https:\/\/i\.ytimg\.com\/vi\/v1\//);
  assert.ok(body.includes(`<meta property="og:video:image" content="${image}" />`));
  for (const address of ["/", "/dictation/video", "/dictation/video/ted", "/about"]) {
    assert.doesNotMatch((await get(base, address)).body, /og:video/, address);
  }
});

test("the articles are finished pages in both languages, without the app", async () => {
  for (const { path: address, paths, lang } of ARTICLES) {
    const { status, body } = await get(base, address);
    assert.equal(status, 200, address);
    assert.doesNotMatch(body, /main\.tsx|id="root"|noindex|undefined|NaN/, address);
    assert.match(body, new RegExp(`<html lang="${lang === "zh" ? "zh-CN" : "en"}"`), address);
    assert.ok(body.includes(`<link rel="canonical" href="${SITE}${address}" />`), address);
    for (const other of Object.values(paths)) assert.ok(body.includes(`href="${SITE}${other}" />`), address);
    assert.equal(body.match(/<h1>/g).length, 1, address);
    assert.equal(jsonLd(body)["@graph"][0].url, SITE + address);
    // Every link to another page of the site opens one
    for (const [, target] of body.matchAll(/<a [^>]*?href="(\/[^"]*)"/g)) {
      // Where the prices lead: opens for everyone, but is no page for search
      if (target === BUY_PATH) continue;
      assert.doesNotMatch((await get(base, target)).body, /noindex/, `${address} -> ${target}`);
    }
    // The home page leads to it, and it still opens while the API is down
    assert.ok((await get(base, "/")).body.includes(`href="${address}"`), address);
    const offline = await get(downBase, `${address}/`);
    assert.doesNotMatch(offline.body, /noindex|undefined|NaN|null/, address);
    // Without their list, the pages of channels tell crawlers to come back
    assert.equal(offline.status, address.includes("/channels") ? 503 : 200, address);
  }
});

test("the policies link to each other, say how to reach us and match in both languages", () => {
  const page = (address) => articlePage(SITE, address, null, 0);
  for (const prefix of ["", "/zh"]) {
    for (const address of ["/terms", "/privacy", "/refunds"]) {
      const { body, jsonLd: graph } = page(prefix + address);
      assert.match(body, /href="mailto:support@dictationstudio\.com"/, prefix + address);
      for (const other of ["/terms", "/privacy", "/refunds"].filter((path) => path !== address)) {
        assert.ok(body.includes(`href="${prefix}${other}"`), `${prefix}${address} -> ${other}`);
      }
      assert.equal(graph[0]["@type"], "WebPage");
      assert.equal(body.match(/<h2>/g).length, page(address).body.match(/<h2>/g).length, address);
    }
    assert.ok(page(`${prefix}/about`).body.includes(`href="${prefix}/refunds"`));
  }
});

test("the prices are open to everyone, name the AI models and match in both languages", () => {
  const lastOfferDay = Date.parse("2027-02-28T23:59:00+08:00");
  const cells = (body) => (body.match(/<t[hd][ >]/g) || []).length;
  const inYuan = (graph) => graph[0].mainEntity.offers.filter((offer) => offer.priceCurrency === "CNY").map((offer) => offer.price);
  const [en, zh] = ["/pricing", "/zh/pricing"].map((address) => articlePage(SITE, address, null, lastOfferDay));
  for (const [{ body, jsonLd: graph }, prefix] of [[en, ""], [zh, "/zh"]]) {
    for (const price of ["¥39", "¥239", "¥499", "¥599", "¥19", "¥129", "¥259", "¥299"]) assert.ok(body.includes(price), price);
    for (const model of [AI_MODEL, "qwen3-asr-flash-realtime"]) {
      for (const text of [body, ...["/terms", "/privacy"].map((path) => articlePage(SITE, prefix + path, null, 0).body)]) {
        assert.ok(text.includes(`<code>${model}</code>`), model);
      }
    }
    assert.match(body, /<h2 id="ai-models">/);
    for (const path of ["/terms", "/privacy", "/refunds", "/about"]) assert.ok(body.includes(`href="${prefix}${path}"`), path);
    assert.ok(body.includes(`href="${BUY_PATH}"`));
    assert.deepEqual(inYuan(graph), ["0", "39", "239", "499"]);
  }
  assert.equal(cells(en.body), cells(zh.body));
  const later = articlePage(SITE, "/pricing", null, lastOfferDay + 60_000);
  assert.doesNotMatch(later.body, /¥499|¥259/);
  assert.equal(inYuan(later.jsonLd).at(-1), "599");
});

test("both currencies are in the page, one payment and subscriptions, and a script shows the reader's", () => {
  const lastOfferDay = Date.parse("2027-02-28T23:59:00+08:00");
  const page = (address, now = lastOfferDay) => articlePage(SITE, address, null, now);
  for (const prefix of ["", "/zh"]) {
    const { body, jsonLd: graph } = page(`${prefix}/pricing`);
    for (const price of ["$4.99", "$32", "$6.99", "$45", "$79", "$99", "$2.49", "$18", "$3.99", "$25", "$39", "$49"]) assert.ok(body.includes(price), price);
    const inDollars = graph[0].mainEntity.offers.filter((offer) => offer.priceCurrency === "USD").map((offer) => offer.price);
    assert.deepEqual(inDollars, ["6.99", "45", "79"]);
    assert.doesNotMatch(page(`${prefix}/pricing`, lastOfferDay + 60_000).body, /\$79|\$39/);
    for (const [address, sections] of [["/pricing", 4], ["/about", 2]]) {
      const { body: text } = page(prefix + address);
      assert.equal(text.match(/<section data-currency="(CNY|USD)">/g).length, sections, address);
      // It finds every section, so it has to come after them
      assert.equal(text.match(/<script>/g).length, 1, address);
      assert.ok(text.indexOf("<script>") > text.lastIndexOf("<section data-currency"), address);
    }
    for (const path of ["/pricing", "/about", "/terms", "/refunds", "/privacy"]) {
      assert.doesNotMatch(page(prefix + path).body, /undefined|\$\{|ZPAY/, path);
    }
  }
  // What the script takes for China is what the app does (src/utils/plans.ts)
  const zones = (text) => text.match(/"Asia\/Shanghai"[^\]]*/)[0];
  assert.equal(zones(page("/pricing").body), zones(readFileSync(new URL("../src/utils/plans.ts", import.meta.url), "utf8")));
  assert.match(page("/terms").body, /subscriptions renew/);
  assert.match(page("/zh/terms").body, /自动续费/);
});

test("the pages say the prices an admin has set, and never half an answer", async () => {
  const now = Date.parse("2027-01-10T00:00:00+08:00");
  const changed = structuredClone(DEFAULT_PRICES);
  const set = (list, plan, duration, values) =>
    Object.assign(changed.prices.find((p) => p.list === list && p.plan === plan && p.duration === duration), values);
  set("CNY", "Premium", 30, { price: "45.00" });
  set("USD_RENEWING", "Premium", 30, { price: "5.49" });
  set("CNY", "Premium", 36500, { price: "699.00", offerPrice: "399.50" });
  for (const path of ["/pricing", "/zh/pricing", "/about", "/zh/about"]) {
    const { body } = articlePage(SITE, path, null, now, changed);
    for (const price of ["¥45 ", "$5.49", "¥399.50", "¥699"]) assert.ok(body.includes(price), `${path} ${price}`);
    assert.doesNotMatch(body, /¥39 |\$4\.99|¥499/, path);
  }
  const offers = articlePage(SITE, "/pricing", null, now, changed).jsonLd[0].mainEntity.offers;
  assert.deepEqual(offers.slice(1, 4).map((offer) => offer.price), ["45", "239", "399.50"]);
  assert.throws(() => checkedPrices({ ...changed, prices: changed.prices.slice(1) }), /No price/);
  assert.throws(() => checkedPrices({ prices: changed.prices }), /offer/);

  const api = http.createServer((request, response) => response.end(request.url === "/payment/prices" ? JSON.stringify(changed) : "{}"));
  await new Promise((resolve) => api.listen(0, resolve));
  assert.deepEqual(await loadPrices(`http://127.0.0.1:${api.address().port}`), JSON.parse(JSON.stringify(changed)));
  api.close();
});

test("the articles take their numbers from the catalog, and the price from the date", () => {
  const video = (level, wpm) => ({ id: `${level}-${wpm}`, title: "t", level, wpm, tags: [], updatedAt: null });
  const levels = [1, 2, 3, 4, 5].flatMap((level) => [100, 110, 120].map((wpm) => video(level, wpm + level)));
  const catalog = {
    channels: [
      { id: "mix", name: "Mix", language: "en", videos: levels },
      { id: "easy", name: "A & B", language: "en", videos: Array.from({ length: 10 }, () => video(1, 100)) },
      { id: "nhk", name: "NHK", language: "ja", videos: Array.from({ length: 10 }, () => video(null, null)) },
    ],
  };
  const page = (address, now = 0, from = catalog) => articlePage(SITE, address, from, now);
  const guide = page("/guide/dictation").body;
  assert.match(guide, /how the 25 English videos/);
  assert.match(guide, /<th scope="row">5<\/th><td>3<\/td><td>115<\/td>/);
  assert.match(guide, /start with: <a href="\/dictation\/video\/easy">A &#38; B<\/a>\. See <a href="\/guide\/channels">/);
  assert.doesNotMatch(page("/guide/dictation", 0, { channels: catalog.channels.slice(2) }).body, /in our library|start with:/);
  assert.match(page("/about").body, /35 videos from 3 channels, in English and Japanese now/);
  assert.match(page("/zh/about").body, /3 个频道的 35 个视频，语言是英语和日语/);

  const lastOfferDay = Date.parse("2027-02-28T23:59:00+08:00");
  const priceOf = (now) => page("/about", now).jsonLd[0].mainEntity.offers.filter((offer) => offer.priceCurrency === "CNY").at(-1).price;
  assert.match(page("/about", lastOfferDay).body, /¥499 until 28 February 2027, then ¥599/);
  assert.equal(priceOf(lastOfferDay), "499");
  const later = page("/about", lastOfferDay + 60_000);
  assert.match(later.body, /<td>¥599<\/td>/);
  assert.doesNotMatch(later.body, /¥499/);
  assert.equal(priceOf(lastOfferDay + 60_000), "599");
});

test("the channels are ranked by their videos' average level, in three groups", () => {
  const channel = (id, levels, tags = [], language = "en") => ({
    id,
    name: id,
    language,
    videos: levels.map((level, index) => ({ id: `${id}${index}`, title: `<${id}${index}>`, level, wpm: 150 - index, tags, updatedAt: null })),
  });
  const catalog = {
    channels: [
      channel("hard", [5, 5, 5, 5, 4], ["food", "gone"]),
      channel("middle", [3, 3, 3, 3, 3]),
      channel("easy", [2, 1, 2, 1, 2], ["food"]),
      channel("english_with_lucy", [1, 1, 1, 1, 1]),
      channel("tiny", [1, 1]),
      channel("nhk", [1, 1, 1, 1, 1], [], "ja"),
    ],
  };
  const { body, title, jsonLd: graph } = articlePage(SITE, "/guide/channels", catalog, 0);
  assert.match(title, /^4 YouTube channels/);
  assert.deepEqual(graph[0].mainEntity.itemListElement.map((item) => item.name), ["english_with_lucy", "easy", "middle", "hard"]);
  const at = (text) => {
    assert.ok(body.includes(text), text);
    return body.indexOf(text);
  };
  const order = ["Which channels are easiest?", '/easy">easy<', "Which channels are in between?", '/middle">middle<', "Which channels are hardest?", '/hard">hard<'];
  // The introduction names easy channels too, so look from the first group on
  const lists = body.slice(at(order[0]));
  assert.deepEqual(order.map((text) => lists.indexOf(text)), order.map((text) => lists.indexOf(text)).sort((a, b) => a - b));
  assert.match(body, /made for learners: <a [^>]*>english_with_lucy<\/a>\. .*the easiest are <a [^>]*>easy<\/a>\./);
  // The easiest video is the slowest one of the lowest level
  assert.match(body, /href="\/dictation\/video\/easy\/easy3">&#60;easy3&#62;<\/a>/);
  assert.match(body, /<td>1\.6<\/td><td>148<\/td><td>5<\/td>/);
  assert.doesNotMatch(body, /tiny|gone|undefined|NaN/);
  // Other languages have pages of their own: listed by size after the ranking, never in it
  const [ranking, others] = body.split('<h2 id="other-languages">');
  assert.doesNotMatch(ranking, /nhk|Japanese/);
  assert.match(others, /<th scope="row"><a href="\/guide\/channels\/japanese">Japanese<\/a><\/th><td>5<\/td><td>1<\/td><td><a href="\/dictation\/video\/nhk">nhk<\/a><\/td>/);
  assert.match(articlePage(SITE, "/zh/guide/channels", catalog, 0).body, /美食/);
  // 2.47 is shown as 2.5, so it isn't listed as below 2.5
  const edge = { channels: [channel("edge", [...Array(16).fill(2), ...Array(14).fill(3)])] };
  const edgePage = articlePage(SITE, "/guide/channels", edge, 0).body;
  assert.match(edgePage, /<td>2\.5<\/td>/);
  assert.doesNotMatch(edgePage, /Which channels are easiest/);
});

test("a channel lists its public videos, easiest first", async () => {
  const { body } = await get(base, "/dictation/video/ted");
  assert.match(body, /<title>TED: English dictation practice \| Dictation Studio<\/title>/);
  assert.ok(body.indexOf("/ted/v1") < body.indexOf("/ted/v2"));
  assert.doesNotMatch(body, /Not out yet/);
});

test("a video's title is escaped everywhere, and its transcript never appears", async () => {
  const { body } = await get(base, "/dictation/video/ted/v1?view=all");
  assert.doesNotMatch(body, /<\/script><b>/);
  assert.ok(body.includes("<h1>Cats &#38; &#34;Dogs&#34; &#60;/script&#62;&#60;b&#62;$&#38;</h1>"));
  assert.equal(jsonLd(body)["@graph"][0].name, `${TITLE} – English dictation practice`);
  assert.match(body, /level 2 of 5/);
  assert.match(body, /Topics: Food/);
  assert.match(body, /https:\/\/www\.youtube\.com\/watch\?v=v1/);
  assert.match(body, /canonical" href="https:\/\/www\.example\.com\/dictation\/video\/ted\/v1"/);
  assert.ok(!body.includes(SECRET));
});

test("account pages and unknown or hidden ones open the app but stay out of search", async () => {
  for (const address of ["/profile", "/admin/user", "/payment/success", "/dictation/word", "/dictation/video/secret", "/dictation/video/ted/v3", "/nope"]) {
    const { status, body } = await get(base, address);
    assert.equal(status, 200, address);
    assert.match(body, /<meta name="robots" content="noindex" \/>/, address);
    assert.match(body, /<div id="root"><\/div>/, address);
  }
  assert.doesNotMatch((await get(base, "/dictation/video/ted/v1")).body, /noindex/);
});

test("each other language has its channels from easy to hard, by estimated levels", () => {
  const channel = (id, levels, language = "ja") => ({
    id,
    name: id,
    language,
    videos: levels.map((level, index) => ({ id: `${id}${index}`, title: `${id}${index}`, level, levelEstimated: true, wpm: null, tags: ["food"], updatedAt: null })),
  });
  const catalog = {
    channels: [
      channel("hard", Array(10).fill(4)),
      channel("easy", [2, 1, ...Array(8).fill(1)]),
      channel("middle", Array(10).fill(3)),
      channel("tiny", [1, 5]),
      channel("ted", Array(10).fill(1), "en"),
      channel("arte", Array(10).fill(1), "fr"),
    ],
  };
  const { body, title, jsonLd: graph } = articlePage(SITE, "/guide/channels/japanese", catalog, 0);
  assert.match(title, /^3 YouTube channels for Japanese listening practice, easiest first/);
  assert.deepEqual(graph[0].mainEntity.itemListElement.map((item) => item.name), ["easy", "middle", "hard"]);
  assert.equal(graph[1].itemListElement[1].item, `${SITE}/guide/channels`);
  assert.match(body, /starting out in Japanese, try <a [^>]*>easy<\/a>\. .*try <a [^>]*>middle<\/a>\. .*try <a [^>]*>hard<\/a>\./);
  // The easiest video is one of the lowest level; there is no speed to show
  assert.match(body, /<span lang="ja"><a href="\/dictation\/video\/easy\/easy1">.*<td>1\.1<\/td><td>10<\/td>/);
  // Every video counts in the table of levels, those of small channels too
  assert.match(body, /<th scope="row">1<\/th><td>JLPT N5<\/td><td>10<\/td>/);
  assert.match(body, /<th scope="row">5<\/th><td>JLPT N1<\/td><td>1<\/td>/);
  assert.match(body, /has 1 more in Japanese with fewer than 5 videos/);
  assert.doesNotMatch(body, /WPM|tiny|\/ted|\/arte|undefined|NaN|null/);
  assert.match(articlePage(SITE, "/zh/guide/channels/japanese", catalog, 0).body, /日语刚入门，可以先听 <a [^>]*>easy<\/a>。[\s\S]*美食/);
  // Nothing is ranked in a language without channels, and the page still reads well
  assert.doesNotMatch(articlePage(SITE, "/guide/channels/korean", catalog, 0).body, /undefined|NaN|null|channels are/);
});

test("the pages of the languages say what the grading does", () => {
  const score = (answer, subtitle, language) => gradeAnswer(answer, subtitle, language).completionPercentage;
  const same = [
    ["食べ物 が 好き", "食べ物が好き。", "ja"], ["오늘은날씨가", "오늘은 날씨가", "ko"], ["no se", "No sé.", "es"], ["ano", "¡Año!", "es"],
    ["veinticinco", "25", "es"], ["schon", "Schön", "de"], ["strasse", "Straße", "de"], ["ecole", "École", "fr"], ["quatre-vingts", "80", "fr"],
  ];
  const less = [
    ["たべもの", "食べ物", "ja"], ["가요", "갑니다", "ko"], ["schoen", "schön", "de"], ["Haus aufgaben", "Hausaufgaben", "de"], ["il parlent", "ils parlent", "fr"],
  ];
  for (const [answer, subtitle, language] of same) assert.equal(score(answer, subtitle, language), 100, subtitle);
  for (const [answer, subtitle, language] of less) assert.ok(score(answer, subtitle, language) < 100, subtitle);
});

test("robots.txt and the sitemap point to the public pages only", async () => {
  const robots = await get(base, "/robots.txt");
  assert.match(robots.headers["content-type"], /^text\/plain/);
  assert.match(robots.body, /User-agent: GPTBot\n/);
  assert.match(robots.body, /Sitemap: https:\/\/www\.example\.com\/sitemap\.xml/);
  assert.doesNotMatch(robots.body, /\n\n.*Disallow/s);
  const sitemap = await get(base, "/sitemap.xml");
  assert.match(sitemap.headers["content-type"], /^application\/xml/);
  assert.deepEqual(
    [...sitemap.body.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1].slice(SITE.length)),
    ["/", ...ARTICLES.map((article) => article.path), "/dictation/video", "/dictation/video/ted", "/dictation/video/ted/v1", "/dictation/video/ted/v2"]
  );
  assert.match(sitemap.body, /v1<\/loc><lastmod>2026-12-21<\/lastmod>/);
});

test("with the API down, pages still open and nothing is dropped from search", async () => {
  const video = await get(downBase, "/dictation/video/ted/v1");
  assert.equal(video.status, 200);
  assert.doesNotMatch(video.body, /noindex/);
  assert.match((await get(downBase, "/")).body, /can dictate 5 videos/);
  assert.equal((await get(downBase, "/sitemap.xml")).status, 503);
});

test("files are cached, compressed and never read from outside dist", async () => {
  const plain = await get(base, "/assets/app-abc.js");
  assert.match(plain.headers["cache-control"], /immutable/);
  const zipped = await get(base, "/assets/app-abc.js", { headers: { "accept-encoding": "gzip, br" } });
  assert.equal(zipped.headers["content-encoding"], "gzip");
  assert.equal(gunzipSync(zipped.raw).toString(), plain.body);
  assert.equal((await get(base, "/assets/app-abc.js", { headers: { "if-none-match": plain.headers.etag } })).status, 304);
  assert.equal((await get(base, "/assets/old.js")).status, 404);
  for (const address of ["/../outside.txt", "/%2e%2e/outside.txt", "/assets/..%2f..%2foutside.txt"]) {
    assert.doesNotMatch((await get(base, address)).body, /private/, address);
  }
  assert.equal((await get(base, "/%zz")).status, 400);
  assert.equal((await get(base, "/", { method: "POST" })).status, 405);
  const head = await get(base, "/", { method: "HEAD" });
  assert.equal(head.body, "");
  assert.ok(Number(head.headers["content-length"]) > 1000);
});

test("new languages, channels and videos appear after a refresh, with no change here", async () => {
  const channel = (id, language, videos) => ({ id, name: id, language, videos });
  const video = (id, level = null) => ({ id, title: id, level, wpm: null, tags: [], updatedAt: 1797831376727 });
  let catalog = { channels: [channel("ted", "en", [video("a", 1), video("b", 3)])] };
  const server = createApp({ dist, site: SITE, store: { get: async () => catalog } });
  const url = await listen(server);
  const page = async (address) => (await get(url, address)).body;
  try {
    assert.match(await page("/dictation/video"), /<h1>YouTube channels for English dictation practice<\/h1>/);
    assert.doesNotMatch(await page("/sitemap.xml"), /nhk/);

    catalog = { channels: [...catalog.channels, channel("nhk", "ja", [video("c"), video("d")]), channel("arte", "fr", [video("e")])] };
    const home = await page("/");
    assert.match(home, /There are videos in English, Japanese, and French now\./);
    assert.match(home, /目前有英语、日语和法语视频。/);
    assert.match(await page("/dictation/video"), /<h1>YouTube channels for English, Japanese, and French dictation practice<\/h1>/);
    const nhk = await page("/dictation/video/nhk");
    assert.match(nhk, /<title>nhk: Japanese dictation practice \| Dictation Studio<\/title>/);
    assert.doesNotMatch(nhk, /level|easiest|English/i, "only English videos are graded");
    const exercise = await page("/dictation/video/nhk/c");
    assert.equal(jsonLd(exercise)["@graph"][0].inLanguage, "ja");
    assert.doesNotMatch(exercise, /level|English/i);
    const sitemap = await page("/sitemap.xml");
    for (const address of ["nhk", "nhk/c", "arte", "arte/e"]) assert.ok(sitemap.includes(`/dictation/video/${address}</loc>`), address);

    catalog = { channels: [channel("odd", "not a code", [video("f")])] };
    assert.match(await page("/dictation/video/odd"), /odd: foreign language dictation practice/);
  } finally {
    server.close();
  }
});

test("with many languages the pages say what there is in each", async () => {
  const video = (id) => ({ id, title: id, level: null, wpm: null, tags: [], updatedAt: null });
  const channel = (id, language, size) => ({ id, name: id, language, videos: Array.from({ length: size }, (_, i) => video(id + i)) });
  const catalog = { channels: [channel("a", "de", 1), channel("b", "es", 3), channel("c", "de", 4), channel("d", "fr", 2), channel("e", "pt", 1)] };
  const list = findPage(SITE, "/dictation/video", catalog);
  assert.equal(list.title, `YouTube channels for dictation practice in 4 languages | Dictation Studio`);
  assert.match(list.description, /in German, Spanish, French, and Portuguese\./);
  assert.deepEqual([...list.body.matchAll(/<h2>([^<]*)<\/h2>/g)].map((m) => m[1]), [
    "German: 5 videos from 2 channels", "Spanish: 3 videos from 1 channel", "French: 2 videos from 1 channel", "Portuguese: 1 video from 1 channel",
  ]);
  const about = findPage(SITE, "/about", catalog).body;
  assert.match(about, /<th scope="row"><a href="\/guide\/channels\/german">German<\/a><\/th><td>5<\/td><td>2<\/td><td>Yes<\/td>/);
  assert.match(about, /<th scope="row">Portuguese<\/th><td>1<\/td><td>1<\/td><td>Not yet<\/td>/);
  assert.match(findPage(SITE, "/zh/about", catalog).body, /可以练哪些语言？[\s\S]*<th scope="row"><a href="\/zh\/guide\/channels\/german">德语<\/a><\/th>/);
  assert.match(findPage(SITE, "/guide/dictation", catalog).body, /also has videos in <a href="\/guide\/channels\/german">German<\/a>, <a [^>]*>Spanish<\/a>, <a [^>]*>French<\/a>, and Portuguese\./);
  // Without the catalog the page still says what can be read, with no empty table
  assert.match(findPage(SITE, "/about", null).body, /Which languages can you practise\?<\/h2>\s*<p>AI explanations are/);
});

test("the reading languages are the ones the app offers", () => {
  const source = readFileSync(new URL("../src/utils/uiLanguage.ts", import.meta.url), "utf8");
  const offered = JSON.parse(/UI_LANGUAGES = (\[[^\]]*\])/.exec(source)[1]);
  assert.deepEqual(READING_LANGUAGES, offered.map((code) => ({ zh: "zh-Hans", zhTraditional: "zh-Hant" })[code] ?? code));
});

test("the catalog refreshes hourly and keeps the last good copy", async () => {
  let time = 0;
  let calls = 0;
  let fails = false;
  const store = createCatalogStore(
    async () => {
      calls++;
      if (fails) throw new Error("down (expected in this test)");
      return { channels: [], version: calls };
    },
    () => time
  );
  assert.equal((await store.get(1000)).version, 1);
  time = 30 * 60 * 1000;
  await store.get();
  assert.equal(calls, 1);
  time = 61 * 60 * 1000;
  fails = true;
  assert.equal((await store.get()).version, 1);
  await new Promise(setImmediate);
  assert.equal((await store.get()).version, 1);
  assert.equal(calls, 2, "waits before retrying");
  time += 2 * 60 * 1000;
  fails = false;
  await store.get();
  await new Promise(setImmediate);
  assert.equal((await store.get()).version, 3);
});
