export type Product = {
  code: string;
  name: string;
  kind: "Manis" | "Gurih" | "Olahan";
  variety: string;
  photoIndex: number | null;
  photoData?: string | null;
};
