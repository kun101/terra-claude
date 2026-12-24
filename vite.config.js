import { defineConfig } from 'vite';

/**
 * Puts the shared stylesheet into the page itself, so first paint does not wait for another request. The server adds
 * the current page's own styles after it, where the page-styles placeholder is.
 */
function inlineCss() {
  return {
    name: 'terra-inline-css',
    apply: 'build',
    enforce: 'post',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle, chunk }) {
        // Otherwise Vite would link the same stylesheet again, after the page's own, when a chunk that depends on the
        // entry is imported.
        chunk.viteMetadata.importedCss.clear();
        return html.replace(/\s*<link rel="stylesheet"[^>]*href="\/([^"]+)"[^>]*>/g, (tag, file) => {
          const css = String(bundle[file].source).trim();
          return `\n    <style>${css}/*page-styles*/</style>`;
        });
      },
    },
  };
}

/**
 * Moves the client entry from its own script tag into the list that the inline script in index.html imports after first
 * paint, and drops comments and indentation. The server adds the current page's chunk where the page-modules
 * placeholder is.
 */
function loadAfterPaint() {
  return {
    name: 'terra-load-after-paint',
    apply: 'build',
    enforce: 'post',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        let entry;
        return html
          .replace(/<!-- [^]*? -->|^ *\/\/ .*$/gm, '')
          .replace(/\n\s+/g, '\n')
          .replace(/\s*<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/, (tag, src) => {
            entry = src;
            return '';
          })
          .replace('/*client-modules*/', () => `'${entry}', /*page-modules*/`);
      },
    },
  };
}

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [inlineCss(), loadAfterPaint()],
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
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
  // The dependency scanner assumes React's JSX runtime, so the few dependencies are listed instead.
  optimizeDeps: {
    noDiscovery: true,
    include: ['preact', 'preact/hooks', 'preact/jsx-runtime', 'preact/jsx-dev-runtime', 'chart.js'],
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3000',
      '/_data': 'http://localhost:3000',
    },
  },
}));
