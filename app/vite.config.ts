/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // Relative paths, so the built app works from any folder or sub-path of a static host.
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // 'prompt': the new version waits until main.tsx decides it is a good moment to switch
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon-180x180.png', 'favicon.ico'],
      manifest: {
        name: 'SOKRATES',
        short_name: 'SOKRATES',
        description: 'Systém pre tréningy, plánovanie a sledovanie výsledkov. Funguje aj bez internetu.',
        lang: 'sk',
        theme_color: '#151412',
        background_color: '#151412',
        display: 'standalone',
        orientation: 'portrait',
        start_url: './',
        scope: './',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Everything the app needs, so it opens with no network.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}', 'assets/*.webp'],
        // sculptures only the design page shows, and
        // the fonts' Cyrillic, Greek and Vietnamese letters: the browser fetches them online if a name ever needs them
        globIgnores: ['**/*-{cyrillic,cyrillic-ext,greek,greek-ext,vietnamese}-*.woff2', '**/*-full-*.webp', '**/medal-{consistency,progress}-*.webp'],
        navigateFallback: 'index.html',
        // exercise pictures: fetched once when first shown, then kept for offline
        runtimeCaching: [
          {
            urlPattern: ({ url }: { url: URL }) => /\/exercises\/.+\.webp$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'exercise-pictures', expiration: { maxEntries: 200 } },
          },
        ],
        // push notifications (the rest is over): see public/push-sw.js
        importScripts: ['push-sw.js'],
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        // the libraries in files of their own: they change far less often than the app, so a new version of the app
        // downloads only the app's own code and the phone keeps the libraries it already has
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/, priority: 3 },
            { name: 'supabase', test: /node_modules[\\/](@supabase|iceberg-js|tslib)[\\/]/, priority: 2 },
            { name: 'dexie', test: /node_modules[\\/](dexie|dexie-react-hooks)[\\/]/, priority: 1 },
          ],
        },
      },
    },
  },
  test: { include: ['src/**/*.test.ts'], setupFiles: ['src/test-setup.ts'] },
})
