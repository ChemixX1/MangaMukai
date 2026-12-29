import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import type { MangaCapitulo } from '../types/manga';
import {
  getPopularWomenByViews,
  getPopularMenByViews,
  getLatestWomenUpdates,
  getLatestMenUpdates,
  getNewReleases,
  MANGA_OUTAGE_RETRY_MS,
} from '../services/mangaService';
import { preloadImages } from '../utils/preloadImages';
import { seedSharedAuthCovers } from '../utils/authCoverCache';
import { fetchHomeBanners, getCachedHomeBanners, type HomeBanner } from '../services/bannerService';
import { blockBackgroundTasks } from '../utils/backgroundTasks';

export const HomeStage = {
  Pending: 0,
  Hero: 1,
  Popular: 2,
  Latest: 3,
  News: 4,
  Youth: 5,
  YouthNews: 6,
  Releases: 7,
} as const;
export type HomeStage = (typeof HomeStage)[keyof typeof HomeStage];

interface HomeData {
  popularWeekly: MangaCapitulo[];
  popularMenWeekly: MangaCapitulo[];
  popularHistorical: MangaCapitulo[];
  popularMenHistorical: MangaCapitulo[];
  latestWomen: MangaCapitulo[];
  latestMen: MangaCapitulo[];
  newReleases: MangaCapitulo[];
  isReady: boolean;
  stage?: HomeStage;
  newsBanners?: HomeBanner[];
  youthBanners?: HomeBanner[];
}

type HomeDataPayload = Omit<HomeData, 'isReady' | 'stage' | 'newsBanners' | 'youthBanners'>;
type HomeDataKey = keyof HomeDataPayload;

const HOME_LOADING_EVENT = 'mangamukai:home-loading';
const HOME_REQUEST_COUNT = 7;
const REQUIRE_HOME_DATA = { throwOnError: true };

class HomeDataUnavailableError extends Error {}

let cachedHomeData: HomeDataPayload | null = null;
let pendingHomeData: Promise<HomeDataPayload> | null = null;

const listLoaders: Record<HomeDataKey, () => Promise<MangaCapitulo[]>> = {
  popularHistorical: async () => (await getPopularWomenByViews('historical', false, REQUIRE_HOME_DATA)).slice(0, 12),
  popularWeekly: async () => (await getPopularWomenByViews('weekly', false, REQUIRE_HOME_DATA)).slice(0, 12),
  latestWomen: () => getLatestWomenUpdates(72, REQUIRE_HOME_DATA),
  latestMen: () => getLatestMenUpdates(72, REQUIRE_HOME_DATA),
  popularMenWeekly: async () => (await getPopularMenByViews('weekly', false, REQUIRE_HOME_DATA)).slice(0, 12),
  popularMenHistorical: async () => (await getPopularMenByViews('historical', false, REQUIRE_HOME_DATA)).slice(0, 12),
  newReleases: () => getNewReleases(REQUIRE_HOME_DATA),
};
const cachedLists: Partial<HomeDataPayload> = {};
const pendingLists = new Map<HomeDataKey, Promise<MangaCapitulo[]>>();

const loadList = (key: HomeDataKey) => {
  const cached = cachedLists[key];
  if (cached) return Promise.resolve(cached);
  const pending = pendingLists.get(key);
  if (pending) return pending;
  const request = listLoaders[key]().then((list) => {
    cachedLists[key] = list;
    return list;
  }).finally(() => pendingLists.delete(key));
  pendingLists.set(key, request);
  return request;
};

const emitLoadingProgress = (progress: number, complete = false) => {
  window.dispatchEvent(new CustomEvent(HOME_LOADING_EVENT, {
    detail: { progress, complete },
  }));
};

/**
 * Solo se espera a las portadas que se ven sin desplazar la página. Antes se
 * descargaban y decodificaban las ~32 antes de levantar el loader, así que la
 * pantalla de carga duraba lo que tardaba la última imagen del carrusel; el
 * resto sigue precargándose, pero ya con la página a la vista.
 */
const ABOVE_THE_FOLD_COVERS = 8;

