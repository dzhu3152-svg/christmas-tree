import test from 'node:test';
import assert from 'node:assert/strict';
import { publicAsset } from '../src/assets.ts';

test('photos and hand assets resolve both at localhost and a GitHub Pages project path', () => {
  for (const path of ['photos/top.jpg', 'photos/31.jpg', 'vision/wasm', 'vision/gesture_recognizer.task']) {
    assert.equal(publicAsset(path, '/'), `/${path}`);
    assert.equal(publicAsset(path, '/christmas-tree/'), `/christmas-tree/${path}`);
  }
  assert.equal(publicAsset('/photos/1.jpg', '/christmas-tree'), '/christmas-tree/photos/1.jpg');
});
