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

/**
 * One pipe: outside radius 1, cut face at z = 0, running away from the camera. Built by hand
 * because a few hundred are drawn every frame: surfaces of revolution with shared (indexed)
 * vertices and no far end, which is never seen — about a tenth of the vertices an extruded ring
 * (the product page model) needs, with the same silhouette.
 * Group 0 is the cut face with its two chamfers, group 1 the outer and inner walls.
 */
function pipeGeometry(inner: number, segments: number) {
  const b = 0.02;
  const k = Math.SQRT1_2;
  // Each strip: a line in the (radius, z) half-plane swept around the axis, with its outward normal.
  const strips: { r0: number; z0: number; r1: number; z1: number; nr: number; nz: number; group: number }[] = [
    { r0: inner, z0: -b, r1: inner + b, z1: 0, nr: -k, nz: k, group: 0 }, // inner chamfer
    { r0: inner + b, z0: 0, r1: 1 - b, z1: 0, nr: 0, nz: 1, group: 0 }, // cut face
    { r0: 1 - b, z0: 0, r1: 1, z1: -b, nr: k, nz: k, group: 0 }, // outer chamfer
    { r0: 1, z0: -b, r1: 1, z1: -LENGTH, nr: 1, nz: 0, group: 1 }, // outer wall
    { r0: inner, z0: -b, r1: inner, z1: -LENGTH, nr: -1, nz: 0, group: 1 }, // inner wall
  ];
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const geometry = new THREE.BufferGeometry();
  let groupStart = 0;
  strips.forEach((strip, n) => {
    const base = positions.length / 3;
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const c = Math.cos(a);
      const sn = Math.sin(a);
      positions.push(strip.r0 * c, strip.r0 * sn, strip.z0, strip.r1 * c, strip.r1 * sn, strip.z1);
      normals.push(strip.nr * c, strip.nr * sn, strip.nz, strip.nr * c, strip.nr * sn, strip.nz);
    }
    // Wind each strip so its front side is the one its normal points out of.
    const outward = strip.nz * (strip.r1 - strip.r0) - strip.nr * (strip.z1 - strip.z0) > 0;
    for (let i = 0; i < segments; i++) {
      const p = base + i * 2;
      if (outward) indices.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
      else indices.push(p, p + 2, p + 1, p + 1, p + 2, p + 3);
    }
    const last = n === strips.length - 1;
    if (last || strips[n + 1].group !== strip.group) {
      geometry.addGroup(groupStart, indices.length - groupStart, strip.group);
      groupStart = indices.length;
    }
  });
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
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
/**
 * Pacing and quality watch. Evenly spaced frames look smooth; frames that sometimes take one
 * screen refresh and sometimes two do not, whatever the average. So the scene measures the
 * screen's refresh interval before it starts, and when more than LATE_SHARE of frames miss
 * their turn (two windows in a row) it steps down, in this order:
 *   1. on a fast screen (90 Hz and up), draw on every second refresh — an even 72 fps on a 144 Hz
 *      screen instead of an uneven mix of 144 and 72 (a hidden probe before the first frame
 *      usually settles this up front);
 *   2. lower the render resolution, a quarter at a time;
 *   3. at the lowest resolution with a median frame slower than TOO_SLOW_MS, hand back to the photograph.
 */
