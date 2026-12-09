import { useLayoutEffect, useRef, useState } from "react";

// Shrinks a page's content (CSS zoom) just enough to fit its scrolling container, so it shows whole
// without a scrollbar. Never below minScale (it scrolls then), and not on phones, where pages scroll.
export const useFitToHeight = (minScale = 0.7, minWidth = 768) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const content = contentRef.current;
    if (!container || !content) return;
    let frame = 0;
    const fit = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (window.innerWidth < minWidth) {
          setScale(1);
          return;
        }
        // Measured zoomed, so divided back to the natural height
        const zoom = Number(content.style.zoom) || 1;
        const natural = content.getBoundingClientRect().height / zoom;
        const style = getComputedStyle(container);
        const available =
          container.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - 2;
        if (natural <= 0 || available <= 0) return;
        const next = Math.max(minScale, Math.min(1, Math.floor((available / natural) * 100) / 100));
        // Grows back only by a clear step, so rounding can't make it flip between two values
        setScale((previous) => (next < previous || next - previous >= 0.02 ? next : previous));
      });
    };
    const observer = new ResizeObserver(fit);
    observer.observe(container);
    observer.observe(content);
    fit();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [minScale, minWidth]);

  return { containerRef, contentRef, scale };
};
