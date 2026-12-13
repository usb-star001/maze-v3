// Seeded randomness: every maze in Prism Warden comes from a 32-bit seed, so a level is the
// same maze on every machine and the Daily Rift is the same rift for everyone on that date.

/** mulberry32: a tiny, fast seeded PRNG with a 2^32 period. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable 32-bit hash of a string (FNV-1a), used to seed levels and the Daily Rift. */
export function hashString(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The seed for a campaign level: fixed forever, so par times and stars stay honest. */
export function levelSeed(levelNumber) {
  return hashString(`prism-warden-level-${levelNumber}`);
}

/** The seed for today's Daily Rift (UTC date), the same for every player today. */
export function dailySeed(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return hashString(`prism-warden-daily-${y}-${m}-${d}`);
}

/** A random seed for Endless mode. */
export function randomSeed() {
  return (Math.random() * 0xffffffff) >>> 0;
}

/** Integer in [min, max] from a seeded generator. */
export function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Picks one element of a list with a seeded generator. */
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

/** Fisher-Yates shuffle driven by a seeded generator (returns a new list). */
export function shuffled(rng, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
