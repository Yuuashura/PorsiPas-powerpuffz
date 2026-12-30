import { useState } from "react";
import { useLocation, useNavigationType, useSearchParams } from "react-router-dom";
import { parsePage, type Page } from "../../shared/paging";
import { useApiData } from "./api";
import { changeList } from "./list-change";

const pageParameter = "halaman";

/** The page number and the filters of a list live in the address, so a reload and the back button return to the same rows. */
export function useListAddress() {
  const [search, setSearch] = useSearchParams();
  const { state } = useLocation();

  /** Another filter starts at the first page again. `state` stays, because an open code form keeps its request there. */
  function change(name: string, value: string | undefined, replace: boolean) {
    setSearch((current) => {
      const next = new URLSearchParams(current);
      next.delete(pageParameter);
      if (value) next.set(name, value);
      else next.delete(name);
      return next;
    }, { replace, state });
  }

  return {
    search,
    page: parsePage(search.get(pageParameter)) ?? 1,
    openPage: (page: number) => change(pageParameter, String(page), false),
    setFilter: (name: string, value?: string) => change(name, value, true),
  };
}

/**
 * A filter that is typed. The field keeps its own text, because the address follows a moment after every key.
 * A link or the back button opens another address, and the field then shows what that one asks for.
 */
export function useTypedFilter(name: string) {
  const { search, setFilter } = useListAddress();
  const { key } = useLocation();
  const typing = useNavigationType() === "REPLACE";
  const [field, setField] = useState({ key, text: search.get(name) ?? "" });
  if (field.key !== key) setField({ key, text: typing ? field.text : search.get(name) ?? "" });
  return {
    text: field.text,
    /** The list waits until the text is ready to be asked for. */
    type(text: string, ready = true) {
      setField({ key, text });
      if (ready) setFilter(name, text.trim());
    },
  };
}

/** 2026 is typed as 0002, 0020 and 0202 first, and those are dates as well. */
export const isWholeDay = (day: string) => /^(?:[1-9]\d{3}-\d{2}-\d{2})?$/.test(day);

export function usePages<Row>(url: string, filters: Record<string, string | null | undefined> = {}) {
  const { page, openPage } = useListAddress();
  const query = new URLSearchParams({ page: String(page) });
  for (const [name, value] of Object.entries(filters)) if (value) query.set(name, value);
  return { ...useApiData<Page<Row>>(`${url}?${query}`, changeList), openPage };
}

export type Pages<Row> = ReturnType<typeof usePages<Row>>;
