import React, { useEffect, useState } from "react";

interface ScrollingTextProps {
  text: string;
  className?: string;
  title?: string;
  // The selected item reveals its full title once without the user having to hover
  autoScroll?: boolean;
}

// Test environments without ResizeObserver
class NoResize {
  observe() {}
  disconnect() {}
}

// A title too long for its space. The selected one scrolls to its end once, so the user can
// read the video they are on; any title scrolls while hovered. Nothing loops.
const ScrollingText: React.FC<ScrollingTextProps> = ({ text, className = "", title, autoScroll = false }) => {
  const [shift, setShift] = useState(0);
  const textRef = React.useRef<HTMLDivElement>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const overflow = () => {
    const width = containerRef.current?.clientWidth ?? 0;
    // A hidden box (a closed side list) has no width, which is no reason to scroll
    if (!width) return 0;
    const overflowBy = (textRef.current?.scrollWidth ?? 0) - width;
    return overflowBy > 2 ? overflowBy : 0;
  };

  // The selected item scrolls once, shortly after it becomes selected or its box is resized
  // (the side list opening), then stays put
  useEffect(() => {
    if (!autoScroll) {
      setShift(0);
      return;
    }
    let start = window.setTimeout(() => setShift(overflow()), 700);
    const observer = new (window.ResizeObserver ?? NoResize)(() => {
      window.clearTimeout(start);
      setShift(0);
      start = window.setTimeout(() => setShift(overflow()), 700);
    });
    if (containerRef.current) observer.observe(containerRef.current);
    return () => {
      window.clearTimeout(start);
      observer.disconnect();
    };
  }, [autoScroll, text]);

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden ${className}`}
      onMouseEnter={() => setShift(overflow())}
      onMouseLeave={() => setShift(0)}
      title={title || text}
    >
      <div
        ref={textRef}
        className="whitespace-nowrap transition-transform ease-linear"
        // A steady reading pace (about 45px a second) however long the title is
        style={{
          transform: `translateX(-${shift}px)`,
          transitionDuration: shift ? `${Math.max(1500, (shift / 45) * 1000)}ms` : "400ms",
          transitionDelay: shift ? "250ms" : "0ms",
        }}
      >
        {text}
      </div>
    </div>
  );
};

export default ScrollingText;
