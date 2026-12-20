import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@client': path.resolve(__dirname, './src/client'),
    },
  },
  // 两个页面：网页（index.html）和桌宠（desk.html，由 desktop/ 里的 Electron 打开）。
  build: {
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        desk: path.resolve(__dirname, 'desk.html'),
      },
    },
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
})
