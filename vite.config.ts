import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  publicDir: 'public',
  build: {
    outDir: 'dist',
    sourcemap: true,
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/')) return 'vendor-three';
          if (
            id.includes('node_modules/@react-three/') ||
            id.includes('node_modules/three-stdlib')
          ) {
            return 'vendor-r3f';
          }
          if (
            id.includes('node_modules/gsap') ||
            id.includes('node_modules/zustand') ||
            id.includes('node_modules/react')
          ) {
            return 'vendor-core';
          }
        },
      },
    },
  },
});
