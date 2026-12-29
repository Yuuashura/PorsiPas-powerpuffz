import { changeNow } from "../lib/list-change";
import { useListAddress } from "../lib/use-pages";

type Option<Kind> = { kind: Kind; label: string };

/**
 * Which kind of rows a list shows. The choice lives in the address, and an unknown one means all of them.
 * A list that is already in the browser passes `changeList` as `commit`. One that asks the server moves when the answer arrives.
 */
export function useListFilter<Kind extends string>(parameter: string, options: readonly Option<Kind>[], commit = changeNow) {
  const { search, setFilter } = useListAddress();
  const chosen = search.get(parameter);
  return {
    options,
    shown: options.find(({ kind }) => kind === chosen)?.kind,
    show: (kind?: Kind) => commit(() => setFilter(parameter, kind)),
  };
}

export function ListFilter<Kind extends string>({ label, filter: { options, shown, show } }: {
  label: string; filter: ReturnType<typeof useListFilter<Kind>>;
}) {
  const choices: { kind?: Kind; label: string }[] = [{ label: "Semua" }, ...options];
  return (
    <div className="catalog-filters" role="group" aria-label={label}>
      {choices.map(({ kind, label: name }) => (
        <button className="button button--outline" type="button" key={name} aria-pressed={kind === shown} onClick={() => show(kind)}>{name}</button>
      ))}
    </div>
  );
}
