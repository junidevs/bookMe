/**
 * The salon, built from code: no models, textures or photos. Units are metres. The wall stands at
 * z = -2.2, the stations at x = 0.5, 3.7 and 6.9, and the camera looks from positive z.
 */
import {
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  Quaternion,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Object3D,
  type Material,
  type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { random, reflection, terrazzo } from './textures.ts';
import {
  placed,
  buildChair,
  buildMirror,
  buildBottle,
  buildScissors,
  buildTrolley,
  buildSwatches,
  buildDryer,
  buildPlant,
  buildFacade,
} from './furniture.ts';

export const wallZ = -2.2;
export const stationX = [0.5, 3.7, 6.9] as const;
/** Where the chairs stand, in front of the mirrors. */
export const chairZ = -0.75;

export const slat = { count: 190, width: 0.075, height: 4.2, depth: 0.2, step: 0.115 } as const;
export const maxPush = 0.24;

/** Resting depth of a slat: the wave of the wall. */
export function waveDepth(x: number, phase = 0.4): number {
  return 0.09 * Math.sin(1.15 * x + phase) + 0.05 * Math.sin(2.6 * x - 0.8);
}

export interface Salon {
  root: Group;
  /** The slats; positions are written every frame the wall moves. */
  wall: InstancedMesh;
  slatX: Float32Array;
  slatHeight: number;
  chairs: Group[];
  lamps: PointLight[];
  bulbs: MeshStandardMaterial[];
  mirrorTextures: Texture[];
  /** A point above every chair, for pins and the time label. */
  anchors: Vector3[];
  dispose(): void;
}

export interface SalonOptions {
  /** The small model seen from above: a white plate, a lower wall, no ceiling lamps' cords. */
  model: boolean;
}

export function buildSalon({ model }: SalonOptions): Salon {
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const textures: Texture[] = [];
  const g = <T extends BufferGeometry>(geometry: T): T => (geometries.push(geometry), geometry);
  const m = <T extends Material>(material: T): T => (materials.push(material), material);

  const root = new Group();
  root.name = model ? 'model' : 'salon';

  const leather = m(
    new MeshPhysicalMaterial({
      color: '#8f431b',
      roughness: 0.42,
      clearcoat: 0.35,
      clearcoatRoughness: 0.4,
    }),
  );
  const stitch = m(new MeshStandardMaterial({ color: '#3d1a08', roughness: 0.8 }));
  const chrome = m(new MeshStandardMaterial({ color: '#dfe3e3', metalness: 1, roughness: 0.18 }));
  const brass = m(new MeshStandardMaterial({ color: '#c99a4a', metalness: 1, roughness: 0.3 }));
  const wood = m(new MeshStandardMaterial({ color: '#8a5a38', roughness: 0.65 }));
  const white = m(new MeshStandardMaterial({ color: '#f4f5f2', roughness: 0.55 }));
  const leafMaterial = m(
    new MeshStandardMaterial({ color: '#3f7a4a', roughness: 0.6, side: DoubleSide }),
  );

  // ---- floor ----
  const floorTexture = terrazzo();
  textures.push(floorTexture);
  if (model) {
    const plate = new Mesh(g(new RoundedBoxGeometry(10.6, 0.3, 4.1, 3, 0.06)), white);
    plate.position.set(3.75, -0.15, -0.15);
    plate.receiveShadow = true;
    root.add(plate);
    floorTexture.repeat.set(3, 1.2);
    const floor = new Mesh(
      g(new PlaneGeometry(10.4, 3.9)),
      m(new MeshStandardMaterial({ map: floorTexture, roughness: 0.7 })),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(3.75, 0.002, -0.15);
    floor.receiveShadow = true;
    root.add(floor);
  } else {
    floorTexture.repeat.set(7, 5);
    const floor = new Mesh(
      g(new PlaneGeometry(34, 24)),
      m(new MeshStandardMaterial({ map: floorTexture, roughness: 0.55, metalness: 0 })),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(3.7, 0, 8);
    floor.receiveShadow = true;
    root.add(floor);
  }

  // ---- slatted wall ----
  const slatHeight = model ? 2.5 : slat.height;
  const firstX = 3.7 - ((slat.count - 1) * slat.step) / 2;
  const xs: number[] = [];
  for (let i = 0; i < slat.count; i++) {
    const x = firstX + i * slat.step;
    if (model && Math.abs(x - 3.75) > 5.25) continue;
    xs.push(x);
  }
  const slatX = Float32Array.from(xs);
  const wall = new InstancedMesh(
    g(new RoundedBoxGeometry(slat.width, slatHeight, slat.depth, 2, 0.02)),
    m(new MeshStandardMaterial({ color: '#1d625e', roughness: 0.62 })),
    slatX.length,
  );
  wall.castShadow = true;
  wall.receiveShadow = true;
  writeWall(wall, slatX, slatHeight, null);
  root.add(wall);
  // A dark backing, so gaps between slats never show the sky.
  const backing = new Mesh(
    g(new PlaneGeometry(model ? 10.5 : 24, slatHeight)),
    m(new MeshStandardMaterial({ color: '#16524e', roughness: 1 })),
  );
  backing.position.set(3.7, slatHeight / 2, wallZ - 0.01);
  root.add(backing);

  // ---- stations ----
  const chairs: Group[] = [];
  const lamps: PointLight[] = [];
  const bulbs: MeshStandardMaterial[] = [];
  const mirrorTextures: Texture[] = [];
  const anchors: Vector3[] = [];

  for (const [index, x] of stationX.entries()) {
    const chair = buildChair(g, leather, stitch, chrome);
    chair.position.set(x, 0, chairZ);
    // Turned a little towards the camera, so the leather and the stitching show.
    chair.rotation.y = -0.45;
    chair.userData['restY'] = chair.rotation.y;
    root.add(chair);
    chairs.push(chair);
    anchors.push(new Vector3(x, model ? 1.55 : 1.62, chairZ));

    const mirrorTexture = reflection();
    mirrorTextures.push(mirrorTexture);
    textures.push(mirrorTexture);
    const mirror = buildMirror(g, m, mirrorTexture, x);
    // The model's wall is only 2.5 m high, so its mirrors are smaller.
    if (model) {
      mirror.scale.setScalar(0.82);
      mirror.position.y = 0.92;
    }
    root.add(mirror);

    // Shelf under the mirror, with bottles.
    const shelf = new Mesh(g(new RoundedBoxGeometry(1.36, 0.04, 0.24, 2, 0.012)), wood);
    shelf.position.set(x, 0.9, -1.5);
    shelf.castShadow = true;
    shelf.receiveShadow = true;
    root.add(shelf);
    const rnd = random(11 + index);
    for (let b = 0; b < 4; b++) {
      const bottle = buildBottle(g, m, rnd);
      bottle.position.set(x - 0.5 + b * 0.16 + (index === 0 && b > 1 ? 0.35 : 0), 0.92, -1.5);
      root.add(bottle);
    }

    if (index === 0) root.add(placed(buildScissors(g, chrome, brass), x + 0.42, 0.925, -1.48));
    if (index === 1) {
      root.add(placed(buildTrolley(g, m, white, chrome), x + 0.85, 0, -0.55));
      root.add(placed(buildSwatches(g, m, white), x + 0.92, 1.45, -1.62));
    }
    if (index === 2) root.add(placed(buildDryer(g, m, chrome), x + 0.85, 0, -1.0));

    // Lamp: a glowing ball above the chair with a warm light.
    const bulbMaterial = m(
      new MeshStandardMaterial({ color: '#fff4e2', emissive: '#ffd9a3', emissiveIntensity: 0.4 }),
    );
    bulbs.push(bulbMaterial);
    const bulb = new Mesh(g(new SphereGeometry(0.15, 24, 16)), bulbMaterial);
    const lampY = model ? 2.15 : 2.95;
    bulb.position.set(x, lampY, chairZ - 0.15);
    root.add(bulb);
    if (!model) {
      const cord = new Mesh(g(new CylinderGeometry(0.006, 0.006, 1.6, 6)), stitch);
      cord.position.set(x, lampY + 0.95, chairZ - 0.15);
      root.add(cord);
    }
    const lamp = new PointLight('#ffd9a3', 0.6, model ? 3.5 : 6, 1.6);
    lamp.position.set(x, lampY - 0.2, chairZ - 0.1);
    root.add(lamp);
    lamps.push(lamp);
  }

  // ---- plants between and beside the stations ----
  for (const [i, x] of [-1.25, 2.1, 5.3, 8.55].entries()) {
    root.add(placed(buildPlant(g, white, leafMaterial, random(31 + i)), x, 0, -1.55));
  }

  // ---- windows: an invisible facade that only casts shadows ----
  if (!model) root.add(buildFacade(g, m));

  // Fewer draw calls: every chair becomes one mesh per material, and so does everything that
  // never moves. The wall and the leaves stay instanced.
  for (const chair of chairs) geometries.push(...mergeByMaterial(chair));
  root.remove(...chairs);
  geometries.push(...mergeByMaterial(root));
  root.add(...chairs);

  return {
    root,
    wall,
    slatX,
    slatHeight,
    chairs,
    lamps,
    bulbs,
    mirrorTextures,
    anchors,
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      for (const texture of textures) texture.dispose();
      wall.dispose();
    },
  };
}

/**
 * Replaces the plain meshes under `group` with one merged mesh per material and shadow setting.
 * Returns the new geometries, so they can be disposed.
 */
function mergeByMaterial(group: Object3D): BufferGeometry[] {
  group.updateMatrixWorld(true);
  const toGroup = new Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map<
    string,
    { material: Material; cast: boolean; receive: boolean; parts: BufferGeometry[] }
  >();
  const merged: Mesh[] = [];
  group.traverse((object) => {
    if (!(object instanceof Mesh) || object instanceof InstancedMesh) return;
    const material = object.material as Material;
    const key = `${material.uuid}:${object.castShadow}:${object.receiveShadow}:${object.renderOrder}`;
    const geometry = (object.geometry as BufferGeometry).index
      ? (object.geometry as BufferGeometry).toNonIndexed()
      : (object.geometry as BufferGeometry).clone();
    for (const name of Object.keys(geometry.attributes))
      if (!['position', 'normal', 'uv'].includes(name)) geometry.deleteAttribute(name);
    geometry.clearGroups();
    geometry.applyMatrix4(new Matrix4().multiplyMatrices(toGroup, object.matrixWorld));
    const bucket = buckets.get(key) ?? {
      material,
      cast: object.castShadow,
      receive: object.receiveShadow,
      parts: [],
    };
    bucket.parts.push(geometry);
    buckets.set(key, bucket);
    merged.push(object);
  });
  for (const mesh of merged) mesh.removeFromParent();
  // Groups left empty go too.
  const empty: Object3D[] = [];
  group.traverse((object) => {
    if (object !== group && object.type === 'Group' && object.children.length === 0)
      empty.push(object);
  });
  for (const object of empty) object.removeFromParent();
  const result: BufferGeometry[] = [];
  for (const bucket of buckets.values()) {
    const geometry = mergeGeometries(bucket.parts, false);
    for (const part of bucket.parts) part.dispose();
    const mesh = new Mesh(geometry, bucket.material);
    mesh.castShadow = bucket.cast;
    mesh.receiveShadow = bucket.receive;
    group.add(mesh);
    result.push(geometry);
  }
  return result;
}

const matrix = new Matrix4();
const position = new Vector3();
const scale = new Vector3(1, 1, 1);
const identity = new Quaternion();

/** Writes every slat: resting wave plus how far it is pushed out (`push`, metres). */
export function writeWall(
  wall: InstancedMesh,
  xs: Float32Array,
  height: number,
  push: Float32Array | null,
): void {
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i] ?? 0;
    const depth = waveDepth(x) + (push?.[i] ?? 0);
    position.set(x, height / 2, wallZ + slat.depth / 2 + 0.14 + depth);
    matrix.compose(position, identity, scale);
    wall.setMatrixAt(i, matrix);
  }
  wall.instanceMatrix.needsUpdate = true;
}
