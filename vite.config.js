import { defineConfig } from 'vite';
import { webpPictures } from './scripts/build/webp-pictures.mjs';

// Dev server pinned to 5390, clear of Vite's own 5173 and other common local services.
// strictPort: fail loudly instead of silently hopping to another port.
export default defineConfig({
  plugins: [webpPictures()], // (the built page alone: its pictures as lossless WebP)
  optimizeDeps: { entries: ['index.html'] }, // (the app's page alone: web/index.html is a template, its placeholders are no JavaScript yet)
  server: {
    port: 5390,
    strictPort: true,
  },
  preview: {
    port: 5390,
    strictPort: true,
  },
});
