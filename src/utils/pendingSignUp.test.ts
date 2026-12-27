import assert from "node:assert/strict";
import test from "node:test";
import { keepPendingSignUp, pendingSignUp, secondsUntilResend } from "./pendingSignUp.ts";

test("the next email can go out a minute after the last", () => {
  assert.equal(secondsUntilResend(1000, 1000), 60);
  assert.equal(secondsUntilResend(1000, 41_500), 20);
  assert.equal(secondsUntilResend(1000, 61_000), 0);
  assert.equal(secondsUntilResend(0, Date.now()), 0);
  // The clock was set back
  assert.equal(secondsUntilResend(900_000, 1000), 60);
});

test("the address survives a reload, and nonsense is ignored", () => {
  const kept = new Map<string, string>();
  globalThis.sessionStorage = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  } as Storage;
  assert.equal(pendingSignUp(), null);
  keepPendingSignUp({ email: "a@example.test", sentAt: 5 });
  assert.deepEqual(pendingSignUp(), { email: "a@example.test", sentAt: 5 });
  keepPendingSignUp(null);
  assert.equal(pendingSignUp(), null);
  kept.set("pendingSignUp", "{oops");
  assert.equal(pendingSignUp(), null);
});
