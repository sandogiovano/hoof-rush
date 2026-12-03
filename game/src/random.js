// Deterministic RNG (mulberry32 + hash) — fresh implementation for v4.
'use strict';
window.HOOF_RNG = (function () {
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(n) {
    let x = (n | 0) * 2654435761;
    x ^= x >>> 13; x = Math.imul(x, 0x5bd1e995); x ^= x >>> 15;
    return ((x >>> 0) % 1000) / 1000;
  }
  return { mulberry32, hash };
})();
