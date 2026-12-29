import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { Footer } from '../layout';
import { useHomeData } from '../../context/HomeDataContext';
import { useTheme } from '../../hooks/useTheme';
import { startGlobalLoading } from '../../utils/globalLoading';
import FilterStrip from './FilterStrip';
import { Latest } from './Latest';
import { LatestUpdates } from './LatestMen';
import { YouthLatest } from './LatestYouth';
import { NewReleases } from './NewReleases';
import News from './News';
import { PopularCarousel } from './PopularCarousel';
import { YouthCarousel } from './YouthCarousel';

const HomeBackdropTargetContext = createContext<HTMLDivElement | null>(null);
const HomeMenBackdropTargetContext = createContext<HTMLDivElement | null>(null);

export const useHomeBackdropTarget = () => useContext(HomeBackdropTargetContext);
export const useHomeMenBackdropTarget = () => useContext(HomeMenBackdropTargetContext);

interface HomePageFrameProps {
  hero: ReactNode;
  afterHero?: ReactNode;
  afterLatest?: ReactNode;
  newsAfterLatest?: boolean;
  hideNewReleases?: boolean;
  latestSection?: ReactNode;
  popularSection?: ReactNode;
  youthSection?: ReactNode;
  /** La colección B&N no usa la tira de filtros. */
  hideFilterStrip?: boolean;
  /** Mantiene el fondo del hero fijo hasta el segundo hero (Mangas Juveniles) y el de este hasta el final. */
  fixedHeroBackdrop?: boolean;
  menSection?: ReactNode;
  youthLatestSection?: ReactNode;
  pageClassName?: string;
  /**
   * H1 de la página. Los títulos visibles del hero son nombres de manga que
   * rotan, así que el encabezado real de la página va aquí para que buscadores y
   * lectores de pantalla sepan de qué trata.
   */
  pageHeading?: string;
}

/**
 * Shared Home composition. Pages can provide a purpose-built hero while the
 * filters, carousels, news and release sections remain structurally identical.
 */
