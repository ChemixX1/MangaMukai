import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { lockPageScroll } from '../../utils/scrollLock';

const SLIDE_DURATION = 400;

export function SlidePanel({ open, isLight, onClose, children }: {
  open: boolean;
  isLight: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const { pathname } = useLocation();
  const previousPath = useRef(pathname);
  const panelRef = useRef<HTMLDivElement>(null);
  const [rendered, setRendered] = useState(open);
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    if (!open) {
      setEntered(false);
      const timer = window.setTimeout(() => setRendered(false), SLIDE_DURATION);
      return () => window.clearTimeout(timer);
    }

    setRendered(true);
    const trigger = document.activeElement;
    const releaseScroll = lockPageScroll();
    let frame = window.requestAnimationFrame(() => {
      panelRef.current?.focus({ preventScroll: true });
      frame = window.requestAnimationFrame(() => setEntered(true));
    });
    return () => {
      window.cancelAnimationFrame(frame);
      releaseScroll();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => {
    if (pathname === previousPath.current) return;
    previousPath.current = pathname;
    if (open) onClose();
  }, [onClose, open, pathname]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !panelRef.current) return;

      const panel = panelRef.current;
      const controls = [...panel.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled)')]
        .filter((control) => control.getClientRects().length > 0);
      const first = controls[0];
      const last = controls.at(-1);
      const focused = document.activeElement;
      if (focused === panel || !panel.contains(focused) || focused === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open]);

  if (!rendered) return null;

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-label="Buscar manga"
      inert={!open}
      tabIndex={-1}
      className={`fixed inset-0 z-[200] flex flex-col overflow-hidden overscroll-contain outline-none transition-transform [transition-duration:400ms] [transition-timing-function:cubic-bezier(.22,.9,.3,1)] motion-reduce:transition-none ${isLight ? 'bg-white text-black' : 'bg-black text-white'} ${open && entered ? 'translate-x-0' : 'translate-x-full'}`}
    >
      {children}
    </div>
  );
}