const preloadCriticalImages = async (payload: HomeDataPayload) => {
  const criticalMangas = [
    ...payload.popularWeekly,
    ...payload.popularMenWeekly,
    ...payload.popularHistorical.slice(0, 3),
    ...payload.popularMenHistorical.slice(0, 2),
    ...payload.latestWomen.slice(0, 2),
    ...payload.latestMen.slice(0, 2),
    ...payload.newReleases.slice(0, 1),
  ];
  const authCovers = seedSharedAuthCovers(criticalMangas);
  const sources = authCovers.map(cover => cover.src);

  await preloadImages(sources.slice(0, ABOVE_THE_FOLD_COVERS));
  void preloadImages(sources.slice(ABOVE_THE_FOLD_COVERS));
};

const loadHomeData = (): Promise<HomeDataPayload> => {
  if (cachedHomeData) return Promise.resolve(cachedHomeData);
  if (pendingHomeData) return pendingHomeData;

  let completedRequests = 0;
  const track = async <T,>(request: Promise<T>): Promise<T> => {
    try {
      return await request;
    } finally {
      completedRequests += 1;
      emitLoadingProgress(8 + Math.round((completedRequests / HOME_REQUEST_COUNT) * 80));
    }
  };

  pendingHomeData = Promise.allSettled([
    track(loadList('popularWeekly')),
    track(loadList('popularMenWeekly')),
    track(loadList('popularHistorical')),
    track(loadList('popularMenHistorical')),
    track(loadList('latestWomen')),
    track(loadList('latestMen')),
    track(loadList('newReleases')),
  ]).then((results) => {
    const hasFailure = results.some(result => result.status === 'rejected');
    const lists = results.map(result => result.status === 'fulfilled' ? result.value : []);
    if (hasFailure && lists.every(list => list.length === 0)) {
      throw new HomeDataUnavailableError('No se pudieron cargar los mangas de la portada');
    }

    const [popularWomenWeekly, popularMenWeekly, popularWomen, popularMen, latestWomen, latestMen, newReleases] = lists;
    const payload = {
      popularWeekly: popularWomenWeekly,
      popularMenWeekly: popularMenWeekly,
      popularHistorical: popularWomen,
      popularMenHistorical: popularMen,
      latestWomen,
      latestMen,
      newReleases,
    };
    if (!hasFailure) cachedHomeData = payload;
    return payload;
  }).finally(() => {
    pendingHomeData = null;
  });

  return pendingHomeData;
};

const HomeDataContext = createContext<HomeData>({
  popularWeekly: [],
  popularMenWeekly: [],
  popularHistorical: [],
  popularMenHistorical: [],
  latestWomen: [],
  latestMen: [],
  newReleases: [],
  isReady: false,
});

export const useHomeData = () => useContext(HomeDataContext);

const EMPTY_HOME_DATA: HomeData = {
  popularWeekly: [],
  popularMenWeekly: [],
  popularHistorical: [],
  popularMenHistorical: [],
  latestWomen: [],
  latestMen: [],
  newReleases: [],
  isReady: false,
};

const FullHomeDataProvider = ({ children }: { children: ReactNode }) => {
  /* Al volver a la portada desde otra página el proveedor se monta de nuevo. Si
     ya hay datos cargados se arranca con ellos, así los listados se pintan en el
     primer fotograma en vez de vaciarse y rellenarse otra vez. */
  const [data, setData] = useState<HomeData>(
    () => (cachedHomeData ? { ...cachedHomeData, isReady: true } : EMPTY_HOME_DATA),
  );

  useEffect(() => {
    let cancelled = false;
    let retryTimer: number | undefined;

    const load = async () => {
      emitLoadingProgress(cachedHomeData ? 100 : 8);
      try {
        const payload = await loadHomeData();
        if (cancelled) return;
        emitLoadingProgress(92);
        await preloadCriticalImages(payload).catch((error) => console.error('Error al precargar portadas:', error));
        if (cancelled) return;
        setData((current) => (current.isReady && current.popularWeekly === payload.popularWeekly
          ? current
          : { ...payload, isReady: true }));
        window.requestAnimationFrame(() => {
          if (!cancelled) emitLoadingProgress(100, true);
        });
      } catch (error) {
        if (cancelled) return;
        if (error instanceof HomeDataUnavailableError) {
          retryTimer = window.setTimeout(load, MANGA_OUTAGE_RETRY_MS);
        } else {
          console.error('Error al cargar la portada:', error);
        }
        setData(prev => ({ ...prev, isReady: true }));
        emitLoadingProgress(100, true);
      }
    };

    void load();
    return () => {
      cancelled = true;
      window.clearTimeout(retryTimer);
    };
  }, []);

  return <HomeDataContext.Provider value={data}>{children}</HomeDataContext.Provider>;
};

