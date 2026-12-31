import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite configuration is shared by the web build (`npm run dev`) and Tauri (`npm run tauri dev`).
// Tauri serves the frontend from the dev server, so the port must stay fixed.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  // Tauri expects a fixed port and does not like Vite clearing the terminal.
  clearScreen: false,
  server: {
    port: 5173,
    strictPort: true,
    host: 'localhost',
  },
  // Expose only these env prefixes to the client.
  envPrefix: ['VITE_', 'TAURI_'],
  build: {
    // WebView2 on Windows 10 and WKWebView on macOS 12 both support this target.
    target: 'chrome105',
    sourcemap: false,
    rollupOptions: {
      output: {
        // Keep the heavy, rarely changed libraries in their own long-cached chunks so a
        // change to application code does not invalidate the whole bundle.
        manualChunks: {
          flow: ['@xyflow/react'],
          motion: ['framer-motion'],
          zod: ['zod'],
        },
      },
    },
  },
});
