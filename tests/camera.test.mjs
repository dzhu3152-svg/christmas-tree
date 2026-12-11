import test from 'node:test';
import assert from 'node:assert/strict';
import { createCameraController, describeCameraError, requestCameraStream } from '../lib/camera.ts';

const namedError = name => new DOMException(name, name);
const deferred = () => {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
};

function fixture({ getUserMedia, play, onFrame } = {}) {
  const listeners = new Map();
  const track = {
    stops: 0,
    stop() { this.stops++; },
    addEventListener(name, callback) { listeners.set(name, callback); },
    removeEventListener(name) { listeners.delete(name); },
  };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  const video = { srcObject: null, readyState: 2, play: play ?? (async () => {}), pause() {} };
  const frames = new Map();
  const errors = [];
  let nextId = 0;
  const camera = createCameraController(video, onFrame ?? (async () => {}), error => errors.push(error), {
    mediaDevices: { getUserMedia: getUserMedia ?? (async () => stream) },
    requestFrame(callback) { const id = ++nextId; frames.set(id, callback); return id; },
    cancelFrame(id) { frames.delete(id); },
  });
  return { camera, video, track, stream, frames, errors, listeners };
}

test('missing camera is distinguished from permission and device access failures', () => {
  assert.equal(describeCameraError(namedError('NotFoundError')).title, '未检测到摄像头');
  assert.equal(describeCameraError(namedError('NotAllowedError')).title, '摄像头权限未开启');
  assert.equal(describeCameraError(namedError('NotReadableError')).title, '摄像头暂时无法使用');
  assert.equal(describeCameraError(namedError('NotSupportedError')).title, '当前浏览器无法调用摄像头');
});

test('an unavailable browser camera API gets an actionable error', async () => {
  await assert.rejects(requestCameraStream(undefined), { name: 'NotSupportedError' });
});

test('a mismatched preferred camera falls back to any video source without requesting audio', async () => {
  const calls = [];
  const stream = {};
  const result = await requestCameraStream({ async getUserMedia(constraints) {
    calls.push(constraints);
    if (calls.length === 1) throw namedError('OverconstrainedError');
    return stream;
  } });
  assert.equal(result, stream);
  assert.equal(calls[0].audio, false);
  assert.deepEqual(calls[1], { video: true, audio: false });
});

test('permission denial is not retried as a device configuration problem', async () => {
  let calls = 0;
  await assert.rejects(requestCameraStream({ async getUserMedia() {
    calls++;
    throw namedError('NotAllowedError');
  } }), { name: 'NotAllowedError' });
  assert.equal(calls, 1);
});

test('a missing camera remains NotFoundError after the unrestricted fallback', async () => {
  let calls = 0;
  await assert.rejects(requestCameraStream({ async getUserMedia() {
    calls++;
    throw namedError('NotFoundError');
  } }), { name: 'NotFoundError' });
  assert.equal(calls, 2);
});

test('cancelling while permission is pending stops any stream granted later', async () => {
  const grant = deferred();
  const f = fixture({ getUserMedia: () => grant.promise });
  const starting = f.camera.start();
  f.camera.stop();
  grant.resolve(f.stream);
  await starting;
  assert.equal(f.track.stops, 1);
  assert.equal(f.video.srcObject, null);
  assert.equal(f.frames.size, 0);
});

test('a playback failure releases the acquired camera', async () => {
  const f = fixture({ play: async () => { throw namedError('NotAllowedError'); } });
  await assert.rejects(f.camera.start(), { name: 'NotAllowedError' });
  assert.equal(f.track.stops, 1);
  assert.equal(f.video.srcObject, null);
});

test('stopping during inference does not schedule another camera frame', async () => {
  const inference = deferred();
  const f = fixture({ onFrame: () => inference.promise });
  await f.camera.start();
  const [id, frame] = [...f.frames][0];
  f.frames.delete(id);
  const pendingFrame = frame();
  assert.equal(f.frames.size, 0);
  f.camera.stop();
  inference.resolve();
  await pendingFrame;
  assert.equal(f.frames.size, 0);
  assert.equal(f.track.stops, 1);
});

test('unplugging the camera reports a device failure and cleans up', async () => {
  const f = fixture();
  await f.camera.start();
  f.listeners.get('ended')();
  assert.equal(f.errors[0].name, 'NotReadableError');
  assert.equal(f.track.stops, 1);
  assert.equal(f.video.srcObject, null);
  assert.equal(f.frames.size, 0);
});

test('an old camera cannot detach a newer stream while playback resolves', async () => {
  const playback = deferred();
  const f = fixture({ play: () => playback.promise });
  const starting = f.camera.start();
  await new Promise(resolve => setImmediate(resolve));
  const newerStream = {};
  f.video.srcObject = newerStream;
  f.camera.stop();
  playback.resolve();
  await starting;
  assert.equal(f.video.srcObject, newerStream);
  assert.equal(f.frames.size, 0);
});

test('native animation frame functions are not called with the dependency object as their receiver', async () => {
  const savedNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const savedRequest = globalThis.requestAnimationFrame;
  const savedCancel = globalThis.cancelAnimationFrame;
  const f = fixture();
  const receivers = [];
  try {
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: { getUserMedia: async () => f.stream } } });
    globalThis.requestAnimationFrame = function () { receivers.push(this); return 1; };
    globalThis.cancelAnimationFrame = function () { receivers.push(this); };
    const camera = createCameraController(f.video, async () => {}, error => { throw error; });
    await camera.start();
    camera.stop();
    assert.equal(receivers.length, 2);
    assert.ok(receivers.every(receiver => receiver === undefined || receiver === globalThis));
  } finally {
    if (savedNavigator) Object.defineProperty(globalThis, 'navigator', savedNavigator);
    else delete globalThis.navigator;
    if (savedRequest) globalThis.requestAnimationFrame = savedRequest;
    else delete globalThis.requestAnimationFrame;
    if (savedCancel) globalThis.cancelAnimationFrame = savedCancel;
    else delete globalThis.cancelAnimationFrame;
  }
});
