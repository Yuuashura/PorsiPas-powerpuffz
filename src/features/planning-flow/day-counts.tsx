import { formatNumber } from "../../lib/format";

/** The four large numbers above the closing form and the daily report. */
export function DayCounts({ counts }: { counts: { label: string; units: number; detail: string }[] }) {
  return (
    <dl className="panel closing-counts">
      {counts.map(({ label, units, detail }) => (
        <div key={label}><dt>{label}</dt><dd>{formatNumber(units)} roti</dd><dd className="muted">{detail}</dd></div>
      ))}
    </dl>
  );
}
