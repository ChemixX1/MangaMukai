// src/services/mangaService.ts

import { NAVIGATION_CACHE_TTL_MS, NAVIGATION_CACHE_MAX_SERIES } from '../utils/navigationCachePolicy';
import { createPublicDataCache } from '../utils/publicDataCache';
import { rememberMangaTitle } from './mangaTitles';
import { rememberChapterMetadata } from './chapterMetadata';
import { fetchData } from '../utils/fetchData';
import type { WPManga, MangaCapitulo } from '../types/manga';
import { MANGAMUKAI_API, WORDPRESS_POSTS_API } from '../config/api';

// ---------------------------------------------------------------------------
// CONFIGURACIÓN
// ---------------------------------------------------------------------------

const API_URL = WORDPRESS_POSTS_API;
const MM_API = MANGAMUKAI_API;
const CATALOG_CACHE_TTL = 5 * 60 * 1000;
const CATALOG_SESSION_CACHE_KEY = 'mangamukai:catalog-cache:v2';
export const MANGA_OUTAGE_RETRY_MS = 15_000;

type MangaListOptions = { throwOnError?: boolean };

const fetchMangaJson = async <T>(url: string, options?: RequestInit): Promise<T> => {
  const response = await fetchData(url, options);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return await response.json() as T;
};

const fetchMangaList = async (url: string, options?: RequestInit) => {
  const data = await fetchMangaJson<{ success?: boolean; mangas?: unknown[] } | null>(url, options);
  if (data?.success !== true || !Array.isArray(data.mangas)) {
    throw new Error('Respuesta de mangas inválida');
  }
  return data.mangas.map(mapearMangaCatalog);
};

const mangaListWithFallback = (
  request: Promise<MangaCapitulo[]>,
  { throwOnError = false }: MangaListOptions,
  operation: string,
) => {
  if (throwOnError) return request;
  return request.catch((error) => {
    console.error(`Error ${operation}:`, error);
    return [];
  });
};

export const checkMangaCatalog = async (signal: AbortSignal): Promise<boolean> => {
  const data = await fetchMangaJson<{ success?: boolean; total?: number } | null>(
    `${MM_API}/catalog?_fields=success,total`, { cache: 'no-store', signal },
  );
  return data?.success === true && typeof data.total === 'number';
};

let catalogCache: { data: MangaCapitulo[]; expiresAt: number } | null = null;
let catalogRequest: Promise<MangaCapitulo[]> | null = null;
const knownMangas = new Map<string, { manga: MangaCapitulo; expiresAt: number }>();

/** Public home metadata is enough to paint the detail while it refreshes. */
export const peekKnownManga = (id: string): MangaCapitulo | undefined => {
  const detail = mangaDetailsCache.peek(id);
  if (detail) return detail;
  const known = knownMangas.get(id);
  if (known && known.expiresAt > Date.now()) return known.manga;
  knownMangas.delete(id);
  if (!catalogCache) catalogCache = readCatalogSessionCache();
  if (catalogCache && catalogCache.expiresAt > Date.now()) return catalogCache.data.find(manga => String(manga.id) === id);
};

/** Reuse Home's catalog and visible lists without waiting for another request. */
export const peekKnownMangas = (): MangaCapitulo[] => {
  if (!catalogCache) catalogCache = readCatalogSessionCache();
  const now = Date.now();
  const mangas = new Map<string, MangaCapitulo>();
  if (catalogCache && catalogCache.expiresAt > now) {
    for (const manga of catalogCache.data) mangas.set(String(manga.id), manga);
  }
  for (const [id, entry] of knownMangas) {
    if (entry.expiresAt > now) mangas.set(id, entry.manga);
    else knownMangas.delete(id);
  }
  return [...mangas.values()].map(manga => ({
    ...manga, chapterCount: manga.chapterCount ?? getCachedSeriesChapterCount(manga.eroSeri || manga.id) ?? undefined,
  }));
};

