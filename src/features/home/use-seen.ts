import { useEffect, useRef } from "react";

/** Marks a section once it scrolls into view, so its entrance plays where the visitor can see it and never plays twice. */
export function useSeen<Section extends HTMLElement>() {
  const section = useRef<Section>(null);
  useEffect(() => {
    const element = section.current;
    if (!element) return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
      element.dataset.seen = "true";
      observer.disconnect();
    }, { threshold: 0.2 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return section;
}
