export interface SharedAuthCover {
  src: string;
  title: string;
}

let sharedAuthCovers: SharedAuthCover[] | null = null;

export const getSharedAuthCovers = () => sharedAuthCovers;

export interface AuthCoverCandidate {
  portada?: string | null;
  titulo?: string | null;
  tipo?: string | null;
  genero?: string | null;
  genres?: readonly string[] | null;
  tags?: readonly string[] | null;
  isHot?: boolean | null;
}

const ADULT_COVER_PATTERN = /(?:\+?\s*19\b|\b19\s*\+|adult|ecchi|hentai|\bhot\b|er[oó]tico|maduro|caliente|smut|nsfw)/i;

export const isAdultMangaForAuth = (manga: AuthCoverCandidate): boolean => {
  if (manga.isHot) return true;
  const fields = [manga.tipo, manga.genero, ...(manga.genres || []), ...(manga.tags || [])];
  return fields.some((field) => typeof field === "string" && ADULT_COVER_PATTERN.test(field));
};

export const seedSharedAuthCovers = (
  mangas: AuthCoverCandidate[],
  limit = 48,
) => {
  const seen = new Set<string>();
  const covers: SharedAuthCover[] = [];

  for (const manga of mangas) {
    if (isAdultMangaForAuth(manga)) continue;
    const src = manga.portada?.trim();
    if (!src || seen.has(src)) continue;
    seen.add(src);
    covers.push({ src, title: manga.titulo || "Manga Mukai" });
    if (covers.length >= limit) break;
  }

  if (covers.length > 0) sharedAuthCovers = covers;
  return covers;
};

export const setSharedAuthCovers = (covers: SharedAuthCover[]) => {
  if (covers.length > 0) sharedAuthCovers = covers;
};
