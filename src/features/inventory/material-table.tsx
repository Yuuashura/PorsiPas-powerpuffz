import type { CSSProperties } from "react";
import type { MaterialStock } from "../../../shared/inventory";
import { SearchField, useSearchText } from "../../components/search-field";
import { formatMoney, formatNumber } from "../../lib/format";
import { matchesSearch } from "../../lib/search";
import "../../components/card-table.css";
import "./inventory.css";

export type MaterialAction = { kind: "stock" | "price" | "delete"; code: string };

function ActionButton({ label, name, className = "button button--outline", onClick }: { label: string; name: string; className?: string; onClick: () => void }) {
  return <button className={className} type="button" onClick={onClick}>{label}<span className="sr-only"> {name}</span></button>;
}

/** Every row carries its own actions, so a long list never has to be scrolled to reach a form. */
export function MaterialTable({ materials, planning, open }: {
  materials: MaterialStock[]; planning: boolean; open: (action: MaterialAction) => void;
}) {
  const query = useSearchText();
  const found = materials.filter(({ name, code }) => matchesSearch(query, name, code));
  return (
    <section className="panel" aria-labelledby="material-stock-title">
      <h2 id="material-stock-title">Stok bahan baku</h2>
      <SearchField label="Cari bahan" placeholder="Nama atau kode" />
      {found.length === 0 && <p className="muted section-note">Tidak ada bahan yang cocok. Coba kata lain.</p>}
      <table className="operation-table card-table material-table" role="table" aria-labelledby="material-stock-title"
        style={{ "--cells": planning ? 2 : 1 } as CSSProperties}>
        <thead><tr><th scope="col">Bahan</th><th scope="col">Stok</th>{planning && <th scope="col">Harga / kg</th>}<th scope="col">Aksi</th></tr></thead>
        <tbody role="rowgroup">
          {found.map(({ code, name, stockGrams, costPerKgIdr }) => (
            <tr role="row" key={code}>
              <th scope="row" role="rowheader">{name}</th>
              <td role="cell">
                <span className="card-table__label" aria-hidden="true">Stok</span>
                {stockGrams ? `${formatNumber(stockGrams)} g` : <span className="stock-badge stock-badge--empty">Habis</span>}
              </td>
              {planning && <td role="cell">
                <span className="card-table__label" aria-hidden="true">Harga / kg</span>
                {costPerKgIdr == null ? "Belum diisi" : formatMoney(costPerKgIdr)}
              </td>}
              <td role="cell" className="material-table__actions">
                <ActionButton label="Ubah stok" name={name} onClick={() => open({ kind: "stock", code })} />
                {planning && <ActionButton label="Ubah harga" name={name} onClick={() => open({ kind: "price", code })} />}
                <ActionButton label="Hapus" name={name} className="material-table__delete" onClick={() => open({ kind: "delete", code })} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
