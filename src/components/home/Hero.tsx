import { useState, useEffect, useCallback, useLayoutEffect, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import { Play, Loader2, Bookmark, Sparkles } from "lucide-react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { useHomeData } from '../../context/HomeDataContext';
import { useSavedMangas } from '../../hooks/useSavedMangas';
import type { MangaCapitulo } from '../../types/manga';
import { PaletteIcon } from '../manga/designIcons';
import { collectionBadge, type CollectionBadge } from '../../utils/womenBlackWhite';
import { toTitleCase } from '../../utils/titleCase';
import { useHomeBackdropTarget } from './HomePageFrame';
import '../../styles/home-hero.css';

interface Manga {
  id: number | string;
  title: string;
  coverImage: string;
  backgroundHero: string;
  tags: string[];
  description: string;
  type: string;
  coverBadge: CollectionBadge;
  isNew: boolean;
  totalViews: number;
  rawDate: string;
}

// 🧼 LIMPIADOR DE TÍTULOS (Seguridad Extra en Frontend)
const cleanTitle = (text: string) => {
    if (!text) return "";
    // Borra "Capítulo", "Chapter", "Volumen" y lo que siga
    return text.replace(/[-–]?\s*(Capitulo|Capítulo|Chapter|Volumen|Episodio)\s*\d+.*$/i, "").trim();
};

const isNewManga = (fecha: string) => {
  if (!fecha) return false;
  const diffDays = (Date.now() - new Date(fecha).getTime()) / (1000 * 60 * 60 * 24);
  return diffDays <= 90;
};

const formatViews = (n: number) => {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
};

const HeroViewsEyeIcon = ({ className }: { className?: string }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={className}>
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12 5C6.8 5 3.2 8.3 1.5 12C3.2 15.7 6.8 19 12 19C17.2 19 20.8 15.7 22.5 12C20.8 8.3 17.2 5 12 5ZM12 8A4 4 0 0 0 12 16A4 4 0 0 0 12 8Z"
      fill="currentColor"
    />
    <circle cx="12" cy="12" r="2" fill="currentColor" />
  </svg>
);

const heroTagClassName = "home-hero-tag shrink-0 whitespace-nowrap rounded-sm border border-white/20 bg-black px-2.5 py-1 text-[11px] font-bold tracking-wide text-white";

const coverPositions = [
  { offset: 0, y: -50, scale: 1 },
  { offset: 96, y: -50, scale: 0.85 },
  { offset: 177.5, y: -50, scale: 0.71 },
  { offset: 240, y: -50, scale: 0.5 },
];
const visibleCoverDistance = 2;

const FittingHeroTagRow = ({ tags }: { tags: string[] }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [visibleCount, setVisibleCount] = useState(tags.length);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const measureRow = measureRef.current;
    if (!container || !measureRow) return;

    let animationFrame = 0;
    const updateVisibleTags = () => {
      const availableWidth = container.clientWidth;
      const gap = Number.parseFloat(window.getComputedStyle(measureRow).columnGap) || 0;
      let occupiedWidth = 0;
      let nextVisibleCount = 0;

      for (const chip of Array.from(measureRow.children)) {
        const chipWidth = (chip as HTMLElement).getBoundingClientRect().width;
        const nextWidth = occupiedWidth + (nextVisibleCount > 0 ? gap : 0) + chipWidth;

        if (nextWidth > availableWidth + 0.5) break;

        occupiedWidth = nextWidth;
        nextVisibleCount += 1;
      }

      setVisibleCount(nextVisibleCount);
    };

    const scheduleMeasurement = () => {
      window.cancelAnimationFrame(animationFrame);
      animationFrame = window.requestAnimationFrame(updateVisibleTags);
    };

    const resizeObserver = new ResizeObserver(scheduleMeasurement);
    resizeObserver.observe(container);
    updateVisibleTags();
    void document.fonts?.ready.then(scheduleMeasurement);

    return () => {
      resizeObserver.disconnect();
      window.cancelAnimationFrame(animationFrame);
    };
  }, [tags]);

  return (
    <div ref={containerRef} className="relative w-full overflow-hidden">
      <div className="flex w-full flex-nowrap items-center justify-center gap-1.5">
        {tags.slice(0, visibleCount).map((tag, index) => (
          <span key={`${tag}-${index}`} className={heroTagClassName}>{toTitleCase(tag)}</span>
        ))}
      </div>

      <div ref={measureRef} aria-hidden="true" className="pointer-events-none invisible absolute left-0 top-0 flex w-max flex-nowrap items-center gap-1.5">
        {tags.map((tag, index) => (
          <span key={`${tag}-${index}`} className={heroTagClassName}>{toTitleCase(tag)}</span>
        ))}
      </div>
    </div>
  );
};

 
const formatHeroItems = (mangasWP: MangaCapitulo[]): Manga[] =>
  mangasWP
    .slice(0, 8)
    .map(item => {
      const tipoObra = item.tipo || "Manga";
      const genresList = item.genres?.length ? item.genres.map(String) : ["Romance"];
      // rawFecha = ISO date del servidor (antes del formateo a "22 abr")
      const rawDate = item.rawFecha || item.fecha || '';
      return {
        id: item.id,
        title: cleanTitle(item.titulo),
        coverImage: item.portada,
        backgroundHero: item.portada,
        tags: [tipoObra, ...genresList].slice(0, 4),
        description: item.descripcion || "Una historia increíble te espera...",
        type: tipoObra,
        coverBadge: collectionBadge(item),
        isNew: isNewManga(rawDate),
        totalViews: item.totalViews || 0,
        rawDate,
      };
    });

