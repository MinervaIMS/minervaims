/* eslint-disable react/no-unknown-property */
import { createElement, forwardRef, useImperativeHandle, useEffect, useRef, useMemo, useState, ReactNode } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';

import './Beams.css';
import { usePerfMode } from '@/hooks/usePerfMode';
import { webglAvailable } from '@/lib/card-ground';
import { AmbientGround } from './AmbientGround';

// =====================================================================
// THE SCENE NEEDS THREE.JS AND ITS REACT RENDERER, AND NOTHING ELSE
// (Step 132). The camera used to come from a helper library and one
// function from a file deep inside three.js. Both did what the renderer
// and three.js already do (the `camera` given to the Canvas below,
// `THREE.MathUtils.degToRad`), and each was one more thing that had to
// arrive, and agree with the rest, before the sign-in page's background
// could draw.
// =====================================================================
/** The camera: 20 units back, looking at the centre, a 30 degree lens. */
const CAMERA = { position: [0, 0, 20] as [number, number, number], fov: 30 };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function extendMaterial(BaseMaterial: any, cfg: any) {
  const physical = (THREE.ShaderLib as any).physical;
  const { vertexShader: baseVert, fragmentShader: baseFrag, uniforms: baseUniforms } = physical;
  const baseDefines = physical.defines ?? {};

  const uniforms = THREE.UniformsUtils.clone(baseUniforms);

  const defaults = new BaseMaterial(cfg.material || {});

  if (defaults.color) uniforms.diffuse.value = defaults.color;
  if ('roughness' in defaults) uniforms.roughness.value = defaults.roughness;
  if ('metalness' in defaults) uniforms.metalness.value = defaults.metalness;
  if ('envMap' in defaults) uniforms.envMap.value = defaults.envMap;
  if ('envMapIntensity' in defaults) uniforms.envMapIntensity.value = defaults.envMapIntensity;

  Object.entries(cfg.uniforms ?? {}).forEach(([key, u]: [string, any]) => {
    uniforms[key] = u !== null && typeof u === 'object' && 'value' in u ? u : { value: u };
  });

  let vert = `${cfg.header}\n${cfg.vertexHeader ?? ''}\n${baseVert}`;
  let frag = `${cfg.header}\n${cfg.fragmentHeader ?? ''}\n${baseFrag}`;

  for (const [inc, code] of Object.entries(cfg.vertex ?? {})) {
    vert = vert.replace(inc, `${inc}\n${code}`);
  }
  for (const [inc, code] of Object.entries(cfg.fragment ?? {})) {
    frag = frag.replace(inc, `${inc}\n${code}`);
  }

  const mat = new THREE.ShaderMaterial({
    defines: { ...baseDefines },
    uniforms,
    vertexShader: vert,
    fragmentShader: frag,
    lights: true,
    fog: !!cfg.material?.fog,
  });

  return mat;
}

// =====================================================================
// SMOOTHER ON A PHONE (Step 118). The beams are soft, noisy light: drawn
// at 1.5 times the screen's pixels rather than 2 they look the same, and
// a retina phone shades about 44% fewer pixels a frame, which is the
// difference between the card's own animations keeping their pace and
// stuttering beside a full-screen shader. No antialiasing, for the same
// reason: there is no hard edge in the scene for it to smooth.
// =====================================================================
const CanvasWrapper = ({ children, onLost }: { children: ReactNode; onLost: () => void }) => (
  <Canvas
    dpr={[1, 1.5]}
    camera={CAMERA}
    gl={{ antialias: false, powerPreference: 'low-power' }}
    frameloop="always"
    className="beams-container"
    // =================================================================
    // A LOST CONTEXT IS RECOVERED, NOT ABANDONED.
    // -----------------------------------------------------------------
    // The browser takes a WebGL context away whenever it wants to: a tab
    // left in the background, a phone that slept, a second tab opening a
    // scene of its own. By default the canvas then stays on screen
    // showing the last frame it managed, or nothing, for the rest of the
    // visit - which is a large part of "the animation sometimes is not
    // there".
    //
    // `preventDefault` on the loss is what makes RESTORATION possible at
    // all; without it the browser will not restore. The remount on
    // restore rebuilds the scene, because the geometry, the material and
    // the compiled shaders all died with the context.
    // =================================================================
    onCreated={({ gl }) => {
      const canvas = gl.domElement;
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); }, false);
      canvas.addEventListener('webglcontextrestored', onLost, false);
    }}
  >
    {children}
  </Canvas>
);

const hexToNormalizedRGB = (hex: string): [number, number, number] => {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  return [r / 255, g / 255, b / 255];
};

