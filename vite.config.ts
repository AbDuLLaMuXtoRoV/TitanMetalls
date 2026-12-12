import { resolve } from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const api = 'http://127.0.0.1:4173';

export default defineConfig(({ isSsrBuild, mode }) => {
  // The admin panel is only built when switched on (TITAN_ADMIN=on in .env).
  const adminEnabled = (process.env.TITAN_ADMIN ?? loadEnv(mode, import.meta.dirname, 'TITAN_').TITAN_ADMIN) === 'on';

  return {
    plugins: [react()],
    build: isSsrBuild
      ? // The page renderer (`vite build --ssr src/entry-server.tsx`): used by scripts/prerender.mjs and, with the admin on, by the server.
        { outDir: 'dist-ssr', emptyOutDir: true, copyPublicDir: false }
      : {
          rollupOptions: {
            // The public website, plus the admin panel (served under /admin) when it is switched on.
            input: {
              site: resolve(import.meta.dirname, 'index.html'),
              ...(adminEnabled ? { admin: resolve(import.meta.dirname, 'admin/index.html') } : {}),
            },
          },
        },
    server: {
      // In development (`npm run dev` on :5173) the quote endpoint (and the admin API, when on) come from `npm start`.
      port: 5173,
      proxy: {
        '/api': { target: api, changeOrigin: false },
        '/media': { target: api },
      },
    },
  };
});
