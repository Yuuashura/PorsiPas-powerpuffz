import type { ReactNode } from "react";

function moveSelectionHighlight(button: HTMLButtonElement) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const previous = button.closest("tbody")?.querySelector(".selection-button[aria-pressed='true'] .selection-button__highlight");
  const highlight = button.querySelector(".selection-button__highlight");
  if (!previous || !highlight || previous === highlight) return;

  const start = previous.getBoundingClientRect();
  const end = button.getBoundingClientRect();
  const translate = `translate(${start.left - end.left}px, ${start.top - end.top}px)`;
  const scale = `scale(${start.width / end.width}, ${start.height / end.height})`;
  previous.getAnimations().forEach((animation) => animation.cancel());
  highlight.animate([
    { transform: `${translate} ${scale}` },
    { transform: "none" },
  ], { duration: 200, easing: "ease-out" });
}

export function SelectionButton({ selected, onSelect, children, label }: {
  selected: boolean;
  onSelect: () => void;
  children: ReactNode;
  label?: string;
}) {
  return (
    <button type="button" className="selection-button" aria-label={label} aria-pressed={selected}
      onClick={(event) => {
        if (!selected) moveSelectionHighlight(event.currentTarget);
        onSelect();
      }}>
      <span className="selection-button__highlight" aria-hidden="true" />
      <span className="selection-button__content">
        <svg className="selection-button__arrow" width="12" height="12" viewBox="0 0 12 12"
          fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"
          aria-hidden="true" focusable="false">
          <path d="M1.5 6h8.5M6.5 2.5 10 6 6.5 9.5" />
        </svg>
        {children}
      </span>
    </button>
  );
}
