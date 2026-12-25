import { test } from "node:test";
import assert from "node:assert/strict";
import { popoverPlace, type Box, type PopoverPlace } from "./popoverPlace.ts";

const box = (left: number, top: number, width: number, height: number): Box => ({ left, top, right: left + width, bottom: top + height });
// The popover at its largest
const extent = (place: PopoverPlace, viewHeight: number): Box => {
  const top = place.top ?? viewHeight - place.bottom! - place.maxHeight;
  return box(place.left, top, place.width, place.maxHeight);
};
const overlap = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

test("docked, the popover opens beside the player, narrower if need be, or below its button", () => {
  const player = box(100, 120, 570, 320);
  const button = box(480, 450, 90, 28);
  const at = (width: number, height = 800) => popoverPlace(button, player, { width, height }, false);
  assert.deepEqual(at(1280), { left: 682, width: 380, top: 120, maxHeight: 560 });
  assert.deepEqual(at(1000), { left: 682, width: 310, top: 120, maxHeight: 560 });
  assert.deepEqual(at(800, 1000), { left: 100, width: 570, top: 486, maxHeight: 506 });
  for (const width of [800, 1000, 1280]) assert.ok(!overlap(extent(at(width), 800), player));
});

test("floating, it stays clear of the player wherever that was dragged, and on screen", () => {
  const view = { width: 1280, height: 800 };
  for (const button of [box(700, 540, 90, 28), box(700, 80, 90, 28)]) {
    for (const [left, top] of [[900, 580], [600, 150], [560, 90], [12, 12], [700, 300], [940, 100], [480, 300]]) {
      const player = box(left, top, 320, 180);
      const place = extent(popoverPlace(button, player, view, true), view.height);
      const name = `${button.top}: ${left},${top}`;
      assert.ok(!overlap(place, player), name);
      assert.ok(!overlap(place, button), name);
      assert.ok(place.left >= 8 && place.right <= 1272 && place.top >= 8 && place.bottom <= 792, name);
      assert.ok(place.bottom - place.top >= 200, name);
    }
  }
});
