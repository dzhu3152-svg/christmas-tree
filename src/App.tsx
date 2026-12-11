import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import GalaxyScene, { PARTICLE_COUNT } from './GalaxyScene';
import { EMPTY_HAND, INITIAL_GALLERY, PHOTO_PATHS, actionForHand, galleryReducer } from './interaction';
import type { HandCommand, HandPointer } from './interaction';
import { useHandControl } from './useHandControl';
import type { CameraStatus } from './useHandControl';

function StarMark() {
  return <svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><path d="M20 2c0 12-6 18-18 18 12 0 18 6 18 18 0-12 6-18 18-18C26 20 20 14 20 2Z" stroke="currentColor" /><path d="m20 10 3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7Z" fill="currentColor" /></svg>;
}

export default function App() {
  const [gallery, dispatch] = useReducer(galleryReducer, INITIAL_GALLERY);
  const [hovered, setHovered] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [preview, setPreview] = useState(true);
  const [trackingLabel, setTrackingLabel] = useState('把手掌放进画面');
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>({ kind: 'off', message: '鼠标或手势，都能开启回忆' });
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const hand = useRef<HandPointer>({ ...EMPTY_HAND });
  const hoveredRef = useRef<number | null>(null);
  const galleryRef = useRef(gallery);
  const cursor = useRef<HTMLDivElement>(null);
  const primaryButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const previousMode = useRef(gallery.mode);
  useEffect(() => { galleryRef.current = gallery; }, [gallery]);
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const onHover = useCallback((index: number | null) => { hoveredRef.current = index; setHovered(index); }, []);
  const onSelect = useCallback((index: number) => { setPickerOpen(false); dispatch({ type: 'select', index }); }, []);
  const onPointer = useCallback((pointer: HandPointer) => {
    hand.current = pointer;
    if (cursor.current) {
      cursor.current.style.left = `${pointer.x * 100}%`;
      cursor.current.style.top = `${pointer.y * 100}%`;
      cursor.current.style.opacity = pointer.active ? '1' : '0';
      cursor.current.dataset.pinching = String(pointer.pinching);
    }
  }, []);
  const onCommand = useCallback((command: HandCommand) => {
    const action = actionForHand(command, galleryRef.current.mode === 'focus' ? null : hoveredRef.current);
    if (action) { dispatch(action); setPickerOpen(false); }
  }, []);
  const onStatus = useCallback((status: CameraStatus) => {
    setCameraStatus(status);
    if (status.kind === 'error') { setCameraEnabled(false); setPreview(false); }
  }, []);
  const { videoRef, skeletonRef } = useHandControl(cameraEnabled, { onPointer, onCommand, onStatus, onTracking: setTrackingLabel });
  useEffect(() => {
    const handler = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') { setPickerOpen(false); dispatch({ type: 'back' }); }
      if (gallery.mode === 'focus' && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault(); dispatch({ type: 'step', direction: event.key === 'ArrowLeft' ? -1 : 1 });
      }
      if (event.code === 'Space' && !(event.target instanceof HTMLElement && event.target.closest('button, a, input'))) {
        event.preventDefault(); dispatch({ type: gallery.mode === 'sphere' ? 'tree' : 'sphere' });
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [gallery.mode]);
  useEffect(() => {
    if (gallery.mode === 'focus') closeButton.current?.focus({ preventScroll: true });
    else if (previousMode.current === 'focus') primaryButton.current?.focus({ preventScroll: true });
    previousMode.current = gallery.mode;
    onHover(null);
  }, [gallery.mode, onHover]);
  const toggleCamera = () => {
    if (cameraEnabled) {
      setCameraEnabled(false); setPreview(false); setCameraStatus({ kind: 'off', message: '手势已关闭，点击继续浏览' });
    } else {
      setCameraStatus({ kind: 'loading', message: '请允许摄像头访问' }); setPreview(true); setCameraEnabled(true);
    }
  };
  const trapFocus = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Tab') return;
    const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('button');
    const first = buttons[0], last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };
  const focused = gallery.mode === 'focus';
  const selectedNumber = String((gallery.selected ?? 0) + 1).padStart(2, '0');
  const headings = { scatter: ['CHRISTMAS, WAITING TO HAPPEN', '握拳成球，张手成树。'], sphere: ['A UNIVERSE IN YOUR PALM', '掌心里的一颗星球。'], tree: ['A LITTLE CHRISTMAS MAGIC', '属于你的星光圣诞树。'] };
  const heading = headings[gallery.formation];
  return <main className={`universe mode-${gallery.mode}`} data-mode={gallery.mode}>
    <div className="universe-glow" aria-hidden="true" />
    <div className="scene" style={{ cursor: hovered !== null && gallery.mode !== 'focus' ? 'pointer' : 'default' }}>
      <Canvas camera={{ position: [0, 0, 28], fov: 42, near: .1, far: 160 }} dpr={[1, 1.5]} gl={{ antialias: false, alpha: true, toneMapping: THREE.ACESFilmicToneMapping }}>
        <GalaxyScene gallery={gallery} hovered={hovered} paused={paused} reducedMotion={reducedMotion} hand={hand} onHover={onHover} onSelect={onSelect} />
      </Canvas>
    </div>
    <header className="header">
      <div className="brand"><StarMark /><div><span className="brand-name">星光圣诞树</span><span className="eyebrow">GREEN, GOLD & A LITTLE PINK</span></div></div>
      <div className="camera-controls">
        <span className={`camera-indicator ${cameraStatus.kind}`}><i />{cameraStatus.kind === 'ready' ? '手势已连接' : cameraStatus.kind === 'loading' ? '正在连接' : '鼠标浏览'}</span>
        <button className="quiet-button" onClick={toggleCamera} aria-pressed={cameraEnabled} tabIndex={focused ? -1 : 0}>{cameraEnabled ? '关闭手势' : '启用手势'}<span aria-hidden="true">{cameraEnabled ? '×' : '↗'}</span></button>
        {cameraStatus.kind === 'ready' && <button className="preview-toggle" aria-pressed={preview} onClick={() => setPreview(v => !v)} tabIndex={focused ? -1 : 0}>{preview ? '收起手部' : '手部骨架'}</button>}
      </div>
    </header>
    {!focused && <div className="stage-heading" key={gallery.mode}>
      <span className="eyebrow">{heading[0]}</span>
      <h1>{heading[1]}</h1>
      <div className="heading-rule"><span />✧<span /></div>
    </div>}
    <div className="camera-status" role="status" aria-live="polite">{cameraStatus.kind === 'loading' || cameraStatus.kind === 'error' ? cameraStatus.message : ''}</div>
    <section className={`hand-panel ${preview && cameraEnabled ? 'visible' : ''}`} aria-label="手部骨架预览" aria-hidden={!preview || !cameraEnabled}>
      <div className="hand-panel-title"><span>掌心追踪</span><i /> <small>{cameraStatus.kind === 'ready' ? 'LIVE' : '连接中'}</small></div>
      <div className="hand-camera-frame"><video ref={videoRef} muted autoPlay playsInline aria-hidden="true" /><canvas ref={skeletonRef} aria-hidden="true" /></div>
      <p className="tracking-label">{trackingLabel}</p>
      <div className="hand-legend"><span><i /> 手指骨架</span><span><i /> 掌心位置</span></div>
    </section>
    <div ref={cursor} className="hand-cursor" data-hovering={hovered !== null} aria-hidden="true"><span /><small>{hovered !== null ? '捏合打开' : '指向光球'}</small></div>
    <aside className="collection-meta" aria-label="相册信息">
      <span className="eyebrow">THE COLLECTION</span>
      <div><strong>{String(PHOTO_PATHS.length).padStart(2, '0')}</strong><span>颗金色挂球</span></div>
      <p>{(PARTICLE_COUNT / 1000).toFixed(1)}K <span>绿意 · 粉色星尘</span></p>
    </aside>
    <div className="chapter" aria-hidden="true"><span>{gallery.mode === 'scatter' ? '01' : gallery.mode === 'sphere' ? '02' : gallery.mode === 'tree' ? '03' : '04'}</span><i /><small>{gallery.mode === 'scatter' ? '星空' : gallery.mode === 'sphere' ? '星球' : gallery.mode === 'tree' ? '圣诞' : '回忆'}</small></div>
    {focused ? <section className="focus-controls" role="dialog" aria-modal="true" aria-label={`照片 ${selectedNumber}`} onKeyDown={trapFocus}>
      <img className="sr-only" src={PHOTO_PATHS[gallery.selected ?? 0]} alt={`放大的回忆照片 ${selectedNumber}`} />
      <div className="focus-label"><span className="eyebrow">A MOMENT TO KEEP</span><p>回忆 <b>{selectedNumber}</b><span>/ {PHOTO_PATHS.length}</span></p></div>
      <div className="focus-navigation">
        <button className="round-button" aria-label="上一张照片" onClick={() => dispatch({ type: 'step', direction: -1 })}>←</button>
        <button className="primary-button" ref={closeButton} onClick={() => dispatch({ type: 'back' })}><span>返回场景</span><span aria-hidden="true">↙</span></button>
        <button className="round-button" aria-label="下一张照片" onClick={() => dispatch({ type: 'step', direction: 1 })}>→</button>
      </div>
      <p className="gesture-hint">握拳成球 · 张掌成树 · Esc 返回</p>
    </section> : <section className="interaction-dock" aria-label="圣诞树操作">
      <p className="interaction-prompt">{hovered !== null ? `金色挂球 ${String(hovered + 1).padStart(2, '0')} · 点击或捏合查看照片` : '金色挂球藏着照片，点击就能打开'}</p>
      <div className="formation-switch" aria-label="粒子形态">
        <button aria-pressed={gallery.mode === 'scatter'} onClick={() => { dispatch({type:'scatter'});setPickerOpen(false); }}><span>✧</span>散落星空</button>
        <button aria-pressed={gallery.mode === 'sphere'} onClick={() => { dispatch({type:'sphere'});setPickerOpen(false); }}><span>◉</span>握拳 · 聚成球</button>
        <button ref={primaryButton} aria-pressed={gallery.mode === 'tree'} onClick={() => { dispatch({type:'tree'});setPickerOpen(false); }}><span>♧</span>张手 · 圣诞树</button>
      </div>
      <div className="secondary-actions">
        <button aria-label="选择照片" aria-expanded={pickerOpen} aria-controls="photo-picker" onClick={() => setPickerOpen(v => !v)}>▦ 选择照片</button>
        <span />
        <button disabled={reducedMotion} aria-label={paused ? '继续漂浮' : '暂停漂浮'} aria-pressed={paused || reducedMotion} onClick={() => setPaused(v => !v)}>{paused || reducedMotion ? '▷ 继续漂浮' : 'Ⅱ 暂停漂浮'}</button>
      </div>
      {pickerOpen && <div className="photo-picker" id="photo-picker" aria-label="照片列表">{PHOTO_PATHS.map((path, index) => <button key={path} onClick={() => onSelect(index)} aria-label={`查看照片 ${index + 1}`}><img src={path} alt="" /><span>{String(index + 1).padStart(2, '0')}</span></button>)}</div>}
    </section>}
    <span className="bottom-signature" aria-hidden="true">MADE OF STARDUST & LITTLE MOMENTS</span>
  </main>;
}
