import webfontDownload from 'vite-plugin-webfont-dl';
import version from 'vite-plugin-package-version';
import { serviceWorkerBuild } from './service-worker-build.js';

export default {
  plugins: [webfontDownload(), version(), serviceWorkerBuild()],
  build: {
    minify: false,
    cssMinify: false,
    sourcemap: false,
    rollupOptions: {
      input: {
        main: 'index.html',
        error: '404.html',
        resetcookies: 'resetcookies.html'
      }
    },
    target: 'esnext',
  }
};
