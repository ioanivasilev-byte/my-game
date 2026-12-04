import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `vite build --mode artifact` produces one self-contained HTML file (dist-artifact/index.html)
// that can be hosted anywhere, e.g. as a shareable web page.
export default defineConfig(({ mode }) => ({
  plugins: mode === 'artifact' ? [react(), viteSingleFile()] : [react()],
  base: './',
  build: {
    chunkSizeWarningLimit: 2500,
    outDir: mode === 'artifact' ? 'dist-artifact' : 'dist',
  },
}));
