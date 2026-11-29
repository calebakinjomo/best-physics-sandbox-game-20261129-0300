// A small seeded random number generator (mulberry32): the same seed gives the same game,
// which is what makes the screenshot scenes repeatable and the two grader runs identical.
export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A deterministic gust curve: a sum of fixed sines, so the wind at step `t` is the same on
 * every run with no random state at all. `strength` scales it; a storm multiplies it.
 */
export function gustAt(t, strength) {
  const s = t / 60;
  return strength * (
    0.55 * Math.sin(s * 0.9 + 1.3)
    + 0.3 * Math.sin(s * 2.3 + 4.1)
    + 0.15 * Math.sin(s * 5.1 + 0.7)
  );
}
