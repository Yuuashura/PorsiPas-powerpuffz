import { compareOutcomes, type DayOutcome } from "../../../../shared/reports";
import { formatNumber, formatShortDate } from "../../../lib/format";
import { QuantityCell } from "../quantity-cell";
import { describeServed } from "./served";

function describeSurplus(change: number) {
  if (change === 0) return "Sisa roti sama dengan hari sebelumnya.";
  return `Sisa roti ${change < 0 ? "berkurang" : "bertambah"} ${formatNumber(Math.abs(change))} dibanding hari sebelumnya.`;
}

const services: Record<ReturnType<typeof compareOutcomes>["service"], string> = {
  more: "Bagian permintaan yang terpenuhi naik.",
  same: "Permintaan terpenuhi sebaik hari sebelumnya.",
  less: "Bagian permintaan yang terpenuhi turun. Periksa perkiraan dan jumlah loyangnya.",
  unknown: "Pemenuhannya belum bisa dibandingkan, karena salah satu harinya tanpa pembeli atau permintaannya tidak diketahui.",
};

function Verdict({ current, previous }: { current: DayOutcome; previous: DayOutcome }) {
  const { surplusChange, service, better } = compareOutcomes(current, previous);
  return (
    <p className={`notice section-note${better ? " notice--success" : ""}`}>
      {describeSurplus(surplusChange)} {services[service]}
    </p>
  );
}

/** Whether the shop wastes less bread without turning buyers away, which no single day can show. */
export function RecentDays({ days }: { days: DayOutcome[] }) {
  const [current, previous] = days;
  if (!previous) return null;
  return (
    <section className="panel" aria-labelledby="recent-days-title">
      <h2 id="recent-days-title">Perkembangan {formatNumber(days.length)} hari terakhir</h2>
      <Verdict current={current} previous={previous} />
      <table className="operation-table card-table" role="table" aria-labelledby="recent-days-title">
        <thead><tr><th scope="col">Hari</th><th scope="col">Permintaan</th><th scope="col">Terpenuhi</th><th scope="col">Sisa</th><th scope="col">Dibuang</th></tr></thead>
        <tbody role="rowgroup">{days.map((day) => (
          <tr role="row" key={day.businessDate}>
            <th scope="row" role="rowheader"><time dateTime={day.businessDate}>{formatShortDate(day.businessDate)}</time></th>
            <QuantityCell label="Permintaan" value={day.demandUnits} />
            <td role="cell"><span className="card-table__label" aria-hidden="true">Terpenuhi</span>{describeServed(day)}</td>
            <QuantityCell label="Sisa" value={day.surplusUnits} />
            <QuantityCell label="Dibuang" value={day.wasteUnits} />
          </tr>
        ))}</tbody>
      </table>
    </section>
  );
}
