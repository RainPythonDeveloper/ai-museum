// Three.js scene of the live portrait (browser only; loaded lazily by LivePortrait).
// A finely subdivided plane is pushed forward by the depth map in the vertex shader; the fragment
// shader mixes the painting (A) and the AI reconstruction (B) through a mask the visitor paints.
import * as THREE from "three";
import {
  brushGradientStops,
  brushRadius,
  healStep,
  maskSize,
  STAMP_ALPHA,
  strokeStamps,
  uvToMaskPoint,
  type Point,
  type Size,
} from "@/lib/live/brush";
import { easeTilt, easeToward, tiltToRotation, type Tilt } from "@/lib/live/parallax";
import { cropToUv, portraitAspect, type LivePortrait } from "@/lib/live/portraits";

/** Share of the canvas height the portrait fills at rest; the rest is room for the tilt. */
const FILL = 0.94;
const FOV_DEG = 28;
const DEPTH_SCALE = 0.09;
const SEGMENTS = 180;
const REVEAL_HALF_LIFE_MS = 160;

const vertexShader = /* glsl */ `
  uniform sampler2D uDepth;
  uniform float uDepthScale;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    float d = texture2D(uDepth, uv).r;
    // The far background (d ≈ 0) stays in the picture plane and the edges are pinned, so the
    // frame keeps straight sides; only the figure comes forward.
    vec2 e = min(uv, 1.0 - uv);
    float pin = smoothstep(0.0, 0.1, e.x) * smoothstep(0.0, 0.1, e.y);
    vec3 p = position;
    p.z += d * uDepthScale * pin;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

// Textures are sampled as raw sRGB and written out unchanged (no colour-space chunk), so the
// images look exactly like the files.
const fragmentShader = /* glsl */ `
  uniform sampler2D uPainting;
  uniform sampler2D uReconstruction;
  uniform sampler2D uMask;
  uniform vec2 uPaintingRepeat;
  uniform vec2 uPaintingOffset;
  uniform float uReveal;
  varying vec2 vUv;
  void main() {
    vec3 a = texture2D(uPainting, vUv * uPaintingRepeat + uPaintingOffset).rgb;
    vec3 b = texture2D(uReconstruction, vUv).rgb;
    float m = max(texture2D(uMask, vUv).a, uReveal);
    m = smoothstep(0.0, 1.0, m);
    // A faint warm rim where paint gives way to the photo, like light under lifted varnish.
    float rim = m * (1.0 - m) * 4.0;
    vec3 col = mix(a, b, m) + rim * vec3(0.07, 0.055, 0.03);
    gl_FragColor = vec4(col, 1.0);
  }