const noise = `
float random (in vec2 st) {
    return fract(sin(dot(st.xy,
                         vec2(12.9898,78.233)))*
        43758.5453123);
}
float noise (in vec2 st) {
    vec2 i = floor(st);
    vec2 f = fract(st);
    float a = random(i);
    float b = random(i + vec2(1.0, 0.0));
    float c = random(i + vec2(0.0, 1.0));
    float d = random(i + vec2(1.0, 1.0));
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(a, b, u.x) +
           (c - a)* u.y * (1.0 - u.x) +
           (d - b) * u.x * u.y;
}
vec4 permute(vec4 x){return mod(((x*34.0)+1.0)*x, 289.0);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159 - 0.85373472095314 * r;}
vec3 fade(vec3 t) {return t*t*t*(t*(t*6.0-15.0)+10.0);}
float cnoise(vec3 P){
  vec3 Pi0 = floor(P);
  vec3 Pi1 = Pi0 + vec3(1.0);
  Pi0 = mod(Pi0, 289.0);
  Pi1 = mod(Pi1, 289.0);
  vec3 Pf0 = fract(P);
  vec3 Pf1 = Pf0 - vec3(1.0);
  vec4 ix = vec4(Pi0.x, Pi1.x, Pi0.x, Pi1.x);
  vec4 iy = vec4(Pi0.yy, Pi1.yy);
  vec4 iz0 = Pi0.zzzz;
  vec4 iz1 = Pi1.zzzz;
  vec4 ixy = permute(permute(ix) + iy);
  vec4 ixy0 = permute(ixy + iz0);
  vec4 ixy1 = permute(ixy + iz1);
  vec4 gx0 = ixy0 / 7.0;
  vec4 gy0 = fract(floor(gx0) / 7.0) - 0.5;
  gx0 = fract(gx0);
  vec4 gz0 = vec4(0.5) - abs(gx0) - abs(gy0);
  vec4 sz0 = step(gz0, vec4(0.0));
  gx0 -= sz0 * (step(0.0, gx0) - 0.5);
  gy0 -= sz0 * (step(0.0, gy0) - 0.5);
  vec4 gx1 = ixy1 / 7.0;
  vec4 gy1 = fract(floor(gx1) / 7.0) - 0.5;
  gx1 = fract(gx1);
  vec4 gz1 = vec4(0.5) - abs(gx1) - abs(gy1);
  vec4 sz1 = step(gz1, vec4(0.0));
  gx1 -= sz1 * (step(0.0, gx1) - 0.5);
  gy1 -= sz1 * (step(0.0, gy1) - 0.5);
  vec3 g000 = vec3(gx0.x,gy0.x,gz0.x);
  vec3 g100 = vec3(gx0.y,gy0.y,gz0.y);
  vec3 g010 = vec3(gx0.z,gy0.z,gz0.z);
  vec3 g110 = vec3(gx0.w,gy0.w,gz0.w);
  vec3 g001 = vec3(gx1.x,gy1.x,gz1.x);
  vec3 g101 = vec3(gx1.y,gy1.y,gz1.y);
  vec3 g011 = vec3(gx1.z,gy1.z,gz1.z);
  vec3 g111 = vec3(gx1.w,gy1.w,gz1.w);
  vec4 norm0 = taylorInvSqrt(vec4(dot(g000,g000),dot(g010,g010),dot(g100,g100),dot(g110,g110)));
  g000 *= norm0.x; g010 *= norm0.y; g100 *= norm0.z; g110 *= norm0.w;
  vec4 norm1 = taylorInvSqrt(vec4(dot(g001,g001),dot(g011,g011),dot(g101,g101),dot(g111,g111)));
  g001 *= norm1.x; g011 *= norm1.y; g101 *= norm1.z; g111 *= norm1.w;
  float n000 = dot(g000, Pf0);
  float n100 = dot(g100, vec3(Pf1.x,Pf0.yz));
  float n010 = dot(g010, vec3(Pf0.x,Pf1.y,Pf0.z));
  float n110 = dot(g110, vec3(Pf1.xy,Pf0.z));
  float n001 = dot(g001, vec3(Pf0.xy,Pf1.z));
  float n101 = dot(g101, vec3(Pf1.x,Pf0.y,Pf1.z));
  float n011 = dot(g011, vec3(Pf0.x,Pf1.yz));
  float n111 = dot(g111, Pf1);
  vec3 fade_xyz = fade(Pf0);
  vec4 n_z = mix(vec4(n000,n100,n010,n110),vec4(n001,n101,n011,n111),fade_xyz.z);
  vec2 n_yz = mix(n_z.xy,n_z.zw,fade_xyz.y);
  float n_xyz = mix(n_yz.x,n_yz.y,fade_xyz.x);
  return 2.2 * n_xyz;
}
`;

export interface BeamsProps {
  beamWidth?: number;
  beamHeight?: number;
  beamNumber?: number;
  lightColor?: string;
  speed?: number;
  noiseIntensity?: number;
  scale?: number;
  rotation?: number;
  /** Step 129: called once, after the scene's first frame has been drawn,
   *  so a deferred background fades in over a picture, never an empty box. */
  onReady?: () => void;
}

