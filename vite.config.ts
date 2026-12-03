import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react-swc';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
        'react': path.resolve(__dirname, 'node_modules/react'),
        'react-dom': path.resolve(__dirname, 'node_modules/react-dom'),
      },
      dedupe: ['react', 'react-dom'],
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
      ],
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
    },
    build: {
      // Old phone WebViews (the in-app browser of YouTube, Facebook, etc. on Android) can be far
      // behind Chrome. Write the JavaScript so Chrome 64 / Safari 12 can still read it; otherwise
      // the app never starts there and only the server-rendered page shows.
      target: ['es2017', 'chrome64', 'safari12', 'firefox67', 'edge79'],
      cssTarget: ['chrome87', 'safari14', 'firefox78', 'edge88'],
      modulePreload: false,
      chunkSizeWarningLimit: 1000,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/browser-image-compression') || id.includes('node_modules/html-to-image')) {
              return 'heavy-tools';
            }
            if (id.includes('node_modules/firebase/') || id.includes('@firebase/')) {
              return 'firebase';
            }
            if (
              id.includes('node_modules/react/') ||
              id.includes('node_modules/react-dom/') ||
              id.includes('node_modules/lucide-react/') ||
              id.includes('node_modules/motion/') ||
              id.includes('node_modules/react-hot-toast/') ||
              id.includes('node_modules/axios')
            ) {
              return 'vendor';
            }
          }
        }
      }
    },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./src/tests/setup.ts'],
      css: false,
      coverage: {
        provider: 'v8',
        reporter: ['text', 'json', 'html'],
        exclude: [
          'node_modules/',
          'src/tests/',
          'dist/',
          'server.ts',
          'seed.mjs',
        ],
      },
    },
  };
});
