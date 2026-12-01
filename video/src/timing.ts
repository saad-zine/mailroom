import { Easing, interpolate } from 'remotion';

export const EASE = Easing.bezier(0.22, 1, 0.36, 1);

export type Camera = { x: number; y: number; s: number };
export type Point = { x: number; y: number };

const CAMERA_KEYS: Array<{ t: number } & Camera> = [
  { t: 0.0, x: 960, y: 600, s: 1 },
  { t: 1.0, x: 960, y: 600, s: 1 },
  { t: 2.2, x: 1330, y: 330, s: 1.6 },
  { t: 3.0, x: 1330, y: 330, s: 1.6 },
  { t: 4.0, x: 1300, y: 650, s: 1.6 },
  { t: 6.5, x: 1300, y: 650, s: 1.6 },
  { t: 7.5, x: 1330, y: 680, s: 1.7 },
  { t: 8.5, x: 1330, y: 680, s: 1.7 },
  { t: 9.5, x: 1080, y: 880, s: 1.7 },
  { t: 10.5, x: 1080, y: 880, s: 1.7 },
  { t: 11.7, x: 960, y: 600, s: 1 },
  { t: 15.0, x: 960, y: 600, s: 1 },
];

const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

export function cameraAt(seconds: number): Camera {
  let index = 0;
  for (let i = 0; i < CAMERA_KEYS.length - 1; i += 1) {
    if (seconds >= CAMERA_KEYS[i].t) index = i;
  }
  const a = CAMERA_KEYS[index];
  const b = CAMERA_KEYS[Math.min(index + 1, CAMERA_KEYS.length - 1)];
  const p = interpolate(seconds, [a.t, b.t], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE,
  });
  return {
    x: lerp(a.x, b.x, p),
    y: lerp(a.y, b.y, p),
    s: lerp(a.s, b.s, p),
  };
}

export function contentToScreen(point: Point, camera: Camera): Point {
  return {
    x: (point.x - camera.x) * camera.s + 960,
    y: (point.y - camera.y) * camera.s + 600,
  };
}

export function progress(seconds: number, start: number, end: number): number {
  return interpolate(seconds, [start, end], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE,
  });
}

export function curveAt(a: Point, b: Point, p: number, bend: number): Point {
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy) || 1;
  const control = {
    x: mid.x - (dy / length) * bend,
    y: mid.y + (dx / length) * bend,
  };
  const u = 1 - p;
  return {
    x: u * u * a.x + 2 * u * p * control.x + p * p * b.x,
    y: u * u * a.y + 2 * u * p * control.y + p * p * b.y,
  };
}

export function clickScale(seconds: number, at: number): number {
  if (seconds < at || seconds > at + 0.08) return 1;
  const p = interpolate(seconds, [at, at + 0.08], [0, 1]);
  return p < 0.5 ? lerp(1, 0.92, p * 2) : lerp(0.92, 1, (p - 0.5) * 2);
}

export function ringAt(seconds: number, at: number): { p: number; visible: boolean } {
  if (seconds < at) return { p: 0, visible: false };
  const p = interpolate(seconds, [at, at + 0.45], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return { p, visible: p < 1 };
}
