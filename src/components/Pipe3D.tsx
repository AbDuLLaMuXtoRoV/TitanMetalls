import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

interface Pipe3DProps {
  /** Outside diameter, mm. */
  d: number;
  /** Wall thickness, mm. */
  s: number;
  /** Accessible description of the model. */
  label: string;
  /** No auto-rotation and no animated size changes (reduced motion). */
  still?: boolean;
  /** Called if WebGL cannot start, so the caller can fall back to the drawing. */
  onError?: () => void;
}

/** Pipe length relative to the outside radius (always 1), so every size is framed the same way. */
const LENGTH = 3.4;
const SPIN = 0.16; // rad/s
const TILT = 0.3;

/**
 * A ring extruded along Z: outside radius 1, inside radius `inner`, centred on the origin.
 * A fine bevel on the cut edges catches the light the way a machined end does; the profile
 * is inset by the bevel size so the finished outside and inside radii stay exact.
 */
function pipeGeometry(inner: number) {
  const bevel = Math.min(0.014, (1 - inner) * 0.18);
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 1 - bevel, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, inner + bevel, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: LENGTH - 2 * bevel,
    curveSegments: 96,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
  });
  geometry.translate(0, 0, -(LENGTH - 2 * bevel) / 2);
  return geometry;
}

/**
 * A short length of seamless pipe in true proportion to the selected size.
 * The cut faces are lighter, so the wall reads like the section on a drawing.
 * Loaded on demand (see PipeSelector) so the rest of the site does not carry three.js.
 */
