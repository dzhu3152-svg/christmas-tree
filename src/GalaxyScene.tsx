import { Suspense, useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, useTexture } from '@react-three/drei';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import { PHOTO_PATHS } from './interaction';
import type { Formation, GalleryState, HandPointer } from './interaction';

const FOLIAGE = 30000, PINK = 14000, RIBBON = 2400, DUST = 3200, HALO = 1600;
const MATTER = FOLIAGE + PINK + RIBBON;
export const PARTICLE_COUNT = MATTER + DUST + HALO;
type SceneProps = {
  gallery: GalleryState; hovered: number | null; paused: boolean; reducedMotion: boolean;
  hand: MutableRefObject<HandPointer>; onHover: (index: number | null) => void; onSelect: (index: number) => void;
};
function seeded(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}
function treeRadius(h: number) { return 5.1 * Math.pow(1 - h, .88) * (1 - .17 * ((h * 7) % 1)); }
function rotateY(p: THREE.Vector3, angle: number) {
  const x = p.x, z = p.z; p.x = Math.cos(angle) * x + Math.sin(angle) * z; p.z = -Math.sin(angle) * x + Math.cos(angle) * z;
  return p;
}
const decorations = (() => {
  const rand = seeded(1225);
  const positions: THREE.Vector3[] = [];
  return PHOTO_PATHS.map((_, i) => {
    let scatter = new THREE.Vector3();
    for (let attempt = 0; attempt < 100; attempt++) {
      scatter = new THREE.Vector3((rand() - .5) * 26, (rand() - .5) * 12.2, (rand() - .5) * 12);
      if (positions.every(p => Math.hypot(p.x - scatter.x, p.y - scatter.y) > 1.7)) break;
    }
    positions.push(scatter);
    const h = .08 + .82 * (i + .5) / PHOTO_PATHS.length, a = i * 2.399963;
    const r = treeRadius(h) + .24;
    const sy = 1 - 2 * (i + .5) / PHOTO_PATHS.length, sr = Math.sqrt(1 - sy * sy) * 4.95;
    return {
      scatter, tree: new THREE.Vector3(Math.cos(a) * r, -5.75 + h * 12, Math.sin(a) * r),
      sphere: new THREE.Vector3(Math.cos(a) * sr, sy * 4.95, Math.sin(a) * sr),
      radius: (.43 + rand() * .28) * (h > .72 ? .78 : 1), phase: rand() * Math.PI * 2,
    };
  });
})();
function createRuntime() {
  return { time: 0, tree: 0, sphere: 0, focus: 0, yaw: 0, palmYaw: 0,
    centers: decorations.map(d => d.scatter.clone()),
    scales: new Float32Array(decorations.map(d => d.radius)), emphasis: new Float32Array(PHOTO_PATHS.length),
  };
}
type Runtime = ReturnType<typeof createRuntime>;