// Step 129: tells the page the canvas has drawn. useFrame runs before each
// frame is rendered, so the second call is the first moment a frame is
// known to be on the canvas.
const FirstFrame = ({ onReady }: { onReady?: () => void }) => {
  const frames = useRef(0);
  useFrame(() => {
    if (frames.current > 1) return;
    frames.current += 1;
    if (frames.current === 2) onReady?.();
  });
  return null;
};

const Beams = ({
  beamWidth = 2,
  beamHeight = 15,
  beamNumber = 12,
  lightColor = '#ffffff',
  speed = 2,
  noiseIntensity = 1.75,
  scale = 0.2,
  rotation = 0,
  onReady,
}: BeamsProps) => {
  const meshRef = useRef<THREE.Mesh | null>(null);
  const lite = usePerfMode() === 'lite';
  // Answered on the first render, never in an effect: mounting a canvas
  // and taking it away one frame later is worse than either answer.
  const [canWebgl] = useState(() => webglAvailable());
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof globalThis.matchMedia === 'function'
      && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  // Bumped when a lost context is restored, which remounts the Canvas and
  // rebuilds everything that died with the old one.
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    if (typeof globalThis.matchMedia !== 'function') return;
    const mq = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => setReducedMotion(mq.matches);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);
  const beamMaterial = useMemo(
    () =>
      extendMaterial(THREE.MeshStandardMaterial, {
        header: `
  varying vec3 vEye;
  varying float vNoise;
  varying vec2 vUv;
  varying vec3 vPosition;
  uniform float time;
  uniform float uSpeed;
  uniform float uNoiseIntensity;
  uniform float uScale;
  ${noise}`,
        vertexHeader: `
  float getPos(vec3 pos) {
    vec3 noisePos =
      vec3(pos.x * 0., pos.y - uv.y, pos.z + time * uSpeed * 3.) * uScale;
    return cnoise(noisePos);
  }
  vec3 getCurrentPos(vec3 pos) {
    vec3 newpos = pos;
    newpos.z += getPos(pos);
    return newpos;
  }
  vec3 getNormal(vec3 pos) {
    vec3 curpos = getCurrentPos(pos);
    vec3 nextposX = getCurrentPos(pos + vec3(0.01, 0.0, 0.0));
    vec3 nextposZ = getCurrentPos(pos + vec3(0.0, -0.01, 0.0));
    vec3 tangentX = normalize(nextposX - curpos);
    vec3 tangentZ = normalize(nextposZ - curpos);
    return normalize(cross(tangentZ, tangentX));
  }`,
        fragmentHeader: '',
        vertex: {
          '#include <begin_vertex>': `transformed.z += getPos(transformed.xyz);`,
          '#include <beginnormal_vertex>': `objectNormal = getNormal(position.xyz);`,
        },
        fragment: {
          '#include <dithering_fragment>': `
    float randomNoise = noise(gl_FragCoord.xy);
    gl_FragColor.rgb -= randomNoise / 15. * uNoiseIntensity;`,
        },
        material: { fog: true },
        uniforms: {
          diffuse: new THREE.Color(...hexToNormalizedRGB('#000000')),
          time: { shared: true, mixed: true, linked: true, value: 0 },
          roughness: 0.3,
          metalness: 0.3,
          uSpeed: { shared: true, mixed: true, linked: true, value: speed },
          envMapIntensity: 10,
          uNoiseIntensity: noiseIntensity,
          uScale: scale,
        },
      }),
    [speed, noiseIntensity, scale]
  );

  // =================================================================
  // THERE IS ALWAYS A BACKGROUND. SOMETIMES IT IS THE CANVAS.
  // -----------------------------------------------------------------
  // Three things can stop the scene: the lite list (an in-app browser or
  // a two-core device, where a per-frame three.js scene costs most of the
  // frame budget), a reader who has asked for reduced motion, and a
  // browser with no WebGL to give. Each used to return `null`, leaving a
  // flat rectangle where the composition should be.
  //
  // Now each falls through to `AmbientGround`, which draws the same
  // impression in static CSS. The page is never bare, whatever the
  // browser decided, and the reason the reader gets the simpler version
  // stays invisible to them - as it should be, because it is not their
  // problem.
  //
  // The mode is read through the HOOK rather than the module function, so
  // that if the answer ever does change this component re-renders with
  // it instead of holding a stale one until some parent happens to
  // re-render.
  // =================================================================
  if (lite || reducedMotion || !canWebgl) return <AmbientGround kind="beams" />;

  return (
    <CanvasWrapper onLost={() => setGeneration((g) => g + 1)} key={generation}>
      {three('group', { rotation: [0, 0, THREE.MathUtils.degToRad(rotation)] },
        <PlaneNoise
          key="planes"
          ref={meshRef}
          material={beamMaterial}
          count={beamNumber}
          width={beamWidth}
          height={beamHeight}
        />,
        <DirLight key="light" color={lightColor} position={[0, 3, 10]} />,
      )}
      {three('ambientLight', { intensity: 1 })}
      <FirstFrame onReady={onReady} />
    </CanvasWrapper>
  );
};

