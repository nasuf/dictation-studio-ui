// Geometry of the page guide: a dark layer with a hole around one area, and a card beside it.
export interface Box { left: number; top: number; width: number; height: number }
export interface Size { width: number; height: number }

const PAD = 8;
const GAP = 16;
const EDGE = 12;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(value, Math.max(low, high)));

// One box around several elements that stand together
export const joined = (boxes: Box[]): Box | undefined => {
  if (!boxes.length) return undefined;
  const left = Math.min(...boxes.map((box) => box.left));
  const top = Math.min(...boxes.map((box) => box.top));
  return {
    left, top,
    width: Math.max(...boxes.map((box) => box.left + box.width)) - left,
    height: Math.max(...boxes.map((box) => box.top + box.height)) - top,
  };
};

// The area with a margin, kept inside the window
export function around(area: Box, window: Size): Box {
  const left = clamp(area.left - PAD, 0, window.width);
  const top = clamp(area.top - PAD, 0, window.height);
  return {
    left, top,
    width: clamp(area.left + area.width + PAD, left, window.width) - left,
    height: clamp(area.top + area.height + PAD, top, window.height) - top,
  };
}

// The whole window except the hole, so clicks inside it still reach the page
export function outside({ left, top, width, height }: Box): string {
  const [right, bottom] = [left + width, top + height];
  return `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${left}px ${top}px, ${right}px ${top}px, ` +
    `${right}px ${bottom}px, ${left}px ${bottom}px, ${left}px ${top}px)`;
}

// Beside the hole where there is room: right, left, above, below. Otherwise at the bottom of the window.
export function beside(hole: Box, card: Size, window: Size): { left: number; top: number } {
  const level = clamp(hole.top + hole.height / 2 - card.height / 2, EDGE, window.height - card.height - EDGE);
  const centred = clamp(hole.left + hole.width / 2 - card.width / 2, EDGE, window.width - card.width - EDGE);
  const right = hole.left + hole.width + GAP;
  if (right + card.width + EDGE <= window.width) return { left: right, top: level };
  if (hole.left - GAP - card.width >= EDGE) return { left: hole.left - GAP - card.width, top: level };
  if (hole.top - GAP - card.height >= EDGE) return { left: centred, top: hole.top - GAP - card.height };
  if (hole.top + hole.height + GAP + card.height + EDGE <= window.height) return { left: centred, top: hole.top + hole.height + GAP };
  return { left: centred, top: window.height - card.height - EDGE };
}
