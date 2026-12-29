# MangaMukai Web

Frontend editable de MangaMukai, construido con React, TypeScript, Vite y Tailwind CSS. Consume el backend de WordPress mediante una URL centralizada y conserva los parches PHP necesarios para producción.

## Arquitectura

```text
MangaMukai-WebSite1/
├── public/                  # Archivos estáticos servidos sin procesar
├── scripts/                 # Automatización del build
├── server/                  # Backend y parches de WordPress
│   ├── backend-patches/
│   └── wp-content/mu-plugins/
├── src/
│   ├── assets/              # Imágenes agrupadas por uso
│   │   ├── banners/
│   │   └── modals/
│   ├── components/          # Componentes reutilizables por dominio
│   │   ├── collections/
│   │   ├── common/
│   │   ├── home/
│   │   ├── layout/
│   │   ├── manga/
│   │   └── modals/
│   ├── config/              # Variables y rutas compartidas
│   ├── context/             # Estado global de React
│   ├── hooks/               # Hooks reutilizables
│   ├── pages/               # Pantallas asociadas a las rutas
│   ├── services/            # API, autenticación y persistencia
│   └── types/               # Tipos compartidos
├── .env.example
└── package.json
```

`src/config/api.ts` define las rutas de WordPress y `vite.config.ts` configura el proxy de desarrollo. `npm run build` compila el frontend en `dist/`.

Qué hay en el servidor de producción, qué parte viene de este repo y qué vive
solo allí se documenta en [docs/servidor.md](docs/servidor.md).

## Desarrollo

```bash
npm install
npm run dev
```

Vite inicia normalmente en `http://localhost:5173`. Si ese puerto está ocupado, selecciona otro libre y lo muestra en la terminal.

## Variables de entorno

Copia `.env.example` como `.env` si necesitas apuntar a otra instalación de WordPress:

```env
VITE_WORDPRESS_URL=https://tu-wordpress.com
```

En desarrollo, Vite reenvía las peticiones de `/wp-json` al servidor que indique
`VITE_WORDPRESS_URL`, con `https://mangamukai.com` como valor predeterminado.
En producción, el frontend usa su propio origen si la variable está vacía.

## Validación y build

```bash
npm run lint
npm run build
npm run preview
```

- `lint` comprueba la calidad del código TypeScript/React.
- `build` genera el frontend para publicar en el hosting de WordPress.
- `build:pages` genera `dist-pages/` para GitHub Pages, con rutas bajo `/MangaMukai/` y la API de `mangamukai.com`.
- `preview` sirve localmente el contenido final de `dist/`.