const getCachedProgressiveData = (): HomeData => {
  const newsBanners = getCachedHomeBanners('home') ?? undefined;
  const youthBanners = getCachedHomeBanners('youth') ?? undefined;
  const milestones = [
    cachedLists.popularHistorical,
    cachedLists.popularWeekly,
    cachedLists.latestWomen,
    newsBanners,
    cachedLists.latestMen && cachedLists.popularMenWeekly && cachedLists.popularMenHistorical,
    youthBanners,
    cachedLists.newReleases,
  ];
  const firstMissing = milestones.findIndex((entry) => entry === undefined);
  const stage = firstMissing === -1 ? HomeStage.Releases : Object.values(HomeStage)[firstMissing];
  return { ...EMPTY_HOME_DATA, ...cachedLists, stage, isReady: stage >= HomeStage.Hero, newsBanners, youthBanners };
};

const ProgressiveHomeDataProvider = ({ children }: { children: ReactNode }) => {
  const [data, setData] = useState(getCachedProgressiveData);

  useEffect(() => {
    let cancelled = false;
    let retryTimer: number | undefined;
    let releaseBackground = () => {};

    const publish = (stage: HomeStage, patch: Partial<HomeData>) => {
      if (cancelled) return;
      setData((current) => ({
        ...current,
        ...patch,
        stage: current.stage !== undefined && current.stage > stage ? current.stage : stage,
        isReady: true,
      }));
    };

    const load = async () => {
      let hasFailure = false;
      let hasMangas = false;
      const read = async (key: HomeDataKey) => {
        try {
          const list = await loadList(key);
          hasMangas ||= list.length > 0;
          return list;
        } catch {
          hasFailure = true;
          return [];
        }
      };

      releaseBackground = blockBackgroundTasks();
      const initial = getCachedProgressiveData();
      emitLoadingProgress(initial.isReady ? 100 : 8, initial.isReady);

      // Las tres consultas visibles comparten la espera de red. Cada sección
      // se habilita en su orden visual aunque su respuesta llegue antes.
      const heroRequest = read('popularHistorical');
      const popularRequest = read('popularWeekly');
      const latestRequest = read('latestWomen');

      const popularHistorical = await heroRequest;
      if (cancelled) return;
      publish(HomeStage.Hero, { popularHistorical });
      emitLoadingProgress(100, true);

      const popularWeekly = await popularRequest;
      if (cancelled) return;
      publish(HomeStage.Popular, { popularWeekly });

      const latestWomen = await latestRequest;
      if (cancelled) return;
      publish(HomeStage.Latest, { latestWomen });
      seedSharedAuthCovers([...popularHistorical, ...popularWeekly, ...latestWomen]);
      releaseBackground();

      const newsBanners = initial.newsBanners ?? await fetchHomeBanners('home');
      if (cancelled) return;
      publish(HomeStage.News, { newsBanners });

      const [latestMen, popularMenWeekly, popularMenHistorical] = await Promise.all([
        read('latestMen'), read('popularMenWeekly'), read('popularMenHistorical'),
      ]);
      if (cancelled) return;
      publish(HomeStage.Youth, { latestMen, popularMenWeekly, popularMenHistorical });

      const youthBanners = initial.youthBanners ?? await fetchHomeBanners('youth');
      if (cancelled) return;
      publish(HomeStage.YouthNews, { youthBanners });

      const newReleases = await read('newReleases');
      if (cancelled) return;
      publish(HomeStage.Releases, { newReleases });
      seedSharedAuthCovers([...popularHistorical, ...popularWeekly, ...popularMenWeekly, ...latestWomen, ...latestMen]);

      if (hasFailure && !hasMangas) {
        retryTimer = window.setTimeout(() => { void load(); }, MANGA_OUTAGE_RETRY_MS);
      }
    };

    void load();
    return () => {
      cancelled = true;
      releaseBackground();
      window.clearTimeout(retryTimer);
    };
  }, []);

  return <HomeDataContext.Provider value={data}>{children}</HomeDataContext.Provider>;
};

export const HomeDataProvider = ({ children, progressive = false }: { children: ReactNode; progressive?: boolean }) => {
  const Provider = progressive ? ProgressiveHomeDataProvider : FullHomeDataProvider;
  return <Provider>{children}</Provider>;
};