`;

export type PortraitScene = {
  /** Paint at a pointer position (CSS px relative to the canvas). Returns true if it hit the portrait. */
  paint(at: Point, strokeStart: boolean): boolean;
  /** The brush radius in mask px and the mask size (for the cursor ring). */
  brush: { radius: number; mask: Size };
  setRevealAll(on: boolean): void;
  setTiltTarget(t: Tilt): void;
  dispose(): void;
};

type Options = {
  canvas: HTMLCanvasElement;
  portrait: LivePortrait;
  parallax: boolean;
  onReady(): void;
  onError(error: unknown): void;
};

function loadTexture(loader: THREE.TextureLoader, src: string): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => loader.load(src, resolve, undefined, () => reject(new Error(`failed to load ${src}`))));
}

export function createPortraitScene({ canvas, portrait, parallax, onReady, onError }: Options): PortraitScene {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const aspect = portraitAspect(portrait);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV_DEG, aspect, 0.1, 10);
  camera.position.z = 0.5 / FILL / Math.tan(THREE.MathUtils.degToRad(FOV_DEG / 2));

  // Mask: transparent canvas, the brush adds alpha; the shader reads the alpha channel.
  const mask = maskSize(aspect);
  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = mask.width;
  maskCanvas.height = mask.height;
  const ctx = maskCanvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas is not available");
  const maskTexture = new THREE.CanvasTexture(maskCanvas);
  maskTexture.colorSpace = THREE.NoColorSpace;
  const radius = brushRadius(mask);
  const stops = brushGradientStops();

  const crop = cropToUv(portrait.painting.crop, portrait.painting.width, portrait.painting.height);
  const uniforms = {
    uPainting: { value: null as THREE.Texture | null },
    uReconstruction: { value: null as THREE.Texture | null },
    uDepth: { value: null as THREE.Texture | null },
    uMask: { value: maskTexture },
    uPaintingRepeat: { value: new THREE.Vector2(...crop.repeat) },
    uPaintingOffset: { value: new THREE.Vector2(...crop.offset) },
    uReveal: { value: 0 },
    uDepthScale: { value: DEPTH_SCALE },
  };
  const geometry = new THREE.PlaneGeometry(aspect, 1, Math.round(SEGMENTS * aspect), SEGMENTS);
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.visible = false;
  scene.add(mesh);

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let lastStamp: Point | null = null;
  let lastPaintAt = -Infinity;
  let maskDirty = false;
  let maskEmpty = true;
  let revealTarget = 0;
  let tiltTarget: Tilt = { x: 0, y: 0 };
  let tilt: Tilt = { x: 0, y: 0 };
  let disposed = false;
  let frame = 0;
  let prev = performance.now();

  const loader = new THREE.TextureLoader();
  Promise.all([
    loadTexture(loader, portrait.painting.src),
    loadTexture(loader, portrait.reconstruction.src),
    loadTexture(loader, portrait.depth.src),
  ])
    .then(([painting, reconstruction, depth]) => {
      if (disposed) return;
      for (const tex of [painting, reconstruction, depth]) {
        tex.colorSpace = THREE.NoColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
      }
      uniforms.uPainting.value = painting;
      uniforms.uReconstruction.value = reconstruction;
      uniforms.uDepth.value = depth;
      mesh.visible = true;
      onReady();
    })
    .catch(onError);

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (w === 0 || h === 0) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Keep the whole portrait in view when the canvas is narrower than the portrait.
    const fitHeight = 0.5 / FILL / Math.tan(THREE.MathUtils.degToRad(FOV_DEG / 2));
    camera.position.z = camera.aspect < aspect ? (fitHeight * aspect) / camera.aspect : fitHeight;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  function stamp(p: Point) {
    const g = ctx!.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius);
    for (const [offset, alpha] of stops) g.addColorStop(offset, `rgba(255,255,255,${(alpha * STAMP_ALPHA).toFixed(3)})`);
    ctx!.fillStyle = g;
    ctx!.beginPath();
    ctx!.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx!.fill();
  }

  function paint(at: Point, strokeStart: boolean): boolean {
    if (!mesh.visible) return false;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    ndc.set((at.x / w) * 2 - 1, -(at.y / h) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObject(mesh, false)[0];
    const point = uvToMaskPoint(hit?.uv, mask);
    if (!point) {
      lastStamp = null;
      return false;
    }
    for (const s of strokeStamps(strokeStart ? null : lastStamp, point, radius * 0.3)) stamp(s);
    lastStamp = point;
    lastPaintAt = performance.now();
    maskDirty = true;
    maskEmpty = false;
    return true;
  }

  function heal(now: number, dt: number) {
    if (maskEmpty) return;
    const step = healStep(now - lastPaintAt, dt);
    if (step.kind === "wait") return;
    if (step.kind === "clear") {
      ctx!.clearRect(0, 0, mask.width, mask.height);
      maskEmpty = true;
    } else {
      ctx!.save();
      ctx!.globalCompositeOperation = "destination-out";
      ctx!.globalAlpha = step.alpha;
      ctx!.fillRect(0, 0, mask.width, mask.height);
      ctx!.restore();
    }
    lastStamp = null;
    maskDirty = true;
  }

  function loop(now: number) {
    if (disposed) return;
    const dt = Math.min(now - prev, 100);
    prev = now;
    heal(now, dt);
    if (maskDirty) {
      maskTexture.needsUpdate = true;
      maskDirty = false;
    }
    uniforms.uReveal.value = easeToward(uniforms.uReveal.value, revealTarget, dt, REVEAL_HALF_LIFE_MS);
    if (parallax) {
      tilt = easeTilt(tilt, tiltTarget, dt);
      const r = tiltToRotation(tilt);
      mesh.rotation.set(r.x, r.y, 0);
      // A small opposite camera drift makes the depth read as volume rather than a card turning.
      camera.position.x = -tilt.x * 0.025;
      camera.position.y = tilt.y * 0.025;
      camera.lookAt(0, 0, 0);
    }
    renderer.render(scene, camera);
    frame = requestAnimationFrame(loop);
  }
  frame = requestAnimationFrame(loop);

  return {
    paint,
    brush: { radius, mask },
    setRevealAll(on) {
      revealTarget = on ? 1 : 0;
    },
    setTiltTarget(t) {
      tiltTarget = t;
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      geometry.dispose();
      material.dispose();
      maskTexture.dispose();
      for (const u of [uniforms.uPainting, uniforms.uReconstruction, uniforms.uDepth]) u.value?.dispose();
      renderer.dispose();
    },
  };
}
