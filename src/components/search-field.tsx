import { useListAddress, useTypedFilter } from "../lib/use-pages";
import { TextField } from "./form-field";

const searchParameter = "cari";

/** What someone is looking for on this page. It lives in the address, so the back button returns to the same results. */
export function useSearchText() {
  return useListAddress().search.get(searchParameter) ?? "";
}

export function SearchField({ label, placeholder }: { label: string; placeholder: string }) {
  const { text, type } = useTypedFilter(searchParameter);
  return <TextField label={label} type="search" placeholder={placeholder} maxLength={254} value={text} onChange={(event) => type(event.target.value)} />;
}
