/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// `vite build --mode preview-page` makes a self-contained build for hosts that serve the app
// from a sub-path and block service workers (e.g. a shared preview link).
export default defineConfig(({ mode }) => ({
  base: mode === 'preview-page' ? './' : '/',
  plugins: [
    react(),
    VitePWA({
      disable: mode === 'preview-page',
      registerType: 'autoUpdate',
      includeAssets: ['logo-white.svg', 'assets/*'],
      manifest: {
        name: 'Guestpass',
        short_name: 'Guestpass',
        description: 'Events made simple. Get out. Get in.',
        theme_color: '#f5f5f5',
        background_color: '#f5f5f5',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/logo-white.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] },
    }),
  ],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
}));
