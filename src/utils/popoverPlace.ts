export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface PopoverPlace {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
}

const GAP = 12;
const EDGE = 8;
const WIDTH = 380;
const MAX_HEIGHT = 560;
// Less than this and there is nothing to read
const MIN_HEIGHT = 220;

/** Where a popover opens so that it never covers the video player, which YouTube doesn't allow: beside the
 *  player if there is room, else below it. With a floating player it hangs from its button, clear of the player. */
export function popoverPlace(button: Box, player: Box | null, view: { width: number; height: number }, floating: boolean): PopoverPlace {
  const width = Math.min(WIDTH, view.width - 2 * EDGE);
  const clampLeft = (left: number) => Math.min(Math.max(left, EDGE), view.width - EDGE - width);
  const at = (left: number, top: number, bottom = view.height - EDGE): PopoverPlace => ({
    left: clampLeft(left), top, width, maxHeight: Math.min(MAX_HEIGHT, bottom - top),
  });
  if (!player) return at(button.right - width, button.bottom + EDGE);
  if (!floating) {
    return player.right + GAP + width <= view.width - EDGE
      ? at(player.right + GAP, Math.max(EDGE, button.top))
      : at(player.left, player.bottom + EDGE);
  }
  const place = at(button.right - width, button.bottom + EDGE);
  const overlaps = (p: PopoverPlace) =>
    p.left < player.right && p.left + width > player.left && p.top < player.bottom && p.top + p.maxHeight > player.top;
  if (!overlaps(place)) return place;
  // The player can be dragged anywhere: stop above it, or move to one side, or start below it
  if (player.top - EDGE - place.top >= MIN_HEIGHT) return at(place.left, place.top, player.top - EDGE);
  if (player.left - GAP - width >= EDGE) return at(player.left - GAP - width, place.top);
  if (player.right + GAP + width <= view.width - EDGE) return at(player.right + GAP, place.top);
  return at(place.left, player.bottom + EDGE);
}
