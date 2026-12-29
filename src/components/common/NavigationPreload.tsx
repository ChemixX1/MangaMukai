import { useEffect, useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { AUTH_CHANGED_EVENT } from '../../services/authService';
import { syncReaderPrefetchAuth, syncReaderPrefetchRoute } from '../../services/readerPrefetchSession';
import { blockBackgroundTasks, getBackgroundPolicy, scheduleBackgroundTask } from '../../utils/backgroundTasks';

export function NavigationPreload() {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    syncReaderPrefetchRoute(pathname);
  }, [pathname]);

  useEffect(() => {
    window.addEventListener(AUTH_CHANGED_EVENT, syncReaderPrefetchAuth);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, syncReaderPrefetchAuth);
  }, []);

  useEffect(() => {
    if (pathname.startsWith('/read/')) return blockBackgroundTasks();

    let activeLink: HTMLAnchorElement | null = null;
    let cancel = () => {};
    const clear = () => { cancel(); activeLink = null; };
    const warm = (event: Event) => {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>('a[href]');
      if (!link || activeLink === link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
      const url = new URL(link.href, window.location.href);
      const match = /^\/manga\/(\d+)\/?$/.exec(url.pathname);
      if (!match || url.origin !== window.location.origin || url.pathname === pathname) return;
      clear();
      activeLink = link;
      const id = match[1];
      const controller = new AbortController();
      const release = scheduleBackgroundTask(`detail:${id}`, async () => {
        const { homeCoverPrefetchTarget, prepareHomeManga } = await import('../../services/homeNavigationPrefetch');
        if (!controller.signal.aborted) await prepareHomeManga(
          homeCoverPrefetchTarget(id), controller.signal, getBackgroundPolicy().allowSpeculation ? 'all' : 'detail',
        );
      }, { priority: 'intent' });
      cancel = () => { controller.abort(); release(); };
    };
    const leave = (event: MouseEvent | FocusEvent) => {
      if (activeLink && event.target instanceof Node && activeLink.contains(event.target) &&
          !(event.relatedTarget instanceof Node && activeLink.contains(event.relatedTarget))) clear();
    };
    document.addEventListener('pointerover', warm, { passive: true });
    document.addEventListener('pointerout', leave);
    document.addEventListener('focusin', warm);
    document.addEventListener('focusout', leave);
    return () => {
      clear();
      document.removeEventListener('pointerover', warm);
      document.removeEventListener('pointerout', leave);
      document.removeEventListener('focusin', warm);
      document.removeEventListener('focusout', leave);
    };
  }, [pathname]);

  return null;
}
