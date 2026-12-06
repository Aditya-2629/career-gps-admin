import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      'react-router-dom',
      '@tanstack/react-table',
      'framer-motion',
      'lucide-react',
      'recharts',
      'jspdf',
      'jspdf-autotable',
    ],
  },
  server: {
    port: 5174,
    strictPort: true,
  },
  preview: {
    port: 5174,
  },
});
