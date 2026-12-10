import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const page = path => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  optimizeDeps: { include: ['react-dom'] },
  build: {
    rolldownOptions: {
      input: [page('./index.html'), page('./visual/index.html'), page('./board/index.html')],
    },
  },
})
