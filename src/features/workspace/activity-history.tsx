import { activityKinds, isActivityKind, type Activity, type ActivityChange, type ActivityKind } from "../../../shared/activity";
import { PagedList } from "../../components/paged-list";
import { formatLocalTime } from "../../lib/format";
import { useListAddress, usePages, type Pages } from "../../lib/use-pages";

const kindParameter = "riwayat";
const filters: { kind?: ActivityKind; label: string }[] = [{ label: "Semua" }, ...activityKinds];

function useShownKind() {
  const { search, setFilter } = useListAddress();
  const kind = search.get(kindParameter);
  return { shown: isActivityKind(kind) ? kind : undefined, show: (next?: ActivityKind) => setFilter(kindParameter, next) };
}

export function useActivityLog() {
  return usePages<Activity>("/api/activity", { kind: useShownKind().shown });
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

export function ActivityHistory({ log, timezone }: { log: Pages<Activity>; timezone: string }) {
  const { shown, show } = useShownKind();
  return (
    <section className="panel activity-history">
      <h2>Riwayat akun</h2>
      <div className="catalog-filters" role="group" aria-label="Jenis riwayat">
        {filters.map(({ kind, label }) => (
          <button className="button button--outline" type="button" key={label} aria-pressed={kind === shown} onClick={() => show(kind)}>{label}</button>
        ))}
      </div>
      <PagedList list={log} label="riwayat akun" empty={<p className="muted">Belum ada catatan untuk pilihan ini.</p>}>
        {(activities) => <ol>{activities.map((activity) => <ActivityEntry key={activity.id} activity={activity} timezone={timezone} />)}</ol>}
      </PagedList>
    </section>
  );
}
