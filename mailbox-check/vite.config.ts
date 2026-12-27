import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { defineConfig } from 'vitest/config'

const noNetworkContentSecurityPolicy = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  'font-src data:',
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ')

export default defineConfig({
  plugins: [
    react(),
    viteSingleFile(),
    {
      name: 'no-network',
      apply: 'build',
      transformIndexHtml: () => [
        { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: noNetworkContentSecurityPolicy }, injectTo: 'head-prepend' },
      ],
    },
  ],
  build: { assetsInlineLimit: Number.MAX_SAFE_INTEGER },
  test: { environment: 'jsdom' },
})
