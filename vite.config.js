import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { authApi } from './server/api.js'

const page = path => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  base: '/boardwise/',
  esbuild: { jsx: 'automatic' },
  plugins: [{
    name: 'boardwise-auth-api',
    configureServer(server) {
      server.middlewares.use(authApi)
    },
  }],
  optimizeDeps: { include: ['react-dom'] },
  build: {
    rolldownOptions: {
      input: [page('./index.html'), page('./visual/index.html'), page('./board/index.html')],
    },
  },
})
