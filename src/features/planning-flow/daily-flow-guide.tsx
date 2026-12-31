import { Link } from "react-router-dom";
import { BreadDoodle, type BreadName } from "../../components/bread-doodles";
import { dailySteps } from "../../lib/daily-steps";

/** One drawing for each daily step, in the same order. */
const stepBreads: BreadName[] = ["bun", "wheat", "croissant", "baguette", "bagel", "slice"];

export function DailyFlowGuide({ nextPath, closed }: { nextPath: string; closed: boolean }) {
  // A closed day has no step left, although the page of the last step also starts the next day.
  const currentPath = closed ? null : nextPath;
  return (
    <nav className="panel daily-flow-guide" aria-labelledby="daily-flow-title">
      <h2 id="daily-flow-title">Alur hari ini</h2>
      {closed && <p className="muted">Hari sudah ditutup. Mulai hari berikutnya saat toko buka lagi. Hasil olahan masih bisa dicatat.</p>}
      <ol className="daily-flow-guide__steps">
        {dailySteps.map(({ path, label, detail }, index) => (
          <li key={path}>
            <Link to={path} aria-current={path === currentPath ? "step" : undefined}>
              <span className="daily-flow-guide__number" aria-hidden="true">{index + 1}</span>
              <span>
                <strong>{label}</strong><small>{detail}</small>
                {path === currentPath && <small className="daily-flow-guide__next">Langkah berikutnya</small>}
              </span>
              <BreadDoodle bread={stepBreads[index]} />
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
      <BreadDoodle bread={stepBreads[index]} />
    </nav>
  );
}
