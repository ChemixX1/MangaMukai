import { ChevronLeft, ChevronRight } from 'lucide-react';
import '../../styles/home-controls.css';

interface HomePaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  scrollTargetId: string;
}

const PAGE_BUTTONS = 5;

export function HomePagination({ currentPage, totalPages, onPageChange, scrollTargetId }: HomePaginationProps) {
  const start = Math.max(1, Math.min(currentPage - 2, totalPages - PAGE_BUTTONS + 1));

  const selectPage = (page: number) => {
    if (page < 1 || page > totalPages || page === currentPage) return;
    onPageChange(page);
    window.requestAnimationFrame(() => {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      document.getElementById(scrollTargetId)?.scrollIntoView({
        behavior: reduceMotion ? 'instant' : 'smooth',
        block: 'start',
      });
    });
  };

  return (
    <nav className="home-update-pagination" aria-label="Paginación de actualizaciones">
      <button type="button" aria-label="Página anterior" disabled={currentPage === 1} onClick={() => selectPage(currentPage - 1)}>
        <ChevronLeft size={31} aria-hidden="true" />
      </button>
      {Array.from({ length: PAGE_BUTTONS }, (_, index) => start + index).map((page) => (
        <button
          key={page}
          type="button"
          className="home-update-page"
          aria-label={page <= totalPages ? `Página ${page}` : `Página ${page} no disponible`}
          aria-current={page === currentPage ? 'page' : undefined}
          disabled={page > totalPages}
          onClick={() => selectPage(page)}
        >
          {page}
        </button>
      ))}
      <button type="button" aria-label="Página siguiente" disabled={currentPage >= totalPages} onClick={() => selectPage(currentPage + 1)}>
        <ChevronRight size={31} aria-hidden="true" />
      </button>
    </nav>
  );
}
