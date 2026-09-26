import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The page you look at runs on 5194. The engine (settings now, rendering later) runs on 5193.
// Anything the page asks for starting with /api is handed to the engine.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5194,
    strictPort: true,
    open: true,
    // None of these hold source, and the engine writes into them while it works.
    watch: { ignored: ['**/data/**', '**/output/**', '**/media/**'] },
    proxy: { '/api': { target: 'http://127.0.0.1:5193', changeOrigin: false } },
  },
})