const readCatalogSessionCache = () => {
  if (typeof window === 'undefined') return null;

  try {
    const stored = window.sessionStorage.getItem(CATALOG_SESSION_CACHE_KEY);
    if (!stored) return null;

    const parsed = JSON.parse(stored) as { data?: MangaCapitulo[]; expiresAt?: number };
    if (!Array.isArray(parsed.data) || typeof parsed.expiresAt !== 'number' || parsed.expiresAt <= Date.now()) {
      window.sessionStorage.removeItem(CATALOG_SESSION_CACHE_KEY);
      return null;
    }

    parsed.data.forEach(manga => {
      rememberMangaTitle(manga.id, manga.titulo);
      manga.capitulosRecientes?.forEach(chapter => {
        if (Number(chapter.id) > 0) rememberMangaTitle(chapter.id, manga.titulo);
        rememberChapterMetadata(chapter.id, manga.eroSeri || manga.id, chapter.numero);
      });
    });
    return { data: parsed.data, expiresAt: parsed.expiresAt };
  } catch {
    try { window.sessionStorage.removeItem(CATALOG_SESSION_CACHE_KEY); } catch { /* almacenamiento no disponible */ }
    return null;
  }
};

const persistCatalogSessionCache = (entry: { data: MangaCapitulo[]; expiresAt: number }) => {
  if (typeof window === 'undefined') return;

  const persist = () => {
    try {
      window.sessionStorage.setItem(CATALOG_SESSION_CACHE_KEY, JSON.stringify(entry));
    } catch {
      // La caché es una mejora opcional; una cuota llena no debe romper el catálogo.
    }
  };

  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(persist, { timeout: 2000 });
  } else {
    globalThis.setTimeout(persist, 0);
  }
};

// Los IDs antiguos resultaron pertenecer a series, no a géneros. La lista queda
// vacía hasta que WordPress exponga categorías masculinas configuradas como tal.
const IDS_GENEROS_HOMBRE: number[] = [];

const IMAGEN_DEFAULT = 'https://placehold.co/300x450/1a1a1a/FFF?text=Sin+Portada';

const CAMPOS_SOLICITADOS = [
  'id', 'date', 'title', 'excerpt', 'categories', 'featured_media', '_embedded', '_links',
  'ero_seri', 'ero_chapter', 'ero_chaptertitle',
  'myCRED_sell_content', 'mm_chapter_info', 'wpb_post_views_count', 'mm_original_cover', 'manga_cover', 'manga_description', 'manga_tags'
].join(',');

/**
 * `_embed` a secas adjunta autor, términos y comentarios de cada post y multiplica
 * por ocho el peso de la respuesta (1,5 MB frente a 200 KB en 60 posts). De todo
 * eso solo se usa la portada destacada, así que se pide únicamente esa incrustación.
 */
const EMBED_PORTADA = '_embed=wp:featuredmedia';

// ---------------------------------------------------------------------------
// UTILS
// ---------------------------------------------------------------------------

 
const obtenerPortadaReal = (item: WPManga): string => {
  const media = item._embedded?.['wp:featuredmedia']?.[0];
  return item.mm_original_cover
    || item.manga_cover
    || media?.media_details?.sizes?.full?.source_url
    || media?.source_url
    || media?.media_details?.sizes?.large?.source_url
    || IMAGEN_DEFAULT;
};

