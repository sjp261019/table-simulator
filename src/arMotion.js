import { consist } from './fit.js';
import { pose } from './path.js';

export const AR_FPS = 30;

/**
 * One full lap for every car, as positions and yaw quaternions, starting with the nose at `start`.
 * The last key repeats the first pose, so the lap loops without a jump.
 */
export function lapKeyframes(config, path, start, y) {
  const { train, run } = config;
  const duration = path.length / run.speed, n = Math.round(duration * AR_FPS);
  const times = Array.from({ length: n + 1 }, (_, i) => (i / n) * duration);
  const cars = consist(train).vehicles.map((v) => {
    const positions = [], quaternions = [];
    let yaw = 0;
    for (let i = 0; i <= n; i++) {
      const p = pose(path, start + (i / n) * path.length - v.offset + v.dir * v.pivot, train.bogieBase);
      const raw = -Math.atan2(p.dz, p.dx);
      // Unwrap, so neighbouring quaternions never flip sign
      yaw = i ? yaw + Math.atan2(Math.sin(raw - yaw), Math.cos(raw - yaw)) : raw;
      positions.push(p.x, y, p.z);
      quaternions.push(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
    }
    return { positions, quaternions };
  });
  return { duration, times, cars };
}
