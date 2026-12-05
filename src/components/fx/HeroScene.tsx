import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

interface HeroSceneProps {
  /** Called once the first frame is on screen, so the photo underneath can step back. */
  onReady?: () => void;
  /** Called if WebGL cannot start; the photograph simply stays. */
  onError?: () => void;
}

const LENGTH = 9;

/** A ring extruded along Z (outside radius 1), the same construction as the product page model. */
function ringGeometry(inner: number) {
  const bevel = 0.02;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 1 - bevel, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, inner + bevel, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: LENGTH,
    curveSegments: 32,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
  });
  // Cut face at z = 0, the pipe running away from the camera.
  geometry.translate(0, 0, -LENGTH);
  return geometry;
}

interface Pipe {
  x: number;
  y: number;
  z: number;
  r: number;
  phase: number;
  /** Fly-in delay, seconds: the bundle assembles from the centre outwards. */
  delay: number;
}

/** A stack of seamless pipe seen end-on, packed the way bundles lie in a yard. */
function packBundle(compact: boolean): Pipe[] {
  const r = 0.56;
  const gap = 1.035;
  const cols = compact ? 14 : 24;
  const rows = compact ? 16 : 13;
  const dx = 2 * r * gap;
  const dy = dx * Math.sin(Math.PI / 3);
  const pipes: Pipe[] = [];
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = (col - (cols - 1) / 2) * dx + (row % 2 ? dx / 2 : 0);
      const y = (row - (rows - 1) / 2) * dy;
      // A few smaller pipes nest in the stack, as they do in a real yard.
      const small = rand() < 0.12;
      pipes.push({
        x,
        y,
        z: -rand() * 2.6 - (small ? 0.8 : 0),
        r: small ? r * 0.78 : r * (0.97 + rand() * 0.03),
        phase: rand() * Math.PI * 2,
        delay: Math.hypot(x, y) * 0.07 + rand() * 0.25,
      });
    }
  }
  return pipes;
}
/** Average frame time (ms) above which the scene lowers its resolution, and above which, at the lowest, it hands back to the photograph. */
const SLOW_MS = 24;
const TOO_SLOW_MS = 40;
/** Frames per quality check, and frames ignored after a change while the GPU settles. */
const WINDOW = 45;
const SETTLE = 12;

/** With the opening curtain on screen, the pipes fly in as it lifts, just after the title letters have been set moving (see public/intro.js). */
function waitForCurtain(): number {
  const root = document.documentElement;
  const shown = Number(root.getAttribute('data-intro-at'));
  if (!root.classList.contains('has-intro') || !Number.isFinite(shown)) return 0;
  return Math.max(0, shown + 1800 - performance.now());
}

/**
 * The homepage hero: a bundle of steel pipe rendered live. The pipes slide into place on load,
 * breathe slowly, and an orange work light follows the pointer across the cut ends.
 * Loaded on demand so the rest of the site does not carry three.js; pauses when off screen.
 *
 * Smoothness: set-up runs behind the opening curtain when there is one. Shaders are compiled and
 * the first frame is drawn while the canvas is still transparent, and the fly-in clock starts only
 * after that (and not before the curtain lifts), so set-up work never lands in the middle of the animation. The frame rate is then watched: a slow device gets a lower
 * resolution, and one that is still too slow gets the photograph back.
 */