const limpiarDescripcion = (html: string): string => {
  if (!html) return '';
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&hellip;/g, '...')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const limpiarTitulo = (titulo: string): string => {
  if (!titulo) return '';
  return titulo
    .replace(/[-–]?\s*(Capitulo|Capítulo|Chapter|Volumen|Episodio)\s*\d+.*$/i, '')
    .trim();
};

 
const mapearManga = (item: any, limpiarTit = true): MangaCapitulo => {
  const titulo = item.title?.rendered || '';
  if (item.ero_seri) {
    rememberMangaTitle(item.id, limpiarTitulo(titulo));
    rememberMangaTitle(item.ero_seri, limpiarTitulo(titulo));
    rememberChapterMetadata(item.id, item.ero_seri, item.ero_chapter, titulo);
  }
  const myCred = item.myCRED_sell_content;
  const esGratis = !myCred || myCred.status === 'disabled' || myCred.price === 0;

  // Usa manga_description si existe, sino el excerpt. Si ambas fallan, usa default.
  let finalDescription = item.manga_description 
        ? limpiarDescripcion(item.manga_description) 
        : limpiarDescripcion(item.excerpt?.rendered);
  if (!finalDescription) finalDescription = 'Lee esta historia en MangaMukai.';

  // Parsea tags usando el arreglo de strings devuelto por WP REST.
  const tagsReales = Array.isArray(item.manga_tags) && item.manga_tags.length > 0
        ? item.manga_tags 
        : ["Manga", "Acción"]; // Default
        
  // Inferir tipo (Manga / Manhwa / Manhua)
  let tipoReal = 'Manga';
  if (tagsReales.some((t: any) => String(t).toLowerCase() === 'manhwa')) tipoReal = 'Manhwa';
  if (tagsReales.some((t: any) => String(t).toLowerCase() === 'manhua')) tipoReal = 'Manhua';

  // Inferir género por tags
  const TAGS_MUJER  = ['shoujo','shojo','josei','romance','yaoi','bl','boys love','yuri','gl','girls love','otome'];
  const TAGS_HOMBRE = ['shounen','shonen','seinen','ecchi','harem','isekai','acción','accion','action','aventura','mecha'];
  const tagsLower   = tagsReales.map((t: any) => String(t).toLowerCase());
  let generoReal: 'Hombre' | 'Mujer' | null = null;
  if (tagsLower.includes('mujer') || TAGS_MUJER.some(g => tagsLower.includes(g)))  generoReal = 'Mujer';
  if (tagsLower.includes('hombre') || TAGS_HOMBRE.some(g => tagsLower.includes(g))) generoReal = 'Hombre';

  return {
    id: item.id,
    titulo: limpiarTit ? limpiarTitulo(titulo) : titulo,
    fecha: new Date(item.date).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' }),
    portada: obtenerPortadaReal(item),
    imagenes: [],
    descripcion: finalDescription,
    categorias: item.categories || [],
    genres: tagsReales,
    esGratis,
    tipo: tipoReal,
    genero: generoReal,
    eroSeri: item.ero_seri ? Number(item.ero_seri) : null,
    rawFecha: item.date || '',
    capitulosRecientes: [],
  };
};

// ---------------------------------------------------------------------------
// Mapper para respuesta del endpoint /catalog y /manga/{id}
// ---------------------------------------------------------------------------
 
