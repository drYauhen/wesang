import { execSync } from 'node:child_process'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

import { cloudflare } from "@cloudflare/vite-plugin";

function git(args: string): string | undefined {
  try {
    return execSync(`git ${args}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return undefined
  }
}

// Baked into the bundle so the page shows which build it is.
// Workers Builds provides WORKERS_CI_*; local builds read git.
const isCi = process.env.WORKERS_CI === '1'
const buildInfo = {
  sha: process.env.WORKERS_CI_COMMIT_SHA ?? git('rev-parse HEAD') ?? 'unknown',
  branch: process.env.WORKERS_CI_BRANCH ?? git('rev-parse --abbrev-ref HEAD') ?? 'unknown',
  dirty: !isCi && Boolean(git('status --porcelain')),
  source: isCi ? 'ci' : 'local',
  time: new Date().toISOString(),
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), cloudflare()],
  define: {
    __BUILD_INFO__: JSON.stringify(buildInfo),
  },
})
