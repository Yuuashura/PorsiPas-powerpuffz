import { formatNumber } from "../../lib/format";
import "../../components/card-table.css";

export function QuantityCell({ label, value, unit }: { label: string; value?: number; unit?: "g" }) {
  return (
    <td role="cell">
      <span className="card-table__label" aria-hidden="true">{label}</span>
      {value === undefined ? "—" : formatNumber(value)}{unit && ` ${unit}`}
    </td>
  );
}
