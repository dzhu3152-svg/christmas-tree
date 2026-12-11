import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandInterpreter, galleryReducer, INITIAL_GALLERY, PHOTO_PATHS, actionForHand, palmCenter } from '../src/interaction.ts';

const hand = (gesture = '', pinch = false, scale = 1) => {
  const landmarks = Array.from({ length: 21 }, () => ({ x: .5, y: .5 }));
  landmarks[5] = { x: .5 - .14 * scale, y: .6 };
  landmarks[17] = { x: .5 + .14 * scale, y: .6 };
  landmarks[8] = { x: .45, y: .35 };
  landmarks[4] = { x: .45 + (pinch ? .03 : .22) * scale, y: .35 };
  return { landmarks, gesture, score: .95 };
};

test('starts scattered; explicit fist and open palm always mean sphere and tree', () => {
  assert.equal(INITIAL_GALLERY.mode, 'scatter');
  for (const formation of ['scatter', 'sphere', 'tree']) {
    const state = galleryReducer(INITIAL_GALLERY, { type: formation });
    assert.equal(galleryReducer(state, actionForHand('fist', null)).mode, 'sphere');
    assert.equal(galleryReducer(state, actionForHand('open', null)).mode, 'tree');
    const focused = galleryReducer(state, { type: 'select', index: 7 });
    assert.equal(galleryReducer(focused, actionForHand('fist', null)).mode, 'sphere');
    assert.equal(galleryReducer(focused, actionForHand('open', null)).mode, 'tree');
  }
});

test('photo returns to its original formation; switching gestures exits the photo', () => {
  for (const formation of ['scatter', 'sphere', 'tree']) {
    const state = galleryReducer(INITIAL_GALLERY, { type: formation });
    const photo = galleryReducer(state, { type: 'select', index: 7 });
    assert.deepEqual(galleryReducer(photo, { type: 'back' }), state);
  }
});

test('stable recognized gestures drive the actual scene actions', () => {
  const interpret = createHandInterpreter();
  let state = INITIAL_GALLERY;
  interpret(hand('Closed_Fist'), 0);
  state = galleryReducer(state, actionForHand(interpret(hand('Closed_Fist'), 450).command, null));
  assert.equal(state.mode, 'sphere');
  interpret(hand('Open_Palm'), 1250);
  state = galleryReducer(state, actionForHand(interpret(hand('Open_Palm'), 1700).command, null));
  assert.equal(state.mode, 'tree');
});

test('selection rejects invalid photos, pinch needs a target, and navigation wraps', () => {
  for (const index of [-1, PHOTO_PATHS.length, 2.5, NaN]) assert.deepEqual(galleryReducer(INITIAL_GALLERY, { type: 'select', index }), INITIAL_GALLERY);
  assert.equal(actionForHand('pinch', null), null);
  const photo = galleryReducer(INITIAL_GALLERY, actionForHand('pinch', 0));
  assert.equal(photo.selected, 0);
  assert.equal(galleryReducer(photo, { type: 'step', direction: -1 }).selected, PHOTO_PATHS.length - 1);
  assert.equal(galleryReducer({ ...photo, selected: PHOTO_PATHS.length - 1 }, { type: 'step', direction: 1 }).selected, 0);
});

test('palm remains tracked during a fist while photo aiming is disabled', () => {
  const interpret = createHandInterpreter();
  const result = interpret(hand('Closed_Fist'), 0);
  assert.equal(result.pointer.detected, true);
  assert.equal(result.pointer.active, false);
  assert.ok(result.pointer.palmX >= 0 && result.pointer.palmX <= 1);
  const palm = palmCenter(hand().landmarks);
  assert.ok(palm.y > .5 && palm.y < .6);
  assert.equal(interpret(null, 500).pointer.detected, false);
});

test('open palm requires a stable hold and emits only once', () => {
  const interpret = createHandInterpreter();
  assert.equal(interpret(hand('Open_Palm'), 0).command, null);
  assert.equal(interpret(hand('Open_Palm'), 250).command, null);
  assert.equal(interpret(hand('Open_Palm'), 430).command, 'open');
  assert.equal(interpret(hand('Open_Palm'), 1700).command, null);
});

test('short tracking dropout cannot repeat a held fist and change formation twice', () => {
  const interpret = createHandInterpreter();
  interpret(hand('Closed_Fist'), 0);
  assert.equal(interpret(hand('Closed_Fist'), 450).command, 'fist');
  assert.equal(interpret(null, 600).command, null);
  assert.equal(interpret(hand('Closed_Fist'), 700).command, null);
  assert.equal(interpret(hand('Closed_Fist'), 1900).command, null);
});

test('pinch uses palm-relative distance at different distances from the camera', () => {
  for (const scale of [.4, 1, 1.8]) {
    const interpret = createHandInterpreter();
    assert.equal(interpret(hand('', true, scale), 0).command, null);
    assert.equal(interpret(hand('', true, scale), 130).command, 'pinch');
    assert.equal(interpret(hand('', true, scale), 1000).command, null);
    interpret(hand('', false, scale), 1100);
    interpret(hand('', true, scale), 1200);
    assert.equal(interpret(hand('', true, scale), 1340).command, 'pinch');
  }
});

test('a closed fist with touching fingertips is never interpreted as a photo pinch', () => {
  const interpret = createHandInterpreter();
  interpret(hand('Closed_Fist', true), 0);
  const result = interpret(hand('Closed_Fist', true), 500);
  assert.equal(result.command, 'fist');
  assert.equal(result.pointer.active, false);
});

test('low-confidence poses and absent hands do not trigger commands', () => {
  const interpret = createHandInterpreter();
  const uncertain = { ...hand('Open_Palm'), score: .2 };
  for (const t of [0, 500, 1000]) assert.equal(interpret(uncertain, t).command, null);
  const lost = interpret(null, 2000);
  assert.equal(lost.pointer.active, false);
  assert.equal(lost.command, null);
});

test('release then hold allows a deliberate second fist, cursor stays in bounds', () => {
  const interpret = createHandInterpreter();
  interpret(hand('Closed_Fist'), 0);
  assert.equal(interpret(hand('Closed_Fist'), 450).command, 'fist');
  interpret(hand(), 1000);
  interpret(hand('Closed_Fist'), 1200);
  assert.equal(interpret(hand('Closed_Fist'), 1700).command, 'fist');
  const edge = hand(); edge.landmarks[8] = { x: -3, y: 8 };
  const { pointer } = interpret(edge, 1900);
  assert.ok(pointer.x >= 0 && pointer.x <= 1 && pointer.y >= 0 && pointer.y <= 1);
});
