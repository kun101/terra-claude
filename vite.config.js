import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/** Puts the stylesheet into the page itself, so first paint does not wait for another request. */
function inlineCss() {
  return {
    name: 'terra-inline-css',
    apply: 'build',
    enforce: 'post',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        return html.replace(/\s*<link rel="stylesheet"[^>]*href="\/([^"]+)"[^>]*>/g, (tag, file) => {
          const css = String(bundle[file].source).trim();
          return `\n    <style>${css}</style>`;
        });
      },
    },
  };
}

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react(), inlineCss()],
  build: {
    outDir: isSsrBuild ? 'dist-server' : 'dist',
    copyPublicDir: !isSsrBuild,
    manifest: !isSsrBuild,
    sourcemap: false,
    assetsInlineLimit: 0,
    rollupOptions: {
      output: isSsrBuild
        ? {}
        : {
            entryFileNames: 'assets/[name]-[hash].js',
            chunkFileNames: 'assets/[name]-[hash].js',
            assetFileNames: 'assets/[name]-[hash][extname]',
          },
    },
  },
  // Bundling the server renderer resolves React's production build regardless of NODE_ENV at runtime.
  ssr: { noExternal: true },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3000',
      '/_data': 'http://localhost:3000',
    },
  },
}));
