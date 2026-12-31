import type { CSSProperties } from "react";
import "./bread-doodles.css";

/** `shape` is the bread itself and `lines` are the strokes on top of it. */
const drawings = {
  croissant: {
    viewBox: "0 0 124 84", shape: "M10 66C8 36 32 12 62 12s54 24 52 54c-1 12-14 15-20 5-6-11-17-17-32-17s-26 6-32 17c-6 10-19 7-20-5Z",
    lines: "M43 15c-7 12-7 26-1 41M81 15c7 12 7 26 1 41M21 33c7 9 10 19 10 33M103 33c-7 9-10 19-10 33",
  },
  wheat: {
    viewBox: "0 0 70 170", lines: "M35 40c0 40 1 84-3 126",
    shape: "M35 40C25 32 25 16 35 6c10 10 10 26 0 34ZM35 66C20 66 10 56 10 42c14 0 25 9 25 24ZM35 66c15 0 25-10 25-24-14 0-25 9-25 24ZM35 92C20 92 10 82 10 68c14 0 25 9 25 24ZM35 92c15 0 25-10 25-24-14 0-25 9-25 24ZM35 118c-15 0-25-10-25-24 14 0 25 9 25 24ZM35 118c15 0 25-10 25-24-14 0-25 9-25 24Z",
  },
  bun: {
    viewBox: "0 0 120 80", shape: "M8 54C8 26 32 8 60 8s52 18 52 46c0 12-9 18-20 18H28C17 72 8 66 8 54Z",
    lines: "M14 56c14 6 78 6 92 0M44 26l6-4M66 21l7 2M85 34l5 5M33 39l-3 5M57 38l7-2",
  },
  slice: {
    viewBox: "0 0 104 100", shape: "M22 46C6 42 6 10 32 10h40c26 0 26 32 10 36v36c0 5-3 8-8 8H30c-5 0-8-3-8-8Z",
    lines: "M32 44c-10-6-8-23 4-23h32c12 0 14 17 4 23v35H32ZM45 39h.1M59 51h.1M46 62h.1M61 33h.1",
  },
  baguette: {
    viewBox: "0 0 170 70", shape: "M10 52C4 40 14 29 30 26L132 8c16-3 28 4 28 15 0 9-8 14-20 16L40 60c-14 3-25 0-30-8Z",
    lines: "M50 25c8 6 12 14 12 26M80 20c8 6 12 14 12 25M110 14c8 6 12 14 12 25",
  },
  bagel: {
    viewBox: "0 0 110 92", shape: "M55 8c28 0 47 16 47 38S83 84 55 84 8 68 8 46 27 8 55 8Zm0 26c-10 0-17 5-17 12s7 12 17 12 17-5 17-12-7-12-17-12Z",
    lines: "M30 26l5-3M54 18l6 1M80 28l4 4M24 52l-2 5M40 70l5 3M70 70l6-3M86 52l2-5",
  },
};

export type BreadName = keyof typeof drawings;

const shelfBreads: BreadName[] = ["croissant", "bagel", "wheat", "bun", "baguette", "slice"];

/** The drawings say nothing that the text beside them does not, so screen readers skip them. In a group they move one after another, by `order`. */
export function BreadDoodle({ bread, order = 0 }: { bread: BreadName; order?: number }) {
  const { viewBox, shape, lines } = drawings[bread];
  return (
    <svg className="bread-doodle" data-bread={bread} viewBox={viewBox} style={{ "--order": order } as CSSProperties} aria-hidden="true">
      <path className="bread-doodle__shape" d={shape} /><path d={lines} />
    </svg>
  );
}

/** A board with as many breads as the room beside a title allows. The outer box measures that room. */
export function BreadShelf() {
  return (
    <div className="bread-shelf">
      <div>{shelfBreads.map((bread, order) => <BreadDoodle key={bread} bread={bread} order={order} />)}</div>
    </div>
  );
}

/** What rises from a bread that has just left the oven. */
export function Steam() {
  return (
    <svg className="steam" viewBox="0 0 60 44" aria-hidden="true">
      <path d="M14 42c-7-8 7-13 0-21s6-12 1-19M30 42c-7-8 7-13 0-21s6-12 1-19M46 42c-7-8 7-13 0-21s6-12 1-19" />
    </svg>
  );
}
