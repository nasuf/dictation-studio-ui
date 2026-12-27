import assert from "node:assert/strict";
import test from "node:test";
import { recordVisit, rememberSignIn, sourceOf, visitSource } from "./visit.ts";

const SITE = "https://www.example.test";

test("a visit is named after what led to it", () => {
  assert.equal(sourceOf(`${SITE}/?utm_source=Reddit`, "https://t.example/"), "reddit");
  assert.equal(sourceOf(`${SITE}/?ref=ABC234`, ""), "invite");
  assert.equal(sourceOf(`${SITE}/dictation/video`, "https://www.search.example/q?x=1"), "search.example");
  assert.equal(sourceOf(`${SITE}/`, `${SITE}/guide/dictation`), "articles");
  assert.equal(sourceOf(`${SITE}/`, ""), "direct");
});

test("a tab counts once, and never after a link from an email", () => {
  const storage = () => {
    const kept = new Map<string, string>();
    return { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) } as Storage;
  };
  const sent: unknown[] = [];
  const send = async (visit: unknown) => sent.push(visit);
  const open = (path: string) => {
    globalThis.window = { location: { href: SITE + path, pathname: path.split("?")[0] } } as unknown as Window & typeof globalThis;
    globalThis.document = { referrer: "" } as Document;
  };
  globalThis.localStorage = storage();
  globalThis.sessionStorage = storage();
  open("/signup-success");
  recordVisit(send);
  assert.deepEqual([sent, visitSource()], [[], undefined]);
  open("/?utm_source=forum");
  recordVisit(send);
  open("/dictation/video");
  recordVisit(send);
  assert.deepEqual([sent, visitSource()], [[{ source: "forum", known: false }], "forum"]);
  globalThis.sessionStorage = storage();
  rememberSignIn();
  recordVisit(send);
  assert.deepEqual(sent[1], { source: "direct", known: true });
});
