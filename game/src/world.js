// Track generation: WILD MOUNTAIN — 6000 m side-view (left -> right).
// Each segment: { index, z0, zone, slope, elev, bridge, ramp, gap, finish, obstacle }
// Obstacle: { type, z, w (metres wide), h (metres tall) }
//   types: rock-small / rock-large / log / fence (jumpable), mud (slow patch).
// Gaps must be jumped; ramps auto-launch the horse.
// v4: fresh implementation — 1D race line + elevation profile (no pseudo-3D,
// no iso centreline). Tuning numbers (speeds, counts, feature positions)
// reuse the proven v2/v3 values.
'use strict';
window.HOOF_WORLD = (function () {
  const C = window.HOOF_CONFIG;
  const ZONES = window.HOOF_ZONES;
  const RNG = window.HOOF_RNG;

  function zoneAt(z) {
    for (const zn of ZONES) if (z >= zn.from && z <= zn.to) return zn;
    return ZONES[ZONES.length - 1];
  }

  // Stat -> derived performance numbers (proven v2.2 values).
  function horsePerf(horse) {
    const s = horse.stats;
    return {
      maxSpeed: (36 + s.speed * 2) * C.baseMaxSpeed,       // 42..46 m/s
      accel: 14 + s.accel * 2,                              // 18..22 m/s^2
      handling: 0.65 + s.handling * 0.14,                   // 0.93..1.35
      staminaMax: 60 + s.stamina * 10,                      // 80..110
      staminaDrainMul: 1.35 - s.stamina * 0.09,             // high stamina = slower drain
    };
  }

  const OBSTACLE_DEF = {
    'rock-small': { w: 4,  h: 1.2 },
    'rock-large': { w: 8,  h: 2.0 },
    'log':        { w: 4,  h: 1.0 },
    'fence':      { w: 5,  h: 1.4 },
    'mud':        { w: 40, h: 0.1 },
  };

  function buildTrack(seed) {
    const rand = RNG.mulberry32(seed || 20261203);
    const segments = [];
    let elev = 0; // elevation (metres, decreases downhill)
    for (let i = 0; i < C.SEGMENTS; i++) {
      const z0 = i * C.SEG_LEN;
      const zone = zoneAt(z0);
      // gentle undulation: +/-2 m sine over 400 m wavelength, continuous
      const und = 2.0 * Math.sin((z0 * Math.PI * 2) / 400 + 1.3);
      const undNext = 2.0 * Math.sin(((z0 + C.SEG_LEN) * Math.PI * 2) / 400 + 1.3);
      const seg = {
        index: i, z0, zone, slope: zone.slope,
        elev: elev + und, elevNext: elev - zone.slope * C.SEG_LEN + undNext,
        bridge: false, ramp: false, gap: false, finish: false, obstacle: null,
      };
      segments.push(seg);
      elev -= zone.slope * C.SEG_LEN;
    }

    // --- bridge (Rocky Canyon): segments 166..178 = 3320..3580 m ---
    for (let i = 166; i <= 178; i++) segments[i].bridge = true;
    // Ramps: end of bridge lip (178) + gap lip (181, right before the chasm
    // so the launch clears it) + canyon (200) + final descent (250, 285).
    segments[178].ramp = true; segments[181].ramp = true;
    segments[200].ramp = true;
    segments[250].ramp = true; segments[285].ramp = true;
    // Gaps: canyon chasm just after the bridge (182 = 3640..3660 m, one
    // segment = 20 m so a full-speed jump clears it) and one in zone 4
    // (272 = 5440..5460 m). MUST jump.
    segments[182].gap = true; segments[272].gap = true;
    // Finish line at the last segment.
    segments[C.SEGMENTS - 1].finish = true;

    // --- obstacles (never on ramps/gaps/finish/bridge-deck, never blocking
    // the whole road — in side view they sit ON the track and must be jumped).
    function placeObstacle(segIdx, type) {
      const s = segments[segIdx];
      if (!s || s.obstacle || s.ramp || s.gap || s.finish || s.bridge) return false;
      const d = OBSTACLE_DEF[type];
      s.obstacle = { type, z: s.z0 + C.SEG_LEN / 2, w: d.w, h: d.h };
      return true;
    }
    const spots = [];
    for (let i = 8; i < C.SEGMENTS - 4; i++) {
      if (segments[i].ramp || segments[i].gap || segments[i].finish || segments[i].bridge) continue;
      if (i >= 166 && i <= 186) continue;   // bridge + chasm keep clear
      spots.push(i);
    }
    // ~1 obstacle every 6 segments over 6000 m, shuffled deterministically.
    for (let i = spots.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const t = spots[i]; spots[i] = spots[j]; spots[j] = t;
    }
    let placed = 0;
    const placedZs = [];
    for (const idx of spots) {
      if (placed >= 50) break;
      if (idx % 6 !== 0 && rand() < 0.55) continue;
      // minimum 60 m between obstacles: a jump covers ~50 m, so clusters
      // 20 m apart are impossible to clear (v4 diagnosis 2026-12-03).
      const spotZ = segments[idx].z0 + C.SEG_LEN / 2;
      if (placedZs.some((z) => Math.abs(spotZ - z) < 60)) continue;
      const zone = segments[idx].zone;
      let type;
      const r = rand();
      if (zone.name === 'DARK FOREST') type = r < 0.45 ? 'log' : r < 0.75 ? 'rock-small' : 'mud';
      else if (zone.name === 'ROCKY CANYON') type = r < 0.5 ? 'rock-large' : r < 0.8 ? 'rock-small' : 'fence';
      else if (zone.name === 'FINAL DESCENT') type = r < 0.4 ? 'rock-small' : r < 0.7 ? 'fence' : 'mud';
      else type = ['rock-small', 'log', 'fence'][Math.floor(rand() * 3)];
      if (placeObstacle(idx, type)) { placed++; placedZs.push(spotZ); }
    }

    // --- background decor (deterministic, zone-flavoured): trees/bushes
    // placed at world z, drawn behind the track at a parallax factor.
    const decor = [];
    for (let i = 0; i < C.SEGMENTS; i++) {
      const seg = segments[i];
      const h = RNG.hash(i * 7 + 3);
      const zone = seg.zone;
      const z = seg.z0 + 10;
      if (zone.name === 'DARK FOREST') {
        if (h < 0.55) decor.push({ z, sprite: 'pine', scale: 0.9 + RNG.hash(i) * 0.5 });
        else if (h < 0.65) decor.push({ z, sprite: 'bush', scale: 0.8 });
      } else if (zone.name === 'ROCKY CANYON') {
        if (h < 0.4) decor.push({ z, sprite: 'rock', scale: 0.7 + RNG.hash(i + 2) * 0.5 });
        else if (h < 0.5) decor.push({ z, sprite: 'pine', scale: 0.8 });
      } else if (zone.name === 'FINAL DESCENT') {
        if (h < 0.3) decor.push({ z, sprite: 'pine', scale: 1.0 });
        else if (h < 0.42) decor.push({ z, sprite: 'bush', scale: 0.9 });
      } else { // Green Valley
        if (h < 0.30) decor.push({ z, sprite: 'fence', scale: 0.9 });
        else if (h < 0.48) decor.push({ z, sprite: 'pine', scale: 0.9 });
        else if (h < 0.58) decor.push({ z, sprite: 'bush', scale: 0.8 });
      }
    }

    return { segments, decor, length: C.TRACK_LEN, zoneAt, elevAt, segAt, trackProfile };
  }

  function segAt(track, z) {
    const i = Math.max(0, Math.min(C.SEGMENTS - 1, Math.floor(z / C.SEG_LEN)));
    return track.segments[i];
  }

  // Interpolated elevation (metres) at distance z.
  function elevAt(track, z) {
    const s = segAt(track, z);
    const t = (z - s.z0) / C.SEG_LEN;
    return s.elev + (s.elevNext - s.elev) * t;
  }

  // Minimap profile: the track as normalised points (x = progress, y = elevation).
  function trackProfile(track) {
    const pts = [];
    const n = C.SEGMENTS;
    let minE = Infinity, maxE = -Infinity;
    for (let i = 0; i < n; i++) {
      const e = track.segments[i].elev;
      if (e < minE) minE = e; if (e > maxE) maxE = e;
    }
    const span = Math.max(1, maxE - minE);
    for (let i = 0; i < n; i++) {
      pts.push({ x: i / (n - 1), y: 1 - (track.segments[i].elev - minE) / span });
    }
    const ZONE_COLORS = {
      'GREEN VALLEY': '#7ec850', 'DARK FOREST': '#3f7a44',
      'ROCKY CANYON': '#c98f4a', 'FINAL DESCENT': '#e8a81c',
    };
    const zoneRanges = ZONES.map((zn) => ({
      name: zn.name, color: ZONE_COLORS[zn.name] || '#888',
      from: zn.from / C.TRACK_LEN, to: Math.min(zn.to, C.TRACK_LEN) / C.TRACK_LEN,
    }));
    return { points: pts, zoneRanges, totalDrop: maxE - minE };
  }

  return { buildTrack, zoneAt, horsePerf, trackProfile, segAt, elevAt, OBSTACLE_DEF };
})();
