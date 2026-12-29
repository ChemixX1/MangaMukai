import { useState, useEffect, useRef } from "react";
import { Crown, BookOpen } from "lucide-react";
import { Link } from "react-router-dom";
import { getPopularWomenByViews, getUltimosCapitulos } from '../../services/mangaService';
import { useHomeData } from '../../context/HomeDataContext';
import { MangaMetaBar } from '../common';
import { preloadImages } from '../../utils/preloadImages';
import { whenIdle } from '../../utils/whenIdle';
import type { MangaCapitulo } from '../../types/manga';
import { HomeMangaCardTitle, HomeMangaRating, HomeMangaTypeBadge } from './HomeMangaCardDetails';
import { RANKING_PERIODS, RankingPeriodFilter, type RankingPeriod } from './RankingPeriodFilter';

// --- FUNCIONES DE ESTILO ---

const timeAgo = (dateString: string) => {
    const now = new Date();
    const past = new Date(dateString);
    if (!dateString || Number.isNaN(past.getTime())) return "—";
    const diffTime = Math.abs(now.getTime() - past.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
    
    if (diffDays <= 2) return "New";
    if (diffDays >= 30) {
        const months = Math.floor(diffDays / 30);
        return `${String(months).padStart(2, "0")}M`;
    }
    return `${diffDays}D`;
};

interface CarouselManga {
  id: string | number;
  /** Serie a la que pertenece: evita que el mismo manga entre dos veces. */
  seriesKey: string;
  title: string;
  coverImage: string;
  chapterNum: string | number;
  isFree: boolean;
  date: string;
  type: string;
}

 
const formatPopularItems = (mangasWP: any[]): CarouselManga[] =>
  mangasWP
    .slice(0, 12)
    .map(manga => {
      // capitulosRecientes[0] = capítulo más popular (desde /popular-women)
      // o primer capítulo (desde el respaldo de biblioteca)
      const popularChapter = manga.capitulosRecientes?.[0];
      const rawDate = popularChapter?.fecha || manga.rawFecha || manga.fecha;
      return {
        id: manga.id,
        seriesKey: String(manga.eroSeri || manga.id),
        title: manga.titulo,
        coverImage: manga.portada,
        chapterNum: popularChapter ? popularChapter.numero : "—",
        isFree: popularChapter ? popularChapter.esGratis : true,
        date: timeAgo(rawDate),
        type: manga.tipo || "Manga",
      };
    });

const mergePopularItems = (...groups: CarouselManga[][]): CarouselManga[] => {
  const seen = new Set<string>();
  const merged: CarouselManga[] = [];
  for (const group of groups) {
    for (const manga of group) {
      const key = manga.seriesKey;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(manga);
      if (merged.length === 12) return merged;
    }
  }
  return merged;
};

interface PopularCarouselProps {
  /**
   * Filtra los mangas antes de armar el carrusel. Se espera una función estable
   * (definida a nivel de módulo): el efecto no la lleva en las dependencias.
   */
  filterMangas?: (items: MangaCapitulo[]) => MangaCapitulo[];
  homePeriodFilter?: boolean;
}

export const PopularCarousel = ({ filterMangas, homePeriodFilter = false }: PopularCarouselProps = {}) => {
  const { popularWeekly, popularHistorical, latestWomen, isReady } = useHomeData();
  const [items, setItems] = useState<CarouselManga[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterLoading, setFilterLoading] = useState(false);
  const [isTouchPaused, setIsTouchPaused] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);
  const sequenceRef = useRef<HTMLDivElement>(null);
  // Con pocos mangas la cinta no da la vuelta: se muestran una sola vez y
  // quietos, en vez de repetir la misma portada para rellenar el ancho.
  const [fillsViewport, setFillsViewport] = useState(true);

  const [activeFilter, setActiveFilter] = useState<RankingPeriod>('Semanal');

  /* La pestaña "Mensual" solo hace falta si el usuario la pulsa: se adelanta en
     un hueco libre para no robarle ancho de banda al carrusel que ya está a la vista. */
  useEffect(() => {
    if (!isReady) return;
    return whenIdle(() => {
      void (async () => {
        const monthly = await getPopularWomenByViews('monthly', false);
        await preloadImages(monthly.slice(0, 12).map(manga => manga.portada));
      })();
    });
  }, [isReady]);

  useEffect(() => {
    if (!isReady) return;
    let cancelled = false;

    const fetchPopularMangas = async () => {
      try {
        if (items.length > 0) {
          setFilterLoading(true);
        } else {
          setLoading(true);
        }
        const period = activeFilter === 'Semanal' ? 'weekly' : activeFilter === 'Mensual' ? 'monthly' : 'historical';
        const contextualMangas = activeFilter === 'Semanal'
          ? popularWeekly
          : activeFilter === 'Histórico'
            ? popularHistorical
            : [];
        const mangasWP = contextualMangas.length > 0
          ? contextualMangas
          : await getPopularWomenByViews(period, false);
        const applyFilter = filterMangas ?? ((list: MangaCapitulo[]) => list);
        let nextItems = mergePopularItems(
          formatPopularItems(applyFilter(mangasWP)),
          formatPopularItems(applyFilter(popularHistorical)),
          formatPopularItems(applyFilter(latestWomen)),
        );

        if (nextItems.length === 0) {
          // Sin resultados en los rankings: se recurre a la biblioteca completa con el mismo filtro.
          nextItems = formatPopularItems(applyFilter(await getUltimosCapitulos()));
        }

        if (nextItems.length > 0) {
          // Solo las primeras tarjetas entran en pantalla; el resto va con
          // `loading="lazy"` y no debe retrasar la aparición de la cinta.
          await preloadImages(nextItems.slice(0, 5).map(manga => manga.coverImage));
          void preloadImages(nextItems.slice(5).map(manga => manga.coverImage));
        }
        if (cancelled) return;
        if (nextItems.length > 0) {
          setItems(nextItems);
        } else {
          setItems(previous => previous.length > 0 ? previous : []);
        }
      } catch (err) {
        console.error("Error cargando populares:", err);
      } finally {
        if (!cancelled) {
          setLoading(false);
          setFilterLoading(false);
        }
      }
    };
    void fetchPopularMangas();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFilter, isReady, popularWeekly.length, popularHistorical.length, latestWomen.length]);

  useEffect(() => {
    const measure = () => {
      const viewport = viewportRef.current;
      const sequence = sequenceRef.current;
      // Sin medidas fiables se decide por cantidad: con menos de 8 portadas la
      // cinta nunca llena el ancho en escritorio.
      if (!viewport || !sequence || sequence.scrollWidth === 0) {
        setFillsViewport(items.length >= 8);
        return;
      }
      setFillsViewport(sequence.scrollWidth >= viewport.clientWidth);
    };

    measure();
    // Segunda pasada por si las tarjetas terminan de asentar su ancho.
    const timer = window.setTimeout(measure, 300);
    window.addEventListener('resize', measure);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', measure);
    };
  }, [items]);

  // La carga inicial queda cubierta por GlobalLoader y no dibuja moldes vacíos.
  const showSkeleton = loading && items.length === 0;
  // Cada manga aparece una sola vez por pasada; el bucle infinito lo da la
  // segunda copia de la secuencia, no repetir títulos dentro de la lista.
  const marqueeItems = items;

  return (
    <section className="home-popular relative w-full pb-0 group/section mt-0" aria-busy={filterLoading || showSkeleton}>
      <style>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }

        /* Efecto Shine */
        .shine-effect::after {
            content: '';
            position: absolute;
            top: 0;
            left: -100%;
            width: 50%;
            height: 100%;
            background: linear-gradient(to right, transparent, rgba(255,255,255,0.2), transparent);
            transform: skewX(-25deg);
            transition: 0.5s;
            pointer-events: none;
            z-index: 40;
        }
        .group:hover .shine-effect::after {
            left: 150%;
            transition: 0.7s;
        }
      `}</style>

      <div className="desktop-content-shell home-popular-shell relative z-20 mx-auto w-full max-w-[1600px] px-4 sm:px-5 lg:px-8">
        
        {/* CABECERA */}
        <div className="mb-7 flex flex-col items-center justify-between gap-6 px-2 md:mb-8 md:flex-row md:items-center md:px-4 lg:px-6">
          <div className="flex items-center gap-3">
              <h2 className="home-theme-title font-montserrat text-2xl md:text-4xl font-[900] text-white uppercase italic leading-none tracking-tighter flex items-center gap-3">
                  <span className="text-[#FF008C] shrink-0">
                    <svg aria-hidden="true" width="40" height="48" viewBox="6 0 63 75" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-10 w-auto md:h-12">
                      <path d="M23.8525 75C8.48619 66.3396 4.44056 58.1424 6.75356 46.9468C8.46112 38.6798 14.0524 31.9539 14.5886 23.7028C16.977 28.0493 17.975 31.1835 18.2419 35.7256C25.8383 26.4184 30.8582 13.5341 31.1554 0C31.1554 0 50.9414 11.6256 52.2397 29.1863C53.943 25.5667 54.8004 19.818 53.0971 16.0923C58.2069 19.8182 88.1154 52.8946 49.046 75C56.3914 60.6976 50.941 41.3993 38.1873 32.4864C39.0391 36.3188 37.5457 50.6127 31.9034 56.8936C33.4668 46.3988 30.4159 41.9612 30.4159 41.9612C30.4159 41.9612 29.3688 47.8396 25.3061 53.7777C21.5961 59.2004 19.0254 64.9557 23.8525 75Z" fill="currentColor" />
                    </svg>
                  </span>
                  <span>
                    MANGAS <span className="text-[#FF008C]">POPULARES</span>
                  </span>
              </h2>
          </div>

          {homePeriodFilter ? (
            <RankingPeriodFilter value={activeFilter} onChange={setActiveFilter} />
          ) : (
            <div className="home-theme-surface flex bg-[#0f1115] p-1 rounded-lg border border-white/10 w-full sm:w-auto">
                {RANKING_PERIODS.map((filter) => (
                <button
                    key={filter}
                    onClick={() => setActiveFilter(filter)}
                    data-active={activeFilter === filter}
                    className={`home-theme-tab-button flex-1 sm:flex-none px-5 py-2 text-[11px] font-black uppercase tracking-wider rounded-md transition-all duration-300
                    ${activeFilter === filter ? "bg-[#FF4D88] text-white" : "text-gray-500 hover:text-white hover:bg-white/5"}
                    `}
                >
                    {filter}
                </button>
                ))}
            </div>
          )}
        </div>
      </div>

      {/* SLIDER — corte a todo el ancho de la pantalla */}
      <div className="relative z-20 min-h-[300px] w-full">
            {!showSkeleton && (
            <div
              ref={viewportRef}
              className="w-full touch-pan-y overflow-hidden py-4"
              aria-label="Mangas populares en movimiento continuo"
              onTouchStart={() => setIsTouchPaused(true)}
              onTouchEnd={() => setIsTouchPaused(false)}
              onTouchCancel={() => setIsTouchPaused(false)}
            >
                    <div
                      className="home-popular-marquee-track"
                      style={{
                        ...(isTouchPaused ? { animationPlayState: 'paused' } : null),
                        ...(fillsViewport ? null : { animation: 'none' }),
                      }}
                    >
                        {items.length > 0 ? (
                          (fillsViewport ? [0, 1] : [0]).map((copyIndex) => (
                            <div
                              key={`popular-sequence-${copyIndex}`}
                              ref={copyIndex === 0 ? sequenceRef : undefined}
                              className="home-popular-marquee-sequence"
                              aria-hidden={copyIndex === 1 ? true : undefined}
                            >
                            {marqueeItems.map((manga, index) => {
                            const rank = (index % items.length) + 1;
                            
                            // Configuración de colores
                            let rankConfig = {
                                text: "text-white", 
                                accent: "text-[#FF4D88]", 
                                glow: "group-hover/card:shadow-[#FF4D88]/30 group-hover/card:ring-[#FF4D88]/50",
                                titleHover: "group-hover/card:text-[#FF4D88]"
                            };

                            if (rank === 1) { 
                                rankConfig = { text: "text-yellow-500", accent: "text-yellow-500", glow: "group-hover/card:shadow-yellow-500/30 group-hover/card:ring-yellow-500/50", titleHover: "group-hover/card:text-yellow-500" };
                            } else if (rank === 2) { 
                                rankConfig = { text: "text-gray-300", accent: "text-gray-300", glow: "group-hover/card:shadow-gray-300/30 group-hover/card:ring-gray-300/50", titleHover: "group-hover/card:text-gray-300" };
                            } else if (rank === 3) { 
                                rankConfig = { text: "text-orange-500", accent: "text-orange-500", glow: "group-hover/card:shadow-orange-500/30 group-hover/card:ring-orange-500/50", titleHover: "group-hover/card:text-orange-500" };
                            }

                            return (
                            <div 
                                key={`${copyIndex}-${manga.id}-${index}`} 
                                className="home-popular-marquee-card"
                            >
                                <Link 
                                    to={`/manga/${manga.id}`} 
                                    tabIndex={copyIndex === 1 ? -1 : undefined}
                                    className={`
                                        home-popular-card home-theme-surface
                                        group/card h-full transition-all duration-300
                                        flex flex-col relative rounded-xl overflow-hidden
                                        bg-[#0f1115] ring-1 ring-white/10 shadow-lg
                                        group-hover/card:-translate-y-1
                                        ${rankConfig.glow}
                                    `}
                                >
                                    {/* IMAGEN + SHINE */}
                                    <div className="relative aspect-[3/4.2] w-full overflow-hidden transition-all duration-300 shine-effect">
                                            <img src={manga.coverImage} alt={`Portada del manga ${manga.title}`} className="w-full h-full object-cover transition-transform duration-500 group-hover/card:scale-105" loading="lazy" />
                                            
                                            <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-black/40 to-transparent z-10" />
                                            
                                            {/* La fila de insignias pasa arriba cuando la portada es demasiado estrecha. */}
                                            <div className="pointer-events-none absolute inset-x-0 -bottom-2 z-20 flex flex-wrap-reverse items-start gap-x-0.5">
                                                <span className={`home-popular-rank -ml-3 -mt-3.5 select-none font-montserrat text-[82px] font-[900] italic leading-none tracking-tighter drop-shadow-[4px_4px_0px_rgba(0,0,0,0.5)] md:-ml-3.5 md:text-[100px] ${rankConfig.text}`}>{rank}</span>
                                                <div className="mb-4 ml-auto mr-1.5 flex items-center gap-2">
                                                    <HomeMangaRating variant="popular" />
                                                    <HomeMangaTypeBadge type={manga.type} variant="popular" />
                                                </div>
                                            </div>

                                            {/* CORONA */}
                                            {rank === 1 && (
                                                <div className="absolute top-2 right-2 bg-yellow-500 text-white p-1.5 rounded-md shadow-lg z-30 animate-bounce">
                                                    <Crown size={12} fill="currentColor" />
                                                </div>
                                            )}
                                    </div>

                                    <HomeMangaCardTitle title={manga.title} hoverClassName={rankConfig.titleHover} />

                                    <MangaMetaBar
                                      chapter={manga.chapterNum}
                                      isFree={manga.isFree}
                                      date={manga.date}
                                      accentClassName={rankConfig.accent}
                                      weightClassName="font-extrabold"
                                      className="min-h-[50px] px-1.5 py-3.5 font-montserrat md:px-1.5"
                                    />
                                </Link>
                            </div>
                            );
                            })}
                            </div>
                          ))
                        ) : (
                            <div className="w-full h-[300px] flex flex-col items-center justify-center text-white/40 col-span-full mx-auto">
                                <BookOpen size={40} className="mb-2 opacity-50" />
                                <p className="text-sm font-bold uppercase tracking-wider">No hay resultados esta semana</p>
                            </div>
                        )}
                    </div>
            </div>
            )}
      </div>
    </section>
  );
};
