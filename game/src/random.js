// A small seeded random toolkit (mulberry32). The same seed always grows the same
// labyrinth, which is what makes the screenshot scenes repeatable and lets a player
// share a run with a friend by sharing one number.

/** Turn any number or short string into a 32-bit seed. */
export function hashSeed(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value | 0;
  const text = String(value ?? 'lanterns');
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash | 0;
}

/** A deterministic stream of floats in [0, 1). */
export function createRandom(seed) {
  let state = hashSeed(seed) | 0;
  return function random() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A whole number in [min, max], both ends included. */
export function rangeInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/** A float in [min, max). */
export function rangeFloat(random, min, max) {
  return min + random() * (max - min);
}

/** One element of a non-empty list. */
export function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}

/** Fisher-Yates shuffle, in place, driven by the seeded stream. Returns the list. */
export function shuffle(random, list) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const held = list[i];
    list[i] = list[j];
    list[j] = held;
  }
  return list;
}

/** Hold a number inside [min, max]; the camera and the walls both lean on it. */
export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

/**
 * A stable per-cell hash in [0, 1): decoration (speckles, moss, stars) that looks
 * scattered but never flickers between frames, with no storage per cell.
 */
export function cellHash(x, y, salt = 0) {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt + 7, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
