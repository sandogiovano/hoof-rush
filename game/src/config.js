// HOOF RUSH v4 (side-view) — top-level config levers.
// All speeds in world metres/second; track is 6000 m, side-view (left -> right).
'use strict';
window.HOOF_CONFIG = {
  TRACK_LEN: 6000,          // metres
  SEG_LEN: 20,              // metres per track segment (300 segments)
  SEGMENTS: 300,

  // --- view ---
  VIEW_M: 320,              // metres visible across the screen width
  PLAYER_ANCHOR_X: 0.35,    // player screen position (fraction of width)
  CAM_LERP: 6,              // camera follow stiffness (per second; no snapping)
  PLAYER_HORSE_H: 190,      // player horse drawn height, px (at 720p reference)
  AI_HORSE_H: 168,          // AI horses slightly smaller (depth cue)

  // --- physics ---
  baseMaxSpeed: 1.0,
  brakeRate: 60,            // m/s^2 when gas released (full stop ~0.8 s)
  staminaDrain: 16,         // per second while sprinting
  staminaRegen: 14,         // per second while not sprinting
  collisionPenalty: 0.5,    // fraction of speed lost on a hit
  collisionInvuln: 0.8,     // seconds without a second hit after a collision
  jumpVy: 10.0,             // take-off vertical speed (m/s) — height ~2.5 m, air ~1.0 s
  rampVy: 13.0,             // take-off from a ramp (m/s) — height ~4.2 m, air ~1.3 s
  gravity: 20.0,            // m/s^2
  jumpClearH: 1.2,          // height (m) above which an obstacle is cleared
  downhillBonus: 0.30,      // +30% top speed on the steepest slope

  // --- race ---
  raceTimeLimit: 360,       // seconds (safety cap)
  draftRange: 14,           // metres ahead to draft
  draftChargeTime: 2.5,     // seconds of drafting to fill the meter
  draftBonus: 0.12,         // +12% speed while drafting with a full meter
  strideLen: 3.2,           // metres per gallop stride (animates by speed)
  mudSlow: 0.55,            // speed multiplier inside a mud patch

  // --- hoof anchor (measured from sprites by the asset pass; filled in
  // from assets/manifest.json — values below are the measured v4 numbers) ---
  HOOF_FRAC: {
    'cepat-a': 0.994, 'cepat-b': 0.994, 'cepat-c': 0.994,
    'tangguh-a': 0.997, 'tangguh-b': 0.994, 'tangguh-c': 0.995,
    'gesit-a': 0.995, 'gesit-b': 0.990, 'gesit-c': 0.995,
    'mantep-a': 0.995, 'mantep-b': 0.995, 'mantep-c': 0.995,
  },
  hoofTopY: function (h, frac, hoofY) { return hoofY - frac * h; },
};

// Horses: stats out of 5. maxSpeed/accel derived from stats in world.js
// (same proven v2.2 numbers: maxSpeed 42..46 m/s, accel 18..22 m/s^2).
window.HOOF_HORSES = [
  {
    id: 'cepat', name: 'SI CEPAT', title: 'Speedster',
    color: '#e8442e', colorDark: '#8f1d10',
    desc: 'Si pelari kilat. Tercepat di lintasan lurus, tapi cepat lelah — pakai Redline Burst di momen yang tepat.',
    personality: 'Aggressive — menyerang dari awal, berani ambil risiko.',
    stats: { speed: 5, accel: 4, stamina: 2, handling: 3 },
    ability: { key: 'REDLINE BURST', cd: 8, desc: 'Kecepatan + akselerasi maks sementara, stamina terkuras cepat.' },
    frames: ['assets/horse-cepat-a.png', 'assets/horse-cepat-b.png', 'assets/horse-cepat-c.png'],
  },
  {
    id: 'tangguh', name: 'SI TANGGUH', title: 'Tank',
    color: '#3a3f4a', colorDark: '#14161c',
    desc: 'Si tembok hitam. Tidak secepat yang lain, tapi tabrakan nyaris tak memperlambatnya.',
    personality: 'Defensive — sabar, menjaga garis, sulit digeser.',
    stats: { speed: 3, accel: 2, stamina: 5, handling: 3 },
    ability: { key: 'IRON WILL', cd: 8, desc: 'Tabrakan hampir tidak mengurangi kecepatan selama 4 detik.' },
    frames: ['assets/horse-tangguh-a.png', 'assets/horse-tangguh-b.png', 'assets/horse-tangguh-c.png'],
  },
  {
    id: 'gesit', name: 'SI GESIT', title: 'Trickster',
    color: '#e8b92e', colorDark: '#8a6d10',
    desc: 'Si penari emas. Paling lincah dan ringan — Flash Step menyelamatkannya dari rintangan.',
    personality: 'Balanced — licin, pintar cari celah, suka menyalip dari dalam.',
    stats: { speed: 3, accel: 4, stamina: 2, handling: 5 },
    ability: { key: 'FLASH STEP', cd: 6, desc: 'Dash cepat ke depan, kebal tabrakan sesaat.' },
    frames: ['assets/horse-gesit-a.png', 'assets/horse-gesit-b.png', 'assets/horse-gesit-c.png'],
  },
  {
    id: 'mantep', name: 'SI MANTEP', title: 'Champion',
    color: '#eef2f5', colorDark: '#7d93a8',
    desc: 'Si juara putih. Seimbang di semua sisi — jaga ritme gallop tanpa tabrakan dan Perfect Rhythm akan aktif.',
    personality: 'Balanced — konsisten, makin kuat semakin lama balapan.',
    stats: { speed: 4, accel: 4, stamina: 4, handling: 4 },
    ability: { key: 'PERFECT RHYTHM', cd: 0, desc: 'Rantai 5 detik gallop mulus = boost kecepatan 4 detik.' },
    frames: ['assets/horse-mantep-a.png', 'assets/horse-mantep-b.png', 'assets/horse-mantep-c.png'],
  },
];

