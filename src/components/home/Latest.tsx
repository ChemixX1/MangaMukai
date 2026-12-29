import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useHomeData } from '../../context/HomeDataContext';
import { openSearchPanel } from '../../hooks/useSearchTerm';
import { MangaMetaBar } from '../common';
import { ViewAllIcon } from '../ui/icons';
import { HomeMangaCardTitle, HomeMangaOngoingBadge, HomeMangaTypeBadge } from './HomeMangaCardDetails';
import { HomePagination } from './HomePagination';
import { useChapterAccess } from '../../hooks/useChapterAccess';

const ITEMS_PER_PAGE = 18;

// Función auxiliar para calcular "hace X días"
const timeAgo = (dateString: string) => {
    const now = new Date();
    const past = new Date(dateString);
    if (!dateString || Number.isNaN(past.getTime())) return "—";
    const diffTime = Math.abs(now.getTime() - past.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
    
    if (diffDays <= 2) return "New"; 
    return `${diffDays}d`;
};

/**
 * Los listados marcan las series que aún no tienen capítulos con una fila vacía
 * (`numero: "-"`, id 0). Esa fila no puede abrir el lector: lleva a la ficha.
 */
const isPublishedChapter = (chapter: { id: number; numero: string }) =>
  Number(chapter.numero) > 0 && Number(chapter.id) > 0;

interface LatestMangaItem {
  id: string | number;
  seriesId: string | number | null;
  title: string;
  coverImage: string;
  type: string;
  chapters: Array<{
      id: number;
      numero: string;
      isFree: boolean;
      dateLabel: string;
  }>;
}

export const Latest = () => {
  const { latestWomen, isReady } = useHomeData();
  const [items, setItems] = useState<LatestMangaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isVisible, setIsVisible] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const { openChapter, chapterAccessModal } = useChapterAccess();

  useEffect(() => {
    if (!isReady) return;

    const mapToItems = (mangas: typeof latestWomen) =>
      mangas.map(manga => ({
        id: manga.id,
        seriesId: manga.eroSeri || manga.id,
        title: manga.titulo,
        coverImage: manga.portada,
        type: manga.tipo,
        chapters: manga.capitulosRecientes.map(c => ({
          id: c.id,
          numero: c.numero,
          isFree: c.esGratis,
          dateLabel: timeAgo(c.fecha),
        })),
      }));

    setItems(mapToItems(latestWomen));
    setLoading(false);
  }, [isReady, latestWomen]);

  useEffect(() => {
    if (loading || items.length === 0) {
      setIsVisible(false);
      return;
    }
    const timer = window.setTimeout(() => setIsVisible(true), 100);
    return () => window.clearTimeout(timer);
  }, [loading, items]);

  const totalPages = Math.max(1, Math.ceil(items.length / ITEMS_PER_PAGE));
  const pageItems = items.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  useEffect(() => {
    setCurrentPage((page) => Math.min(page, totalPages));
  }, [totalPages]);

  if (loading) return null;

  return (
    <section className="home-latest relative w-full pb-10 z-20">
       <style>{`
        @keyframes fadeInUp { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
        .animate-card { animation: fadeInUp 0.5s ease-out forwards; opacity: 0; }
        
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
        }
        .group:hover .shine-effect::after {
            left: 150%;
            transition: 0.7s;
        }
      `}</style>

      <div id="latest-women-grid" className="desktop-content-shell home-popular-shell w-full max-w-[1600px] scroll-mt-24 mx-auto px-4 sm:px-5 lg:px-8 pt-6">
        
        {/* HEADER */}
        <div className="mb-8 flex items-center justify-between gap-4">
             <h2 className="home-theme-title font-montserrat text-xl md:text-2xl lg:text-4xl font-[900] text-white uppercase italic tracking-tighter flex items-center gap-2 md:gap-3">
                 <svg aria-hidden="true" width="48" height="48" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 shrink-0 md:h-12 md:w-12">
                    <path d="M17.9988 7.12H11.2188L13.9588 4.3C11.2288 1.6 6.80878 1.5 4.07878 4.2C3.43018 4.84059 2.91522 5.60358 2.56374 6.44471C2.21227 7.28584 2.03128 8.18839 2.03128 9.1C2.03128 10.0116 2.21227 10.9142 2.56374 11.7553C2.91522 12.5964 3.43018 13.3594 4.07878 14C6.80878 16.7 11.2288 16.7 13.9588 14C15.3188 12.65 15.9988 11.08 15.9988 9.1H17.9988C17.9988 11.08 17.1188 13.65 15.3588 15.39C11.8488 18.87 6.14878 18.87 2.63878 15.39C-0.861217 11.92 -0.891217 6.28 2.61878 2.81C4.30169 1.14275 6.57483 0.207398 8.94378 0.207398C11.3127 0.207398 13.5859 1.14275 15.2688 2.81L17.9988 0V7.12ZM9.49878 5V9.25L12.9988 11.33L12.2788 12.54L7.99878 10V5H9.49878Z" fill="currentColor" />
                 </svg>
                 <span>ÚLTIMAS <span className="text-[#FF008C]">ACTUALIZACIONES</span></span>
             </h2>
             <button
                 type="button"
                 onClick={() => openSearchPanel()}
                 className="hidden h-[39px] w-[122px] shrink-0 items-center rounded-lg border border-[#939393]/40 bg-white pl-[17.5px] font-montserrat text-sm font-medium text-black shadow-[0_4px_4px_rgba(0,0,0,0.25)] transition-colors hover:border-current dark:bg-black dark:text-white lg:flex"
             >
                 <ViewAllIcon size={21} className="shrink-0" />
                 <span className="ml-[4.5px]">Ver todo</span>
             </button>
        </div>

        {/* GRID */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-3 gap-y-8 md:gap-x-4 md:gap-y-10">
            {pageItems.map((manga, index) => (
              <div 
                key={`${currentPage}-${manga.id}-${index}`}
                style={{ animationDelay: `${index * 50}ms` }}
                className={`manga-update-card home-theme-surface w-full self-start group relative flex flex-col overflow-hidden rounded-xl bg-[#0f1115] ring-1 ring-white/10 shadow-lg transition-all duration-300 hover:-translate-y-2 ${isVisible ? 'animate-card' : 'opacity-0'}`}
              >
                  {/* PORTADA */}
                  <div className="relative aspect-[3/4.4] overflow-hidden bg-[#0f1115] shine-effect">
                    <Link to={`/manga/${manga.id}`} className="block w-full h-full">
                        <img 
                        src={manga.coverImage} 
                        alt={`Portada del manga ${manga.title}`}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                        loading="lazy"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-black/40 to-transparent" />
                        <div className="absolute bottom-2 left-1.5 right-2.5 flex items-center justify-between gap-0.5">
                            <HomeMangaTypeBadge type={manga.type} />
                            <HomeMangaOngoingBadge />
                        </div>
                    </Link>
                  </div>

                  {/* INFO */}
                  <div className="flex flex-col items-center text-center"> 
                    <HomeMangaCardTitle title={manga.title} hoverClassName="group-hover:text-[#FF4D88]" />

                    {/* LISTA DE CAPÍTULOS — cada fila abre su capítulo en el
                        lector; sin capítulo publicado lleva a la ficha. */}
                    <div className="manga-update-rows w-full">
                        {Array.from({ length: 2 }, (_, slotIndex) => {
                          const cap = manga.chapters[slotIndex];

                          if (!cap) return (
                              <Link
                                key={`empty-update-${slotIndex}`}
                                to={`/manga/${manga.id}`}
                                aria-label={`Ver ${manga.title}`}
                                className="home-card-slot-link home-card-slot-row home-theme-surface-alt block min-h-9 border-t border-white/5 bg-[#1a1a1a]"
                              />
                          );

                          if (!isPublishedChapter(cap)) return (
                              <Link
                                key={`upcoming-update-${slotIndex}`}
                                to={`/manga/${manga.id}`}
                                className="home-card-slot-link block"
                              >
                                  <MangaMetaBar
                                    chapter={cap.numero}
                                    isFree={cap.isFree}
                                    date={cap.dateLabel}
                                    className="font-montserrat"
                                    weightClassName="font-extrabold"
                                  />
                              </Link>
                          );

                          return (
                              <Link
                                  key={cap.id}
                                  to={`/read/${cap.id}`}
                                  onClick={(event) => {
                                    if (cap.isFree) return;
                                    event.preventDefault();
                                    void openChapter({ chapterId: cap.id, seriesId: manga.seriesId, isFree: cap.isFree, chapterNumber: cap.numero });
                                  }}
                                  className="home-card-slot-link block"
                              >
                                  <MangaMetaBar
                                    chapter={cap.numero}
                                    isFree={cap.isFree}
                                    date={cap.dateLabel}
                                    className="font-montserrat"
                                    weightClassName="font-extrabold"
                                  />
                              </Link>
                          );
                        })}
                    </div>
                  </div>
              </div>
            ))}
        </div>
        {chapterAccessModal}
        <HomePagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          scrollTargetId="latest-women-grid"
        />
      </div>
    </section>
  );
};
