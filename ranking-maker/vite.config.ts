import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The page you look at runs on 5191. The engine that runs ffmpeg runs on 5190.
// Anything the page asks for starting with /api is handed to the engine.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5191,
    strictPort: true,
    open: true,
    // Vite watches the whole folder for changes, and none of these hold any source. They
    // DO hold files the engine writes and deletes while it works - a spoken line being
    // shaped, an overlay mid-render - and a watcher that catches one of those while ffmpeg
    // still has it open dies with EBUSY and takes the whole page server down with it.
    watch: {
      ignored: ['**/data/**', '**/media/**', '**/output/**'],
    },
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5190',
        changeOrigin: false,
      },
    },
  },
})
