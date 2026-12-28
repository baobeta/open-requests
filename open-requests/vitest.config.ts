import { join } from 'node:path'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

const PAGE_FOLDER = join('shell', 'page')
const CSS_READ_AS_TEXT = /\.css\?raw$/

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'core and shell', dir: 'src', exclude: [join(PAGE_FOLDER, '**')] } },
      {
        plugins: [vue()],
        test: {
          name: 'page',
          dir: join('src', PAGE_FOLDER),
          environment: 'happy-dom',
          css: { include: [CSS_READ_AS_TEXT] },
        },
      },
    ],
  },
})
