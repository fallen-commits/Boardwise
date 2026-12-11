import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { authApi } from './server/api.js'

const base = '/boardwise/'
const page = path => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  base,
  esbuild: { jsx: 'automatic' },
  plugins: [{
    name: 'boardwise-auth-api',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url?.startsWith(base + 'api/')) request.url = request.url.slice(base.length - 1)
        authApi(request, response, next)
      })
    },
  }],
  optimizeDeps: { include: ['react-dom'] },
  build: {
    rolldownOptions: {
      input: [page('./index.html'), page('./visual/index.html'), page('./board/index.html')],
    },
  },
})
