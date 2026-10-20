import { execSync } from 'node:child_process'
import { cloudflare } from '@cloudflare/vite-plugin'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

function git(args: string): string | undefined {
  try {
    return execSync(`git ${args}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return undefined
  }
}

// Same build info as the public app (see ../vite.config.ts).
const isCi = process.env.WORKERS_CI === '1'
const buildInfo = {
  sha: process.env.WORKERS_CI_COMMIT_SHA ?? git('rev-parse HEAD') ?? 'unknown',
  dirty: !isCi && Boolean(git('status --porcelain')),
  time: new Date().toISOString(),
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // Share local D1/R2 state with the public app (repo root .wrangler/state).
    cloudflare({ persistState: { path: '../.wrangler/state' } }),
  ],
  define: {
    __BUILD_INFO__: JSON.stringify(buildInfo),
  },
  server: { port: 5174 },
})
