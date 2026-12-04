import React, { useEffect, useState } from "react";

interface ScrollingTextProps {
  text: string;
  className?: string;
  title?: string;
  // The selected item reveals its full title once without the user having to hover
  autoScroll?: boolean;
}

// A title too long for its space. The selected one scrolls to its end once, so the user can
// read the video they are on; any title scrolls while hovered. Nothing loops.
const ScrollingText: React.FC<ScrollingTextProps> = ({ text, className = "", title, autoScroll = false }) => {
  const [shift, setShift] = useState(0);
  const textRef = React.useRef<HTMLDivElement>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const overflow = () => {
    const overflowBy = (textRef.current?.scrollWidth ?? 0) - (containerRef.current?.clientWidth ?? 0);
    return overflowBy > 2 ? overflowBy : 0;
  };

  // The selected item scrolls once, shortly after it becomes selected, then stays put
  useEffect(() => {
    if (!autoScroll) {
      setShift(0);
      return;
    }
    const start = window.setTimeout(() => setShift(overflow()), 700);
    return () => window.clearTimeout(start);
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
