import { useEffect, useRef } from "react";
import { BarController, BarElement, CategoryScale, Chart, LinearScale, Tooltip, type ChartConfiguration } from "chart.js";
import { formatNumber } from "../lib/format";

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip);

type BreadChartPoint = {
  label: string | string[];
  title: string;
  units: number;
  notes?: string[];
  tone?: "muted" | "waste";
};

function chartAxes(canvas: HTMLCanvasElement, maximum?: number) {
  const style = getComputedStyle(canvas);
  const colors = {
    surface: style.getPropertyValue("--surface").trim(),
    ink: style.getPropertyValue("--ink").trim(),
    muted: style.getPropertyValue("--muted").trim(),
    waste: style.getPropertyValue("--red").trim(),
    grid: style.getPropertyValue("--tint").trim(),
  };
  const axisFont = { family: style.fontFamily, size: 13 };
  const categoryAxis = {
    border: { display: false },
    grid: { display: false },
    ticks: { color: colors.muted, font: axisFont, autoSkip: false, maxRotation: 0 },
  };
  const amountAxis = {
    beginAtZero: true,
    max: maximum,
    suggestedMax: 1,
    border: { display: false },
    grid: { color: colors.grid },
    ticks: { color: colors.muted, font: axisFont, precision: 0, maxTicksLimit: 5 },
    title: { display: true, text: "Jumlah roti", color: colors.muted, font: axisFont },
  };
  return { colors, categoryAxis, amountAxis };
}

type ChartLayout = { points: BreadChartPoint[]; horizontal: boolean; maximum?: number };

function chartConfiguration(canvas: HTMLCanvasElement, { points, horizontal, maximum }: ChartLayout): ChartConfiguration<"bar"> {
  const { colors, categoryAxis, amountAxis } = chartAxes(canvas, maximum);
  return {
    type: "bar",
    data: {
      labels: points.map(({ label }) => label),
      datasets: [{
        data: points.map(({ units }) => units),
        backgroundColor: points.map(({ tone }) => colors[tone ?? "ink"]),
        maxBarThickness: horizontal ? 22 : 36,
      }],
    },
    options: {
      indexAxis: horizontal ? "y" : "x",
      locale: "id-ID",
      responsive: true,
      maintainAspectRatio: false,
      animation: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? false : { duration: 240 },
      interaction: { mode: "index", axis: horizontal ? "y" : "x", intersect: false },
      scales: horizontal ? { x: amountAxis, y: categoryAxis } : { x: categoryAxis, y: amountAxis },
      plugins: {
        tooltip: {
          displayColors: false,
          backgroundColor: colors.ink,
          titleColor: colors.surface,
          bodyColor: colors.surface,
          callbacks: {
            title: ([item]) => points[item.dataIndex].title,
            label: ({ dataIndex }) => `${points[dataIndex].tone === "muted" ? "Minimal " : ""}${formatNumber(points[dataIndex].units)} roti`,
            afterLabel: ({ dataIndex }) => points[dataIndex].notes ?? [],
          },
        },
      },
    },
  };
}

export default function BreadBarChart({ label, points, orientation = "vertical", maximum }: {
  label: string; points: BreadChartPoint[]; orientation?: "horizontal" | "vertical"; maximum?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const horizontal = orientation === "horizontal";

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const chart = new Chart(canvas, chartConfiguration(canvas, { points, horizontal, maximum }));
    return () => chart.destroy();
  }, [horizontal, maximum, points]);

  return (
    <div className={horizontal ? "bread-chart bread-chart--horizontal" : "bread-chart"}>
      <canvas ref={canvasRef} role="img" aria-label={label}>
        Angka grafik tersedia di bagian rincian.
      </canvas>
    </div>
  );
}
