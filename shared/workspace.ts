export type OperationMode = "shift" | "planning";
export type Workspace = {
  bakeryId: string; bakeryName: string; email: string | null; timezone: string; demo: boolean; operationMode: OperationMode;
};

export const bakeryTimezones = [
  { id: "Asia/Jakarta", label: "WIB · Asia/Jakarta" },
  { id: "Asia/Makassar", label: "WITA · Asia/Makassar" },
  { id: "Asia/Jayapura", label: "WIT · Asia/Jayapura" },
] as const;

export type BakeryProfile = {
  name: string;
  timezone: string;
  openingTime: string;
  closingTime: string;
  trayCapacity: number | null;
};
