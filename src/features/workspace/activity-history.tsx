import { activityKinds, type Activity, type ActivityChange } from "../../../shared/activity";
import { TextField } from "../../components/form-field";
import { ListFilter, useListFilter } from "../../components/list-filter";
import { ListMotion } from "../../components/list-motion";
import { PagedList } from "../../components/paged-list";
import { formatLocalTime } from "../../lib/format";
import { isWholeDay, useListAddress, usePages, useTypedFilter } from "../../lib/use-pages";

export function useActivityLog() {
  const filter = useListFilter("riwayat", activityKinds);
  const { search } = useListAddress();
  return { filter, ...usePages<Activity>("/api/activity", { kind: filter.shown, from: search.get("dari"), to: search.get("sampai") }) };
}

function DayField({ label, name }: { label: string; name: string }) {
  const { text, type } = useTypedFilter(name);
  return (
    <TextField label={label} type="date" value={text} rule={(day) => isWholeDay(day) ? "" : "Tulis tahun dengan empat angka."}
      onChange={({ target: { value } }) => type(value, isWholeDay(value))} />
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

export function ActivityHistory({ log, timezone }: { log: ReturnType<typeof useActivityLog>; timezone: string }) {
  return (
    <section className="panel activity-history">
      <h2>Riwayat akun</h2>
      <ListFilter label="Jenis riwayat" filter={log.filter} />
      <div className="stage-counts" role="group" aria-label="Tanggal riwayat">
        <DayField label="Dari" name="dari" />
        <DayField label="Sampai" name="sampai" />
      </div>
      <PagedList list={log} label="riwayat akun" empty={<p className="muted">Belum ada catatan untuk pilihan ini.</p>}>
        {(activities) => <ol>{activities.map((activity) => <ListMotion key={activity.id}><ActivityEntry activity={activity} timezone={timezone} /></ListMotion>)}</ol>}
      </PagedList>
    </section>
  );
}
