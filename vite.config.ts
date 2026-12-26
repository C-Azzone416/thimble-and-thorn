/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { feedbackSdkPlugin } from './scripts/feedback-sdk.mjs';
import { fontLicencesPlugin } from './scripts/font-licences.mjs';

// `npm run build:single` bundles everything into one HTML file, used for the shareable preview page.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [feedbackSdkPlugin(), react(), fontLicencesPlugin(), ...(mode === 'single' ? [viteSingleFile()] : [])],
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist' },
  test: { environment: 'node', include: ['src/**/*.test.{ts,tsx}'] },
}));
