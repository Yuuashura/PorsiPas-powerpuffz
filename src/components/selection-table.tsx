import type { CSSProperties, ReactNode } from "react";
import type { Product } from "../../shared/contracts";
import { ProductIdentity } from "./product-identity";
import "./card-table.css";
import "./selection-table.css";

type SelectionRow = { code: string; name: string; identity: ReactNode; cells: ReactNode[] };

export function productRow(product: Product, cells: ReactNode[]): SelectionRow {
  return { code: product.code, name: product.name, identity: <ProductIdentity product={product} />, cells };
}

/**
 * A table where one row is chosen. A press anywhere on the row counts. The button in it carries the state for the keyboard and
 * screen readers, and its click reaches the row. The roles keep the table readable when a phone shows the rows as cards.
 */
export function SelectionTable({ titleId, nameColumn, columns, rows, selected, onSelect }: {
  titleId: string; nameColumn: string; columns: string[]; rows: SelectionRow[]; selected: string; onSelect: (code: string) => void;
}) {
  return (
    <table className="operation-table card-table selection-table" role="table" aria-labelledby={titleId}
      style={{ "--cells": columns.length } as CSSProperties}>
      <thead><tr><th scope="col">{nameColumn}</th>{columns.map((column) => <th scope="col" key={column}>{column}</th>)}</tr></thead>
      <tbody role="rowgroup">
        {rows.map(({ code, name, identity, cells }) => (
          <tr className="selection-row" role="row" key={code} data-selected={code === selected} onClick={() => onSelect(code)}>
            <th scope="row" role="rowheader">
              <button type="button" className="selection-button" aria-label={name} aria-pressed={code === selected}>{identity}</button>
            </th>
            {columns.map((column, index) => (
              <td role="cell" key={column}>
                <span className="card-table__label" aria-hidden="true">{column}</span>
                {cells[index]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
