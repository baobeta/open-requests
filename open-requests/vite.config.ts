import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { DEFAULT_PORT, LOCAL_ADDRESS } from './src/core/localServer.ts'

const PAGE_FOLDER = resolve(import.meta.dirname, 'src/shell/page')
const FOLDERS_FOR_THE_PAGE = ['src', 'node_modules'].map((folder) => resolve(import.meta.dirname, folder))

export default defineConfig({
  root: PAGE_FOLDER,
  plugins: [vue(), tailwindcss()],
  build: {
    outDir: resolve(import.meta.dirname, 'dist'),
    emptyOutDir: true,
    assetsInlineLimit: 0,
    rolldownOptions: { output: { codeSplitting: false } },
  },
  server: {
    fs: { allow: FOLDERS_FOR_THE_PAGE },
    proxy: { '/api': `http://${LOCAL_ADDRESS}:${process.env.DATA_PORT ?? DEFAULT_PORT}` },
  },
})
