import { addTransitionType, startTransition } from "react";

export const listChange = "list-change";

export const changeNow = (update: () => void) => update();

/**
 * Marks an update as a change of list entries, so ListMotion slides and fades them. Everything else, such as opening a page, stays as it is.
 * An open dialog covers the list, and the browser would draw moving entries above it, so nothing moves then.
 * Nothing moves while someone is in a field either. The browser needs a moment to prepare the motion, and a letter typed in that moment got lost.
 */
export function changeList(update: () => void) {
  if (document.querySelector("dialog[open], input:focus")) return update();
  startTransition(() => {
    addTransitionType(listChange);
    update();
  });
}