const mapearMangaCatalog = (item: any): MangaCapitulo => {
  const genres: string[] = Array.isArray(item.genres) ? item.genres : [];
  let genero: 'Hombre' | 'Mujer' | null = item.genero === 'Hombre' ? 'Hombre'
    : item.genero === 'Mujer' ? 'Mujer'
    : null;
  if (!genero) {
    const gl = genres.map((g: string) => g.toLowerCase());
    if (gl.some(g => ['romance','drama','reencarnación','shoujo','otome','yuri'].includes(g))) genero = 'Mujer';
    if (gl.some(g => ['harem','shounen','seinen','acción','mecha'].includes(g))) genero = 'Hombre';
    if (!genero) genero = 'Mujer';
  }

  // Poblar capitulosRecientes desde firstChapterId cuando exista
   
  const caps: MangaCapitulo['capitulosRecientes'] = (Array.isArray(item.capitulosRecientes) && item.capitulosRecientes.length > 0)
    ? item.capitulosRecientes
    : item.firstChapterId
      ? [{ id: item.firstChapterId, numero: '1', esGratis: !!item.esGratis, fecha: item.fecha }]
      : [];

  rememberMangaTitle(item.id, item.titulo);
  for (const chapter of caps) {
    if (Number(chapter.id) > 0) rememberMangaTitle(chapter.id, item.titulo);
    rememberChapterMetadata(chapter.id, item.id, chapter.numero);
  }

  const manga: MangaCapitulo = {
    id:          item.id,
    titulo:      item.titulo,
    portada:     item.portada,
    imagenes:    [],
    fecha:       new Date(item.fecha).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' }),
    descripcion: item.descripcion,
    categorias:  [],
    genres,
    esGratis:    !!item.esGratis,
    tipo:        item.tipo || 'Manga',
    genero,
    eroSeri:     item.id,
    status:      item.status || '',
    totalViews:  typeof item.totalViews === 'number' && Number.isFinite(item.totalViews) && item.totalViews >= 0
      ? item.totalViews : peekKnownManga(String(item.id))?.totalViews,
    rawFecha:    item.fecha || '',
    tituloOriginal: item.titulo_original || '',
    fechaManga:  item.fecha_manga || '',
    studio:      item.studio || '',
    author:      item.author || '',
    platform:    item.platform || '',
    publishedAt: item.published_at || item.fecha || '',
    firstChapterId: Number(item.firstChapterId) || undefined,
    chapterCount: typeof item.chapterCount === 'number' ? item.chapterCount : undefined,
    capitulosRecientes: caps,
  };
  const key = String(manga.id);
  knownMangas.delete(key);
  knownMangas.set(key, { manga, expiresAt: Date.now() + CATALOG_CACHE_TTL });
  while (knownMangas.size > 512) knownMangas.delete(knownMangas.keys().next().value!);
  return manga;
};

// ---------------------------------------------------------------------------
// 1. CATÁLOGO GENERAL — consulta directamente el post type 'manga'.
// ---------------------------------------------------------------------------
export const getUltimosCapitulos = async (): Promise<MangaCapitulo[]> => {
  if (!catalogCache) catalogCache = readCatalogSessionCache();
  if (catalogCache && catalogCache.expiresAt > Date.now()) return catalogCache.data;
  if (catalogRequest) return catalogRequest;

  catalogRequest = fetchMangaList(`${MM_API}/catalog`)
    .then((mangas) => {
      if (mangas.length > 0) {
        const nextCache = {
          data: mangas,
          expiresAt: Date.now() + CATALOG_CACHE_TTL,
        };
        catalogCache = nextCache;
        persistCatalogSessionCache(nextCache);
      }
      return mangas;
    })
    .catch((error) => {
      console.error('Error getUltimosCapitulos:', error);
      return [];
    })
    .finally(() => {
      catalogRequest = null;
    });

  return catalogRequest;
};

// ---------------------------------------------------------------------------
// 2. ÚLTIMAS ACTUALIZACIONES — MUJERES
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// 3. ÚLTIMAS ACTUALIZACIONES — HOMBRES
// ---------------------------------------------------------------------------
export const getLatestMenMangas = async (): Promise<MangaCapitulo[]> => {
  try {
    const res = await fetchData(`${API_URL}?${EMBED_PORTADA}&per_page=60&_fields=${CAMPOS_SOLICITADOS}`);
    if (!res.ok) throw new Error('Error API');
    const data: WPManga[] = await res.json();

    const filtrado = IDS_GENEROS_HOMBRE.length === 0
      ? data
      : data.filter((item: any) =>
          (item.categories || []).some((id: number) => IDS_GENEROS_HOMBRE.includes(id)));

    const seriesVistas = new Set<number>();
    const unicos: WPManga[] = [];

    for (const item of filtrado) {
      const idSerie = item.ero_seri
        ? Number(item.ero_seri)
        : (item.categories?.[0] ?? item.id);
      if (!seriesVistas.has(idSerie)) {
        seriesVistas.add(idSerie);
        unicos.push(item);
      }
      if (unicos.length >= 18) break;
    }

    return unicos.map((item) => mapearManga(item));
  } catch (error) {
    console.error('Error getLatestMenMangas:', error);
    return [];
  }
};

