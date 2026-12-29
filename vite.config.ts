import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { DEFAULT_WORDPRESS_URL } from './src/config/wordpressOrigin'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const backendProxy = {
    target: env.VITE_WORDPRESS_URL?.trim() || DEFAULT_WORDPRESS_URL,
    changeOrigin: true,
  }

  return {
    plugins: [react()],
    server: {
      proxy: {
        '/wp-json': backendProxy,
        // El puente OAuth de WordPress admite el origen local para el canje.
        '/mm-social-session': {
          ...backendProxy,
          headers: { origin: 'http://localhost:5173' },
          rewrite: () => '/?mm_social_session=1',
        },
      },
    },
  }
})
