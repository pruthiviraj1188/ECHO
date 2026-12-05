import { useCallback, useEffect, useRef, useState } from "react";
import type { TimelineItem } from "../types/echo";
import { Badge } from "./ui";

interface ScrollTimelineProps {
  items: TimelineItem[];
}

/**
 * Scroll-activated timeline with liquid glass active milestone focus,
 * bidirectional (down/up) reverse-scroll transitions, and synchronized
 * dot + progress-rail illumination.
 */
export function ScrollTimeline({ items }: ScrollTimelineProps) {
  const listRef = useRef<HTMLOListElement>(null);
  const itemRefs = useRef<(HTMLLIElement | null)[]>([]);
  const dotRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const activeIndexRef = useRef<number>(0);

  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [progressHeight, setProgressHeight] = useState<number>(0);

  const updateProgressToDot = useCallback((idx: number) => {
    const listEl = listRef.current;
    const dotEl = dotRefs.current[idx];
    if (!listEl || !dotEl) return;

    const listRect = listEl.getBoundingClientRect();
    const dotRect = dotEl.getBoundingClientRect();
    const nextHeight = Math.max(0, dotRect.top - listRect.top + dotRect.height / 2);
    setProgressHeight(nextHeight);
  }, []);

  const computeActiveMilestone = useCallback(() => {
    const count = items.length;
    if (count === 0) return;

    const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
    const scrollY = window.scrollY || window.pageYOffset;
    const docHeight = document.documentElement.scrollHeight;

    // Top of page: keep first milestone focused
    if (scrollY <= 12) {
      if (activeIndexRef.current !== 0) {
        activeIndexRef.current = 0;
        setActiveIndex(0);
      }
      updateProgressToDot(0);
      return;
    }

    // Bottom of page: ensure final milestone activates cleanly even if short
    const nearBottom = scrollY + viewportHeight >= docHeight - 20;
    if (nearBottom) {
      const lastIdx = count - 1;
      if (activeIndexRef.current !== lastIdx) {
        activeIndexRef.current = lastIdx;
        setActiveIndex(lastIdx);
      }
      updateProgressToDot(lastIdx);
      return;
    }

    // Focal line sits around 38% from the top of the viewport
    const focusY = viewportHeight * 0.38;
    const currentIdx = activeIndexRef.current;

    let bestIdx = currentIdx;
    let bestDistance = Number.POSITIVE_INFINITY;
    let currentDistance = Number.POSITIVE_INFINITY;
    let insideFocusIdx = -1;

    for (let i = 0; i < count; i++) {
      const el = itemRefs.current[i];
      if (!el) continue;
      const rect = el.getBoundingClientRect();

      if (focusY >= rect.top && focusY <= rect.bottom) {
        insideFocusIdx = i;
      }

      const center = rect.top + rect.height / 2;
      const dist = Math.abs(center - focusY);

      if (i === currentIdx) {
        currentDistance = dist;
      }
      if (dist < bestDistance) {
        bestDistance = dist;
        bestIdx = i;
      }
    }

    // If the focal line is directly inside a milestone card (handles long cards),
    // prefer that card; otherwise use closest center with 18px hysteresis to prevent flicker.
    let targetIdx = currentIdx;
    if (insideFocusIdx !== -1) {
      targetIdx = insideFocusIdx;
    } else if (bestIdx !== currentIdx && bestDistance + 18 < currentDistance) {
      targetIdx = bestIdx;
    }

    if (targetIdx !== activeIndexRef.current) {
      activeIndexRef.current = targetIdx;
      setActiveIndex(targetIdx);
    }
    updateProgressToDot(targetIdx);
  }, [items.length, updateProgressToDot]);

  useEffect(() => {
    activeIndexRef.current = 0;
    setActiveIndex(0);
    itemRefs.current = itemRefs.current.slice(0, items.length);
    dotRefs.current = dotRefs.current.slice(0, items.length);

    let rafId = 0;
    const scheduleUpdate = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        computeActiveMilestone();
      });
    };

    // Initial measurement after layout settles
    const initRaf = window.requestAnimationFrame(() => {
      computeActiveMilestone();
    });

    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && listRef.current) {
      resizeObserver = new ResizeObserver(scheduleUpdate);
      resizeObserver.observe(listRef.current);
    }

    return () => {
      window.cancelAnimationFrame(initRaf);
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      resizeObserver?.disconnect();
    };
  }, [items, computeActiveMilestone]);

  return (
    <ol
      ref={listRef}
      className="echo-timeline-list relative border-l-2 border-[#E4DACE] ml-3 space-y-5 py-2 pr-1 sm:pr-2"
    >
      {/* Synchronized active progress fill along the existing straight line */}
      <span
        aria-hidden="true"
        className="echo-timeline-progress"
        style={{ height: `${progressHeight}px` }}
      />

      {items.map((item, idx) => {
        const isActive = idx === activeIndex;
        return (
          <li
            key={item.id}
            ref={(el) => {
              itemRefs.current[idx] = el;
            }}
            className="ml-5 sm:ml-6 relative"
          >
            {/* Synchronized timeline dot */}
            <span
              ref={(el) => {
                dotRefs.current[idx] = el;
              }}
              data-active={isActive ? "true" : "false"}
              aria-hidden="true"
              className="echo-timeline-dot absolute -left-[27px] sm:-left-[31px] mt-4"
            />

            {/* Liquid Glass milestone content box */}
            <div
              data-active={isActive ? "true" : "false"}
              className="echo-timeline-card"
            >
              <div className="relative z-10 flex flex-wrap items-center gap-2 text-xs text-[#827A70]">
                <span className="font-semibold text-[#292522]">
                  {item.date || "Undated"}
                </span>
                <span>·</span>
                <span className="font-medium text-[#590907]">{item.project}</span>
                <Badge variant="cream" className="capitalize">
                  {item.kind}
                </Badge>
                {item.status === "superseded" && (
                  <Badge variant="burgundy">Superseded</Badge>
                )}
              </div>

              <p className="relative z-10 text-sm font-semibold text-[#292522] mt-1.5 leading-snug">
                {item.title}
              </p>

              {item.detail && (
                <p className="relative z-10 text-xs text-[#827A70] mt-1 leading-relaxed">
                  Why: {item.detail}
                </p>
              )}

              <p className="relative z-10 text-[11px] text-[#827A70]/90 mt-1">
                {item.source}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
