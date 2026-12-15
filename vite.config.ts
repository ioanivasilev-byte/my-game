import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
// @ts-expect-error plain ESM module without types
import { createRelay } from './server/relay.mjs';

/** Runs the online relay inside the dev server, so `npm run dev` also hosts LAN / online rooms on /ws. */
function onlineRelay(): Plugin {
  return {
    name: 'blackout-online-relay',
    configureServer(server) {
      if (server.httpServer) createRelay().attach(server.httpServer);
    },
    configurePreviewServer(server) {
      if (server.httpServer) createRelay().attach(server.httpServer);
    },
  };
}

export default defineConfig({
  plugins: [react(), onlineRelay()],
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
});
