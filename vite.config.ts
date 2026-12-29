import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      manifest: {
        name: 'Karteikarten', short_name: 'Karteikarten', description: 'Karteikarten zum Lernen', lang: 'de', start_url: '/', scope: '/', display: 'standalone',
        background_color: '#ffd91a', theme_color: '#ffd91a',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['**/*-{cyrillic,greek,vietnamese,extra,math,symbols}*'],
        navigateFallback: '/index.html',
      },
    }),
  ],
})
