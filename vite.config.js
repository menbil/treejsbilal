import { defineConfig } from 'vite';
import glsl from 'vite-plugin-glsl';

export default defineConfig({
  base: './',
  publicDir: 'public',
  plugins: [glsl({ compress: false })],
  build: {
    outDir: 'dist',         
    emptyOutDir: true,         
    assetsDir: 'assets',
    sourcemap: false,
  },
  server: {
    host: true,
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
  },
});