// AI personalities (one per AI opponent; the 3 AIs not chosen by the player).
window.HOOF_AI_PERSONALITIES = {
  aggressive: { label: 'Aggressive', speedMul: 1.03, brakeEarly: 0.55, wobble: 0.18, jumpSkill: 0.55, abilityUse: 0.9 },
  defensive:  { label: 'Defensive',  speedMul: 0.98, brakeEarly: 1.25, wobble: 0.08, jumpSkill: 0.75, abilityUse: 0.5 },
  balanced:   { label: 'Balanced',   speedMul: 1.00, brakeEarly: 0.85, wobble: 0.12, jumpSkill: 0.65, abilityUse: 0.7 },
};

// Difficulty: AI reaction + speed multiplier. No teleport, no permanent unfair speed.
// v2.3 tuning (proven): easy AI-only ~148-165 s, normal ~110-125 s, hard ~100-110 s.
window.HOOF_DIFFICULTY = {
  easy:   { label: 'Easy',   speedMul: 0.88, react: 0.80, jumpSkill: 0.60, mistake: 0.10, abilityMul: 0.4, labelId: 'Mudah', gridMin: 40, gridMax: 120 },
  normal: { label: 'Normal', speedMul: 1.06, react: 0.45, jumpSkill: 0.80, mistake: 0.02, abilityMul: 0.8, labelId: 'Normal', gridMin: 100, gridMax: 220 },
  hard:   { label: 'Hard',   speedMul: 1.14, react: 0.25, jumpSkill: 0.90, mistake: 0.00, abilityMul: 1.0, labelId: 'Sulit', gridMin: 120, gridMax: 320 },
};

// Zones of WILD MOUNTAIN (metre ranges). 4 zones x 1500 m = 6000 m.
// slope: elevation drop per metre (downhill). Side-view palettes.
window.HOOF_ZONES = [
  { name: 'GREEN VALLEY',  sub: 'Lembah hijau — pemanasan',       from: 0,    to: 1499, slope: 0.020,
    sky: ['#7ec8f7', '#cfeefb'], ground: '#5d9b4a', dirt: '#a9804f', dirtDark: '#8a6a3e',
    bg: 'assets/bg-valley.jpg' },
  { name: 'DARK FOREST',   sub: 'Hutan gelap — rintangan rapat',  from: 1500, to: 2999, slope: 0.035,
    sky: ['#3d6b4f', '#8fb573'], ground: '#2f5d33', dirt: '#8a6a42', dirtDark: '#6e5232',
    bg: 'assets/bg-forest.jpg' },
  { name: 'ROCKY CANYON',  sub: 'Ngarai batu — jembatan & lompatan', from: 3000, to: 4499, slope: 0.050,
    sky: ['#e8a35c', '#f7d9a0'], ground: '#7a6a52', dirt: '#b5905e', dirtDark: '#8f6f42',
    bg: 'assets/bg-canyon.jpg' },
  { name: 'FINAL DESCENT', sub: 'Turunan akhir — kecepatan maksimum!', from: 4500, to: 6000, slope: 0.080,
    sky: ['#ff9a3d', '#ffd9a0'], ground: '#c98f3f', dirt: '#b08a52', dirtDark: '#8f6f3e',
    bg: 'assets/bg-sunset.jpg' },
];
