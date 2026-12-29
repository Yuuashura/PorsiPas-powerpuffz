/** Shows how much of a limit is used. The numbers beside it carry the exact values. */
export function ProgressBar({ label, value, max }: { label: string; value: number; max: number }) {
  return <progress className="progress-bar" aria-label={label} value={Math.min(value, max)} max={Math.max(max, 1)} />;
}
