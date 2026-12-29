import { useLocation, useSearchParams } from "react-router-dom";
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

export function usePages<Row>(url: string, filters: Record<string, string | null | undefined> = {}) {
  const { page, openPage } = useListAddress();
  const query = new URLSearchParams({ page: String(page) });
  for (const [name, value] of Object.entries(filters)) if (value) query.set(name, value);
  return { ...useApiData<Page<Row>>(`${url}?${query}`, changeList), openPage };
}

export type Pages<Row> = ReturnType<typeof usePages<Row>>;
