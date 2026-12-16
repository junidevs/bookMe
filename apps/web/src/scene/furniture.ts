/**
 * The pieces of the salon: chair, mirror, shelf things, trolley, swatches, dryer, plants and the
 * window facade. Each builder registers its geometries and materials through `g` and `m`, so the
 * salon can dispose of them; `salon.ts` decides where they stand.
 */
import {
  BoxGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  type BufferGeometry,
  type Material,
  type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export function placed<T extends Object3D>(object: T, x: number, y: number, z: number): T {
  object.position.set(x, y, z);
  return object;
}

export type G = <T extends BufferGeometry>(geometry: T) => T;
export type M = <T extends Material>(material: T) => T;

export function shadowed(mesh: Mesh): Mesh {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Cognac leather barber chair on a chrome base. Local -z faces the mirror. */
export function buildChair(g: G, leather: Material, stitch: Material, chrome: Material): Group {
  const chair = new Group();
  const base = shadowed(new Mesh(g(new CylinderGeometry(0.3, 0.32, 0.04, 40)), chrome));
  base.position.y = 0.02;
  const column = shadowed(new Mesh(g(new CylinderGeometry(0.05, 0.06, 0.4, 20)), chrome));
  column.position.y = 0.24;
  const seat = shadowed(new Mesh(g(new RoundedBoxGeometry(0.64, 0.17, 0.6, 3, 0.06)), leather));
  seat.position.y = 0.54;

  const back = new Group();
  back.position.set(0, 0.6, 0.28);
  back.rotation.x = 0.2;
  const backrest = shadowed(new Mesh(g(new RoundedBoxGeometry(0.6, 0.66, 0.12, 3, 0.05)), leather));
  backrest.position.y = 0.36;
  back.add(backrest);
  // Three dark stitches across the back, on the side the camera sees.
  for (let i = 0; i < 3; i++) {
    const line = new Mesh(g(new BoxGeometry(0.5, 0.008, 0.006)), stitch);
    line.position.set(0, 0.2 + i * 0.16, 0.062);
    back.add(line);
  }
  for (const side of [-0.1, 0.1]) {
    const rod = new Mesh(g(new CylinderGeometry(0.011, 0.011, 0.2, 10)), chrome);
    rod.position.set(side, 0.76, 0);
    back.add(rod);
  }
  const headrest = shadowed(
    new Mesh(g(new RoundedBoxGeometry(0.34, 0.14, 0.1, 3, 0.045)), leather),
  );
  headrest.position.set(0, 0.9, -0.01);
  back.add(headrest);

  const parts: Object3D[] = [base, column, seat, back];
  for (const side of [-0.36, 0.36]) {
    const arm = shadowed(new Mesh(g(new RoundedBoxGeometry(0.08, 0.06, 0.5, 2, 0.025)), leather));
    arm.position.set(side, 0.78, 0.02);
    const post = new Mesh(g(new CylinderGeometry(0.012, 0.012, 0.18, 8)), chrome);
    post.position.set(side, 0.67, 0.18);
    parts.push(arm, post);
  }
  const footBar = new Mesh(g(new CylinderGeometry(0.012, 0.012, 0.36, 8)), chrome);
  footBar.rotation.x = 1.0;
  footBar.position.set(0, 0.34, -0.38);
  const footrest = shadowed(
    new Mesh(g(new RoundedBoxGeometry(0.42, 0.035, 0.14, 2, 0.015)), chrome),
  );
  footrest.position.set(0, 0.2, -0.5);
  parts.push(footBar, footrest);
  chair.add(...parts);
  return chair;
}

/** An arch standing on y = 0, centred on x = 0. */
function arch(width: number, height: number): Shape {
  const r = width / 2;
  const shape = new Shape();
  shape.moveTo(-r, 0);
  shape.lineTo(r, 0);
  shape.lineTo(r, height - r);
  shape.absarc(0, height - r, r, 0, Math.PI, false);
  shape.lineTo(-r, 0);
  return shape;
}

/** An arch 1.08 × 1.72 from 0.98 m up, with a glowing frame and a pretend reflection. */
export function buildMirror(g: G, m: M, texture: Texture, x: number): Group {
  const group = new Group();
  const frameShape = arch(1.2, 1.84);
  frameShape.holes.push(arch(1.08, 1.72));
  const frame = new Mesh(
    g(new ExtrudeGeometry(frameShape, { depth: 0.03, bevelEnabled: false, curveSegments: 32 })),
    m(new MeshStandardMaterial({ color: '#fff3df', emissive: '#fff3df', emissiveIntensity: 0.9 })),
  );
  frame.position.set(0, -0.06, 0);
  const glassGeometry = g(new ShapeGeometry(arch(1.08, 1.72), 32));
  // UVs across the arch, so the reflection texture spans it.
  const uv = glassGeometry.getAttribute('uv');
  const positions = glassGeometry.getAttribute('position');
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (positions.getX(i) + 0.54) / 1.08 / 2.2, positions.getY(i) / 1.72);
  }
  const glass = new Mesh(
    glassGeometry,
    m(
      new MeshStandardMaterial({
        map: texture,
        roughness: 0.08,
        metalness: 0.1,
        envMapIntensity: 0.4,
      }),
    ),
  );
  glass.position.z = 0.012;
  group.add(frame, glass);
  group.position.set(x, 0.98, -1.62);
  return group;
}