export function HomePageFrame({
  hero,
  afterHero,
  afterLatest,
  newsAfterLatest = false,
  hideNewReleases = false,
  latestSection,
  popularSection,
  youthSection,
  hideFilterStrip = false,
  fixedHeroBackdrop = false,
  menSection,
  youthLatestSection,
  pageClassName = '',
  pageHeading = 'Leer manga online gratis en español',
}: HomePageFrameProps) {
  const navigate = useNavigate();
  const { theme } = useTheme();
  const { isReady } = useHomeData();
  const shellRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);
  const menSectionRef = useRef<HTMLElement>(null);
  const [backdropTarget, setBackdropTarget] = useState<HTMLDivElement | null>(null);
  const [menBackdropTarget, setMenBackdropTarget] = useState<HTMLDivElement | null>(null);
  const announcements = (
    <section className={`home-block home-block-news ${newsAfterLatest ? '-mt-4 md:-mt-8' : ''}`}>
      <News />
    </section>
  );

  useEffect(() => {
    if (!fixedHeroBackdrop) return;
    const shell = shellRef.current;
    if (!shell) return;

    let frameId = 0;

    const updateBackdropSplit = () => {
      frameId = 0;
      const menSectionElement = menSectionRef.current;
      const viewportHeight = window.innerHeight;
      if (!menSectionElement || menSectionElement.offsetHeight === 0) {
        shell.style.setProperty('--home-men-split-y', `${viewportHeight}px`);
        return;
      }

      const rampTopOffset = window.innerWidth >= 768 ? 96 : 70;
      const rawSplitY = menSectionElement.getBoundingClientRect().top + rampTopOffset;
      const clampedSplitY = Math.max(-20, Math.min(viewportHeight, rawSplitY));
      shell.style.setProperty('--home-men-split-y', `${clampedSplitY}px`);
    };

    const scheduleUpdate = () => {
      if (frameId !== 0) return;
      frameId = window.requestAnimationFrame(updateBackdropSplit);
    };

    updateBackdropSplit();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate);

    const resizeObserver = new ResizeObserver(scheduleUpdate);
    if (mainRef.current) resizeObserver.observe(mainRef.current);
    if (menSectionRef.current) resizeObserver.observe(menSectionRef.current);

    return () => {
      if (frameId !== 0) window.cancelAnimationFrame(frameId);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      resizeObserver.disconnect();
    };
  }, [fixedHeroBackdrop, isReady]);

  const handleCategoryClick = (category: string) => {
    startGlobalLoading();
    navigate('/biblioteca#filtros', {
      state: { filterCategory: category },
    });
  };

  return (
    <div
      ref={shellRef}
      className={`home-shell home-theme-${theme} ${fixedHeroBackdrop ? 'home-fixed-backdrop' : ''} flex min-h-screen flex-col overflow-x-hidden font-sans ${isReady ? 'home-data-ready' : 'home-data-pending'} ${pageClassName}`}
    >
      {fixedHeroBackdrop && (
        <>
          <div
            ref={setBackdropTarget}
            aria-hidden="true"
            className="home-fixed-backdrop-host home-fixed-hero-backdrop-host home-theme-backdrop-base pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#121212]"
          />
          <div
            ref={setMenBackdropTarget}
            aria-hidden="true"
            className="home-fixed-backdrop-host home-fixed-men-backdrop-host home-theme-backdrop-base pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#0a0a0a]"
          />
        </>
      )}

      <HomeBackdropTargetContext.Provider value={backdropTarget}>
        <HomeMenBackdropTargetContext.Provider value={menBackdropTarget}>
          <div className={`home-stage relative z-10 flex flex-1 flex-col transition-colors duration-300 ${fixedHeroBackdrop ? 'bg-transparent' : ''}`}>
            <h1 className="sr-only">{pageHeading}</h1>
            <section className={`home-block home-block-hero relative z-40 ${fixedHeroBackdrop ? 'bg-transparent' : 'bg-black'}`}>
              {hero}
            </section>

            {afterHero}

            <div ref={mainRef} className={`home-main relative z-10 w-full flex-grow pb-20 pt-10 transition-colors duration-300 ${fixedHeroBackdrop ? 'bg-transparent' : 'bg-[#050505]'}`}>
              {!fixedHeroBackdrop && (
                <div className={`absolute inset-0 z-0 transition-colors duration-300 ${theme === 'light' ? 'bg-[var(--home-light-background)]' : 'bg-black'}`} />
              )}

              <div className="relative z-20 flex flex-col gap-24">
                {!hideFilterStrip && (
                  <section className="home-block home-block-filter">
                    <FilterStrip activeCategory={null} onCategoryChange={handleCategoryClick} />
                  </section>
                )}

                <section className={`home-block home-block-popular ${!hideFilterStrip ? '-mt-6' : ''}`}>{popularSection ?? <PopularCarousel homePeriodFilter />}</section>
                {!newsAfterLatest && announcements}
                <section className="home-block home-block-latest">{latestSection ?? <Latest />}</section>
                {newsAfterLatest && announcements}
                {afterLatest}
                <section ref={menSectionRef} className="home-block home-block-men relative z-30 -mt-10 md:-mt-14 lg:-mt-16">{menSection ?? <LatestUpdates />}</section>
                <section className="home-block home-block-youth">{youthSection ?? <YouthCarousel youthOnly homePeriodFilter />}</section>
                <section className="home-block home-block-youth-news"><News variant="youth" /></section>
                <section className="home-block home-block-youth-latest">{youthLatestSection ?? <YouthLatest />}</section>
                {!hideNewReleases && (
                  <section className="home-block home-block-releases -mt-4 sm:mt-0"><NewReleases /></section>
                )}
              </div>
            </div>

            <Footer />
          </div>
        </HomeMenBackdropTargetContext.Provider>
      </HomeBackdropTargetContext.Provider>
    </div>
  );
}
