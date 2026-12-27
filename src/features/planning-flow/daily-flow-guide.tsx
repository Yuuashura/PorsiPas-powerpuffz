import { Link } from "react-router-dom";
import { dailySteps } from "./daily-steps";

export function DailyFlowGuide({ nextPath, closed }: { nextPath: string; closed: boolean }) {
  return (
    <nav className="panel daily-flow-guide" aria-labelledby="daily-flow-title">
      <h2 id="daily-flow-title">Alur hari ini</h2>
      {closed && <p className="muted">Hari sudah ditutup. Buka laporan atau catat hasil olahan saat selesai.</p>}
      <ol className="daily-flow-guide__steps">
        {dailySteps.map(({ path, label, detail }, index) => (
          <li key={path}>
            <Link to={path} aria-current={path === nextPath ? "step" : undefined}>
              <span className="daily-flow-guide__number" aria-hidden="true">{index + 1}</span>
              <span>
                <strong>{label}</strong><small>{detail}</small>
                {path === nextPath && <small className="daily-flow-guide__next">Langkah berikutnya</small>}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function DailyStepPosition({ pathname }: { pathname: string }) {
  const index = dailySteps.findIndex(({ path }) => path === pathname);
  if (index === -1) return null;
  return (
    <nav className="daily-step-position" aria-label="Posisi dalam alur harian">
      <Link to="/">Alur hari ini</Link>
      <span>Langkah {index + 1} dari {dailySteps.length}</span>
    </nav>
  );
}
