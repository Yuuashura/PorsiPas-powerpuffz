import { activityKinds, type Activity, type ActivityChange } from "../../../shared/activity";
import { isBusinessDate, todayIn } from "../../../shared/operations";
import { DateField } from "../../components/date-field";
import { ListFilter, useListFilter } from "../../components/list-filter";
import { ListMotion } from "../../components/list-motion";
import { PagedList } from "../../components/paged-list";
import { formatLocalTime } from "../../lib/format";
import { useListAddress, usePages } from "../../lib/use-pages";

export function useActivityLog() {
  const filter = useListFilter("riwayat", activityKinds);
  const { search, setFilter } = useListAddress();
  /** An address can hold anything. What is not a date does not limit the history. */
  function readDay(name: string) {
    const day = search.get(name);
    return isBusinessDate(day) ? day : "";
  }
  const from = readDay("dari"), to = readDay("sampai");
  return { filter, from, to, setFilter, ...usePages<Activity>("/api/activity", { kind: filter.shown, from, to }) };
}

type ActivityLog = ReturnType<typeof useActivityLog>;

/** Each date limits the other, so the range can never run backwards. */
function DayFilters({ log: { from, to, setFilter }, today }: { log: ActivityLog; today: string }) {
  return (
    <div className="field-grid" role="group" aria-label="Tanggal riwayat">
      <DateField label="Dari" value={from} today={today} max={to || today} onChange={(day) => setFilter("dari", day)} />
      <DateField label="Sampai" value={to} today={today} min={from} max={today} onChange={(day) => setFilter("sampai", day)} />
    </div>
  );
}

function ChangeText({ before, after }: ActivityChange) {
  return before === undefined ? after : <>Dari {before} menjadi {after}</>;
}

function ActivityEntry({ activity, timezone }: { activity: Activity; timezone: string }) {
  const { summary, changes, occurredAt, device, visitor } = activity;
  return (
    <li>
      <strong>{summary}</strong>
      {changes.length > 0 && <dl>
        {changes.map((change) => <div key={change.label}><dt>{change.label}</dt><dd><ChangeText {...change} /></dd></div>)}
      </dl>}
      <p className="muted">
        <time dateTime={occurredAt}>{formatLocalTime(occurredAt, timezone, true)}</time>
        {[device, visitor && `IP ${visitor}`].filter(Boolean).map((detail) => ` · ${detail}`)}
      </p>
    </li>
  );
}

export function ActivityHistory({ log, timezone }: { log: ActivityLog; timezone: string }) {
  return (
    <section className="panel activity-history">
      <h2>Riwayat akun</h2>
      <ListFilter label="Jenis riwayat" filter={log.filter} />
      <DayFilters log={log} today={todayIn(timezone)} />
      <PagedList list={log} label="riwayat akun" empty={<p className="muted">Belum ada catatan untuk pilihan ini.</p>}>
        {(activities) => <ol>{activities.map((activity) => <ListMotion key={activity.id}><ActivityEntry activity={activity} timezone={timezone} /></ListMotion>)}</ol>}
      </PagedList>
    </section>
  );
}
