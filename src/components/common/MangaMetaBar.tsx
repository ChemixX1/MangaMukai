import { useLayoutEffect, useRef } from 'react';
import { DetailCoin3DIcon, DetailTicket3DIcon } from './MangaDetailIcons';

interface MangaMetaBarProps {
  chapter: number | string;
  isFree: boolean;
  date: string;
  accentClassName?: string;
  className?: string;
  weightClassName?: string;
  // Cuando es true, todos los datos (CH, Gratis/Pago y fecha) usan el color de acento.
  accentAll?: boolean;
  /** Color del ticket de "Gratis": rosa por defecto o celeste para las secciones de hombres. */
  ticketTone?: 'pink' | 'blue';
}

export const MangaMetaBar = ({
  chapter,
  isFree,
  date,
  accentClassName = 'text-[#FF4D88]',
  className = '',
  weightClassName = 'font-[900]',
  accentAll = false,
  ticketTone = 'pink',
}: MangaMetaBarProps) => {
  const blueTicket = accentAll || ticketTone === 'blue';
  const isNew = date.trim().toLowerCase() === 'new';
  const rowRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const row = rowRef.current;
    const content = contentRef.current;
    if (!row || !content) return;

    let frame = 0;
    let disposed = false;
    const fitContent = () => {
      if (disposed) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (disposed) return;
        const rowStyles = window.getComputedStyle(row);
        const preferredSize = Math.min(12.5, Math.max(10.5, row.clientWidth / 14.5));
        const minimumSize = 8;
        const rightLimit = row.getBoundingClientRect().right
          - Number.parseFloat(rowStyles.paddingRight)
          + 0.5;
        const leftLimit = row.getBoundingClientRect().left
          + Number.parseFloat(rowStyles.paddingLeft)
          - 0.5;
        const firstGroup = content.firstElementChild as HTMLElement | null;
        const lastGroup = content.lastElementChild as HTMLElement | null;

        content.style.letterSpacing = '0.015em';
        const fitsAt = (fontSize: number) => {
          content.style.fontSize = `${fontSize}px`;
          return (!firstGroup || firstGroup.getBoundingClientRect().left >= leftLimit)
            && (!lastGroup || lastGroup.getBoundingClientRect().right <= rightLimit);
        };
        const findLargestSize = () => {
          if (fitsAt(preferredSize)) return preferredSize;

          let lower = minimumSize;
          let upper = preferredSize;
          for (let iteration = 0; iteration < 7; iteration += 1) {
            const candidate = (lower + upper) / 2;
            if (fitsAt(candidate)) lower = candidate;
            else upper = candidate;
          }
          return lower;
        };

        let fittedSize = findLargestSize();
        if (!fitsAt(fittedSize) && fittedSize <= minimumSize) {
          content.style.letterSpacing = '0';
          fittedSize = findLargestSize();
        }
        content.style.fontSize = `${fittedSize.toFixed(2)}px`;
      });
    };

    const observer = new ResizeObserver(fitContent);
    observer.observe(row);
    fitContent();
    void document.fonts?.ready.then(fitContent);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [chapter, date, isFree]);

  return (
    <div
      ref={rowRef}
      className={`home-card-slot-row home-theme-surface-alt flex min-h-9 min-w-0 items-center justify-center overflow-hidden border-t border-white/5 bg-[#1a1a1a] px-1.5 py-2 ${weightClassName} md:px-2 ${className}`}
    >
      <div ref={contentRef} className="flex w-max max-w-full items-center justify-center gap-[0.42em] whitespace-nowrap leading-none">
        <div className={`flex shrink-0 items-center gap-[0.26em] ${accentClassName}`}>
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="h-[1.15em] w-[1.15em] shrink-0"
          >
            <path
              d="M2 5.2A2.2 2.2 0 0 1 4.2 3H8.5A3.5 3.5 0 0 1 12 6.5V20a2.8 2.8 0 0 0-2.8-2.8H4.2A2.2 2.2 0 0 1 2 15V5.2Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M22 5.2A2.2 2.2 0 0 0 19.8 3H15.5A3.5 3.5 0 0 0 12 6.5V20a2.8 2.8 0 0 1 2.8-2.8h5A2.2 2.2 0 0 0 22 15V5.2Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M5.5 8h2.5M5.5 11.5h2M16 8h2.5M16.5 11.5h2"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
          <span>CAP {chapter}</span>
        </div>

        <div className="home-card-slot-divider h-[1em] w-px shrink-0 bg-white/20" />

        <div className={`flex shrink-0 items-center gap-[0.24em] ${accentAll ? accentClassName : isFree ? (ticketTone === 'blue' ? 'text-[#00C2FF]' : 'text-white') : 'text-yellow-400'}`}>
          {isFree ? (
            <DetailTicket3DIcon
              size={21}
              className={`-my-1 h-[21px] w-[21px] shrink-0 scale-110 object-contain ${blueTicket ? 'hue-rotate-[215deg] saturate-[1.15] drop-shadow-[0_4px_5px_rgba(6,140,190,0.3)]' : 'drop-shadow-[0_4px_5px_rgba(180,83,9,0.22)]'}`}
            />
          ) : (
            <DetailCoin3DIcon
              size={18}
              className="-my-1 h-[1.45em] w-[1.45em] shrink-0 scale-105 object-contain drop-shadow-[0_4px_5px_rgba(180,83,9,0.3)]"
            />
          )}
          <span>{isFree ? 'GRATIS' : 'Pago'}</span>
        </div>

        <div className="home-card-slot-divider h-[1em] w-px shrink-0 bg-white/20" />

        <div className={`flex shrink-0 items-center gap-[0.26em] ${accentAll || isNew ? accentClassName : 'text-gray-300'}`}>
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="h-[1.15em] w-[1.15em] shrink-0"
          >
            <rect
              x="3"
              y="4.5"
              width="18"
              height="16.5"
              rx="3"
              stroke="currentColor"
              strokeWidth="2"
            />
            <path
              d="M8 2.5v4M16 2.5v4M3 9.5h18"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M8 13.5h2.5M13.5 13.5H16M8 17h4"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
          </svg>
          <span>{isNew ? 'New' : date}</span>
        </div>
      </div>
    </div>
  );
};
