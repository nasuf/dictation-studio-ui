import React, { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface Props {
  // The element the rows sit in. The highlights are placed inside it, so it needs
  // position: relative; if it scrolls, they scroll with the rows.
  containerRef: React.RefObject<HTMLElement>;
  itemSelector: string;
  activeSelector: string;
}

const measure = (container: HTMLElement, element: Element | null): Rect | null => {
  if (!element) return null;
  const box = container.getBoundingClientRect();
  const rect = element.getBoundingClientRect();
  if (rect.height === 0) return null;
  return {
    top: rect.top - box.top + container.scrollTop,
    left: rect.left - box.left + container.scrollLeft,
    width: rect.width,
    height: rect.height,
  };
};

const SPRING = { type: "spring", stiffness: 420, damping: 36 } as const;

// Two drops of glass behind a list's rows, one under the hovered row and one under the
// selected row. They slide from row to row instead of each row lighting up on its own.
const GlideHighlight: React.FC<Props> = ({ containerRef, itemSelector, activeSelector }) => {
  const reduceMotion = useReducedMotion();
  const [active, setActive] = useState<Rect | null>(null);
  // The hover drop keeps its last place while hidden, so it slides from there next time
  const [hover, setHover] = useState<Rect | null>(null);
  const [hoverVisible, setHoverVisible] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let hovered: Element | null = null;
    // The row the hidden hover drop sits under, so it slides from there next time
    let last: Element | null = null;
    let frame = 0;

    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        setActive(measure(container, container.querySelector(activeSelector)));
        // The selected row already has its own drop
        const target = hovered && container.contains(hovered) && !hovered.matches(activeSelector) ? hovered : null;
        if (target) last = target;
        else if (last && !container.contains(last)) last = null;
        // Measured again each time, under a row that is still there: left where a removed row was
        // (a long video list replaced by the short channel list) it would stretch the list down to it
        setHover(measure(container, last));
        setHoverVisible(Boolean(target));
      });
    };

    const onOver = (event: PointerEvent) => {
      const item = (event.target as Element).closest(itemSelector);
      const next = item && container.contains(item) && !item.matches(":disabled") ? item : null;
      if (next !== hovered) {
        hovered = next;
        update();
      }
    };
    const onLeave = () => {
      hovered = null;
      update();
    };

    container.addEventListener("pointerover", onOver);
    container.addEventListener("pointerleave", onLeave);
    // Selection changes, rows load or are filtered, the container resizes
    const mutations = new MutationObserver(update);
    mutations.observe(container, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["class", "data-active"],
    });
    const resize = new ResizeObserver(update);
    resize.observe(container);
    update();

    return () => {
      cancelAnimationFrame(frame);
      container.removeEventListener("pointerover", onOver);
      container.removeEventListener("pointerleave", onLeave);
      mutations.disconnect();
      resize.disconnect();
    };
  }, [containerRef, itemSelector, activeSelector]);

  const transition = reduceMotion ? { duration: 0 } : { top: SPRING, height: SPRING, opacity: { duration: 0.3 } };

  return (
    <>
      {hover && (
        <motion.div
          aria-hidden
          className="glide-highlight glide-hover"
          initial={{ top: hover.top, height: hover.height, opacity: 0 }}
          animate={{ top: hover.top, height: hover.height, opacity: hoverVisible ? 1 : 0 }}
          transition={transition}
          style={{ left: hover.left, width: hover.width }}
        />
      )}
      {active && (
        <motion.div
          aria-hidden
          className="glide-highlight glide-active"
          initial={{ top: active.top, height: active.height, opacity: 0 }}
          animate={{ top: active.top, height: active.height, opacity: 1 }}
          transition={transition}
          style={{ left: active.left, width: active.width }}
        />
      )}
    </>
  );
};

export default GlideHighlight;
