import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'

const BUILD_ID = new Date().toISOString()

/** The page's own port. `PORT` or `--port` names another, as a local proxy does. */
const DEFAULT_PORT = 4317
const port = Number(process.env['PORT'] ?? DEFAULT_PORT)

export default defineConfig({
  server: { port, strictPort: true },
  define: { 'import.meta.env.VITE_BUILD_ID': JSON.stringify(BUILD_ID) },
  plugins: [
    tailwindcss(),
    tanstackStart(),
    react(),
    nitro({
      traceDeps: ['prismjs*'],
      handlers: [{ route: '/**', middleware: true, handler: './src/lib/client-gone.server.ts' }],
      routeRules: {
        '/assets/**': { headers: { 'cache-control': 'public, max-age=31536000, immutable' } },
      },
    }),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('src', import.meta.url)) },
  },
})
