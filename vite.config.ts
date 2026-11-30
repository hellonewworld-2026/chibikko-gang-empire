import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so the app works identically at / and on GitHub Pages (/chibikko-gang-empire/)
  base: './',
  server: {
    allowedHosts: true,
  },
  preview: {
    allowedHosts: true,
  },
});
