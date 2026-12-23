import type { Genre } from "@/lib/genres";

const norm = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const RULES: [RegExp, Genre][] = [
  [/kizomba|\bzouk|semba|tarraxinha|tarraxa|\bghetto zouk|urban kiz/, "Kizomba"],
  [/fado|pimba|portugues|portuguese|musica portuguesa|popular portuguesa|\bpt\b/, "Portuguese"],
  [/brasil|brazil|\bmpb\b|sertanejo|samba|pagode|\baxe\b|forro|funk carioca|baile funk|funk brasileiro|bossa|piseiro|arrocha/, "Brazilian"],
  [/rock|metal|punk|grunge|\bindie\b|alternative|alternativo/, "Rock"],
  [/afro/, "Afro House"],
  [/melodic/, "Melodic House"],
  [/progressive/, "Progressive House"],
  [/tech[\s-]?house|\btech\b/, "Tech House"],
  [/techno/, "Techno"],
  [/house/, "House"],
  [/latin|reggaeton|salsa|bachata|merengue|cumbia|dembow|latino/, "Latin"],
  [/\b(19)?80'?s?\b|anos 80/, "80s"],
  [/\b(19)?90'?s?\b|anos 90/, "90s"],
  [/\b2000'?s?\b|\b00'?s\b|anos 2000/, "2000s"],
  [/danc|pop|commercial|comercial|edm|electro|hip[\s-]?hop|rap|r&b|rnb|top/, "Commercial"],
];

/** Maps free-text genre tags (and the folder name as a hint) to one of the app's genres. */
export function mapGenre(tags: (string | undefined)[], folder?: string): Genre | null {
  for (const source of [...tags, folder]) {
    if (!source) continue;
    const s = norm(source);
    for (const [re, genre] of RULES) if (re.test(s)) return genre;
  }
  return null;
}

/** "02 Artist - Title.mp3" / "7549160_Title_Original_Mix.mp3" → best-effort artist/title. */
export function parseFilename(name: string): { artist: string | null; title: string } {
  let base = name.replace(/\.[^.]+$/, "").replace(/_/g, " ");
  base = base.replace(/^\d{1,2}(-\d{1,2})?\s+|^\d{5,}\s+/, "").replace(/\s+/g, " ").trim();
  const parts = base.split(/\s+[-–]\s+/);
  if (parts.length >= 2) return { artist: parts[0].trim(), title: parts.slice(1).join(" - ").trim() };
  return { artist: null, title: base };
}

export const songKey = (title: string, artist: string) => `${norm(title).replace(/\s+/g, " ").trim()}|${norm(artist).replace(/\s+/g, " ").trim()}`;
