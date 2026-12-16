/**
 * The 3D salon behind the booking card, and the small model seen from above. React only mounts
 * and disposes it. Frames are drawn only while something moves; every motion ends within 5 s.
 */
import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  Group,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  Plane,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { lightAt } from './lighting.ts';
import { damp, easeOut, frameStep, tween, type Tween } from './motion.ts';
import { buildSalon, maxPush, stationX, wallZ, writeWall } from './salon.ts';

export interface SceneOptions {
  /** The room behind the booking card, or the small model seen from above. */
  view: 'salon' | 'model';
  /** Right edge of the card in px. The station is centred in what the card leaves free. */
  inset?: () => number;
  /** Where every station is, in px, for pins and the time label above the chair. */
  onFrame?: (stations: readonly { x: number; y: number }[]) => void;
}

export interface SalonScene {
  focus(station: number): void;
  highlight(station: number): void;
  setTime(minutesSinceMidnight: number): void;
  /** From -1 to 1, the model only. */
  turn(amount: number): void;
  pointer(x: number, y: number): void;
  pointerLeft(): void;
  /** One turn of the chair in focus. */
  spin(): void;
  celebrate(): void;
  dispose(): void;
}

interface Shot {
  position: Vector3;
  target: Vector3;
}

const openingShot: Shot = {
  position: new Vector3(3.7, 1.9, 9.4),
  target: new Vector3(3.7, 1.3, -1),
};
const modelShot: Shot = {
  position: new Vector3(8.2, 10.6, 16.6),
  target: new Vector3(3.75, 0.55, -0.75),
};
const stationShot = (station: number): Shot => {
  const x = stationX[station] ?? stationX[0];
  return { position: new Vector3(x + 1.2, 1.7, 6.1), target: new Vector3(x + 0.34, 1.45, -1) };
};

/** Pivot of the model: the middle of its plate. */
const modelCentre = new Vector3(3.75, 0, -0.15);
const maxTurn = 0.95;

/** The vertical angle that shows `1 / ratio` times the width a `fov` would show. */
function verticalFov(fov: number, ratio: number): number {
  const half = (fov * Math.PI) / 360;
  return (Math.atan(Math.tan(half) / ratio) * 360) / Math.PI;
}
/** Budget of CPU time per frame before the scene lowers its quality. */
const frameBudget = 8;

/** A GPU emulated on the CPU (SwiftShader, llvmpipe), where every pixel costs CPU time. */
function softwareRenderer(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return false;
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /swiftshader|llvmpipe|softpipe|software/i.test(name);
}