export default function HeroScene({ onReady, onError }: HeroSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const readyRef = useRef(onReady);
  const errorRef = useRef(onError);
  readyRef.current = onReady;
  errorRef.current = onError;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch {
      errorRef.current?.();
      return;
    }
    const compact = window.innerWidth < 720;
    let ratio = Math.min(window.devicePixelRatio || 1, compact ? 1.25 : 1.5);
    const minRatio = Math.min(ratio, 0.75);
    renderer.setPixelRatio(ratio);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setClearColor(0x17191b, 1);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x17191b, 13, 24);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const environment = pmrem.fromScene(new RoomEnvironment(), 0).texture;
    scene.environment = environment;
    scene.environmentIntensity = 0.32;

    const camera = new THREE.PerspectiveCamera(compact ? 46 : 34, 1, 0.1, 60);
    camera.position.set(0, 0, 14);

    // Lighting: a dim fill, a cool key that drifts, and the orange work light on the pointer.
    scene.add(new THREE.AmbientLight(0xffffff, 0.08));
    const key = new THREE.DirectionalLight(0xdfe6ea, 1.1);
    key.position.set(-6, 5, 8);
    scene.add(key);
    const work = new THREE.PointLight(0xff7436, 70, 16, 1.7);
    work.position.set(2, 1, 3.2);
    scene.add(work);
    const glint = new THREE.PointLight(0xffffff, 26, 12, 1.8);
    glint.position.set(-4, -2, 3);
    scene.add(glint);

    const cutFace = new THREE.MeshStandardMaterial({ color: 0xc4c7c9, metalness: 1, roughness: 0.26 });
    const surface = new THREE.MeshStandardMaterial({ color: 0x4d5255, metalness: 0.95, roughness: 0.48 });
    const geometry = ringGeometry(0.87);
    const pipes = packBundle(compact);
    const mesh = new THREE.InstancedMesh(geometry, [cutFace, surface], pipes.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const rig = new THREE.Group();
    rig.add(mesh);
    rig.rotation.set(0.14, -0.38, 0.02);
    scene.add(rig);

    const dummy = new THREE.Object3D();
    const pointer = { x: 0.25, y: 0.1 };
    const eased = { x: 0.25, y: 0.1 };

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = canvas;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    resize();

    /** Places every pipe for time t (seconds since the fly-in began). */
    const place = (t: number) => {
      for (let i = 0; i < pipes.length; i++) {
        const p = pipes[i];
        const k = Math.min(1, Math.max(0, (t - 0.15 - p.delay) / 1.5));
        const arrive = 1 - Math.pow(1 - k, 4); // ease-out quart
        const z = p.z + Math.sin(t * 0.55 + p.phase) * 0.12 - (1 - arrive) * 16;
        dummy.position.set(p.x, p.y, z);
        dummy.scale.set(p.r, p.r, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };

    let disposed = false;
    let live = false; // set once the warm-up is done
    let stopped = false; // set when the device is too slow and the photograph takes over
    let start = -1;
    let readySent = false;
    let last = 0;
    let samples = 0;
    let total = 0;
    let settle = SETTLE;

    /** Lowers the resolution while the frame rate is poor; gives up if even the lowest is too slow. */
    const watch = (now: number) => {
      if (last) {
        if (settle > 0) settle--;
        else {
          total += now - last;
          samples++;
        }
      }
      last = now;
      if (samples < WINDOW) return;
      const avg = total / samples;
      total = samples = 0;
      settle = SETTLE;
      if (avg > SLOW_MS && ratio > minRatio) {
        ratio = Math.max(minRatio, ratio - 0.25);
        renderer.setPixelRatio(ratio);
        resize();
      } else if (avg > TOO_SLOW_MS) {
        stopped = true;
        renderer.setAnimationLoop(null);
        errorRef.current?.();
      }
    };

    const frame = (now: number) => {
      if (start < 0) start = now;
      const t = (now - start) / 1000;
      watch(now);
      if (stopped) return;

      eased.x += (pointer.x - eased.x) * 0.05;
      eased.y += (pointer.y - eased.y) * 0.05;

      // Scroll: as the hero leaves, the camera pushes into the bundle.
      const hero = canvas.parentElement;
      const progress = hero ? Math.min(1, Math.max(0, window.scrollY / hero.clientHeight)) : 0;

      place(t);
      rig.rotation.y = -0.38 + eased.x * 0.16 + progress * 0.22;
      rig.rotation.x = 0.14 - eased.y * 0.1 + progress * 0.08;
      camera.position.z = 14 - progress * 4.5;

      work.position.set(eased.x * 7.5, eased.y * 4.2, 3.2);
      glint.position.set(Math.cos(t * 0.3) * 6, Math.sin(t * 0.22) * 3, 2.5);

      renderer.render(scene, camera);
      if (!readySent) {
        readySent = true;
        readyRef.current?.();
      }
    };

    let onScreen = true;
    const sync = () => {
      const run = live && !stopped && onScreen && document.visibilityState === 'visible';
      renderer.setAnimationLoop(run ? frame : null);
      if (!run) last = 0; // a pause is not a slow frame
    };
    const visibility = new IntersectionObserver((entries) => {
      onScreen = entries.some((e) => e.isIntersecting);
      sync();
    });
    visibility.observe(canvas);
    document.addEventListener('visibilitychange', sync);

    // Warm-up, off screen: compile every shader (in parallel where the browser allows it),
    // then draw one frame so buffers and textures are uploaded before anything moves.
    let timer = 0;
    (async () => {
      try {
        await renderer.compileAsync(scene, camera);
      } catch {
        /* compiled on the first frame instead */
      }
      if (disposed) return;
      place(0);
      renderer.render(scene, camera);
      timer = window.setTimeout(() => {
        live = true;
        sync();
      }, waitForCurtain());
    })();

    const move = (event: PointerEvent) => {
      pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
      pointer.y = -((event.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener('pointermove', move, { passive: true });

    return () => {
      disposed = true;
      clearTimeout(timer);
      renderer.setAnimationLoop(null);
      visibility.disconnect();
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('pointermove', move);
      geometry.dispose();
      cutFace.dispose();
      surface.dispose();
      mesh.dispose();
      environment.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, []);

  return <canvas ref={canvasRef} className="hero__canvas" aria-hidden="true" />;
}
