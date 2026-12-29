import { ViewTransition, type ReactNode } from "react";
import { listChange } from "../lib/list-change";
import "./list-motion.css";

const during = (motion: string) => ({ [listChange]: motion, default: "none" });
const [enter, exit, update] = [during("list-enter"), during("list-exit"), during("list-move")];

/** Wraps one entry of a list. When the list changes, entries that stay slide to their new place and the others fade in or out. */
export function ListMotion({ children }: { children: ReactNode }) {
  return <ViewTransition default="none" enter={enter} exit={exit} update={update}>{children}</ViewTransition>;
}
