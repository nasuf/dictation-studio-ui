export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

// Anchored by its top or its bottom edge (measured from the window's bottom, like CSS), and grows from there
export interface PopoverPlace {
  left: number;
  width: number;
  maxHeight: number;
  top?: number;
  bottom?: number;
}

const GAP = 12;
const EDGE = 8;
const WIDTH = 380;
// Beside the player it gets narrower, down to this, before it moves below
const MIN_WIDTH = 300;
const MAX_HEIGHT = 560;

/** Where a popover opens so that it never covers the video player, which YouTube doesn't allow. Beside the
 *  player if there is room, else below its button and as wide as the player. With a floating player it opens
 *  from its button towards the larger side, clear of the player. */
export function popoverPlace(button: Box, player: Box | null, view: { width: number; height: number }, floating: boolean): PopoverPlace {
  if (player && !floating) {
    const left = player.right + GAP;
    const beside = Math.min(WIDTH, view.width - EDGE - left);
    const top = beside >= MIN_WIDTH ? Math.max(EDGE, player.top) : Math.max(player.bottom, button.bottom) + EDGE;
    return {
      ...(beside >= MIN_WIDTH ? { left, width: beside } : { left: player.left, width: player.right - player.left }),
      top, maxHeight: Math.min(MAX_HEIGHT, view.height - EDGE - top),
    };
  }

  const width = Math.min(WIDTH, view.width - 2 * EDGE);
  const upwards = button.top > view.height - button.bottom;
  const space = upwards ? { top: EDGE, bottom: button.top - EDGE } : { top: button.bottom + EDGE, bottom: view.height - EDGE };
  let left = Math.min(Math.max((button.left + button.right - width) / 2, EDGE), view.width - EDGE - width);
  const covers = (at: number) =>
    !!player && at < player.right && at + width > player.left && space.top < player.bottom && space.bottom > player.top;
  if (covers(left)) {
    // The player can be dragged anywhere: move to one side of it, or stay above or below it
    const sides = [player!.left - GAP - width, player!.right + GAP].filter((x) => x >= EDGE && x + width <= view.width - EDGE);
    if (sides.length) {
      left = sides.sort((a, b) => Math.abs(a - left) - Math.abs(b - left))[0];
    } else if (player!.top - space.top > space.bottom - player!.bottom) {
      space.bottom = player!.top - EDGE;
    } else {
      space.top = player!.bottom + EDGE;
    }
  }
  return {
    left, width, maxHeight: Math.min(MAX_HEIGHT, space.bottom - space.top),
    ...(upwards ? { bottom: view.height - space.bottom } : { top: space.top }),
  };
}
