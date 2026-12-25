import { test } from "node:test";
import assert from "node:assert/strict";
import { popoverPlace, type Box } from "./popoverPlace.ts";

const box = (left: number, top: number, width: number, height: number): Box => ({ left, top, right: left + width, bottom: top + height });
const covers = (place: ReturnType<typeof popoverPlace>, player: Box) =>
  place.left < player.right && place.left + place.width > player.left &&
  place.top < player.bottom && place.top + place.maxHeight > player.top;

test("docked, the popover opens beside the player, or below it when there is no room", () => {
  const player = box(100, 120, 570, 320);
  const beside = popoverPlace(box(580, 84, 90, 24), player, { width: 1280, height: 800 }, false);
  assert.deepEqual([beside.left, beside.top], [682, 84]);
  assert.ok(!covers(beside, player));
  const narrower = popoverPlace(box(580, 84, 90, 24), player, { width: 1000, height: 800 }, false);
  assert.deepEqual([narrower.left, narrower.top, narrower.width], [682, 84, 310]);
  const below = popoverPlace(box(580, 84, 90, 24), player, { width: 800, height: 1000 }, false);
  assert.deepEqual([below.left, below.top, below.width], [100, 448, 570]);
  assert.ok(!covers(below, player));
});

test("floating, it stays clear of the player wherever that was dragged, and on screen", () => {
  const view = { width: 1280, height: 800 };
  const button = box(850, 80, 90, 24);
  for (const [left, top] of [[900, 580], [600, 150], [560, 90], [12, 12], [700, 300], [940, 100]]) {
    const player = box(left, top, 320, 180);
    const place = popoverPlace(button, player, view, true);
    assert.ok(!covers(place, player), `${left},${top}`);
    assert.ok(place.left >= 8 && place.left + place.width <= 1272 && place.top + place.maxHeight <= 792);
    assert.ok(place.maxHeight >= 220, `${left},${top}: ${place.maxHeight}`);
  }
});
