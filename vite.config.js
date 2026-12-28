import { defineConfig } from 'vite';
export default defineConfig(({mode})=>({ base: './', server: { hmr: false }, build: { assetsInlineLimit:mode==='standalone'?4000000:4096, chunkSizeWarningLimit: 900 } }));
