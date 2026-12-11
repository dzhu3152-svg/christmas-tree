import { useEffect, useRef } from 'react';
import { createHandInterpreter, EMPTY_HAND } from './interaction';
import { drawHandOverlay } from './handOverlay';
import { publicAsset } from './assets';
import type { HandCommand, HandPointer } from './interaction';
import type { GestureRecognizer } from '@mediapipe/tasks-vision';

export type CameraStatus = { kind: 'off' | 'loading' | 'ready' | 'error'; message: string };
type Callbacks = {
  onPointer: (pointer: HandPointer) => void;
  onCommand: (command: HandCommand) => void;
  onStatus: (status: CameraStatus) => void;
  onTracking: (label: string) => void;
};

export function useHandControl(enabled: boolean, callbacks: Callbacks) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const skeletonRef = useRef<HTMLCanvasElement>(null);
  const latest = useRef(callbacks);
  useEffect(() => { latest.current = callbacks; }, [callbacks]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let recognizer: GestureRecognizer | null = null;
    let frameId = 0;
    let lastFrame = -1;
    let lastTick = 0;
    const interpret = createHandInterpreter();
    const video = videoRef.current;
    const canvas = skeletonRef.current;

    const dispose = () => {
      cancelAnimationFrame(frameId);
      stream?.getTracks().forEach(track => track.stop());
      stream = null;
      recognizer?.close();
      recognizer = null;
      if (video) video.srcObject = null;
      if (canvas) canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    };
    const fail = (error: unknown) => {
      if (cancelled) return;
      dispose();
      const name = error instanceof Error ? error.name : '';
      const message = name === 'NotAllowedError' ? '摄像头未获允许，仍可点击照片球'
        : name === 'NotFoundError' ? '没有找到摄像头，仍可用鼠标浏览'
        : '手势暂不可用，可以重试或用鼠标浏览';
      latest.current.onStatus({ kind: 'error', message });
    };
    const tick = (now: number) => {
      if (cancelled) return;
      try {
        // Limit CPU inference to 20 Hz; the scene keeps its own smooth render loop.
        if (recognizer && video && video.readyState >= 2 && video.currentTime !== lastFrame && now - lastTick >= 50) {
          lastTick = now; lastFrame = video.currentTime;
          const result = recognizer.recognizeForVideo(video, now);
          const hand = result.landmarks[0];
          const gesture = result.gestures[0]?.[0];
          if (canvas) {
            if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
              canvas.width = video.videoWidth; canvas.height = video.videoHeight;
            }
            const ctx = canvas.getContext('2d');
            if (ctx) drawHandOverlay(ctx, hand, canvas.width, canvas.height);
          }
          const interpreted = interpret(hand ? { landmarks: hand, gesture: gesture?.categoryName, score: gesture?.score } : null, now);
          latest.current.onTracking(!hand ? '把手掌放进画面' : interpreted.pointer.pinching ? '捏合 · 选择金球'
            : gesture?.categoryName === 'Closed_Fist' ? '握拳 · 聚拢成球'
            : gesture?.categoryName === 'Open_Palm' ? '张掌 · 圣诞树' : '已追踪掌心与 21 个关节');
          latest.current.onPointer(interpreted.pointer);
          if (interpreted.command) latest.current.onCommand(interpreted.command);
        }
        frameId = requestAnimationFrame(tick);
      } catch (error) { fail(error); }
    };

    const start = async () => {
      try {
        latest.current.onStatus({ kind: 'loading', message: '请允许摄像头访问' });
        const acquired = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false });
        if (cancelled) { acquired.getTracks().forEach(track => track.stop()); return; }
        stream = acquired;
        latest.current.onStatus({ kind: 'loading', message: '正在准备手势识别…' });
        const { FilesetResolver, GestureRecognizer } = await import('@mediapipe/tasks-vision');
        if (cancelled) return;
        const vision = await FilesetResolver.forVisionTasks(publicAsset('vision/wasm'));
        if (cancelled) return;
        const instance = await GestureRecognizer.createFromOptions(vision, {
          baseOptions: { modelAssetPath: publicAsset('vision/gesture_recognizer.task'), delegate: 'GPU' },
          runningMode: 'VIDEO', numHands: 1,
        });
        if (cancelled) { instance.close(); return; }
        recognizer = instance;
        if (!video) throw new Error('Video unavailable');
        video.srcObject = stream;
        await video.play();
        if (cancelled) return;
        latest.current.onStatus({ kind: 'ready', message: '手势已就绪 · 张开手掌试试' });
        frameId = requestAnimationFrame(tick);
      } catch (error) { fail(error); }
    };
    void start();
    return () => {
      cancelled = true;
      dispose();
      latest.current.onPointer({ ...EMPTY_HAND });
      latest.current.onTracking('手势未开启');
    };
  }, [enabled]);
  return { videoRef, skeletonRef };
}
