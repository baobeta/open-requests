import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig, lazyPlugins } from 'vite-plus'
import { DEFAULT_PORT, LOCAL_ADDRESS } from '@open-requests/core/localServer'

const APP_FOLDER = import.meta.dirname
const PAGE_FOLDER = resolve(APP_FOLDER, 'src')
const WORKSPACE_ROOT = resolve(APP_FOLDER, '../..')
const FOLDERS_FOR_THE_PAGE = [
  PAGE_FOLDER,
  resolve(WORKSPACE_ROOT, 'packages/core/src'),
  resolve(APP_FOLDER, 'node_modules'),
  resolve(WORKSPACE_ROOT, 'node_modules'),
]
const CSS_READ_AS_TEXT = /\.css\?raw$/

export default defineConfig({
  root: PAGE_FOLDER,
  plugins: lazyPlugins(() => [vue(), tailwindcss()]),
  build: {
    outDir: resolve(APP_FOLDER, 'dist'),
    emptyOutDir: true,
    assetsInlineLimit: 0,
    rolldownOptions: { output: { codeSplitting: false } },
  },
  server: {
    fs: { allow: FOLDERS_FOR_THE_PAGE },
    proxy: {
      '/api': { target: `http://${LOCAL_ADDRESS}:${process.env.DATA_PORT ?? DEFAULT_PORT}`, changeOrigin: false },
    },
  },
  test: {
    projects: [
      {
        test: {
          name: 'page',
          root: APP_FOLDER,
          dir: 'src',
          environment: 'happy-dom',
          css: { include: [CSS_READ_AS_TEXT] },
        },
      },
      { test: { name: 'build', root: APP_FOLDER, dir: 'build' } },
    ],
  },
})
