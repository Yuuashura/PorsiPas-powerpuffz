import { useState } from "react";
import { ACTIVITY_PAGE, activityKinds, MAX_ACTIVITIES, type Activity, type ActivityChange, type ActivityKind } from "../../../shared/activity";
import { PageState } from "../../components/page-state";
import { useApiData } from "../../lib/api";
import { formatLocalTime } from "../../lib/format";

const filters: { kind?: ActivityKind; label: string }[] = [{ label: "Semua" }, ...activityKinds];

export function useActivityLog() {
  const [{ kind, limit }, setView] = useState<{ kind?: ActivityKind; limit: number }>({ limit: ACTIVITY_PAGE });
  const { data: activities, error, reload } = useApiData<Activity[]>(`/api/activity?limit=${limit}${kind ? `&kind=${kind}` : ""}`);
  return {
    activities, error, reload, kind, limit,
    show: (next?: ActivityKind) => setView({ kind: next, limit: ACTIVITY_PAGE }),
    showOlder: () => setView({ kind, limit: Math.min(limit + ACTIVITY_PAGE, MAX_ACTIVITIES) }),
  };
}

type ActivityLog = ReturnType<typeof useActivityLog>;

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

function ActivityList({ activities, limit, timezone, showOlder }: Pick<ActivityLog, "limit" | "showOlder"> & { activities: Activity[]; timezone: string }) {
  if (activities.length === 0) return <p className="muted">Belum ada catatan untuk pilihan ini.</p>;
  return (
    <>
      <ol>{activities.map((activity) => <ActivityEntry key={activity.id} activity={activity} timezone={timezone} />)}</ol>
      {activities.length === limit && limit < MAX_ACTIVITIES
        && <button className="button button--outline" type="button" onClick={showOlder}>Tampilkan yang lebih lama</button>}
      {activities.length === MAX_ACTIVITIES && <p className="muted">Menampilkan {MAX_ACTIVITIES} catatan terbaru.</p>}
    </>
  );
}

export function ActivityHistory({ log, timezone }: { log: ActivityLog; timezone: string }) {
  const { activities, error, reload, kind: shown, limit, show, showOlder } = log;
  return (
    <section className="panel activity-history">
      <h2>Riwayat akun</h2>
      <div className="catalog-filters" role="group" aria-label="Jenis riwayat">
        {filters.map(({ kind, label }) => (
          <button className="button button--outline" type="button" key={label} aria-pressed={kind === shown} onClick={() => show(kind)}>{label}</button>
        ))}
      </div>
      {error || !activities ? <PageState error={error} retry={reload} />
        : <ActivityList activities={activities} limit={limit} timezone={timezone} showOlder={showOlder} />}
    </section>
  );
}
