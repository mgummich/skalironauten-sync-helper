import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Build only: the dev server needs inline scripts/styles for HMR and Fast Refresh.
// blob: in img-src and connect-src is for displaying and copying/downloading uploaded mood images.
const csp: Plugin = {
  name: 'csp',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content:
          "default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' blob:; connect-src 'self' blob:; worker-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'"
      },
      injectTo: 'head-prepend'
    }
  ]
};

export default defineConfig({
  // Relative asset paths so the build works under a GitHub Pages project subpath.
  base: './',
  plugins: [react(), tailwindcss(), csp],
  server: { port: 3000 },
  build: {
    // Split static JSON datasets (~950 kB minified) from the interactive app shell (~200 kB)
    // so code updates don't invalidate cached action-day/mood-manifest data and vice versa.
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.endsWith('/aktionstage.json') || id.endsWith('/mood-scales.json')) return 'data';
        }
      }
    }
  }
});
