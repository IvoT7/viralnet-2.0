/**
 * Seeded random numbers, so every simulation can be replayed exactly.
 * Same seed -> same epidemic. That matters for sharing scenarios and for
 * running the same game on the server later (multiplayer).
 */
export type Rng = () => number;

/** Mulberry32: tiny, fast, good-enough PRNG for simulations. */
export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal sample (Box-Muller). */
export function gaussian(rng: Rng): number {
  let u = 0;
  while (u === 0) u = rng();
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/**
 * Binomial(n, p) sample. Exact for small n, Poisson approximation for rare
 * events, normal approximation for large counts. Fast enough to run
 * thousands of simulated days per frame.
 */
export function binomial(rng: Rng, n: number, p: number): number {
  n = Math.floor(n);
  if (n <= 0 || p <= 0) return 0;
  if (p >= 1) return n;

  if (n <= 40) {
    let k = 0;
    for (let i = 0; i < n; i++) if (rng() < p) k++;
    return k;
  }

  const mean = n * p;
  if (mean < 15) {
    // Knuth's Poisson sampler
    const limit = Math.exp(-mean);
    let k = 0;
    let prod = rng();
    while (prod > limit) {
      k++;
      prod *= rng();
    }
    return Math.min(k, n);
  }

  if (n * (1 - p) < 15) {
    return n - binomial(rng, n, 1 - p);
  }

  const sd = Math.sqrt(mean * (1 - p));
  return Math.min(n, Math.max(0, Math.round(mean + sd * gaussian(rng))));
}

/** Probability that an event with the given daily rate happens within one day. */
export function rateToProbability(rate: number): number {
  return 1 - Math.exp(-Math.max(0, rate));
}
