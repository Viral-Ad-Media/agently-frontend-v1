import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Move the app stylesheet from <head> to the end of <body>.
 *
 * In <head> it blocks painting AND the inline retry script in index.html, so
 * a stalled stylesheet meant a blank page that never recovered. After the
 * boot screen it blocks neither, while the app module still waits for it, so
 * there is no flash of unstyled content.
 */
const stylesheetAfterBootScreen = (): Plugin => ({
  name: 'stylesheet-after-boot-screen',
  enforce: 'post',
  transformIndexHtml: {
    order: 'post',
    handler(html, ctx) {
      if (!ctx.bundle) return html;
      const links: string[] = html.match(/[ \t]*<link rel="stylesheet" crossorigin[^>]*>\n?/g) ?? [];
      if (links.length === 0) throw new Error('App stylesheet link not found in index.html');
      const rest = links.reduce((out, link) => out.replace(link, ''), html);
      return rest.replace('</body>', `${links.join('')}</body>`);
    },
  },
});

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    const apiProxyTarget = env.VITE_API_PROXY_TARGET || 'http://localhost:4000';
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
        proxy: {
          '/api': {
            target: apiProxyTarget,
            changeOrigin: true,
          },
          '/health': {
            target: apiProxyTarget,
            changeOrigin: true,
          },
        },
      },
      build: {
        rollupOptions: {
          output: {
            manualChunks: {
              react: ['react', 'react-dom', 'react-router-dom'],
              charts: ['recharts'],
            },
          },
        },
      },
      plugins: [react(), stylesheetAfterBootScreen()],
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
