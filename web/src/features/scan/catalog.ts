import catalogJson from "./class-catalog.json";

export type Crop = "rice" | "corn" | "tomato" | "potato" | "pepper";
export type CatalogEntry = {
  id: number;
  key: string;
  crop: Crop;
  name: { id: string; en: string };
  pathogen: string | null;
  symptoms: { id: string; en: string };
  action: { id: string; en: string };
  reviewed: boolean;
};

export const CATALOG = catalogJson as CatalogEntry[];

export const CROP_NAME: Record<Crop, string> = {
  rice: "Padi",
  corn: "Jagung",
  tomato: "Tomat",
  potato: "Kentang",
  pepper: "Cabai/paprika",
};

/** Keyakinan dalam kata (Docs/ai-design.md §2), bukan hanya angka. */
export function confidenceWords(prob: number): string {
  if (prob >= 0.8) return "Kemungkinan besar";
  if (prob >= 0.5) return "Mungkin";
  return "Kecil kemungkinan";
}