export default function Pipe3D({ d, s, label, still, onError }: Pipe3DProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const targetInner = useRef((d - 2 * s) / d);
  const stillRef = useRef(!!still);
  const errorRef = useRef(onError);
  errorRef.current = onError;
  stillRef.current = !!still;
  targetInner.current = (d - 2 * s) / d;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      errorRef.current?.();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = environment;

    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(3, 4, 5);
    scene.add(key);

    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
    camera.position.set(0, 0, 9.2);

    // Group 0 of an ExtrudeGeometry is the two cut faces, group 1 the outer and inner surfaces.
    const cutFace = new THREE.MeshStandardMaterial({ color: 0xb9bcbd, metalness: 1, roughness: 0.32 });
    const surface = new THREE.MeshStandardMaterial({ color: 0x6b7073, metalness: 1, roughness: 0.44 });
    let inner = targetInner.current;
    const pipe = new THREE.Mesh(pipeGeometry(inner), [cutFace, surface]);
    const rig = new THREE.Group();
    rig.add(pipe);
    scene.add(rig);

    let yaw = -0.75;
    let pitch = TILT;
    let velocity = 0;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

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

    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      // Ease the wall toward the newly selected size, rebuilding the ring as it moves.
      const target = targetInner.current;
      if (Math.abs(target - inner) > 1e-4) {
        inner = stillRef.current ? target : inner + (target - inner) * (1 - Math.exp(-dt * 9));
        if (Math.abs(target - inner) < 1e-4) inner = target;
        pipe.geometry.dispose();
        pipe.geometry = pipeGeometry(inner);
      }

      if (!dragging) {
        velocity *= Math.exp(-dt * 3);
        yaw += velocity * dt + (stillRef.current ? 0 : SPIN * dt);
        pitch += (TILT - pitch) * (1 - Math.exp(-dt * 1.5));
      }
      rig.rotation.set(pitch, yaw, 0);
      renderer.render(scene, camera);
    };

    // Render only while the canvas is on screen and the tab is visible.
    let onScreen = false;
    const sync = () => {
      const run = onScreen && document.visibilityState === 'visible';
      if (run) last = performance.now();
      renderer.setAnimationLoop(run ? frame : null);
    };
    const visibility = new IntersectionObserver((entries) => {
      onScreen = entries.some((entry) => entry.isIntersecting);
      sync();
    });
    visibility.observe(canvas);
    document.addEventListener('visibilitychange', sync);
    renderer.render(scene, camera);

    /*
     * Gestures. A mouse drags freely in any direction.
     * On touch screens the canvas takes every gesture itself (touch-action: none) and decides once,
     * in the first few pixels, what the finger means: a sideways swipe turns the pipe and never moves
     * the page; an up/down swipe scrolls the page, with momentum like a native scroll. Leaving that
     * choice to the browser made diagonal swipes land on either side at random.
     */
    const LOCK_DISTANCE = 8;
    type Mode = 'idle' | 'pending' | 'rotate' | 'scroll';
    let mode: Mode = 'idle';
    let touch = false;
    let startX = 0;
    let startY = 0;
    let scrollVelocity = 0; // px per ms
    let lastMoveTime = 0;
    let momentum = 0;

    const scrollPage = (dy: number) => window.scrollBy({ top: dy, left: 0, behavior: 'instant' });

    const stopMomentum = () => {
      if (momentum) cancelAnimationFrame(momentum);
      momentum = 0;
    };

    const glide = () => {
      let previous = performance.now();
      const step = (now: number) => {
        const elapsed = Math.min(now - previous, 32);
        previous = now;
        scrollVelocity *= Math.pow(0.997, elapsed);
        if (Math.abs(scrollVelocity) < 0.02) {
          momentum = 0;
          return;
        }
        scrollPage(scrollVelocity * elapsed);
        momentum = requestAnimationFrame(step);
      };
      momentum = requestAnimationFrame(step);
    };

    const down = (event: PointerEvent) => {
      if (mode !== 'idle') return; // ignore a second finger
      stopMomentum();
      touch = event.pointerType !== 'mouse';
      mode = touch ? 'pending' : 'rotate';
      dragging = !touch;
      velocity = 0;
      scrollVelocity = 0;
      startX = lastX = event.clientX;
      startY = lastY = event.clientY;
      lastMoveTime = performance.now();
      canvas.setPointerCapture(event.pointerId);
    };

    const move = (event: PointerEvent) => {
      if (mode === 'idle') return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      const now = performance.now();
      const elapsed = Math.max(now - lastMoveTime, 1);
      lastX = event.clientX;
      lastY = event.clientY;
      lastMoveTime = now;

      if (mode === 'pending') {
        const totalX = event.clientX - startX;
        const totalY = event.clientY - startY;
        if (Math.hypot(totalX, totalY) < LOCK_DISTANCE) return;
        mode = Math.abs(totalX) >= Math.abs(totalY) ? 'rotate' : 'scroll';
        dragging = mode === 'rotate';
        // Apply the movement that happened before the decision, so nothing feels lost.
        if (mode === 'rotate') yaw += totalX * 0.009;
        else scrollPage(-totalY);
        return;
      }

      if (mode === 'scroll') {
        scrollPage(-dy);
        // Smoothed finger speed, used for the glide after release.
        scrollVelocity = scrollVelocity * 0.3 + (-dy / elapsed) * 0.7;
        return;
      }

      yaw += dx * 0.009;
      // Tilt only follows a mouse; on touch the up/down motion is reserved for scrolling.
      if (!touch) pitch = Math.max(-0.7, Math.min(1, pitch + dy * 0.006));
      velocity = dx * 0.5;
    };

    const up = (event: PointerEvent) => {
      const wasScrolling = mode === 'scroll';
      // A finger that stopped before lifting should not glide.
      if (performance.now() - lastMoveTime > 80) scrollVelocity = 0;
      mode = 'idle';
      dragging = false;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      if (wasScrolling && event.type === 'pointerup') glide();
    };

    // A touch anywhere else on the page stops the glide, as with native scrolling.
    window.addEventListener('pointerdown', stopMomentum, { passive: true });
    window.addEventListener('wheel', stopMomentum, { passive: true });
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);

    return () => {
      renderer.setAnimationLoop(null);
      visibility.disconnect();
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', sync);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      window.removeEventListener('pointerdown', stopMomentum);
      window.removeEventListener('wheel', stopMomentum);
      stopMomentum();
      pipe.geometry.dispose();
      cutFace.dispose();
      surface.dispose();
      environment.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, []);

  return <canvas ref={canvasRef} className="p3d__canvas" role="img" aria-label={label} />;
}
