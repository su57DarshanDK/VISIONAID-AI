import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const ortDist = path.join(rootDir, 'node_modules', 'onnxruntime-web', 'dist');
const targetOrtDir = path.join(rootDir, 'apps', 'web', 'public', 'ort');

if (!fs.existsSync(ortDist)) {
  console.warn('[prepare-web-assets] onnxruntime-web/dist not found; skipping WASM copy.');
  process.exit(0);
}

fs.mkdirSync(targetOrtDir, { recursive: true });

for (const file of fs.readdirSync(ortDist)) {
  if (file.startsWith('ort-wasm') && (file.endsWith('.wasm') || file.endsWith('.mjs'))) {
    fs.copyFileSync(path.join(ortDist, file), path.join(targetOrtDir, file));
  }
}

console.info('[prepare-web-assets] Copied ONNX Runtime Web WASM assets to apps/web/public/ort/');
