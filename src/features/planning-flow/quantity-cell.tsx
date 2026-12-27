import { formatNumber } from "../../lib/format";

export function QuantityCell({ label, value, unit }: { label: string; value?: number; unit?: "g" }) {
  return (
    <td role="cell">
      <span className="quantity-cell-label" aria-hidden="true">{label}</span>
      {value === undefined ? "—" : formatNumber(value)}{unit && ` ${unit}`}
    </td>
  );
}
