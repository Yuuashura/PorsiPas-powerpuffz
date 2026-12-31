export type OperationMode = "shift" | "planning";
export type Workspace = {
  bakeryId: string; bakeryName: string; email: string; username: string | null; timezone: string; operationMode: OperationMode;
};
export type Session = { role: "bakery" } & Workspace | { role: "superadmin"; email: string };

export const bakeryTimezones = [
  { id: "Asia/Jakarta", label: "WIB · Asia/Jakarta" },
  { id: "Asia/Makassar", label: "WITA · Asia/Makassar" },
  { id: "Asia/Jayapura", label: "WIT · Asia/Jayapura" },
] as const;

export const MAX_DAILY_TRAYS = 10_000;

export type BakeryProfile = {
  name: string;
  timezone: string;
  openingTime: string;
  closingTime: string;
  trayCapacity: number | null;
  /** The profile as the form was opened with. The server refuses the form once the profile has changed. */
  version?: string;
};
