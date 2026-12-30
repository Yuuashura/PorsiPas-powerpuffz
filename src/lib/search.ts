/** Every typed word has to appear somewhere, in any order, so "keju roti" also finds "Roti Keju". */
export function matchesSearch(query: string, ...texts: string[]) {
  const text = texts.join(" ").toLocaleLowerCase("id-ID");
  return query.trim().toLocaleLowerCase("id-ID").split(/\s+/).every((word) => text.includes(word));
}

/** The choice at the mark, or `step` places further. A mark that the search has hidden moves to the first result, so Enter always takes something on the screen. */
export function markedChoice<Choice extends { value: string }>(found: readonly Choice[], marked: string, step = 0) {
  const position = Math.max(0, found.findIndex(({ value }) => value === marked));
  return found[position + step] as Choice | undefined;
}