const pointFragment = /* glsl */`
  varying vec3 vColor; varying float vAlpha, vSparkle;
  void main() {
    vec2 p = gl_PointCoord - .5; float d = length(p); if (d > .5) discard;
    float soft = exp(-d * d * 30.);
    float star = exp(-abs(p.x) * 65.) * exp(-abs(p.y) * 7.) + exp(-abs(p.y) * 65.) * exp(-abs(p.x) * 7.);
    float a = (soft * .72 + star * vSparkle * .35) * (1. - smoothstep(.35, .5, d));
    gl_FragColor = vec4(vColor, a * vAlpha);
  }
`;
const matterVertex = /* glsl */`
  uniform float uTime, uTree, uSphere, uFocus, uYaw, uCompact, uPixelRatio;
  attribute vec3 aSphere, aTree, aColor;
  attribute float aSize, aSeed, aKind;
  varying vec3 vColor; varying float vAlpha, vSparkle;
  void main() {
    vec3 loose = position;
    loose.x *= uCompact;
    loose += vec3(sin(uTime * .16 + aSeed * 40.), cos(uTime * .12 + aSeed * 20.), sin(uTime * .1 + aSeed * 10.)) * .32;
    vec3 ball = aSphere * (1. + sin(uTime * .6 + aSeed * 5.) * .012);
    vec3 tree = aTree;
    tree.x += sin(uTime * .55 + tree.y) * .025;
    vec3 p = loose * (1. - uTree - uSphere) + tree * uTree + ball * uSphere;
    p.xz = mat2(cos(uYaw), -sin(uYaw), sin(uYaw), cos(uYaw)) * p.xz;
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aSize * uPixelRatio * 98. / max(5., -mv.z), 1., 14.);
    float twinkle = .7 + .3 * sin(uTime * (1. + aSeed) + aSeed * 90.);
    vColor = aColor * twinkle;
    vAlpha = mix(mix(.28, .6, aKind), .92, uTree + uSphere) * (1. - .95 * uFocus);
    vSparkle = step(.978, aSeed);
  }
`;
function ParticleMatter({ runtime, compact }: { runtime: Runtime; compact: number }) {
  const { gl } = useThree(); const material = useRef<THREE.ShaderMaterial>(null);
  const data = useMemo(() => {
    const rand = seeded(2430);
    const positions = new Float32Array(MATTER * 3), sphere = new Float32Array(MATTER * 3), tree = new Float32Array(MATTER * 3), colors = new Float32Array(MATTER * 3);
    const sizes = new Float32Array(MATTER), seeds = new Float32Array(MATTER), kinds = new Float32Array(MATTER);
    const greens = ['#0e7b4d', '#25af72', '#54d69b', '#b3df9c'].map(c => new THREE.Color(c));
    const pinks = ['#ff70b2', '#ffb1d5', '#ed4f9d', '#fbd4a2'].map(c => new THREE.Color(c));
    for (let i = 0; i < MATTER; i++) {
      const pink = i >= FOLIAGE, ribbon = i >= FOLIAGE + PINK;
      positions.set([(rand() - .5) * 39, (rand() - .5) * 23, -18 + rand() * 26], i * 3);
      const sy = rand() * 2 - 1, sa = rand() * Math.PI * 2, sr = 4.85 * (rand() < .72 ? .94 + rand() * .06 : Math.cbrt(rand()));
      const ring = Math.sqrt(1 - sy * sy) * sr;
      sphere.set([Math.cos(sa) * ring, sy * sr, Math.sin(sa) * ring], i * 3);
      const h = ribbon ? (i - FOLIAGE - PINK) / RIBBON : Math.pow(rand(), .88);
      const angle = pink && rand() < .65 || ribbon ? h * Math.PI * 9 + (rand() - .5) * (ribbon ? .035 : .75) : rand() * Math.PI * 2;
      const radius = (treeRadius(h) + (pink ? .25 : 0)) * (pink ? .94 + rand() * .1 : .36 + Math.sqrt(rand()) * .64);
      tree.set([Math.cos(angle) * radius, -5.75 + h * 12, Math.sin(angle) * radius], i * 3);
      const color = (pink ? pinks : greens)[Math.floor(rand() * 4)];
      const boost = pink ? 1.9 : 1.8;
      colors.set([color.r * boost, color.g * boost, color.b * boost], i * 3);
      sizes[i] = pink ? .6 + Math.pow(rand(), 3) * 1.65 : .35 + rand() * .8;
      seeds[i] = rand(); kinds[i] = pink ? 1 : 0;
    }
    return { positions, sphere, tree, colors, sizes, seeds, kinds };
  }, []);
  const uniforms = useMemo(() => ({uTime:{value:0},uTree:{value:0},uSphere:{value:0},uFocus:{value:0},uYaw:{value:0},uCompact:{value:1},uPixelRatio:{value:1}}), []);
  useFrame(() => {
    if (!material.current) return;
    const u = material.current.uniforms;
    u.uTime.value=runtime.time; u.uTree.value=runtime.tree; u.uSphere.value=runtime.sphere; u.uFocus.value=runtime.focus;
    u.uYaw.value=runtime.yaw; u.uCompact.value=compact; u.uPixelRatio.value=gl.getPixelRatio();
    material.current.uniformsNeedUpdate=true;
  });
  return <points frustumCulled={false}><bufferGeometry>
    <bufferAttribute attach="attributes-position" args={[data.positions,3]}/><bufferAttribute attach="attributes-aSphere" args={[data.sphere,3]}/>
    <bufferAttribute attach="attributes-aTree" args={[data.tree,3]}/><bufferAttribute attach="attributes-aColor" args={[data.colors,3]}/>
    <bufferAttribute attach="attributes-aSize" args={[data.sizes,1]}/><bufferAttribute attach="attributes-aSeed" args={[data.seeds,1]}/><bufferAttribute attach="attributes-aKind" args={[data.kinds,1]}/>
  </bufferGeometry><shaderMaterial ref={material} uniforms={uniforms} vertexShader={matterVertex} fragmentShader={pointFragment} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false}/></points>;
}
function AmbientDust({runtime}: {runtime:Runtime}) {
  const points = useRef<THREE.Points>(null);
  const data = useMemo(() => {
    const rand=seeded(1212), positions=new Float32Array(DUST*3), colors=new Float32Array(DUST*3);
    const palette=['#ffa5cc','#ec6fa8','#dfbde8','#e4dac5'].map(c=>new THREE.Color(c));
    for(let i=0;i<DUST;i++) {
      positions.set([(rand()-.5)*90,(rand()-.5)*65,-12-rand()*45],i*3);
      const color=palette[i%palette.length];colors.set([color.r,color.g,color.b],i*3);
    }
    return {positions,colors};
  },[]);
  useFrame(()=>{if(points.current) points.current.rotation.z=runtime.time*.002;});
  return <points ref={points}><bufferGeometry><bufferAttribute attach="attributes-position" args={[data.positions,3]}/><bufferAttribute attach="attributes-color" args={[data.colors,3]}/></bufferGeometry>
    <pointsMaterial vertexColors size={.075} transparent opacity={.7} depthWrite={false} blending={THREE.AdditiveBlending}/></points>;
}
function createMaterials() {
  return {
    gold: new THREE.MeshPhysicalMaterial({name:'MAT_Gold_Polished',color:'#e9b74f',metalness:1,roughness:.18,clearcoat:.7,clearcoatRoughness:.15,envMapIntensity:1.3}),
    cap: new THREE.MeshStandardMaterial({name:'MAT_Gold_Brushed',color:'#bb8c35',metalness:1,roughness:.36,envMapIntensity:1.2}),
    star: new THREE.MeshStandardMaterial({name:'MAT_Gold_Starlight',color:'#ffdf7f',metalness:.8,roughness:.2,emissive:'#ffc96c',emissiveIntensity:.65}),
  };
}
type Masters=ReturnType<typeof createMaterials>;
function PhotoWindow({index,runtime}:{index:number;runtime:Runtime}) {
  const texture=useTexture(PHOTO_PATHS[index],loaded=>{(Array.isArray(loaded)?loaded:[loaded]).forEach(t=>{t.colorSpace=THREE.SRGBColorSpace;});});
  const photo=useRef<THREE.MeshBasicMaterial>(null), frame=useRef<THREE.MeshBasicMaterial>(null);
  const aspect=texture.image.width/texture.image.height, width=aspect>=1?1.43:1.43*aspect, height=aspect>=1?1.43/aspect:1.43;
  useFrame(()=>{
    if(photo.current)photo.current.opacity=runtime.emphasis[index];
    if(frame.current)frame.current.opacity=runtime.emphasis[index];
  });
  return <>
    <mesh position={[0,-.025,1.025]}><planeGeometry args={[width+.1,height+.15]}/><meshBasicMaterial ref={frame} color="#ffe5b6" transparent opacity={0} depthWrite={false} toneMapped={false}/></mesh>
    <mesh position={[0,0,1.035]}><planeGeometry args={[width,height]}/><meshBasicMaterial ref={photo} map={texture} transparent opacity={0} depthWrite={false} toneMapped={false}/></mesh>
  </>;
}
function GoldPhotoOrb({index,runtime,props,masters}:{index:number;runtime:Runtime;props:SceneProps;masters:Masters}) {
  const group=useRef<THREE.Group>(null), rim=useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({camera},dt)=>{
    if(!group.current) return;
    const focus=runtime.emphasis[index];
    group.current.position.copy(runtime.centers[index]); group.current.quaternion.copy(camera.quaternion); group.current.scale.setScalar(runtime.scales[index]);
    if(rim.current) rim.current.opacity=THREE.MathUtils.damp(rim.current.opacity,props.hovered===index?.3:focus*.15,8,dt);
    // Move unselected ornaments behind the scene while inspecting a photo, retaining their formation.
    group.current.visible=runtime.focus<.98||focus>.01;
  });
  const selectable=props.gallery.mode!=='focus';
  return <group ref={group}>
    <mesh material={masters.gold}
      onPointerOver={e=>{if(selectable){e.stopPropagation();props.onHover(index);}}}
      onPointerOut={()=>{if(props.hovered===index)props.onHover(null);}}
      onClick={e=>{if(selectable){e.stopPropagation();props.onSelect(index);}}}>
      <sphereGeometry args={[1,36,28]}/>
    </mesh>
    <mesh position={[0,1.04,0]} material={masters.cap}><cylinderGeometry args={[.19,.22,.15,16]}/></mesh>
    <mesh position={[0,1.25,0]} material={masters.cap}><torusGeometry args={[.13,.027,8,24]}/></mesh>
    <mesh scale={1.055}><sphereGeometry args={[1,24,16]}/><meshBasicMaterial ref={rim} color="#ffb6cc" side={THREE.BackSide} transparent opacity={0} depthWrite={false} toneMapped={false}/></mesh>
    <Suspense fallback={null}><PhotoWindow index={index} runtime={runtime}/></Suspense>
  </group>;
}
function PhotoOrbs({runtime,props,masters}:{runtime:Runtime;props:SceneProps;masters:Masters}) {
  return <>{PHOTO_PATHS.map((path,i)=><GoldPhotoOrb key={path} index={i} runtime={runtime} props={props} masters={masters}/>)}</>;
}
function ChristmasStar({runtime,material}:{runtime:Runtime;material:THREE.Material}) {
  const group=useRef<THREE.Group>(null);
  const shape=useMemo(()=>{
    const s=new THREE.Shape();
    for(let i=0;i<10;i++){const r=i%2?.27:.63,a=Math.PI/2+i*Math.PI/5; if(i===0)s.moveTo(Math.cos(a)*r,Math.sin(a)*r);else s.lineTo(Math.cos(a)*r,Math.sin(a)*r);}
    s.closePath();return s;
  },[]);
  useFrame(()=>{if(group.current){group.current.scale.setScalar(Math.max(.001,runtime.tree*(1-runtime.focus*.92)));group.current.rotation.y=Math.sin(runtime.time*.35)*.16;}});
  return <group ref={group} position={[0,6.95,0]}><mesh material={material}><extrudeGeometry args={[shape,{depth:.18,bevelEnabled:true,bevelSize:.045,bevelThickness:.045,bevelSegments:2}]}/></mesh></group>;
}
const haloVertex=/* glsl */`
  uniform float uOpacity,uTime; attribute vec3 color; varying vec3 vColor; varying float vAlpha,vSparkle;
  void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(38./max(4.,-p.z),1.,6.);vColor=color;vAlpha=uOpacity*(.65+.35*sin(uTime+position.y*9.));vSparkle=1.;}
`;
function FocusHalo({runtime,selected}:{runtime:Runtime;selected:number|null}) {
  const points=useRef<THREE.Points>(null), material=useRef<THREE.ShaderMaterial>(null), last=useRef(0);
  const data=useMemo(()=>{
    const r=seeded(188),positions=new Float32Array(HALO*3),colors=new Float32Array(HALO*3);
    for(let i=0;i<HALO;i++){const y=r()*2-1,a=r()*Math.PI*2,q=Math.sqrt(1-y*y)*1.13;positions.set([Math.cos(a)*q,y*1.13,Math.sin(a)*q],i*3);const c=new THREE.Color(i%3?'#ffd68e':'#ff9ec5');colors.set([c.r*2,c.g*2,c.b*2],i*3);}return{positions,colors};
  },[]);
  const uniforms=useMemo(()=>({uOpacity:{value:0},uTime:{value:0}}),[]);
  useFrame(()=>{if(selected!==null)last.current=selected;if(points.current){points.current.position.copy(runtime.centers[last.current]);points.current.scale.setScalar(runtime.scales[last.current]);points.current.visible=runtime.focus>.01;}if(material.current){material.current.uniforms.uOpacity.value=runtime.focus;material.current.uniforms.uTime.value=runtime.time;}});
  return <points ref={points}><bufferGeometry><bufferAttribute attach="attributes-position" args={[data.positions,3]}/><bufferAttribute attach="attributes-color" args={[data.colors,3]}/></bufferGeometry><shaderMaterial ref={material} uniforms={uniforms} vertexShader={haloVertex} fragmentShader={pointFragment} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false}/></points>;
}

