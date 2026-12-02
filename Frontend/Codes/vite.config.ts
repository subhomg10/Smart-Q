import { defineConfig } from 'vitest/config';
import type { ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

function terminalProxyLogs(label: string): NonNullable<ProxyOptions['configure']> {
  return (proxy) => {
    proxy.on('proxyReq', (proxyReq, req) => {
      console.log(`[SMART-Q][PROXY → ${label}] ${req.method ?? 'GET'} ${req.url ?? ''}`);
    });
    proxy.on('proxyRes', (proxyRes, req) => {
      console.log(`[SMART-Q][PROXY ← ${label}] ${proxyRes.statusCode ?? 0} ${req.method ?? 'GET'} ${req.url ?? ''}`);
    });
    proxy.on('error', (error, req) => {
      console.error(`[SMART-Q][PROXY ! ${label}] ${req.method ?? 'GET'} ${req.url ?? ''} · ${error.message}`);
    });
  };
}

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    open: false,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        configure: terminalProxyLogs('HTTP'),
      },
      '/ws': {
        target: 'ws://127.0.0.1:8000',
        ws: true,
        changeOrigin: true,
        configure: terminalProxyLogs('WEBSOCKET'),
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
  },
});