const bottleColours = ['#f1ede4', '#2e3b3a', '#c9a27a', '#e8d8c3', '#6d8a7f'];

export function buildBottle(g: G, m: M, rnd: () => number): Mesh {
  const h = 0.12 + rnd() * 0.12;
  const r = 0.03 + rnd() * 0.02;
  const profile = [
    new Vector2(0, 0),
    new Vector2(r, 0),
    new Vector2(r, h * 0.7),
    new Vector2(r * 0.45, h * 0.85),
    new Vector2(r * 0.35, h),
    new Vector2(0, h),
  ];
  const bottle = new Mesh(
    g(new LatheGeometry(profile, 20)),
    m(
      new MeshStandardMaterial({
        color: bottleColours[Math.floor(rnd() * bottleColours.length)] ?? '#f1ede4',
        roughness: 0.35,
      }),
    ),
  );
  bottle.castShadow = true;
  return bottle;
}

export function buildScissors(g: G, chrome: Material, brass: Material): Group {
  const scissors = new Group();
  for (const angle of [0.25, -0.25]) {
    const blade = new Mesh(g(new BoxGeometry(0.16, 0.004, 0.014)), chrome);
    blade.rotation.y = angle;
    blade.position.x = -0.06;
    const ring = new Mesh(g(new TorusGeometry(0.022, 0.006, 8, 20)), brass);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0.05, 0.004, angle > 0 ? -0.025 : 0.025);
    scissors.add(blade, ring);
  }
  scissors.rotation.y = 0.5;
  return scissors;
}

/** A small trolley with three bowls of colour. */
export function buildTrolley(g: G, m: M, white: Material, chrome: Material): Group {
  const trolley = new Group();
  const body = shadowed(new Mesh(g(new RoundedBoxGeometry(0.38, 0.62, 0.32, 3, 0.04)), white));
  body.position.y = 0.37;
  trolley.add(body);
  for (const [dx, dz] of [
    [-0.15, -0.12],
    [0.15, -0.12],
    [-0.15, 0.12],
    [0.15, 0.12],
  ] as const) {
    const wheel = new Mesh(g(new SphereGeometry(0.03, 12, 8)), chrome);
    wheel.position.set(dx, 0.03, dz);
    trolley.add(wheel);
  }
  for (const [i, colour] of ['#e2487f', '#2f6fe0', '#f2b632'].entries()) {
    const bowl = shadowed(
      new Mesh(
        g(new CylinderGeometry(0.06, 0.045, 0.05, 20, 1, true)),
        m(new MeshStandardMaterial({ color: '#2b2f2e', roughness: 0.5, side: DoubleSide })),
      ),
    );
    bowl.position.set(-0.12 + i * 0.12, 0.71, 0);
    const paint = new Mesh(
      g(new CircleGeometry(0.055, 20)),
      m(new MeshStandardMaterial({ color: colour, roughness: 0.3 })),
    );
    paint.rotation.x = -Math.PI / 2;
    paint.position.set(-0.12 + i * 0.12, 0.725, 0);
    trolley.add(bowl, paint);
  }
  return trolley;
}

const hairColours = [
  '#1f1612',
  '#3b2618',
  '#5a3a22',
  '#7b5032',
  '#a06b3f',
  '#c48a54',
  '#d9b07a',
  '#e8cf9e',
  '#8a2c2c',
  '#b4432f',
  '#6e6e70',
  '#c8c3bb',
];

