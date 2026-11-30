import { defineConfig } from 'vite';

// Relative base so the build also works from a sub-path such as GitHub Pages.
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 1200 } });
