import { publicAsset } from './assets.ts';

export const PHOTO_PATHS = [publicAsset('photos/top.jpg'), ...Array.from({ length: 31 }, (_, i) => publicAsset(`photos/${i + 1}.jpg`))];

export type Formation = 'scatter' | 'sphere' | 'tree';
export type GalleryMode = Formation | 'focus';
export type GalleryState = { mode: GalleryMode; selected: number | null; formation: Formation };
export type GalleryAction =
  | { type: Formation | 'back' }
  | { type: 'select'; index: number }
  | { type: 'step'; direction: -1 | 1 };

export const INITIAL_GALLERY: GalleryState = { mode: 'scatter', selected: null, formation: 'scatter' };

export function galleryReducer(state: GalleryState, action: GalleryAction): GalleryState {
  switch (action.type) {
    case 'scatter': case 'sphere': case 'tree': return { mode: action.type, formation: action.type, selected: null };
    case 'back': return state.mode === 'focus' ? { mode: state.formation, formation: state.formation, selected: null } : INITIAL_GALLERY;
    case 'select':
      return Number.isInteger(action.index) && action.index >= 0 && action.index < PHOTO_PATHS.length
        ? { ...state, mode: 'focus', selected: action.index } : state;
    case 'step':
      return state.mode === 'focus' && state.selected !== null
        ? { ...state, selected: (state.selected + action.direction + PHOTO_PATHS.length) % PHOTO_PATHS.length } : state;
  }
}

export type Landmark = { x: number; y: number; z?: number };
export type HandInput = { landmarks: Landmark[]; gesture?: string; score?: number };
export type HandPointer = { active: boolean; x: number; y: number; pinching: boolean; detected: boolean; palmX: number; palmY: number };
export type HandCommand = 'open' | 'fist' | 'pinch';
export const EMPTY_HAND: HandPointer = { active: false, x: 0.5, y: 0.5, pinching: false, detected: false, palmX: .5, palmY: .5 };

export function actionForHand(command: HandCommand, selectedTarget: number | null): GalleryAction | null {
  if (command === 'open') return { type: 'tree' };
  if (command === 'fist') return { type: 'sphere' };
  return selectedTarget === null ? null : { type: 'select', index: selectedTarget };
}

export function palmCenter(landmarks: Landmark[]): Landmark {
  const ids = [0, 5, 9, 13, 17];
  return ids.reduce((p, id) => ({ x: p.x + landmarks[id].x / 5, y: p.y + landmarks[id].y / 5 }), { x: 0, y: 0 });
}

const distance = (a: Landmark, b: Landmark) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** Debounce poses, normalize pinches to palm size, and emit once per held gesture. */
export function createHandInterpreter() {
  let pose = '';
  let poseSince = 0;
  let emittedPose = '';
  let pinchSince: number | null = null;
  let pinchLatched = false;
  let lastCommand = -Infinity;
  let lastSeen = -Infinity;
  let previous = { ...EMPTY_HAND };

  return (input: HandInput | null, now: number): { pointer: HandPointer; command: HandCommand | null } => {
    if (!input || input.landmarks.length < 21) {
      // A dropped frame must not re-arm a held fist or pinch.
      if (now - lastSeen > 450) {
        pose = ''; emittedPose = ''; pinchSince = null; pinchLatched = false;
      }
      previous = { ...previous, active: false, pinching: false, detected: false };
      return { pointer: previous, command: null };
    }
    lastSeen = now;
    const lm = input.landmarks;
    const palm = palmCenter(lm);
    const recognized = (input.score ?? 0) >= 0.65 ? input.gesture ?? '' : '';
    const closed = recognized === 'Closed_Fist';
    const ratio = distance(lm[4], lm[8]) / Math.max(0.035, distance(lm[5], lm[17]));
    const pinching = !closed && ratio < (pinchSince !== null ? 0.55 : 0.36);
    const smoothing = previous.active ? 0.38 : 1;
    previous = {
      active: !closed,
      x: previous.x + (clamp((1 - lm[8].x - 0.12) / 0.76) - previous.x) * smoothing,
      y: previous.y + (clamp((lm[8].y - 0.1) / 0.8) - previous.y) * smoothing,
      pinching,
      detected: true,
      palmX: previous.palmX + (1 - palm.x - previous.palmX) * smoothing,
      palmY: previous.palmY + (palm.y - previous.palmY) * smoothing,
    };
    let command: HandCommand | null = null;
    if (pinching) {
      pinchSince ??= now;
      if (!pinchLatched && now - pinchSince >= 120 && now - lastCommand >= 650) {
        command = 'pinch'; pinchLatched = true;
      }
    } else {
      pinchSince = null; pinchLatched = false;
    }
    const nextPose = pinching ? '' : recognized;
    if (nextPose !== pose) { pose = nextPose; poseSince = now; emittedPose = ''; }
    if (!command && pose !== emittedPose && now - poseSince >= 420 && now - lastCommand >= 750) {
      if (pose === 'Open_Palm') command = 'open';
      if (pose === 'Closed_Fist') command = 'fist';
      if (command) emittedPose = pose;
    }
    if (command) lastCommand = now;
    return { pointer: previous, command };
  };
}