/** A board of twelve hair colours on the wall. */
export function buildSwatches(g: G, m: M, white: Material): Group {
  const board = new Group();
  const back = shadowed(new Mesh(g(new RoundedBoxGeometry(0.42, 0.52, 0.02, 2, 0.008)), white));
  board.add(back);
  for (const [i, colour] of hairColours.entries()) {
    const strand = new Mesh(
      g(new RoundedBoxGeometry(0.045, 0.16, 0.012, 2, 0.006)),
      m(new MeshStandardMaterial({ color: colour, roughness: 0.75 })),
    );
    strand.position.set(-0.15 + (i % 6) * 0.06, i < 6 ? 0.1 : -0.12, 0.016);
    board.add(strand);
  }
  return board;
}

/** A standing hood dryer with a yellow dome. */
export function buildDryer(g: G, m: M, chrome: Material): Group {
  const dryer = new Group();
  const base = shadowed(new Mesh(g(new CylinderGeometry(0.24, 0.26, 0.04, 32)), chrome));
  base.position.y = 0.02;
  const pole = shadowed(new Mesh(g(new CylinderGeometry(0.02, 0.02, 1.3, 12)), chrome));
  pole.position.y = 0.67;
  const arm = shadowed(new Mesh(g(new CylinderGeometry(0.018, 0.018, 0.4, 12)), chrome));
  arm.rotation.z = Math.PI / 2.6;
  arm.position.set(-0.15, 1.36, 0);
  const dome = shadowed(
    new Mesh(
      g(new SphereGeometry(0.26, 32, 16, 0, Math.PI * 2, 0, Math.PI / 1.8)),
      m(new MeshStandardMaterial({ color: '#f3b93f', roughness: 0.35, side: DoubleSide })),
    ),
  );
  dome.rotation.z = 0.5;
  dome.position.set(-0.34, 1.42, 0);
  dryer.add(base, pole, arm, dome);
  return dryer;
}

/** A white pot with 22 leaves laid out in a spiral. */
export function buildPlant(
  g: G,
  white: Material,
  leafMaterial: Material,
  rnd: () => number,
): Group {
  const plant = new Group();
  const pot = shadowed(new Mesh(g(new CylinderGeometry(0.2, 0.15, 0.42, 32)), white));
  pot.position.y = 0.21;
  plant.add(pot);
  const leafShape = new Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.09, 0.2, 0, 0.46);
  leafShape.quadraticCurveTo(-0.09, 0.2, 0, 0);
  const leafGeometry = g(new ShapeGeometry(leafShape, 8));
  const leaves = new InstancedMesh(leafGeometry, leafMaterial, 22);
  const holder = new Object3D();
  for (let i = 0; i < 22; i++) {
    const turn = i * 2.4; // golden angle, in radians
    const tilt = 0.25 + (i / 22) * 0.9 + rnd() * 0.15;
    holder.position.set(0, 0.42, 0);
    holder.rotation.set(0, turn, 0);
    holder.rotateX(tilt);
    const s = 0.75 + rnd() * 0.5;
    holder.scale.set(s, s, s);
    holder.updateMatrix();
    leaves.setMatrixAt(i, holder.matrix);
  }
  leaves.castShadow = true;
  plant.add(leaves);
  return plant;
}

/**
 * The facade at z = 3.1 with arched openings 2.3 m wide every 3.2 m. It is never drawn, it only
 * casts shadows: the sun falls through the arches onto the floor and the wall.
 */
export function buildFacade(g: G, m: M): Mesh {
  // Tall enough that no sunlight slips over the top; the arches are tall so their light reaches
  // up the wall, not just across the floor.
  const shape = new Shape();
  shape.moveTo(-14, -1);
  shape.lineTo(22, -1);
  shape.lineTo(22, 16);
  shape.lineTo(-14, 16);
  shape.lineTo(-14, -1);
  for (let x = -9.8; x <= 18; x += 3.2) {
    const r = 1.15;
    const hole = new Shape();
    hole.moveTo(x - r, 0.3);
    hole.lineTo(x + r, 0.3);
    hole.lineTo(x + r, 4.3);
    hole.absarc(x, 4.3, r, 0, Math.PI, false);
    hole.lineTo(x - r, 0.3);
    shape.holes.push(hole);
  }
  const material = m(new MeshStandardMaterial({ color: new Color('#ffffff') }));
  material.colorWrite = false;
  material.depthWrite = false;
  // Rendered from the sun, a one-sided plane would cull itself out of the shadow map.
  material.shadowSide = DoubleSide;
  const facade = new Mesh(g(new ShapeGeometry(shape, 24)), material);
  facade.position.z = 3.1;
  facade.castShadow = true;
  facade.renderOrder = -1;
  return facade;
}
