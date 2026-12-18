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
  "Other",
] as const;

export type Genre = (typeof GENRES)[number];
