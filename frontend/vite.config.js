import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { '/api': 'http://localhost:4000' },
  },
  build: {
    rollupOptions: {
      output: {
        // O "-r2" no nome: no deploy de dez/2026 a Vercel mandou guardar por 1 ano até as respostas
        // 404 dos arquivos (vercel.json, já corrigido). Com outro nome, nenhum navegador usa esse
        // "não existe" guardado. Só mude isto de novo se precisar invalidar o que os navegadores guardaram.
        entryFileNames: 'assets/[name]-[hash]-r2.js',
        chunkFileNames: 'assets/[name]-[hash]-r2.js',
        assetFileNames: 'assets/[name]-[hash]-r2[extname]',
      },
    },
  },
});