// ---------------------------------------------------------------------------
// 4. POPULARES — MUJERES (Hero + PopularCarousel)
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// 5. NUEVOS LANZAMIENTOS
// ---------------------------------------------------------------------------
export const getNewReleases = async ({ throwOnError = false }: MangaListOptions = {}): Promise<MangaCapitulo[]> => {
  try {
    // 12 posts bastan: se recortan a 5 series distintas y de ahí para abajo la
    // respuesta pesa menos de la mitad. La API no manda cabeceras de caché, así
    // que ni `no-store` ni el parámetro anti-caché aportaban frescura.
    const url = `${API_URL}?${EMBED_PORTADA}&per_page=12&orderby=date&order=desc&_fields=${CAMPOS_SOLICITADOS}`;
    const rawData = await fetchMangaJson<WPManga[]>(url);
    if (!Array.isArray(rawData)) throw new Error('Respuesta de lanzamientos inválida');

    const seriesVistas = new Set<number>();
    const unicos: WPManga[] = [];

    for (const item of rawData) {
      const idSerie = item.ero_seri
        ? Number(item.ero_seri)
        : (item.categories?.[0] ?? item.id);
      if (!seriesVistas.has(idSerie)) {
        seriesVistas.add(idSerie);
        unicos.push(item);
      }
      if (unicos.length === 5) break;
    }

    return unicos.map((item) => mapearManga(item));
  } catch (error) {
    if (throwOnError) throw error;
    console.error('Error getNewReleases:', error);
    return [];
  }
};

// ---------------------------------------------------------------------------
// 6. MANGA POR ID (post type 'manga' — usa endpoint propio)
// ---------------------------------------------------------------------------
const mangaDetailsCache = createPublicDataCache<MangaCapitulo | null>({
  ttlMs: 60 * 1000,
  maxEntries: 24,
  shouldCache: item => item !== null,
});

export const getMangaById = (id: number | string): Promise<MangaCapitulo | null> => mangaDetailsCache.load(String(id), async () => {
  try {
    const known = peekKnownManga(String(id));
    const res = await fetchData(`${MM_API}/manga/${id}`);
    if (!res.ok) return null;

    const item: any = await res.json();
    if (!item.success) return null;
    const mapped = mapearMangaCatalog(item);
    return {
      ...mapped,
      firstChapterId: mapped.firstChapterId ?? known?.firstChapterId,
      chapterCount: mapped.chapterCount ?? known?.chapterCount ?? getCachedSeriesChapterCount(id) ?? undefined,

      tipo: typeof item.tipo === 'string' ? item.tipo.trim() : '',
      totalViews: mapped.totalViews ?? known?.totalViews,
    };
  } catch (error) {
    console.error('Error getMangaById:', error);
    return null;
  }
});

// ---------------------------------------------------------------------------
// CHAPTER INTERFACES (compartido con ChapterList)
// ---------------------------------------------------------------------------
export interface SeriesChapter {
  id: number;
  chapter_number: number;
  title: string;
  created_at: string;
  is_paid: boolean;
  price_coins: number;
  free_at: string | null;
  /** Portada subida en WordPress. Vacío = se usa la primera página del capítulo. */
  cover_url?: string | null;
}

const chapterPreviewCache = new Map<string, string | null>();
const chapterPreviewRequests = new Map<string, Promise<string | null>>();

const normalizeChapterPreviewUrl = (imageUrl: string): string => imageUrl.replace(/&amp;/g, '&');

const pickChapterScene = (images: string[], chapterNumber: number): string | null => {
  const validImages = images.filter((image): image is string => typeof image === 'string' && image.length > 0);
  if (validImages.length === 0) return null;

  // Salta las aperturas cuando hay suficientes páginas y rota la escena elegida
  // para que capítulos consecutivos no se vean idénticos.
  const firstStoryPage = validImages.length > 4 ? 3 : 0;
  const candidateCount = Math.min(8, validImages.length - firstStoryPage);
  const selectedIndex = firstStoryPage + Math.abs(Math.round(chapterNumber * 7)) % candidateCount;
  return normalizeChapterPreviewUrl(validImages[selectedIndex]);
};

