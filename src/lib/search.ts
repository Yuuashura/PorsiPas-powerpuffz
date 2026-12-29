/** Every typed word has to appear somewhere, in any order, so "keju roti" also finds "Roti Keju". */
export function matchesSearch(query: string, ...texts: string[]) {
  const text = texts.join(" ").toLocaleLowerCase("id-ID");
  return query.trim().toLocaleLowerCase("id-ID").split(/\s+/).every((word) => text.includes(word));
}
