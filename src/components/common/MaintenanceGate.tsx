import { useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { checkMangaCatalog, MANGA_OUTAGE_RETRY_MS } from '../../services/mangaService';
import { EmergencyScreen } from './EmergencyScreen';

type MaintenanceFlag = { activo?: boolean };
const CATALOG_REFRESH_MS = 60_000;
const HOME_DATA_ROUTES = new Set(['/', '/manga-bn', '/manga-19']);

export const MaintenanceGate = ({ children }: { children: ReactNode }) => {
  const { pathname, search } = useLocation();
  const forced = new URLSearchParams(search).get('mantenimiento') === '1';
  const [flag, setFlag] = useState<MaintenanceFlag | null>(null);
  const [unavailablePath, setUnavailablePath] = useState<string | null>(null);
  const manual = forced || flag?.activo === true;
  // Estas rutas ya comprueban sus propias listas y reintentan desde HomeDataProvider.
  const usesHomeData = HOME_DATA_ROUTES.has(pathname.toLowerCase().replace(/\/+$/, '') || '/');

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${import.meta.env.BASE_URL}mantenimiento.json`, { cache: 'no-store', signal: controller.signal })
      .then((response) => response.ok ? response.json() as Promise<MaintenanceFlag> : null)
      .then((data) => {
        if (!controller.signal.aborted && data?.activo === true) setFlag(data);
      })
      .catch(() => { /* El archivo es opcional. */ });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (manual || usesHomeData) return;
    const controller = new AbortController();
    let checking = false;
    let timer: number | undefined;

    const check = async () => {
      if (checking || controller.signal.aborted || document.hidden) return;
      checking = true;
      window.clearTimeout(timer);
      const available = await checkMangaCatalog(controller.signal).catch(() => false);
      if (controller.signal.aborted) return;
      checking = false;
      setUnavailablePath(available ? null : pathname);
      timer = window.setTimeout(check, available ? CATALOG_REFRESH_MS : MANGA_OUTAGE_RETRY_MS);
    };

    void check();
    window.addEventListener('online', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      window.removeEventListener('online', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [manual, pathname, usesHomeData]);

  return manual || (!usesHomeData && unavailablePath === pathname)
    ? <EmergencyScreen />
    : children;
};
