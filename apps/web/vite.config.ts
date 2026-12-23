import fs from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const certPath = path.resolve(__dirname, 'certs/dev-cert.pem');
const keyPath = path.resolve(__dirname, 'certs/dev-key.pem');
const hasLocalCerts = fs.existsSync(certPath) && fs.existsSync(keyPath);

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@visionaid/shared-contracts': path.resolve(
        __dirname,
        '../../packages/shared-contracts/src/index.ts',
      ),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    ...(hasLocalCerts
      ? {
          https: {
            cert: fs.readFileSync(certPath),
            key: fs.readFileSync(keyPath),
          },
        }
      : {}),
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
});