// =====================================================================
// THE SCENE'S OWN ELEMENTS ARE MADE WITH createElement, NOT WRITTEN AS
// TAGS (Step 133).
// ---------------------------------------------------------------------
// The renderer reads a property written with dashes as a path into the
// three.js object: "data-x-y" means object.data.x.y. A development server
// that marks every tag in the source with a data attribute for its own
// tools (Lovable's preview does, with "data-tsd-source") therefore makes
// the renderer look for object.data.tsd on a mesh, which has no such
// thing, and the scene stops with "Cannot read properties of undefined
// (reading 'tsd')". That is the error Lovable's preview reported on the
// sign-in page; the published site, which is built without those marks,
// never had it. An element made by a call is not a tag in the source, so
// nothing can mark it, and the beams draw in the preview as they do on
// the live site. What is drawn is exactly what the tags drew.
// =====================================================================
function three(type: string, props: Record<string, unknown>, ...children: ReactNode[]) {
  return createElement(type, props, ...children);
}

function createStackedPlanesBufferGeometry(
  n: number,
  width: number,
  height: number,
  spacing: number,
  heightSegments: number
) {
  const geometry = new THREE.BufferGeometry();
  const numVertices = n * (heightSegments + 1) * 2;
  const numFaces = n * heightSegments * 2;
  const positions = new Float32Array(numVertices * 3);
  const indices = new Uint32Array(numFaces * 3);
  const uvs = new Float32Array(numVertices * 2);

  let vertexOffset = 0;
  let indexOffset = 0;
  let uvOffset = 0;
  const totalWidth = n * width + (n - 1) * spacing;
  const xOffsetBase = -totalWidth / 2;

  for (let i = 0; i < n; i++) {
    const xOffset = xOffsetBase + i * (width + spacing);
    const uvXOffset = Math.random() * 300;
    const uvYOffset = Math.random() * 300;

    for (let j = 0; j <= heightSegments; j++) {
      const y = height * (j / heightSegments - 0.5);
      const v0 = [xOffset, y, 0];
      const v1 = [xOffset + width, y, 0];
      positions.set([...v0, ...v1], vertexOffset * 3);

      const uvY = j / heightSegments;
      uvs.set([uvXOffset, uvY + uvYOffset, uvXOffset + 1, uvY + uvYOffset], uvOffset);

      if (j < heightSegments) {
        const a = vertexOffset,
          b = vertexOffset + 1,
          c = vertexOffset + 2,
          d = vertexOffset + 3;
        indices.set([a, b, c, c, b, d], indexOffset);
        indexOffset += 6;
      }
      vertexOffset += 2;
      uvOffset += 4;
    }
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  return geometry;
}

interface MergedPlanesProps {
  material: THREE.Material;
  width: number;
  count: number;
  height: number;
}

const MergedPlanes = forwardRef<THREE.Mesh, MergedPlanesProps>(({ material, width, count, height }, ref) => {
  const mesh = useRef<THREE.Mesh | null>(null);
  useImperativeHandle(ref, () => mesh.current as THREE.Mesh);
  const geometry = useMemo(
    () => createStackedPlanesBufferGeometry(count, width, height, 0, 100),
    [count, width, height]
  );
  useFrame((_, delta) => {
    if (mesh.current) {
      (mesh.current.material as THREE.ShaderMaterial).uniforms.time.value += 0.1 * delta;
    }
  });
  return three('mesh', { ref: mesh, geometry, material });
});
MergedPlanes.displayName = 'MergedPlanes';

const PlaneNoise = forwardRef<THREE.Mesh, MergedPlanesProps>((props, ref) => (
  <MergedPlanes ref={ref} {...props} />
));
PlaneNoise.displayName = 'PlaneNoise';

interface DirLightProps {
  position: [number, number, number];
  color: string;
}

const DirLight = ({ position, color }: DirLightProps) => {
  const dir = useRef<THREE.DirectionalLight | null>(null);
  useEffect(() => {
    if (!dir.current) return;
    const cam = dir.current.shadow.camera as THREE.OrthographicCamera;
    if (!cam) return;
    cam.top = 24;
    cam.bottom = -24;
    cam.left = -24;
    cam.right = 24;
    cam.far = 64;
    dir.current.shadow.bias = -0.004;
  }, []);
  return three('directionalLight', { ref: dir, color, position, intensity: 1 });
};

export default Beams;
