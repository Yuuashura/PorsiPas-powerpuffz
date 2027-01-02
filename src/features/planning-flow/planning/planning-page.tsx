import { Link, useSearchParams } from "react-router-dom";
import { PageHeading } from "../../../components/page-heading";
import { OutdatedNotice, PageState, StatePanel } from "../../../components/page-state";
import { NoProducts } from "../no-products";
import { useProductionDay } from "../production/use-production-day";
import { PlanEditor, type PendingPlan } from "./plan-editor";

function PlanningContent({ production: { data: day, error, reload }, ...pendingPlan }: PendingPlan & {
  production: ReturnType<typeof useProductionDay>;
}) {
  const [search] = useSearchParams();
  const productCode = search.get("produk");
  if (day === undefined) return <PageState error={error} retry={reload} />;
  if (!day?.products.length) return <NoProducts>Tambahkan produk roti sebelum membuat rencana.</NoProducts>;
  if (day.closed) return (
    <StatePanel>
      <h2>Hari sudah ditutup</h2><Link className="button button--outline" to="/tutup-hari">Buka tutup hari</Link>
    </StatePanel>
  );
  return <PlanEditor key={`${day.businessDate}-${productCode}`} day={day} productCode={productCode}
    refresh={reload} {...pendingPlan} />;
}

export function PlanningPage(props: PendingPlan) {
  const production = useProductionDay();
  const { data, error, reload } = production;
  return (
    <>
      <PageHeading title="Rencana produksi hari ini"
        description="Rekomendasi loyang dihitung dari perkiraan permintaan, stok siap jual, oven, dan bahan. Kamu tetap bisa mengubahnya." />
      {data !== undefined && <OutdatedNotice error={error} retry={reload} />}
      <PlanningContent production={production} {...props} />
    </>
  );
}
