import { Link } from "react-router-dom";
import type { Product } from "../../shared/contracts";
import { ProductPhoto } from "./product-photo";

const shownBreads = 3;

/** Opens the day: what is scheduled, how it looks and which step comes next. */
export function DashboardHeading({ description, nextAction, products }: {
  description: string;
  nextAction: { path: string; label: string };
  products: Product[];
}) {
  const pictured = products.filter(({ photoData, photoIndex }) => photoData || photoIndex !== null).slice(0, shownBreads);
  return (
    <header className="dashboard-banner on-dark">
      <div>
        <h1>Produksi hari ini</h1>
        <p>{description}</p>
        <div className="dashboard-heading-actions">
          <Link className="button button--primary" to={nextAction.path}>{nextAction.label}</Link>
          <Link className="button button--outline" to="/panduan">Buka panduan</Link>
        </div>
      </div>
      {pictured.length > 0 && <div className="dashboard-banner__breads" aria-hidden="true">
        {pictured.map((product) => <ProductPhoto key={product.code} product={product} />)}
      </div>}
    </header>
  );
}
