import fs from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// the java api (server/src/lgp/api) listens on 127.0.0.1:8080.
// proxied, not CORS'd: the browser only ever talks to 5173.
const API = { target: 'http://127.0.0.1:8080', changeOrigin: true }

// a static host hands out files, and /api has to be one for the api page to open on a
// plain typed url, so the build drops a copy of the app under dist/api/
const apiPage = {
  name: 'api-as-a-page',
  apply: 'build',
  closeBundle() {
    const out = path.resolve('dist')
    for (const dir of ['api', 'api/health']) {
      fs.mkdirSync(path.join(out, dir), { recursive: true })
      fs.copyFileSync(path.join(out, 'index.html'), path.join(out, dir, 'index.html'))
    }
  },
}

export default defineConfig({
  plugins: [react(), apiPage],
  server: {
    // 5173 so run.bat knows where to find it; if something else took it, vite hops and run.bat looks
    port: 5173,
    strictPort: false,
    proxy: {
      // a browser asking for /api wants the api page, fetch() wants the floor itself
      '/api': {
        ...API,
        bypass: (req) => ((req.headers.accept || '').includes('text/html') ? '/index.html' : null),
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
    include: ['src/**/*.test.{js,jsx}'],
    css: false,
    restoreMocks: true,
  },
})
