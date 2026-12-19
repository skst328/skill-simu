import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  build: {
    // 画面の JS はほとんどが React と Base UI で、標準の 500 kB を少し超える。大きく増えたときには気づけるよう、上げ幅は小さくする
    chunkSizeWarningLimit: 600,
  },
})
