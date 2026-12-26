import { lazy, Suspense, type ComponentProps } from "react";

const BreadBarChart = lazy(() => import("./bread-bar-chart").catch(() => ({
  default: () => <p className="notice notice--error" role="status">Grafik belum dapat dimuat. Angkanya tersedia di rincian.</p>,
})));

export function OperationalChart(props: ComponentProps<typeof BreadBarChart>) {
  const loadingClass = props.orientation === "horizontal" ? "bread-chart bread-chart--horizontal" : "bread-chart";
  return (
    <Suspense fallback={<p className={`${loadingClass} muted`} role="status">Memuat grafik…</p>}>
      <BreadBarChart {...props} />
    </Suspense>
  );
}
