import type { CSSProperties } from "react";
import "./dough-text.css";

/** A word whose letters are pulled up toward the pointer like dough. Screen readers get the word once, in one piece. */
export function DoughText({ children }: { children: string }) {
  return (
    <span className="dough-text">
      <span className="sr-only">{children}</span>
      {[...children].map((letter, index) => (
        <span className="dough-text__letter" aria-hidden="true" key={index} style={{ "--letter": index } as CSSProperties}>{letter}</span>
      ))}
    </span>
  );
}
