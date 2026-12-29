import ratingStar from '../../assets/icons/manga-rating-star.svg';
import { toTitleCase } from '../../utils/titleCase';

const getTypeColor = (type: string) => {
  const normalizedType = type.toLowerCase();
  if (normalizedType.includes('manhwa')) return 'bg-[#6B00B6]';
  if (normalizedType.includes('manhua')) return 'bg-green-600';
  if (normalizedType.includes('novel')) return 'bg-blue-600';
  return 'bg-[#FF008C]';
};

export function HomeMangaTypeBadge({ type = 'Manga', variant = 'default' }: { type?: string; variant?: 'default' | 'popular' }) {
  const typography = variant === 'popular' ? 'open-sans-library-filters font-extrabold' : 'google-sans-library font-black';

  return (
    <span className={`${getTypeColor(type)} ${typography} shrink-0 rounded px-2.5 py-[3px] text-[10px] leading-normal tracking-wider text-white shadow-sm uppercase`}>
      {type}
    </span>
  );
}

export function HomeMangaRating({ variant = 'default' }: { variant?: 'default' | 'popular' }) {
  const isPopular = variant === 'popular';
  const style = isPopular
    ? 'translate-x-[3px] gap-0.5 font-anta text-[14px] font-semibold italic text-neutral-300'
    : 'font-montserrat text-[13px] font-bold text-white';
  const starSize = isPopular ? 17 : 23;

  return (
    <span className={`flex shrink-0 items-center leading-none [text-shadow:0_1px_2px_rgb(0_0_0_/_0.7)] ${style}`}>
      <span><span className="sr-only">Puntuación </span>10</span>
      <img src={ratingStar} alt="" width={starSize} height={starSize} />
    </span>
  );
}

export function HomeMangaOngoingBadge() {
  return (
    <span className="flex shrink-0 items-center gap-1.5 font-anta text-[14px] leading-none tracking-wide text-white [text-shadow:0_1px_2px_rgb(0_0_0_/_0.7)]">
      <span aria-hidden="true" className="bn-hero-status-dot h-2 w-2 shrink-0 rounded-full bg-[#FF4D88] shadow-[0_0_6px_rgba(255,77,136,0.75)]" />
      <span>Ongoing</span>
    </span>
  );
}

export function HomeMangaCardTitle({ title, hoverClassName }: { title: string; hoverClassName: string }) {
  return (
    <div className="relative z-20 flex h-[2.6rem] w-full items-center justify-center px-3 md:h-[3rem]">
      <h3 className={`home-theme-title google-sans-library line-clamp-2 text-center text-[14px] font-[800] leading-tight tracking-tight text-white transition-colors md:text-[15px] ${hoverClassName}`}>
        {toTitleCase(title)}
      </h3>
    </div>
  );
}
