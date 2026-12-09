/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import type { IncomingMessage } from 'node:http';
import { handleRpc } from './api/_lib/rpc.ts';

// Saat `npm run dev`, /api/rpc dilayani oleh handler yang SAMA dengan Vercel Function,
// sehingga perilaku cookie dan proxy di komputer lokal identik dengan produksi.
function rpcDevProxy(appsScriptUrl: string | undefined): Plugin {
  return {
    name: 'rubefa-rpc-dev',
    configureServer(server) {
      server.middlewares.use('/api/rpc', async (req: IncomingMessage, res) => {
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(c as Buffer);
        const headers = new Headers();
        for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
        const url = `http://${req.headers.host ?? 'localhost'}/api/rpc`;
        const request = new Request(url, {
          method: req.method,
          headers,
          body: req.method === 'POST' ? Buffer.concat(chunks) : undefined,
        });
        const response = await handleRpc(request, { APPS_SCRIPT_URL: appsScriptUrl, secureCookie: false });
        res.statusCode = response.status;
        response.headers.forEach((value, key) => res.setHeader(key, value));
        res.end(await response.text());
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ''); // tidak diberi awalan VITE_: tidak masuk bundle browser
  return {
    plugins: [react(), rpcDevProxy(env.APPS_SCRIPT_URL)],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    test: { environment: 'node', include: ['tests/**/*.test.ts'] },
  };
});
