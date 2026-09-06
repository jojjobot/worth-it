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
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5190',
        changeOrigin: false,
      },
    },
  },
})
