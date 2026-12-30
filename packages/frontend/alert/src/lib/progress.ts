/**
 * Builds a progress mapping from normalized elapsed time `t` in [0, 1] to a
 * percentage in [0, 100].
 *
 * With `jitter === 0` this is a plain linear ramp.
 *
 * With `jitter > 0` the curve is a continuous, monotonically non-decreasing
 * piecewise-linear staircase made of `jitter` ramps separated by flat
 * plateaus: `2 * jitter - 1` uniform random numbers are sorted (plus `1` pushed
 * at the end) and paired as `[t0, t1]`, `[t2, t3]`, ... Each pair `[2i, 2i+1]`
 * maps linearly from `i/jitter * 100` to `(i + 1)/jitter * 100`; the gaps
 * between pairs hold the current percentage flat.
 */
export function createProgressCurve(
  jitter: number,
  random: () => number = Math.random,
): (elapsedRatio: number) => number {
  if (jitter === 0) {
    return (elapsedRatio) => Math.min(1, Math.max(0, elapsedRatio)) * 100;
  }

  const boundaries = Array.from({ length: 2 * jitter - 1 }, () => random()).sort(
    (a, b) => a - b,
  );
  boundaries.push(1);

  return (elapsedRatio: number): number => {
    if (elapsedRatio <= 0) return 0;
    if (elapsedRatio >= 1) return 100;

    for (let i = 0; i < jitter; i++) {
      const start = boundaries[2 * i];
      const end = boundaries[2 * i + 1];
      if (elapsedRatio >= end) continue;
      const local = Math.max(0, elapsedRatio - start) / (end - start);
      return ((i + local) * 100) / jitter;
    }
    return 100;
  };
}
