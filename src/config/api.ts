import { DEFAULT_WORDPRESS_URL } from './wordpressOrigin';

export const IS_GITHUB_PAGES = import.meta.env.VITE_GITHUB_PAGES === 'true';

const isLocal = typeof window !== 'undefined'
  && ['localhost', '127.0.0.1'].includes(window.location.hostname);
const configuredWordPressUrl = import.meta.env.VITE_WORDPRESS_URL?.trim();
const hostedWithWordPress = typeof window !== 'undefined'
  && !import.meta.env.DEV && !isLocal && !IS_GITHUB_PAGES;

const WEBSITE_URL = (
  configuredWordPressUrl || (hostedWithWordPress ? window.location.origin : DEFAULT_WORDPRESS_URL)
).replace(/\/+$/, '');

// Vite aplica VITE_WORDPRESS_URL en el proxy de desarrollo. Las URLs de
// navegación a WordPress usan el dominio configurado.
const useDevProxy = !IS_GITHUB_PAGES && (import.meta.env.DEV || (isLocal && !configuredWordPressUrl));
const API_ORIGIN = useDevProxy ? "" : WEBSITE_URL;

export const WORDPRESS_POSTS_API = `${API_ORIGIN}/wp-json/wp/v2/posts`;
export const MANGAMUKAI_API = `${API_ORIGIN}/wp-json/mangamukai/v1`;
// En local, el canje de sesion social pasa por el proxy de Vite (mismo origen)
// para evitar el fallo cross-origin; en produccion apunta directo al dominio.
export const SOCIAL_LOGIN_SESSION_URL = isLocal && useDevProxy
  ? "/mm-social-session"
  : `${WEBSITE_URL}/?mm_social_session=1`;

export const wordpressUrl = (path: string) =>
  `${WEBSITE_URL}/${path.replace(/^\/+/, "")}`;

export const socialLoginUrl = (provider: 'google' | 'discord') => {
  const localOrigin = isLocal && !IS_GITHUB_PAGES ? window.location.origin : '';
  const callbackUrl = `${localOrigin || WEBSITE_URL}/auth/login?social=${provider}`;
  const redirectUrl = localOrigin
    ? `${WEBSITE_URL}/?${new URLSearchParams({
        mm_social_return: '1',
        provider,
        target: callbackUrl,
      }).toString()}`
    : callbackUrl;
  const query = new URLSearchParams({
    provider,
    redirect_to: redirectUrl,
  });
  return `${WEBSITE_URL}/login/?${query.toString()}`;
};
