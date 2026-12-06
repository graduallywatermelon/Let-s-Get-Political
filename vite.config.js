import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// the java api (server/src/lgp/api) listens on 127.0.0.1:8080.
// proxied, not CORS'd: the browser only ever talks to 5173.
const API = { target: 'http://127.0.0.1:8080', changeOrigin: true }

export default defineConfig({
  plugins: [react()],
  server: {
    // 5173 so run.bat knows where to find it; if something else took it, vite hops and run.bat looks
    port: 5173,
    strictPort: false,
    proxy: { '/api': API },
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
