import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

/** A small deterministic random generator, so every build draws the same floor. */
export function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  const context = element.getContext('2d');
  if (!context) throw new Error('2D canvas is not available');
  return [element, context];
}

/** Terrazzo: a pale ground with 1100 irregular chips. */
export function terrazzo(): CanvasTexture {
  const size = 1024;
  const [element, g] = canvas(size, size);
  const rnd = random(7);
  g.fillStyle = '#e4e7e4';
  g.fillRect(0, 0, size, size);
  const colours = ['#cdd3d0', '#b3bfbb', '#d9b698', '#f6f7f5', '#93a9a4'];
  for (let i = 0; i < 1100; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 2 + rnd() * rnd() * 14;
    const corners = 4 + Math.floor(rnd() * 4);
    g.fillStyle = colours[Math.floor(rnd() * colours.length)] ?? '#cdd3d0';
    g.beginPath();
    for (let c = 0; c < corners; c++) {
      const a = (c / corners) * Math.PI * 2 + rnd() * 0.6;
      const d = r * (0.55 + rnd() * 0.6);
      const px = x + Math.cos(a) * d;
      const py = y + Math.sin(a) * d;
      if (c === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.fill();
  }
  const texture = new CanvasTexture(element);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/**
 * The pretend reflection in a mirror: a bright gradient with three blurred windows. Its offset
 * follows the camera, which is enough to read as glass.
 */
export function reflection(): CanvasTexture {
  const [element, g] = canvas(512, 512);
  const sky = g.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#f4efe6');
  sky.addColorStop(0.5, '#d9e2de');
  sky.addColorStop(1, '#a9bdb7');
  g.fillStyle = sky;
  g.fillRect(0, 0, 512, 512);
  g.filter = 'blur(14px)';
  g.fillStyle = 'rgba(255, 253, 246, 0.95)';
  for (const x of [60, 220, 380]) {
    g.beginPath();
    g.moveTo(x, 330);
    g.lineTo(x, 150);
    g.arc(x + 45, 150, 45, Math.PI, 0);
    g.lineTo(x + 90, 330);
    g.closePath();
    g.fill();
  }
  g.filter = 'none';
  const texture = new CanvasTexture(element);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  return texture;
}