export default function Hero() {
  const { popularHistorical, isReady } = useHomeData();
  const items = useMemo(() => formatHeroItems(popularHistorical), [popularHistorical]);
  const loading = !isReady;
  const prefersReducedMotion = useReducedMotion();
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 1023px)').matches);
  const [isInView, setIsInView] = useState(true);
  const heroRef = useRef<HTMLDivElement>(null);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isPageVisible, setIsPageVisible] = useState<boolean>(true);

  const navigate = useNavigate();
  const { isSaved, toggle: toggleSaved } = useSavedMangas();
  const backdropTarget = useHomeBackdropTarget();

  const activeIndex = items.length > 0 ? currentIndex % items.length : 0;
  const activeItem = items[activeIndex];
  // Guardado real: mismo estado que la ficha y la página de guardados.
  const isBookmarked = activeItem ? isSaved(activeItem.id) : false;

  const handleBookmark = () => {
    if (activeItem) void toggleSaved(activeItem.id);
  };

  useEffect(() => {
    const handleVisibilityChange = () => setIsPageVisible(!document.hidden);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 1023px)');
    const update = () => setIsMobile(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const element = heroRef.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setIsInView(entry.isIntersecting));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // --- SLIDER LOGIC ---
  const nextSlide = useCallback(() => {
    if (items.length > 0) setCurrentIndex((prev) => (prev + 1) % items.length);
  }, [items.length]);

  const prevSlide = useCallback(() => {
    if (items.length > 0) setCurrentIndex((prev) => (prev - 1 + items.length) % items.length);
  }, [items.length]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.closest('input, textarea, select, [role="textbox"]'))) return;
      if (e.key === "ArrowLeft") prevSlide();
      if (e.key === "ArrowRight") nextSlide();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [nextSlide, prevSlide]);

  useEffect(() => {
    if ((!isMobile && isHovered) || isFocused || loading || items.length < 2 || !isPageVisible || !isInView || prefersReducedMotion) return;
    const timeout = window.setTimeout(nextSlide, 6000);
    return () => window.clearTimeout(timeout);
  }, [nextSlide, activeIndex, isMobile, isHovered, isFocused, loading, items.length, isPageVisible, isInView, prefersReducedMotion]);

  // --- RENDERIZADO ---

  const skeletonItem: Manga = {
    id: 'loading',
    title: '',
    coverImage: '',
    backgroundHero: '',
    tags: [],
    description: '',
    type: '',
    coverBadge: null,
    isNew: false,
    totalViews: 0,
    rawDate: '',
  };
  const getRelativeIndex = (index: number) => {
    if (items.length === 0) return 0;
    let delta = (index - activeIndex + items.length) % items.length;
    if (delta > items.length / 2) delta -= items.length;
    return delta;
  };

  const carouselSlides = loading
    ? [-2, -1, 0, 1, 2].map((relativeIndex, index) => ({
        item: { ...skeletonItem, id: `loading-${index}` },
        relativeIndex,
        itemIndex: -1,
      }))
    : items.map((item, index) => ({ item, relativeIndex: getRelativeIndex(index), itemIndex: index }))
        .filter(({ relativeIndex }) => Math.abs(relativeIndex) < coverPositions.length);

  if (!loading && items.length === 0) return null;

  const backdropContent = (
    <div className="home-hero-backdrop home-theme-backdrop-base absolute inset-0 z-0 bg-[#121212]">
      {isMobile || prefersReducedMotion ? (
        !loading && activeItem && <>
          <img src={activeItem.backgroundHero} alt="" decoding="async" className="home-hero-backdrop-image home-main-hero-backdrop-image home-theme-backdrop-image h-full w-full object-cover" />
          <div aria-hidden="true" className="home-hero-theme-scrim absolute inset-0" />
        </>
      ) : <AnimatePresence initial={false} mode="popLayout">
        {!loading && activeItem && (
          <motion.div key={activeItem.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45 }} className="absolute inset-0">
            <img src={activeItem.backgroundHero} alt="" decoding="async" className="home-hero-backdrop-image home-main-hero-backdrop-image home-theme-backdrop-image h-full w-full object-cover" />
            <div aria-hidden="true" className="home-hero-theme-scrim absolute inset-0" />
          </motion.div>
        )}
      </AnimatePresence>}
    </div>
  );

  return (
    <div
      ref={heroRef}
      className={`home-hero relative w-full overflow-hidden pb-3 text-white ${backdropTarget ? 'bg-transparent' : 'bg-[#121212]'}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setIsFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setIsFocused(false);
      }}
    >
      
      {/* BACKGROUND */}
      {backdropTarget ? createPortal(backdropContent, backdropTarget) : backdropContent}

      <div className="desktop-content-shell relative z-10 mx-auto flex w-full flex-col items-center gap-4 px-6 pt-20 sm:gap-6 lg:px-10 lg:pt-24">
        <div className="home-hero-cards w-full" role="group" aria-label="Portadas destacadas">
          {carouselSlides.map(({ item, relativeIndex, itemIndex }) => {
            const distance = Math.abs(relativeIndex);
            const isCenter = distance === 0;
            const isVisible = distance <= visibleCoverDistance;
            const side = Math.sign(relativeIndex);
            const position = coverPositions[distance];

            return (
              <motion.div
                key={item.id}
                data-position={relativeIndex}
                className="home-hero-cover-slide"
                style={{
                  zIndex: coverPositions.length - distance,
                  pointerEvents: isVisible ? undefined : 'none',
                }}
                initial={false}
                animate={{
                  x: `${side * position.offset}%`,
                  y: `${position.y}%`,
                  scale: position.scale,
                  opacity: isVisible ? 1 : 0,
                }}
                transition={prefersReducedMotion ? { duration: 0 } : {
                  duration: 0.54,
                  ease: [0.22, 1, 0.36, 1],
                }}
                aria-hidden={loading || !isVisible || undefined}
                inert={loading || !isVisible}
              >
                <button
                  type="button"
                  disabled={loading || !isVisible}
                  aria-current={isCenter && !loading ? 'true' : undefined}
                  aria-label={isCenter ? `Ver ficha de ${item.title}` : `Mostrar ${item.title}`}
                  className="home-hero-cover"
                  onClick={() => {
                    if (isCenter) navigate(`/manga/${item.id}`);
                    else setCurrentIndex(itemIndex);
                  }}
                >
                  {loading ? (
                    <Loader2 aria-hidden="true" className="mx-auto h-8 w-8 animate-spin text-white/20 motion-reduce:animate-none" />
                  ) : (
                    <>
                      <img
                        src={item.coverImage}
                        alt=""
                        decoding="async"
                        loading={isVisible ? undefined : 'lazy'}
                        fetchPriority={isCenter ? 'high' : 'low'}
                        className="h-full w-full object-cover"
                      />
                      {isCenter && <span className="home-hero-cover-caption">{item.type}</span>}
                    </>
                  )}
                </button>
              </motion.div>
            );
          })}
        </div>

        <div className="home-hero-info relative z-30 flex w-full max-w-4xl flex-col items-center gap-4">
          {loading ? (
             // SKELETON TEXTO
             <div className="flex w-full max-w-2xl animate-pulse flex-col items-center gap-4 motion-reduce:animate-none">
                <div className="h-6 w-24 bg-white/10 rounded skew-x-[-12deg]"></div>
                <div className="h-12 w-3/4 bg-white/10 rounded"></div>
                <div className="flex gap-2"><div className="h-6 w-16 bg-white/10 rounded"></div><div className="h-6 w-16 bg-white/10 rounded"></div></div>
                <div className="h-24 w-full bg-white/10 rounded"></div>
                <div className="flex gap-4"><div className="h-12 w-32 bg-white/10 rounded skew-x-[-20deg]"></div></div>
             </div>
          ) : (
            <>
              <div className="flex w-full flex-col items-center gap-2.5">
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <div className="home-hero-primary-tag flex h-6 w-fit items-center bg-[#FF008C] px-2.5 font-montserrat text-[11px] font-black uppercase leading-none tracking-widest text-white transform -skew-x-12">
                      {activeItem?.type}
                    </div>
                    {activeItem?.coverBadge === 'bn' ? (
                      <div className="flex h-6 w-fit items-center bg-zinc-100 px-2.5 font-montserrat text-[11px] font-bold leading-none tracking-wide text-black transform -skew-x-12">
                        B&amp;N
                      </div>
                    ) : activeItem?.coverBadge === 'hot' ? (
                      <div className="flex h-6 w-fit items-center bg-red-600 px-2.5 font-montserrat text-[11px] font-bold leading-none tracking-wide text-white transform -skew-x-12">
                        Hot
                      </div>
                    ) : (
                      <div className="home-hero-color-tag flex h-6 w-fit items-center gap-1 bg-mukai-purple px-2.5 font-montserrat text-[11px] font-black uppercase leading-none tracking-widest text-white transform -skew-x-12">
                        <PaletteIcon size={16} className="shrink-0 [&>path]:stroke-current [&>path]:[stroke-width:0.45]" />
                        <span>Color</span>
                      </div>
                    )}
                    {activeItem?.isNew && (
                      <div className="flex h-6 items-center gap-1 bg-white px-2 text-[10px] font-black uppercase leading-none tracking-widest text-black transform -skew-x-12">
                        <Sparkles size={10} fill="currentColor" /> NUEVO
                      </div>
                    )}
                    {(activeItem?.totalViews ?? 0) > 0 && (
                      <div className="home-hero-chip-muted home-theme-panel flex h-6 w-fit items-center gap-1.5 border border-white/20 bg-white/10 px-2.5 font-montserrat text-[13px] font-bold uppercase leading-none tracking-wider text-white transform -skew-x-12">
                        <HeroViewsEyeIcon className="h-[18px] w-[18px] shrink-0" />
                        <span>{formatViews(activeItem!.totalViews)}</span>
                      </div>
                    )}
                  </div>
                  <h2 className="home-hero-heading home-theme-title audiowide-library line-clamp-2 min-h-[2em] text-center text-3xl font-normal not-italic leading-tight tracking-[0.025em] text-white drop-shadow-lg sm:text-4xl lg:text-[40px]">
                    {activeItem?.title ? toTitleCase(activeItem.title) : ''}
                  </h2>
              </div>

              <div className="w-full">
                <FittingHeroTagRow tags={activeItem?.tags || []} />
              </div>

              <div className="home-hero-description-panel relative grid w-full max-w-2xl place-items-center rounded-lg border border-white/5 bg-white/[0.03] px-5 py-3.5 backdrop-blur-md sm:px-6">
                <p className="home-hero-description line-clamp-5 text-center text-sm font-medium leading-relaxed text-white lg:line-clamp-4 lg:text-base">
                  {activeItem?.description}
                </p>
              </div>

              <div className="grid w-full max-w-[332px] grid-cols-2 gap-4 font-montserrat">
                <button onClick={() => activeItem && navigate(`/manga/${activeItem.id}`)} className="home-hero-cta flex h-[45px] w-full -skew-x-[20deg] items-center justify-center border-2 border-[#FF008C] bg-[#FF008C] px-4 font-montserrat shadow-[0_12px_16px_-8px_rgba(0,0,0,0.32)] transition-transform duration-200 ease-out hover:scale-[1.03] active:scale-95">
                  <div className="flex skew-x-[20deg] items-center gap-2 whitespace-nowrap font-montserrat text-xs font-black uppercase tracking-widest text-white">
                    <Play size={16} fill="currentColor" /> <span>Leer Ahora</span>
                  </div>
                </button>
                <button onClick={handleBookmark} className={`home-hero-cta home-theme-button-outline flex h-[45px] w-full -skew-x-[20deg] items-center justify-center border px-4 font-montserrat shadow-[0_12px_16px_-8px_rgba(0,0,0,0.32)] transition-transform duration-200 ease-out hover:scale-[1.03] active:scale-95 ${isBookmarked ? 'bg-[#141416] border-white/40 text-white' : 'bg-[#141416] border-white/10 text-white'}`}>
                  <div className="flex skew-x-[20deg] items-center gap-2 whitespace-nowrap font-montserrat text-xs font-black uppercase tracking-widest">
                    <Bookmark size={16} fill={isBookmarked ? "currentColor" : "none"} /> <span>{isBookmarked ? "Guardado" : "Guardar"}</span>
                  </div>
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {!loading && items.length > 1 && (
        <div className="relative z-20 mx-auto mt-7 flex w-fit gap-2">
          {items.map((item, index) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Mostrar portada ${index + 1}`}
              aria-current={index === activeIndex ? 'true' : undefined}
              onClick={() => setCurrentIndex(index)}
              className="flex h-6 min-w-6 items-center justify-center"
            >
              <span aria-hidden="true" className={`h-1.5 -skew-x-12 transition-all duration-500 motion-reduce:transition-none ${index === activeIndex ? 'w-10 bg-[#FF008C]' : 'w-4 bg-neutral-500 hover:bg-neutral-400'}`} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
