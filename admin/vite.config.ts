import { cloudflare } from '@cloudflare/vite-plugin'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // Share local D1/R2 state with the public app (repo root .wrangler/state).
    cloudflare({ persistState: { path: '../.wrangler/state' } }),
  ],
  server: { port: 5174 },
})
