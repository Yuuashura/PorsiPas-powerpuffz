export const activityKinds = [
  { kind: "sign-in", label: "Login" },
  { kind: "account", label: "Akun" },
  { kind: "change", label: "Data toko" },
] as const;

export type ActivityKind = (typeof activityKinds)[number]["kind"];
export type ActivityChange = { label: string; before?: string; after: string };
export type Activity = {
  id: string; kind: ActivityKind; summary: string; changes: ActivityChange[]; visitor: string | null; device: string | null; occurredAt: string;
};

export const ACTIVITY_PAGE = 20;
export const MAX_ACTIVITIES = 200;

export function isActivityKind(value: unknown): value is ActivityKind {
  return activityKinds.some(({ kind }) => kind === value);
}