const LATE_SHARE = 0.2;
const TOO_SLOW_MS = 40;
/** Frames per quality check, and frames ignored after a change while the GPU settles. */
const WINDOW = 45;
const SETTLE = 12;
/** Frame intervals sampled to learn the screen's refresh rate before the first frame is drawn. */
const CADENCE_SAMPLES = 16;
/** Share of a refresh interval a probed frame may take and still be drawn on every refresh (the page needs the rest). */
const PROBE_SHARE = 0.6;
/** Highest render resolution: above this the cost grows faster than anyone can see the gain. */
const MAX_RATIO = 1.25;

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
 * after that (and not before the curtain lifts), so set-up work never lands in the middle of the
 * animation. Each frame is kept cheap (lean geometry, a depth pre-pass so every pixel is shaded
 * once), and the pacing watch above keeps the frames evenly spaced on whatever the device can hold.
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
    let ratio = Math.min(window.devicePixelRatio || 1, MAX_RATIO);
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
    const geometry = pipeGeometry(0.87, compact ? 32 : 48);
    // Nearest pipes first: the GPU then skips the pixels of everything hidden behind them.
    const pipes = packBundle(compact).sort((a, b) => b.z - a.z);
    const mesh = new THREE.InstancedMesh(geometry, [cutFace, surface], pipes.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const rig = new THREE.Group();
    rig.add(mesh);
    // Depth pre-pass: the same pipes drawn first into the depth buffer only (pushed back a hair so
    // the real pass still wins), so the costly metal shader then runs once per visible pixel
    // instead of once per layer of pipe behind it.
    const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    const depthMesh = new THREE.InstancedMesh(geometry, depthOnly, pipes.length);
    depthMesh.instanceMatrix = mesh.instanceMatrix;
    depthMesh.renderOrder = -1;
    rig.add(depthMesh);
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
    let last = 0; // time of the previous drawn frame, for the watch
    let lastFrame = 0;
    let settle = SETTLE;
    let bad = 0;
    let every = 1; // draw on every refresh, or on every second one
    let tick = 0;
    const times: number[] = [];

    // The screen's frame interval. Frame callbacks arrive on a refresh or a whole number of
    // refreshes later, never sooner, so the shortest intervals seen while nothing is being drawn
    // are the refresh itself. 60 Hz is assumed until enough have been sampled.
    let refresh = 1000 / 60;
    const cadence: number[] = [];
    let cadenceLast = 0;
    let cadenceRaf = 0;
    const sampleCadence = (now: number) => {
      if (cadenceLast) cadence.push(now - cadenceLast);
      cadenceLast = now;
      if (cadence.length < CADENCE_SAMPLES && !disposed) cadenceRaf = requestAnimationFrame(sampleCadence);
    };
    cadenceRaf = requestAnimationFrame(sampleCadence);

    /** For diagnosis in the field: what the scene settled on, readable in the page inspector. */
    const report = (cost?: number) => {
      if (cost !== undefined) canvas.dataset.cost = cost.toFixed(1);
      canvas.dataset.pace = `${(1000 / refresh).toFixed(0)}Hz /${every} @${ratio}`;
    };

    /** Keeps the frames evenly spaced: see the note on pacing at the top of this file. */
    const watch = (now: number) => {
      if (last) {
        if (settle > 0) settle--;
        else times.push(now - last);
      }
      last = now;
      if (times.length < WINDOW) return;
      const sorted = times.slice().sort((a, b) => a - b);
      times.length = 0;
      // A frame is late when it missed its turn by a whole refresh (0.6 allows for jitter).
      const late = sorted.filter((d) => d > refresh * every + refresh * 0.6).length;
      if (late <= WINDOW * LATE_SHARE) {
        bad = 0;
        return;
      }
      if (++bad < 2) return; // one poor window can be the page settling
      bad = 0;
      settle = SETTLE;
      if (every === 1 && refresh < 11.5) {
        every = 2;
      } else if (ratio > minRatio) {
        ratio = Math.max(minRatio, ratio - 0.25);
        renderer.setPixelRatio(ratio);
        resize();
      } else if (sorted[sorted.length >> 1] > TOO_SLOW_MS) {
        stopped = true;
        renderer.setAnimationLoop(null);
        errorRef.current?.();
      }
      report();
    };

    const frame = (now: number) => {
      if (every > 1 && tick++ % every !== 0) return; // not this refresh's turn
      if (start < 0) start = now;
      const t = (now - start) / 1000;
      watch(now);
      if (stopped) return;

      // Easing measured in time, not frames: the same glide at 60, 120 or 144 Hz and through a dropped frame.
      const dt = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 1 / 60;
      lastFrame = now;
      const k = 1 - Math.pow(0.95, dt * 60);
      eased.x += (pointer.x - eased.x) * k;
      eased.y += (pointer.y - eased.y) * k;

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
      if (!run) last = lastFrame = 0; // a pause is not a slow frame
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
      // Probe, still hidden: time a few complete frames with every pipe in place (reading one
      // pixel back makes the GPU finish), so the pace can be right from the first visible frame
      // instead of being found out during the fly-in.
      const gl = renderer.getContext();
      const pixel = new Uint8Array(4);
      const costs: number[] = [];
      for (let i = 0; i < 4; i++) {
        place(30);
        const t0 = performance.now();
        renderer.render(scene, camera);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        costs.push(performance.now() - t0);
      }
      const frameCost = costs.slice(1).sort((a, b) => a - b)[1]; // the first also uploads buffers
      place(0);
      renderer.render(scene, camera);
      // Go live once the curtain is lifting and the screen's refresh rate is known
      // (or after half a second without enough samples: 60 Hz is then assumed).
      const deadline = performance.now() + 500;
      const goLive = () => {
        if (disposed) return;
        if (cadence.length < CADENCE_SAMPLES && performance.now() < deadline) {
          timer = window.setTimeout(goLive, 30);
          return;
        }
        cancelAnimationFrame(cadenceRaf);
        if (cadence.length >= 6) {
          // The third shortest, in case of one odd sample; never slower than 60 Hz.
          const shortest = cadence.slice().sort((a, b) => a - b)[2];
          refresh = Math.min(1000 / 60, Math.max(4, shortest));
        }
        // On a fast screen, a frame that needs most of a refresh will not land on every one:
        // start on every second refresh rather than discover it mid-animation.
        if (refresh < 11.5 && frameCost > refresh * PROBE_SHARE) every = 2;
        report(frameCost);
        live = true;
        sync();
      };
      timer = window.setTimeout(goLive, waitForCurtain());
    })();

    const move = (event: PointerEvent) => {
      pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
      pointer.y = -((event.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener('pointermove', move, { passive: true });

    return () => {
      disposed = true;
      clearTimeout(timer);
      cancelAnimationFrame(cadenceRaf);
      renderer.setAnimationLoop(null);
      visibility.disconnect();
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('pointermove', move);
      geometry.dispose();
      cutFace.dispose();
      surface.dispose();
      mesh.dispose();
      depthMesh.dispose();
      depthOnly.dispose();
      environment.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, []);

  return <canvas ref={canvasRef} className="hero__canvas" aria-hidden="true" />;
}
