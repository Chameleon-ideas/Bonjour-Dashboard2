"use client";

import { useEffect, useRef } from "react";

const TOP = 16; // room above it
const BAR = 100; // the action bar at the bottom of the screen

/** A side column that stays beside a long page, on wide screens. It never has a scrollbar of its own: when it is taller
 *  than the screen, scrolling down brings its end into view and scrolling up its beginning, wherever the page is. */
export function Follow({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let last = window.scrollY, top = TOP;
    const place = () => {
      const el = ref.current;
      if (!el) return;
      const lowest = Math.min(TOP, window.innerHeight - BAR - el.offsetHeight);
      top = Math.min(TOP, Math.max(lowest, top - (window.scrollY - last)));
      last = window.scrollY;
      el.style.top = `${top}px`;
    };
    place();
    const size = new ResizeObserver(place); // a longer list, a new comment
    if (ref.current) size.observe(ref.current);
    window.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      size.disconnect();
      window.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
    };
  }, []);
  return (
    <div ref={ref} className={`lg:sticky ${className}`}>
      {children}
    </div>
  );
}
