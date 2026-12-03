import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import path from 'node:path';

const useHttps = process.env.VITE_HTTPS === '1';

export default defineConfig({
  base: process.env.VITE_BASE || '/',
  plugins: [react(), tailwindcss(), ...(useHttps ? [basicSsl()] : [])],
  resolve: {
    alias: {
      '@tensorflow/tfjs-tflite': path.resolve(
        __dirname,
        'node_modules/@tensorflow/tfjs-tflite/dist/tf-tflite.fesm.js'
      ),
    },
  },
  server: {
    port: 5173,
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'credentialless',
    },
    proxy: {
      '/api-ekyc': {
        target: 'https://ekyc.mdcsoftware.com.vn/api',
        changeOrigin: true,
        secure: true,
        rewrite: (p) => p.replace(/^\/api-ekyc/, ''),
      },
    },
  },
});
