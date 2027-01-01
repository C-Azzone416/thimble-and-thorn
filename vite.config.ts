/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { feedbackSdkPlugin } from './scripts/feedback-sdk.mjs';
import { fontLicencesPlugin } from './scripts/font-licences.mjs';

// `npm run build:single` bundles everything into one HTML file, used for the shareable preview page.
// `npm run build:e2e` is the browser-test build: the only build where `?start=wildwood` and `?start=house` work.
export default defineConfig(({ command, mode }) => ({
  base: './',
  plugins: [feedbackSdkPlugin(), react(), fontLicencesPlugin(), ...(mode === 'single' ? [viteSingleFile()] : [])],
  // True for the dev server and unit tests ('serve'), and for the browser-test build.
  define: { __DEBUG_START__: JSON.stringify(command === 'serve' || mode === 'e2e') },
  build: { outDir: mode === 'single' ? 'dist-single' : mode === 'e2e' ? 'dist-e2e' : 'dist' },
  test: { environment: 'node', include: ['src/**/*.test.{ts,tsx}'] },
}));
