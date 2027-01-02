import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { fs: { allow: ['..'] } },
  build: {
    cssCodeSplit: true,
    reportCompressedSize: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('/firebase/')) return 'firebase-vendor';
          if (id.includes('socket.io-client') || id.includes('engine.io-client') || id.includes('socket.io-parser')) return 'socket-vendor';
          if (id.includes('@react-three') || id.includes('/drei/') || id.includes('/zustand/')) return 'r3f-vendor';
          if (id.includes('/three/')) return 'three-vendor';
          if (id.includes('react-dom') || id.includes('/react/')) return 'react-vendor';
        }
      }
    }
  }
});
