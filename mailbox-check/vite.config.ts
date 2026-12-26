import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { defineConfig } from 'vitest/config'

// Client information is typed into this page, so the built file is not allowed
// to contact any server. The browser enforces this, whatever the code does.
const policy = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  'font-src data:',
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ')

// One HTML file, so it can be opened by double-clicking and needs no server.
export default defineConfig({
  plugins: [
    react(),
    viteSingleFile(),
    {
      name: 'no-network',
      apply: 'build',
      transformIndexHtml: () => [
        { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' },
      ],
    },
  ],
  build: { assetsInlineLimit: Number.MAX_SAFE_INTEGER },
})
