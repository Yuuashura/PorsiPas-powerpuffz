import { useState } from "react";
import { useListAddress } from "../lib/use-pages";
import { TextField } from "./form-field";

const searchParameter = "cari";

/** What someone is looking for on this page. It lives in the address, so the back button returns to the same results. */
export function useSearchText() {
  return useListAddress().search.get(searchParameter) ?? "";
}

export function SearchField({ label, placeholder }: { label: string; placeholder: string }) {
  const { search, setFilter } = useListAddress();
  const [text, setText] = useState(search.get(searchParameter) ?? "");
  return (
    <TextField label={label} type="search" placeholder={placeholder} maxLength={254} value={text}
      onChange={(event) => {
        setText(event.target.value);
        setFilter(searchParameter, event.target.value.trim());
      }} />
  );
}
