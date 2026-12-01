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
          const norm = id.replaceAll('\\', '/');
          if (norm.includes('/node_modules/three/')) return 'vendor-three';
          if (
            norm.includes('/node_modules/@react-three/') ||
            norm.includes('/node_modules/three-stdlib/')
          ) {
            return 'vendor-r3f';
          }
          if (
            norm.includes('/node_modules/gsap/') ||
            norm.includes('/node_modules/zustand/') ||
            norm.includes('/node_modules/react/') ||
            norm.includes('/node_modules/react-dom/')
          ) {
            return 'vendor-core';
          }
        },
      },
    },
  },
});
