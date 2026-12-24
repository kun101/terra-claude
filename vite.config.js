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
      handler(html, { bundle }) {
        return html.replace(/\s*<link rel="stylesheet"[^>]*href="\/([^"]+)"[^>]*>/g, (tag, file) => {
          const css = String(bundle[file].source).trim();
          return `\n    <style>${css}/*page-styles*/</style>`;
        });
      },
    },
  };
}

/**
 * Starts the client code right after first paint, so it never competes with the content for bandwidth or the main
 * thread. The server adds the current page's own chunk where the page-modules placeholder is.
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
        const rest = html.replace(/\s*<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/, (tag, src) => {
          entry = src;
          return '';
        });
        const loader = `
      {
        let start = () => {
          start = () => {};
          for (const src of ['${entry}', /*page-modules*/]) import(src);
        };
        requestAnimationFrame(() => setTimeout(() => start()));
        addEventListener('load', () => start());
      }`;
        return rest.replace(/\s*<\/body>/, () => `\n    <script>${loader}\n    </script>\n  </body>`);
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
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3000',
      '/_data': 'http://localhost:3000',
    },
  },
}));
