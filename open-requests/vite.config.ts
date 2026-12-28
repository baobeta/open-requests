import { join, resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig, lazyPlugins } from 'vite-plus'
import { DEFAULT_PORT, LOCAL_ADDRESS } from '@open-requests/core/localServer'

const PAGE_FOLDER = join('src', 'shell', 'page')
const FOLDERS_FOR_THE_PAGE = ['src', 'node_modules'].map((folder) => resolve(import.meta.dirname, folder))
const CSS_READ_AS_TEXT = /\.css\?raw$/

export default defineConfig({
  root: resolve(import.meta.dirname, PAGE_FOLDER),
  plugins: lazyPlugins(() => [vue(), tailwindcss()]),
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
  test: {
    projects: [
      { test: { name: 'core and shell', root: import.meta.dirname, dir: 'src', exclude: [join('shell', 'page', '**')] } },
      {
        test: {
          name: 'page',
          root: import.meta.dirname,
          dir: PAGE_FOLDER,
          environment: 'happy-dom',
          css: { include: [CSS_READ_AS_TEXT] },
        },
      },
    ],
  },
})