export const getChapterPreviewImage = async (
  chapterId: number | string,
  chapterNumber: number,
  token?: string | null,
): Promise<string | null> => {
  const cacheKey = `${chapterId}:${token ? 'authenticated' : 'public'}`;
  if (chapterPreviewCache.has(cacheKey)) return chapterPreviewCache.get(cacheKey) ?? null;

  const pending = chapterPreviewRequests.get(cacheKey);
  if (pending) return pending;

  const fetchPreview = async (accessToken?: string | null): Promise<string | null> => {
    const response = await fetchData(`${MM_API}/chapters/content?id=${chapterId}`, accessToken ? {
      headers: { Authorization: `Bearer ${accessToken}` },
    } : undefined);
    if (!response.ok) return null;

    const data = await response.json() as { success?: boolean; images?: unknown };
    if (!data.success || !Array.isArray(data.images)) return null;
    return pickChapterScene(data.images, chapterNumber);
  };

  const fetchPublicWordPressPreview = async (): Promise<string | null> => {
    const response = await fetchData(`${API_URL}/${chapterId}?_fields=content,aioseo_head_json,yoast_head_json`);
    if (!response.ok) return null;

    const data = await response.json() as {
      content?: { rendered?: string };
      aioseo_head_json?: {
        schema?: { '@graph'?: Array<{ image?: { url?: string } }> };
      };
      yoast_head_json?: { og_image?: Array<{ url?: string }> };
    };

    const renderedContent = data.content?.rendered || '';
    const galleryCandidates = Array.from(renderedContent.matchAll(/<img\b[^>]*>/gi))
      .map(([tag]) => {
        const source = tag.match(/\bsrc=["']([^"']+)["']/i)?.[1] || '';
        const width = Number(tag.match(/\bwidth=["']?(\d+)/i)?.[1] || 0);
        const height = Number(tag.match(/\bheight=["']?(\d+)/i)?.[1] || 1);
        return { source: normalizeChapterPreviewUrl(source), aspect: width / height };
      })
      .filter(({ source }) => source.includes('/wp-content/uploads/'));

    if (galleryCandidates.length > 0) {
      const storyCandidates = galleryCandidates.length > 6
        ? galleryCandidates.slice(3, Math.min(galleryCandidates.length, 32))
        : galleryCandidates;
      const faceFriendlyPool = [...storyCandidates]
        .sort((first, second) => second.aspect - first.aspect)
        .slice(0, Math.min(6, storyCandidates.length));
      const selectedIndex = Math.abs(Math.round(chapterNumber * 5)) % faceFriendlyPool.length;
      return faceFriendlyPool[selectedIndex].source;
    }

    const schemaGraph = data.aioseo_head_json?.schema?.['@graph'] || [];
    const schemaImage = schemaGraph
      .map((entry) => entry.image?.url)
      .find((image): image is string => typeof image === 'string' && image.includes('/wp-content/uploads/'));
    if (schemaImage) return normalizeChapterPreviewUrl(schemaImage);

    const yoastImage = data.yoast_head_json?.og_image?.find((image) => image.url)?.url;
    return yoastImage ? normalizeChapterPreviewUrl(yoastImage) : null;
  };

  const request = fetchPublicWordPressPreview()
    .then(async (preview) => preview ?? fetchPreview(token))
    .then(async (preview) => preview ?? (token ? fetchPreview(null) : null))
    .catch(() => null)
    .then((preview) => {
      if (preview) chapterPreviewCache.set(cacheKey, preview);
      return preview;
    })
    .finally(() => {
      chapterPreviewRequests.delete(cacheKey);
    });

  chapterPreviewRequests.set(cacheKey, request);
  return request;
};

// ---------------------------------------------------------------------------
// 8. CAPÍTULOS POR SERIE (usa endpoint propio — consulta por ero_seri meta)
// ---------------------------------------------------------------------------
/* Los listados piden la lista de capítulos de cada ficha visible: dos secciones
   de la misma página y el paso de página repiten muchas series, así que la
   respuesta se guarda y las peticiones simultáneas comparten la misma promesa. */
const seriesChaptersCache = createPublicDataCache<SeriesChapter[]>({
  ttlMs: NAVIGATION_CACHE_TTL_MS,
  maxEntries: NAVIGATION_CACHE_MAX_SERIES,
});

export const peekSeriesChapters = (id: number | string) => seriesChaptersCache.peek(String(id));

export const getCachedSeriesChapterCount = (id: number | string): number | undefined => {
  const chapters = peekSeriesChapters(id);
  return chapters ? new Set(chapters.map(chapter => chapter.id)).size : undefined;
};

export const getChaptersBySeries = async (
  id: number | string,
  { throwOnError = false } = {},
): Promise<SeriesChapter[]> => {
  const key = String(id);
  const request = seriesChaptersCache.load(key, async () => {
    const response = await fetchData(`${MM_API}/series/${encodeURIComponent(key)}/chapters`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!data.success || !Array.isArray(data.chapters)) throw new Error('Respuesta de capítulos inválida');
    const chapters = data.chapters as SeriesChapter[];
    for (const chapter of chapters) rememberChapterMetadata(chapter.id, key, chapter.chapter_number, chapter.title);
    return chapters;
  });
  if (throwOnError) return request;
  return request.catch(error => {
    console.error('Error getChaptersBySeries:', error);
    return [];
  });
};

// ---------------------------------------------------------------------------
// 9. CAPÍTULOS POR CATEGORÍA (fallback — pagina hasta 100 por página)
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// 10. POPULARES MUJERES POR VISITAS (semanal / mensual / histórico)
// ---------------------------------------------------------------------------
type PopularPeriod = 'weekly' | 'monthly' | 'historical';
type PopularAudience = 'women' | 'men';

interface PopularCacheEntry {
  data: MangaCapitulo[];
  expiresAt: number;
}

const POPULAR_CACHE_TTL = 5 * 60 * 1000;
const popularCache: Record<PopularAudience, Map<PopularPeriod, PopularCacheEntry>> = {
  women: new Map(),
  men: new Map(),
};
const popularRequests: Record<PopularAudience, Map<PopularPeriod, Promise<MangaCapitulo[]>>> = {
  women: new Map(),
  men: new Map(),
};

const getPopularByViews = async (
  audience: PopularAudience,
  period: PopularPeriod,
  forceRefresh: boolean,
): Promise<MangaCapitulo[]> => {
  const cached = popularCache[audience].get(period);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) return cached.data;

  const pending = popularRequests[audience].get(period);
  if (!forceRefresh && pending) return pending;

  const endpoint = audience === 'women' ? 'popular-women' : 'popular-men';
  const refreshQuery = forceRefresh ? `&refresh=1&t=${Date.now()}` : '';
  const request = fetchMangaList(`${MM_API}/${endpoint}?period=${period}${refreshQuery}`, {
    cache: forceRefresh ? 'no-store' : 'default',
  })
    .then((mapped) => {
      if (mapped.length > 0) {
        popularCache[audience].set(period, {
          data: mapped,
          expiresAt: Date.now() + POPULAR_CACHE_TTL,
        });
      }
      return mapped;
    })
    .finally(() => {
      if (popularRequests[audience].get(period) === request) {
        popularRequests[audience].delete(period);
      }
    });

  popularRequests[audience].set(period, request);
  return request;
};

export const getPopularWomenByViews = async (
  period: PopularPeriod = 'historical',
  forceRefresh = true,
  options: MangaListOptions = {},
): Promise<MangaCapitulo[]> => mangaListWithFallback(
  getPopularByViews('women', period, forceRefresh), options, 'getPopularWomenByViews',
);

export const getPopularMenByViews = async (
  period: PopularPeriod = 'historical',
  forceRefresh = true,
  options: MangaListOptions = {},
): Promise<MangaCapitulo[]> => mangaListWithFallback(
  getPopularByViews('men', period, forceRefresh), options, 'getPopularMenByViews',
);

// ---------------------------------------------------------------------------
// 11. ÚLTIMAS ACTUALIZACIONES MUJERES con datos de capítulo
// ---------------------------------------------------------------------------
export const getLatestWomenUpdates = (limit = 18, options: MangaListOptions = {}): Promise<MangaCapitulo[]> =>
  mangaListWithFallback(fetchMangaList(`${MM_API}/latest-women?limit=${limit}`), options, 'getLatestWomenUpdates');

export const getLatestMenUpdates = (limit = 18, options: MangaListOptions = {}): Promise<MangaCapitulo[]> =>
  mangaListWithFallback(fetchMangaList(`${MM_API}/latest-men?limit=${limit}`), options, 'getLatestMenUpdates');

// ---------------------------------------------------------------------------
// 13. MANGAS RELACIONADOS (por géneros + visitas)
// ---------------------------------------------------------------------------
export interface RelatedManga {
  id: number;
  titulo: string;
  portada: string;
  tipo: string;
  genres: string[];
  totalViews: number;
  sharedGenres: number;
  chapterCount?: number;
}

const relatedMangasCache = createPublicDataCache<RelatedManga[]>({
  ttlMs: 5 * 60 * 1000,
  maxEntries: 24,
  shouldCache: items => items.length > 0,
});

export const peekRelatedMangas = (mangaId: number | string, limit = 18): RelatedManga[] | undefined =>
  relatedMangasCache.peek(`${mangaId}:${limit}`);

export const getRelatedMangas = (mangaId: number | string, limit = 10): Promise<RelatedManga[]> => relatedMangasCache.load(`${mangaId}:${limit}`, async () => {
  try {
    const res = await fetchData(`${MM_API}/related/${mangaId}?limit=${limit}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data: any = await res.json();
    if (!data.success || !Array.isArray(data.mangas)) return [];
    const mangas = data.mangas as RelatedManga[];
    mangas.forEach(manga => rememberMangaTitle(manga.id, manga.titulo));
    return mangas;
  } catch (error) {
    console.error('Error getRelatedMangas:', error);
    return [];
  }
});

// ---------------------------------------------------------------------------
// 12. REGISTRAR VISITA A CAPÍTULO
// ---------------------------------------------------------------------------
export const trackChapterView = async (chapterId: number | string, mangaId: number | string): Promise<void> => {
  try {
    await fetch(`${MM_API}/track-view`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chapter_id: Number(chapterId), manga_id: Number(mangaId) }),
    });
  } catch { /* silent — no crítico */ }
};

// ---------------------------------------------------------------------------
// 7. BÚSQUEDA SOBRE EL CATÁLOGO DE SERIES
// ---------------------------------------------------------------------------
export const searchMangas = async (query: string): Promise<MangaCapitulo[]> => {
  const normalize = (value: string) => value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .trim();

  const normalizedQuery = normalize(query);
  if (!normalizedQuery) return [];

  const terms = normalizedQuery.split(/\s+/).filter(Boolean);
  const catalog = await getUltimosCapitulos();

  return catalog
    .map((manga) => {
      const title = normalize(manga.titulo);
      const searchableText = normalize([
        manga.titulo,
        manga.tipo,
        manga.genero,
        ...(manga.genres || []),
      ].filter(Boolean).join(' '));

      const matches = terms.every((term) => searchableText.includes(term));
      const rank = title.startsWith(normalizedQuery)
        ? 0
        : title.includes(normalizedQuery)
          ? 1
          : 2;

      return { manga, matches, rank };
    })
    .filter(({ matches }) => matches)
    .sort((a, b) => a.rank - b.rank || a.manga.titulo.localeCompare(b.manga.titulo, 'es'))
    .slice(0, 10)
    .map(({ manga }) => manga);
};
