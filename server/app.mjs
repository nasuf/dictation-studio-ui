// Serves the built app in dist/, like `serve -s dist`, with the public pages filled in (see pages.mjs)
import { createHash } from "node:crypto";
import { readFileSync, promises as fs } from "node:fs";
import http from "node:http";
import path from "node:path";
import { promisify } from "node:util";
import { gzip as gzipCallback } from "node:zlib";
import { isArticle, isCatalogArticle } from "./articles.mjs";
import { findPage, needsCatalog, renderHtml, robotsTxt, sitemapXml } from "./pages.mjs";

const gzip = promisify(gzipCallback);

const TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".xml": "application/xml; charset=utf-8",
};
const COMPRESSIBLE = /^(text\/|application\/(json|xml|wasm)|image\/svg)/;
const REVALIDATE = "no-cache";
// Vite puts a content hash in these names
const FOREVER = "public, max-age=31536000, immutable";
// How long a page waits for the catalog while the server has none yet
const FIRST_LOAD_WAIT_MS = 2000;
// The page that is a list of the catalog waits for all of it
const FULL_LOAD_WAIT_MS = 20_000;

const etagOf = (body) => `"${createHash("sha1").update(body).digest("hex")}"`;

export function createApp({ dist, site, store, prices }) {
  const template = readFileSync(path.join(dist, "index.html"), "utf8");
  // dist doesn't change while the server runs, so each file is read and compressed once
  const files = new Map();

  const send = async (request, response, status, headers, body, cached) => {
    const etag = (cached && cached.etag) || etagOf(body);
    const all = { ETag: etag, ...headers };
    if (COMPRESSIBLE.test(headers["Content-Type"])) all.Vary = "Accept-Encoding";
    if (status === 200 && request.headers["if-none-match"] === etag) {
      response.writeHead(304, all);
      return response.end();
    }
    let payload = body;
    if (all.Vary && /\bgzip\b/.test(request.headers["accept-encoding"] || "")) {
      if (cached) {
        cached.gzipped = cached.gzipped || gzip(body);
        payload = await cached.gzipped;
      } else {
        payload = await gzip(body);
      }
      all["Content-Encoding"] = "gzip";
    }
    all["Content-Length"] = Buffer.byteLength(payload);
    response.writeHead(status, all);
    response.end(request.method === "HEAD" ? undefined : payload);
  };

  const readFile = async (pathname) => {
    const file = path.join(dist, pathname);
    if (!file.startsWith(dist + path.sep)) return null;
    if (!files.has(file)) {
      try {
        const body = await fs.readFile(file);
        files.set(file, { body, etag: etagOf(body), gzipped: null });
      } catch (error) {
        if (["ENOENT", "EISDIR", "ENOTDIR", "ENAMETOOLONG"].includes(error.code)) return null;
        throw error;
      }
    }
    return files.get(file);
  };

  const text = (request, response, status, type, body, headers = {}) =>
    send(request, response, status, { "Content-Type": TYPES[type], "Cache-Control": REVALIDATE, ...headers }, body);

  const handle = async (request, response) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return text(request, response, 405, ".txt", "Method not allowed\n", { Allow: "GET, HEAD" });
    }
    let pathname;
    try {
      pathname = decodeURIComponent(request.url.split(/[?#]/)[0]);
    } catch {
      return text(request, response, 400, ".txt", "Bad request\n");
    }
    if (pathname.includes("\0")) return text(request, response, 400, ".txt", "Bad request\n");

    if (pathname === "/robots.txt") return text(request, response, 200, ".txt", robotsTxt(site));
    if (pathname === "/sitemap.xml") {
      const catalog = await store.get(FIRST_LOAD_WAIT_MS);
      // Better no answer than one that says the videos are gone
      if (!catalog) return text(request, response, 503, ".txt", "Try again later\n", { "Retry-After": "120" });
      return text(request, response, 200, ".xml", sitemapXml(site, catalog));
    }

    if (pathname !== "/" && pathname !== "/index.html") {
      const file = await readFile(pathname);
      const isAsset = pathname.startsWith("/assets/");
      if (file) {
        const type = TYPES[path.extname(pathname).toLowerCase()] || "application/octet-stream";
        const headers = { "Content-Type": type, "Cache-Control": isAsset ? FOREVER : REVALIDATE };
        return send(request, response, 200, headers, file.body, file);
      }
      if (isAsset) return text(request, response, 404, ".txt", "Not found\n");
    }

    const pagePath = pathname === "/index.html" ? "/" : pathname;
    const isPublic = pagePath === "/" || pagePath.startsWith("/dictation") || isArticle(pagePath);
    const listsCatalog = isCatalogArticle(pagePath);
    const catalog = await store.get(listsCatalog ? FULL_LOAD_WAIT_MS : isPublic ? FIRST_LOAD_WAIT_MS : 0);
    // Without an answer the pages say the prices the site was built with (DEFAULT_PRICES)
    const current = prices && isArticle(pagePath) ? await prices.get(FIRST_LOAD_WAIT_MS) : null;
    const page = findPage(site, pagePath, catalog, Date.now(), current || undefined);
    // Without the catalog a channel or video may well be public, so don't tell anyone to drop it
    const index = Boolean(page) || (!catalog && needsCatalog(pagePath));
    // Still readable without the list, but not what a crawler should keep
    const incomplete = listsCatalog && !catalog;
    const headers = incomplete ? { "Retry-After": "120" } : {};
    return text(request, response, incomplete ? 503 : 200, ".html", renderHtml(template, site, page, { index }), headers);
  };

  return http.createServer((request, response) => {
    handle(request, response).catch((error) => {
      console.error(`${request.method} ${request.url}:`, error);
      if (response.headersSent) return response.destroy();
      response.writeHead(500, { "Content-Type": TYPES[".txt"] });
      response.end("Server error\n");
    });
  });
}