export default function GalaxyScene(props:SceneProps) {
  const {camera,size}=useThree(), runtime=useMemo(createRuntime,[]), masters=useMemo(createMaterials,[]);
  const work=useMemo(()=>({target:new THREE.Vector3(),ball:new THREE.Vector3(),tree:new THREE.Vector3(),hit:new THREE.Vector3(),raycaster:new THREE.Raycaster(),sphere:new THREE.Sphere(),cursor:new THREE.Vector2()}),[]);
  const handHover=useRef<number|null>(null), diagnosticAt=useRef(0);
  const aspect=size.width/size.height, compact=aspect<.8?.5:aspect<1.1?.78:1;
  useEffect(()=>()=>{Object.values(masters).forEach(m=>m.dispose());},[masters]);
  useFrame((root,rawDelta)=>{
    const dt=Math.min(rawDelta,.05), formation:Formation=props.gallery.formation;
    camera.position.z=THREE.MathUtils.damp(camera.position.z,Math.max(33,20/aspect),4,dt);camera.lookAt(0,0,0);
    const moving=!props.paused&&!props.reducedMotion&&props.gallery.mode!=='focus';
    runtime.time+=dt*(moving?(props.hovered!==null?.08:1):0);
    runtime.tree=THREE.MathUtils.damp(runtime.tree,formation==='tree'?1:0,props.reducedMotion?12:3,dt);
    runtime.sphere=THREE.MathUtils.damp(runtime.sphere,formation==='sphere'?1:0,props.reducedMotion?12:3,dt);
    runtime.focus=THREE.MathUtils.damp(runtime.focus,props.gallery.mode==='focus'?1:0,4.5,dt);
    const hand=props.hand.current;
    const palmTarget=hand.detected&&!hand.pinching&&props.hovered===null?(hand.palmX-.5)*.8:runtime.palmYaw;
    runtime.palmYaw=THREE.MathUtils.damp(runtime.palmYaw,hand.detected?palmTarget:0,3,dt);
    runtime.yaw=runtime.time*.035+runtime.palmYaw;
    const scatterWeight=1-runtime.tree-runtime.sphere;
    const focusDistance=aspect<.8?9.8/(.7677*aspect):21;
    for(let i=0;i<decorations.length;i++){
      const d=decorations[i],selected=props.gallery.mode==='focus'&&props.gallery.selected===i;
      work.target.copy(d.scatter);work.target.x*=compact;work.target.y+=Math.sin(runtime.time*.4+d.phase)*.22;
      work.target.multiplyScalar(scatterWeight).addScaledVector(d.sphere,runtime.sphere).addScaledVector(d.tree,runtime.tree);
      rotateY(work.target,runtime.yaw);
      if(selected)work.target.set(0,.3,camera.position.z-focusDistance);
      runtime.centers[i].lerp(work.target,1-Math.exp(-dt*5));
      runtime.scales[i]=THREE.MathUtils.damp(runtime.scales[i],selected?3.15:d.radius*(props.hovered===i?1.18:1),4.5,dt);
      runtime.emphasis[i]=THREE.MathUtils.damp(runtime.emphasis[i],selected?1:0,4.5,dt);
    }
    if(hand.active&&props.gallery.mode!=='focus'){
      work.cursor.set(hand.x*2-1,1-hand.y*2);work.raycaster.setFromCamera(work.cursor,camera);
      let nearest:number|null=null,closest=Infinity;
      runtime.centers.forEach((center,i)=>{work.sphere.set(center,runtime.scales[i]*1.13);if(work.raycaster.ray.intersectSphere(work.sphere,work.hit)){const d=camera.position.distanceToSquared(work.hit);if(d<closest){closest=d;nearest=i;}}});
      if(nearest!==handHover.current){handHover.current=nearest;props.onHover(nearest);}
    }else if(handHover.current!==null){handHover.current=null;props.onHover(null);}
    if(import.meta.env.DEV&&root.clock.elapsedTime-diagnosticAt.current>.15){
      diagnosticAt.current=root.clock.elapsedTime;
      (window as typeof window & {__galaxyReadout?:unknown}).__galaxyReadout={mode:props.gallery.mode,formation,selected:props.gallery.selected,tree:runtime.tree,sphere:runtime.sphere,cameraZ:camera.position.z,
        photoCenters:runtime.centers.map((p,i)=>{const q=work.target.copy(p).project(camera);return{index:i,x:(q.x+1)/2*size.width,y:(1-q.y)/2*size.height,z:q.z};})};
    }
  },-1);
  return <>
    <ambientLight intensity={.4}/><directionalLight position={[5,8,10]} color="#fff1d2" intensity={2.2}/><pointLight position={[-5,3,8]} color="#ff9fc5" intensity={28}/>
    <Environment frames={1} resolution={128}>
      <color attach="background" args={['#17110b']}/>
      <Lightformer form="rect" intensity={3.3} color="#fff5df" position={[0,6,8]} scale={[10,4,1]} target={[0,0,0]}/>
      <Lightformer form="rect" intensity={2.4} color="#ffffff" position={[-7,1,3]} scale={[2,9,1]} target={[0,0,0]}/>
      <Lightformer form="rect" intensity={1.7} color="#ffcadc" position={[8,1,-2]} scale={[3,8,1]} target={[0,0,0]}/>
      <Lightformer form="rect" intensity={1.6} color="#f9d17c" position={[0,-5,4]} scale={[9,2,1]} target={[0,0,0]}/>
    </Environment>
    <AmbientDust runtime={runtime}/><ParticleMatter runtime={runtime} compact={compact}/>
    <Suspense fallback={null}><PhotoOrbs runtime={runtime} props={props} masters={masters}/></Suspense>
    <ChristmasStar runtime={runtime} material={masters.star}/><FocusHalo runtime={runtime} selected={props.gallery.selected}/>
    <EffectComposer multisampling={0}><Bloom luminanceThreshold={1} luminanceSmoothing={.45} intensity={.8} mipmapBlur/><Vignette eskil={false} offset={.25} darkness={.42}/></EffectComposer>
  </>;
}
