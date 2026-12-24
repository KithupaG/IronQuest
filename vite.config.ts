import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The frontend calls relative "/api" paths. In dev, Vite proxies them to the
// Express server so cookies/ports stay simple. Override with API_PROXY_TARGET.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.API_PROXY_TARGET || 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
});
