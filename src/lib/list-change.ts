import { addTransitionType, startTransition } from "react";

export const listChange = "list-change";

export const changeNow = (update: () => void) => update();

/**
 * Marks an update as a change of list entries, so ListMotion slides and fades them. Everything else, such as opening a page, stays as it is.
 * An open dialog covers the list, and the browser would draw moving entries above it, so nothing moves then.
 */
export function changeList(update: () => void) {
  if (document.querySelector("dialog[open]")) return update();
  startTransition(() => {
    addTransitionType(listChange);
    update();
  });
}
