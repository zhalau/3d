import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // Куда dev-сервер проксирует /api. По умолчанию это Go-бэк из docker-compose.
  const apiTarget = env.API_PROXY_TARGET || 'http://localhost:8080'

  return {
    plugins: [react()],
    server: {
      // 3000, потому что бэк по умолчанию разрешает CORS именно с http://localhost:3000
      port: 3000,
      proxy: {
        '/api': { target: apiTarget, changeOrigin: true },
      },
    },
    preview: { port: 3000 },
    build: {
      chunkSizeWarningLimit: 1500,
    },
  }
})
