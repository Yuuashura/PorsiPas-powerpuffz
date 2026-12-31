/** The large numbers above the closing form and the daily report. */
export function DayCounts({ counts }: { counts: { label: string; value: string; detail: string }[] }) {
  return (
    <dl className="panel closing-counts">
      {counts.map(({ label, value, detail }) => (
        <div key={label}><dt>{label}</dt><dd>{value}</dd><dd className="muted">{detail}</dd></div>
      ))}
    </dl>
  );
}
