import { defineConfig } from 'vite';

export default defineConfig({
  root: '.',
  // Relative asset URLs let the built game load from file:// inside the desktop app.
  base: './',
  server: {
    port: 5173,
    host: true,
    strictPort: false,
    allowedHosts: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
