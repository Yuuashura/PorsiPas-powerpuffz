import { Link } from "react-router-dom";
import type { Product } from "../../shared/contracts";
import { BreadShelf } from "./bread-doodles";
import { ProductPhoto } from "./product-photo";

const shownBreads = 3;

/** Opens the day: what is scheduled, how it looks and which step comes next. A shelf of drawings fills in until a bread is scheduled. */
export function DashboardHeading({ title, description, nextAction, products }: {
  title: string;
  description: string;
  nextAction: { path: string; label: string };
  products: Product[];
}) {
  const pictured = products.filter(({ photoUrl, photoIndex }) => photoUrl || photoIndex !== null).slice(0, shownBreads);
  return (
    <header className="dashboard-banner">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
        <div className="dashboard-heading-actions">
          <Link className="button button--primary" to={nextAction.path}>{nextAction.label}</Link>
          <Link className="button button--outline" to="/panduan">Buka panduan</Link>
        </div>
      </div>
      {pictured.length ? <div className="dashboard-banner__breads" aria-hidden="true">
        {pictured.map((product) => <ProductPhoto key={product.code} product={product} />)}
      </div> : <BreadShelf />}
    </header>
  );
}