export function createSalonScene(canvas: HTMLCanvasElement, options: SceneOptions): SalonScene {
  const model = options.view === 'model';
  // Without a GPU every pixel costs CPU time: no multisampling and one pixel per CSS pixel. The
  // shadow map still drops through the frame budget below.
  const software = softwareRenderer();
  const renderer = new WebGLRenderer({
    canvas,
    antialias: !software,
    alpha: model,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // Shadows are drawn again only when something that casts them moves, not when the camera does.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.setPixelRatio(software ? 1 : Math.min(globalThis.devicePixelRatio || 1, 2));
  if (model) renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  if (!model) scene.background = new Color('#dfe6e3');
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  scene.environment = environment;
  scene.environmentIntensity = 0.34;

  const salon = buildSalon({ model });
  const pivot = new Group();
  pivot.position.copy(modelCentre);
  salon.root.position.sub(modelCentre);
  pivot.add(salon.root);
  scene.add(pivot);

  const sun = new DirectionalLight('#ffffff', 4.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 4;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  const shadowCamera = sun.shadow.camera;
  shadowCamera.left = model ? -8 : -15;
  shadowCamera.right = model ? 8 : 15;
  shadowCamera.top = model ? 8 : 14;
  shadowCamera.bottom = model ? -6 : -10;
  shadowCamera.near = 1;
  shadowCamera.far = 50;
  sun.target.position.set(3.7, 0.4, -1.2);
  scene.add(sun, sun.target);

  const camera = new PerspectiveCamera(model ? 20 : 34, 1, 0.1, 80);
  const lookAt = new Vector3();
  const startShot = model ? modelShot : openingShot;
  camera.position.copy(startShot.position);
  lookAt.copy(startShot.target);
  camera.lookAt(lookAt);

  // ---- state ----
  let focused = 0;
  let highlighted = -1;
  let minutes = 9 * 60;
  let turnTarget = 0;
  const push = new Float32Array(salon.slatX.length);
  const pushTarget = new Float32Array(salon.slatX.length);
  let pointerX: number | null = null;
  let wave: { start: number } | null = null;
  const lifts = salon.chairs.map(() => 0);
  const tweens = new Set<Tween>();
  let frame = 0;
  let last = 0;
  let disposed = false;
  let frames = 0;
  let average = 0;
  let reduced = false;
  const stations = salon.anchors.map(() => ({ x: 0, y: 0 }));
  const projected = new Vector3();
  let width = 0;
  let height = 0;

  canvas.dataset['scene'] = 'idle';
  canvas.dataset['renderer'] = software ? 'software' : 'gpu';

  const applyLight = (): void => {
    const light = lightAt(minutes);
    sun.color.setRGB(...light.colour, SRGBColorSpace);
    sun.intensity = light.intensity;
    sun.position.set(...light.position);
    renderer.shadowMap.needsUpdate = true;
    for (const lamp of salon.lamps) lamp.intensity = 0.35 + 2.6 * light.lamps;
    for (const bulb of salon.bulbs) bulb.emissiveIntensity = 0.5 + 2.6 * light.lamps;
  };
  applyLight();

  const resize = (): void => {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // The model keeps its whole plate in view: below 1.7:1 the 20° angle widens just enough.
    if (model) camera.fov = verticalFov(20, Math.min(camera.aspect / 1.7, 1));
    const inset = model ? 0 : Math.min(Math.max(options.inset?.() ?? 0, 0), width * 0.7);
    if (inset > 0) camera.setViewOffset(width, height, -inset / 2, 0, width, height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    invalidate();
  };

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  function invalidate(): void {
    if (disposed || frame) return;
    canvas.dataset['scene'] = 'moving';
    frame = requestAnimationFrame(render);
  }

  let cameraTween: Tween | null = null;
  function moveCamera(shot: Shot, duration: number): void {
    const fromPosition = camera.position.clone();
    const fromTarget = lookAt.clone();
    // A new shot replaces the one under way, starting from wherever the camera is now.
    if (cameraTween) tweens.delete(cameraTween);
    cameraTween = tween(performance.now(), duration, (t) => {
      camera.position.lerpVectors(fromPosition, shot.position, t);
      lookAt.lerpVectors(fromTarget, shot.target, t);
    });
    tweens.add(cameraTween);
    invalidate();
  }

  function spinChair(index: number, delay = 0): void {
    const chair = salon.chairs[index];
    if (!chair) return;
    const rest = Number(chair.userData['restY'] ?? 0);
    tweens.add(
      tween(performance.now() + delay, 1300, (t) => {
        chair.rotation.y = rest + t * Math.PI * 2;
        if (t === 1) chair.rotation.y = rest;
        renderer.shadowMap.needsUpdate = true;
      }),
    );
    invalidate();
  }

  function render(now: number): void {
    frame = 0;
    if (disposed) return;
    const started = performance.now();
    const dt = frameStep(now, last);
    last = now;
    let moving = false;

    for (const item of tweens) {
      if (item.step(now)) moving = true;
      else tweens.delete(item);
    }

    // The wall: slats follow the pointer, and the celebration wave runs across.
    let wallMoving = false;
    const waveFront = wave ? -9 + ((now - wave.start) / 2400) * 26 : null;
    if (wave && waveFront !== null && waveFront > 17) wave = null;
    for (let i = 0; i < push.length; i++) {
      const x = salon.slatX[i] ?? 0;
      let target = pushTarget[i] ?? 0;
      if (waveFront !== null)
        target = Math.max(target, 0.2 * Math.exp(-((x - waveFront) ** 2) / 0.6));
      const value = damp(push[i] ?? 0, target, waveFront !== null ? 40 : 90, dt);
      if (value !== push[i]) wallMoving = true;
      push[i] = value;
    }
    if (wallMoving || wave) {
      writeWall(salon.wall, salon.slatX, salon.slatHeight, push);
      renderer.shadowMap.needsUpdate = true;
      moving = true;
    }

    // The model turns and lifts the highlighted chair.
    if (model) {
      const angle = damp(pivot.rotation.y, turnTarget * maxTurn, 110, dt);
      if (angle !== pivot.rotation.y) {
        moving = true;
        renderer.shadowMap.needsUpdate = true;
      }
      pivot.rotation.y = angle;
    }
    for (const [i, chair] of salon.chairs.entries()) {
      const lift = damp(lifts[i] ?? 0, i === highlighted ? 0.16 : 0, 70, dt);
      if (lift !== lifts[i]) {
        moving = true;
        renderer.shadowMap.needsUpdate = true;
      }
      lifts[i] = lift;
      chair.position.y = lift;
    }

    camera.lookAt(lookAt);
    for (const [i, texture] of salon.mirrorTextures.entries()) {
      texture.offset.x = (camera.position.x - (stationX[i] ?? 0)) * 0.035;
    }
    renderer.render(scene, camera);
    report();
    // What the GPU was asked to do, for performance tests and a quick look in devtools.
    const info = renderer.info;
    canvas.dataset['drawCalls'] = String(info.render.calls);
    canvas.dataset['triangles'] = String(info.render.triangles);
    canvas.dataset['geometries'] = String(info.memory.geometries);
    canvas.dataset['textures'] = String(info.memory.textures);

    // Keep the CPU under budget: lower the shadow map and resolution if frames are slow.
    const spent = performance.now() - started;
    canvas.dataset['frameMs'] = spent.toFixed(2);
    // The slowest frame since someone last cleared it: tests read it under CPU throttling.
    canvas.dataset['frameMax'] = Math.max(Number(canvas.dataset['frameMax'] ?? 0), spent).toFixed(
      2,
    );
    // A running average, after the first frames, so one slow frame does not lower the quality.
    frames += 1;
    if (frames > 10) {
      average = average ? average * 0.85 + spent * 0.15 : spent;
      canvas.dataset['frameAverage'] = average.toFixed(2);
      if (!reduced && frames > 20 && average > frameBudget) lowerQuality();
    }

    if (moving) invalidate();
    else {
      last = 0;
      canvas.dataset['scene'] = 'idle';
    }
  }

  function lowerQuality(): void {
    reduced = true;
    canvas.dataset['quality'] = 'reduced';
    renderer.setPixelRatio(1);
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
    renderer.shadowMap.needsUpdate = true;
    resize();
  }

  function report(): void {
    if (!options.onFrame) return;
    pivot.updateMatrixWorld();
    for (const [i, anchor] of salon.anchors.entries()) {
      projected.copy(anchor);
      projected.y += lifts[i] ?? 0;
      salon.root.localToWorld(projected).project(camera);
      const station = stations[i];
      if (station) {
        station.x = ((projected.x + 1) / 2) * width;
        station.y = ((1 - projected.y) / 2) * height;
      }
    }
    options.onFrame(stations);
  }

  // The wall under the pointer: a ray from the camera to the plane of the slats.
  const raycaster = new Raycaster();
  const wallPlane = new Plane(new Vector3(0, 0, 1), -(wallZ + 0.3));
  const ndc = new Vector2();
  const hit = new Vector3();

  // Compile every material now, so a station coming into view later never stalls a frame.
  renderer.compile(scene, camera);

  if (!model) {
    resize();
    // Opening: the camera arrives once at the first station.
    moveCamera(stationShot(0), 2400);
  } else {
    resize();
  }

  return {
    focus(station) {
      const index = station >= 0 && station < stationX.length ? station : 0;
      const changed = index !== focused;
      focused = index;
      if (model) return;
      moveCamera(stationShot(index), 1800);
      if (changed) spinChair(index, 500);
    },
    highlight(station) {
      highlighted = station >= 0 && station < salon.chairs.length ? station : -1;
      invalidate();
    },
    setTime(next) {
      const from = minutes;
      if (from === next) return;
      tweens.add(
        tween(
          performance.now(),
          1200,
          (t) => {
            minutes = from + (next - from) * t;
            applyLight();
          },
          easeOut,
        ),
      );
      invalidate();
    },
    turn(amount) {
      if (!model) return;
      turnTarget = Math.min(Math.max(amount, -1), 1);
      invalidate();
    },
    pointer(x, y) {
      if (model || !width) return;
      ndc.set((x / width) * 2 - 1, -(y / height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const point = raycaster.ray.intersectPlane(wallPlane, hit);
      const onWall = point && point.y > 0 && point.y < salon.slatHeight;
      pointerX = onWall ? point.x : null;
      for (let i = 0; i < pushTarget.length; i++) {
        const dx = (salon.slatX[i] ?? 0) - (pointerX ?? 1e3);
        pushTarget[i] = pointerX === null ? 0 : maxPush * Math.exp(-(dx * dx) / 0.35);
      }
      invalidate();
    },
    pointerLeft() {
      pointerX = null;
      pushTarget.fill(0);
      invalidate();
    },
    spin() {
      spinChair(model && highlighted >= 0 ? highlighted : focused);
    },
    celebrate() {
      for (const index of salon.chairs.keys()) spinChair(index, index * 180);
      if (!model) wave = { start: performance.now() };
      invalidate();
    },
    dispose() {
      disposed = true;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      observer.disconnect();
      tweens.clear();
      salon.dispose();
      environment.dispose();
      pmrem.dispose();
      sun.shadow.map?.dispose();
      renderer.dispose();
    },
  };
}
