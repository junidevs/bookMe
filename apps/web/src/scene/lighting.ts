/** How the light follows the chosen hour: pure numbers, so it can be tested without WebGL. */

export interface SunKey {
  minutes: number;
  colour: readonly [number, number, number];
  intensity: number;
  position: readonly [number, number, number];
}

const hex = (value: string): [number, number, number] => [
  Number.parseInt(value.slice(1, 3), 16) / 255,
  Number.parseInt(value.slice(3, 5), 16) / 255,
  Number.parseInt(value.slice(5, 7), 16) / 255,
];

export const sunKeys: readonly SunKey[] = [
  { minutes: 9 * 60, colour: hex('#fff0d6'), intensity: 4.6, position: [-6.4, 6.6, 9] },
  { minutes: 12 * 60 + 45, colour: hex('#fffaf2'), intensity: 4.8, position: [-2.6, 7.8, 9] },
  { minutes: 16 * 60 + 30, colour: hex('#ffac62'), intensity: 5.2, position: [-9.5, 4.6, 9] },
];

export interface Light {
  /** sRGB components, 0 to 1. */
  colour: [number, number, number];
  intensity: number;
  position: [number, number, number];
  /** 0 in the morning, 1 in the late afternoon: how bright the lamps are. */
  lamps: number;
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (t: number): number => t * t * (3 - 2 * t);

export function lightAt(minutes: number): Light {
  const first = sunKeys[0] as SunKey;
  const last = sunKeys[sunKeys.length - 1] as SunKey;
  const clamped = Math.min(Math.max(minutes, first.minutes), last.minutes);
  let from = first;
  let to = last;
  for (let i = 0; i < sunKeys.length - 1; i++) {
    const a = sunKeys[i] as SunKey;
    const b = sunKeys[i + 1] as SunKey;
    if (clamped >= a.minutes && clamped <= b.minutes) {
      from = a;
      to = b;
      break;
    }
  }
  const t = smooth(
    to.minutes === from.minutes ? 0 : (clamped - from.minutes) / (to.minutes - from.minutes),
  );
  const lampStart = 12 * 60;
  const lamps = smooth(
    Math.min(Math.max((clamped - lampStart) / (last.minutes - lampStart), 0), 1),
  );
  return {
    colour: [0, 1, 2].map((i) => mix(from.colour[i] ?? 0, to.colour[i] ?? 0, t)) as [
      number,
      number,
      number,
    ],
    intensity: mix(from.intensity, to.intensity, t),
    position: [0, 1, 2].map((i) => mix(from.position[i] ?? 0, to.position[i] ?? 0, t)) as [
      number,
      number,
      number,
    ],
    lamps,
  };
}
