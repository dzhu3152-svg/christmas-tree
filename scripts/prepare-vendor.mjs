import { cp, mkdir, readdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));

// Bundle the pinned MediaPipe runtime and models with the website so a visitor
// does not need a second CDN connection before using their camera.
await rm(path.join(root, 'public', 'vendor', 'camera_utils'), { recursive: true, force: true });
for (const name of ['hands']) {
  const source = path.join(root, 'node_modules', '@mediapipe', name);
  const destination = path.join(root, 'public', 'vendor', name);
  await rm(destination, { recursive: true, force: true });
  await mkdir(destination, { recursive: true });
  for (const file of await readdir(source)) {
    if (/\.(js|wasm|data|tflite|binarypb)$/.test(file)) {
      await cp(path.join(source, file), path.join(destination, file));
    }
  }
}
console.log('Prepared local MediaPipe scripts and models.');
