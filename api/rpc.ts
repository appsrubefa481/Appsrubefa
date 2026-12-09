import { handleRpc } from './_lib/rpc';

// Vercel Function (runtime Node.js, Web Standard fetch handler).
// APPS_SCRIPT_URL diisi di Vercel: Settings > Environment Variables.
// Batas waktu fungsi diatur di vercel.json (functions > maxDuration).

export default {
  fetch(request: Request): Promise<Response> {
    return handleRpc(request, { APPS_SCRIPT_URL: process.env.APPS_SCRIPT_URL, secureCookie: true });
  },
};
