/** The hub's one easing curve (--ease in app/globals.css): a quick start and a soft stop, never past the target. */
export const EASE = [0.2, 0.7, 0.2, 1] as const;
export const GLIDE = { duration: 0.24, ease: EASE };

/** The same curve as a function of 0..1, for GSAP, counters and the 3D scene. */
export function ease(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const at = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (at(EASE[0], EASE[2], mid) < x) lo = mid;
    else hi = mid;
  }
  return at(EASE[1], EASE[3], (lo + hi) / 2);
}
