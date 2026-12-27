import { Link } from "react-router-dom";
import { PageHeading } from "./page-heading";

export function DashboardHeading({ description, nextAction }: {
  description: string;
  nextAction: { path: string; label: string };
}) {
  return (
    <PageHeading title="Produksi hari ini" description={description} actions={
      <div className="dashboard-heading-actions">
        <Link className="button button--primary" to={nextAction.path}>{nextAction.label}</Link>
        <Link className="button button--outline" to="/panduan">Buka panduan</Link>
      </div>
    } />
  );
}
