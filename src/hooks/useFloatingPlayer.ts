import React, { useCallback, useEffect, useRef, useState } from "react";

// Where the floating player sits, measured from the viewport's bottom-right corner so it stays in
// that corner as the window resizes. The height follows from the width (16:9).
export interface FloatingRect {
  right: number;
  bottom: number;
  width: number;
}

export type ResizeCorner = "nw" | "ne" | "sw" | "se";

const STORAGE_KEY = "floatingPlayerRect";
const ASPECT = 16 / 9;
// The player never comes closer than this to the viewport's edges
const MARGIN = 12;
const MIN_WIDTH = 200;
const DEFAULT_RECT: FloatingRect = { right: 24, bottom: 24, width: 320 };

const heightOf = (width: number) => width / ASPECT;

// Keeps the whole player on screen
const clampRect = (rect: FloatingRect): FloatingRect => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const maxWidth = Math.max(MIN_WIDTH, Math.min(vw - 2 * MARGIN, (vh - 2 * MARGIN) * ASPECT));
  const width = Math.min(Math.max(rect.width, MIN_WIDTH), maxWidth);
  return {
    right: Math.min(Math.max(rect.right, MARGIN), vw - MARGIN - width),
    bottom: Math.min(Math.max(rect.bottom, MARGIN), vh - MARGIN - heightOf(width)),
    width,
  };
};

const sameRect = (a: FloatingRect, b: FloatingRect) =>
  a.right === b.right && a.bottom === b.bottom && a.width === b.width;

const readStored = (): FloatingRect => {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if ([stored?.right, stored?.bottom, stored?.width].every(Number.isFinite)) return stored;
  } catch {
    // A malformed entry falls back to the default corner
  }
  return DEFAULT_RECT;
};

const applyRect = (el: HTMLElement, rect: FloatingRect) => {
  el.style.right = `${rect.right}px`;
  el.style.bottom = `${rect.bottom}px`;
  el.style.width = `${rect.width}px`;
  el.style.height = `${heightOf(rect.width)}px`;
};

// The rect after the given corner moved by (dx, dy), its opposite corner held in place
const resizedRect = (start: FloatingRect, corner: ResizeCorner, dx: number, dy: number): FloatingRect => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const height = heightOf(start.width);
  const left = vw - start.right - start.width;
  const top = vh - start.bottom - height;
  const sx = corner.includes("e") ? 1 : -1;
  const sy = corner.includes("s") ? 1 : -1;
  // The axis the pointer moved further along sets the size; the other follows the aspect ratio
  const fromX = sx * dx;
  const fromY = sy * dy * ASPECT;
  const roomX = sx > 0 ? vw - MARGIN - left : left + start.width - MARGIN;
  const roomY = (sy > 0 ? vh - MARGIN - top : top + height - MARGIN) * ASPECT;
  const width = Math.min(
    Math.max(start.width + (Math.abs(fromX) > Math.abs(fromY) ? fromX : fromY), MIN_WIDTH),
    roomX,
    roomY
  );
  return {
    right: sx > 0 ? start.right - (width - start.width) : start.right,
    bottom: sy > 0 ? start.bottom - (heightOf(width) - height) : start.bottom,
    width,
  };
};

// A player floating over the page that the user drags and resizes. While the pointer moves the
// frame is restyled directly, once per animation frame; React only hears of the final place.
export const useFloatingPlayer = (enabled: boolean) => {
  const frameRef = useRef<HTMLDivElement>(null);
  const [rect, setRect] = useState<FloatingRect>(() => clampRect(readStored()));

  useEffect(() => {
    if (!enabled) return;
    const onResize = () =>
      setRect((current) => {
        const next = clampRect(current);
        return sameRect(next, current) ? current : next;
      });
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [enabled]);

  // Moving only translates the frame, which the compositor handles; resizing restyles its box
  const startGesture = useCallback(
    (event: React.PointerEvent<HTMLElement>, kind: "move" | "resize", next: (dx: number, dy: number) => FloatingRect) => {
      const frame = frameRef.current;
      if (event.button !== 0 || !frame) return;
      // No text selection or page scrolling while the pointer moves the player
      event.preventDefault();
      event.stopPropagation();
      const target = event.currentTarget;
      target.setPointerCapture(event.pointerId);
      const startX = event.clientX;
      const startY = event.clientY;
      const start = rect;
      let latest: FloatingRect | null = null;
      let frameRequest = 0;

      const onMove = (move: PointerEvent) => {
        latest = clampRect(next(move.clientX - startX, move.clientY - startY));
        if (frameRequest) return;
        frameRequest = requestAnimationFrame(() => {
          frameRequest = 0;
          if (!latest) return;
          if (kind === "move") {
            frame.style.transform = `translate3d(${start.right - latest.right}px, ${start.bottom - latest.bottom}px, 0)`;
          } else {
            applyRect(frame, latest);
          }
        });
      };
      const onEnd = () => {
        cancelAnimationFrame(frameRequest);
        target.removeEventListener("pointermove", onMove);
        target.removeEventListener("pointerup", onEnd);
        target.removeEventListener("pointercancel", onEnd);
        if (!latest) return;
        // Back to the stylesheet's own transform, with the move folded into the position
        frame.style.transform = "";
        applyRect(frame, latest);
        setRect(latest);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(latest));
      };
      target.addEventListener("pointermove", onMove);
      target.addEventListener("pointerup", onEnd);
      target.addEventListener("pointercancel", onEnd);
    },
    [rect]
  );

  const startDrag = useCallback(
    (event: React.PointerEvent<HTMLElement>) =>
      startGesture(event, "move", (dx, dy) => ({ right: rect.right - dx, bottom: rect.bottom - dy, width: rect.width })),
    [rect, startGesture]
  );

  const startResize = useCallback(
    (corner: ResizeCorner) => (event: React.PointerEvent<HTMLElement>) =>
      startGesture(event, "resize", (dx, dy) => resizedRect(rect, corner, dx, dy)),
    [rect, startGesture]
  );

  const frameStyle: React.CSSProperties | undefined = enabled
    ? { right: rect.right, bottom: rect.bottom, width: rect.width, height: heightOf(rect.width) }
    : undefined;

  return { frameRef, frameStyle, startDrag, startResize };
};
