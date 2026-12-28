import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.mjs";
import { createCatalogStore, loadCatalog, loadPrices, PRICES_MAX_AGE_MS } from "./catalog.mjs";

const PORT = Number(process.env.PORT) || 5173;
const SITE = process.env.SITE_URL || "https://www.dictationstudio.com";
// SERVICE_HOST + SERVICE_PATH in src/config/index.ts
const API_BASE = process.env.SEO_API_BASE || "https://www.dictationstudio.com/ds";
const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "dist");

const CHECK_EVERY_MS = 5 * 60 * 1000;

const store = createCatalogStore(() => loadCatalog(API_BASE));
const prices = createCatalogStore(() => loadPrices(API_BASE), Date.now, { maxAge: PRICES_MAX_AGE_MS, name: "prices" });
store.get();
prices.get();
// Checks on its own too, so on a quiet day the first crawler doesn't get yesterday's sitemap
setInterval(() => store.get(), CHECK_EVERY_MS);

createApp({ dist: DIST, site: SITE, store, prices }).listen(PORT, () => {
  console.log(`Serving ${DIST} on port ${PORT}`);
});
