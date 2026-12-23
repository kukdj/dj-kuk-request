export const GENRES = [
  "House",
  "Tech House",
  "Afro House",
  "Melodic House",
  "Progressive House",
  "Techno",
  "Commercial",
  "80s",
  "90s",
  "2000s",
  "Latin",
  "Kizomba",
  "Portuguese",
  "Brazilian",
  "Rock",
  "Other",
] as const;

export type Genre = (typeof GENRES)[number];

/** Portuguese names shown in the app; the DB keeps the English values. */
const LABELS: Partial<Record<Genre, string>> = {
  Commercial: "Comercial",
  "80s": "Anos 80",
  "90s": "Anos 90",
  "2000s": "Anos 2000",
  Latin: "Latina",
  Portuguese: "Português",
  Brazilian: "Brasileira",
  Other: "Outro",
};
/** Genre name for display: Portuguese by default; English shows the stored value ("Other", "Latin"…). */
export const genreLabel = (g: string, lang: "pt" | "en" = "pt") => (lang === "en" ? g : LABELS[g as Genre] ?? g);
