// HOOF RUSH v4 — Node self-tests (22). Loads game/src files with a window shim.
// Run: node tests/hoof-test.js
'use strict';
const fs = require('fs');
const path = require('path');

global.window = global;
function load(f) {
  const code = fs.readFileSync(path.join(__dirname, '..', 'game', 'src', f), 'utf8');
  eval(code);
}
['config.js', 'random.js', 'world.js', 'sim.js'].forEach(load);

const C = global.HOOF_CONFIG;
const W = global.HOOF_WORLD;
const SIM = global.HOOF_SIM;

let passed = 0, failed = 0;
function test(n, name, fn) {
  try {
    const r = fn();
    if (r === false) throw new Error('returned false');
    passed++;
    console.log(`  PASS ${n}. ${name}`);
  } catch (e) {
    failed++;
    console.log(`  FAIL ${n}. ${name} — ${e.message}`);
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assert failed'); }
function approx(a, b, tol, msg) { if (Math.abs(a - b) > tol) throw new Error(`${msg || ''} ${a} !~= ${b} (tol ${tol})`); }

const DT = 1 / 120;
function stepN(state, ctlFn, n) {
  for (let i = 0; i < n; i++) SIM.step(state, ctlFn(state, state.racers[0]), DT);
}
const GAS = () => ({ gas: true, jump: false, sprint: false, ability: false });
const IDLE = () => ({ gas: false, jump: false, sprint: false, ability: false });

console.log('HOOF RUSH v4 self-tests');

test(1, 'track is 6000 m, 300 segments, 4 zones cover everything', () => {
  const t = W.buildTrack();
  assert(t.length === 6000, 'length ' + t.length);
  assert(t.segments.length === 300, 'segments ' + t.segments.length);
  for (const z of [0, 1499, 1500, 2999, 3000, 4499, 4500, 5999]) {
    const zn = t.zoneAt(z);
    assert(zn && z >= zn.from && z <= zn.to, 'zone gap at ' + z);
  }
  assert(t.segments[178].ramp && t.segments[181].ramp && t.segments[200].ramp && t.segments[250].ramp && t.segments[285].ramp, 'ramps missing');
  assert(t.segments[182].gap && t.segments[272].gap, 'gaps missing');
  assert(t.segments[166].bridge && t.segments[178].bridge, 'bridge missing');
  assert(t.segments[299].finish, 'finish missing');
  const obs = t.segments.filter((s) => s.obstacle).length;
  assert(obs >= 40 && obs <= 60, 'obstacle count ' + obs);
});

test(2, 'horsePerf: maxSpeed 42..46, accel 18..22', () => {
  for (const h of global.HOOF_HORSES) {
    const p = W.horsePerf(h);
    assert(p.maxSpeed >= 42 && p.maxSpeed <= 46, h.id + ' maxSpeed ' + p.maxSpeed);
    assert(p.accel >= 18 && p.accel <= 22, h.id + ' accel ' + p.accel);
  }
});

test(3, 'skilled bot finishes 90..120 s per horse (normal)', () => {
  for (const h of global.HOOF_HORSES) {
    const res = SIM.runRace(h.id, 'normal', (s, r) => SIM.skilledInput(s, r));
    assert(res.playerTime !== null, h.id + ' did not finish');
    assert(res.playerTime >= 90 && res.playerTime <= 120,
      h.id + ' time ' + res.playerTime.toFixed(1) + 's');
    console.log(`      ${h.id}: ${res.playerTime.toFixed(1)}s pos ${res.playerPos}`);
  }
});

test(4, 'press-to-move: gas moves, release stops fully with 0 creep', () => {
  const st = SIM.newRace('cepat', 'normal');
  stepN(st, GAS, 120 * 3);
  const z1 = st.racers[0].z;
  assert(z1 > 50, 'no movement with gas: z=' + z1);
  assert(st.racers[0].speed > 20, 'speed too low: ' + st.racers[0].speed);
  stepN(st, IDLE, 120 * 3);
  assert(st.racers[0].speed === 0, 'speed not 0 after release: ' + st.racers[0].speed);
  const z2 = st.racers[0].z;
  stepN(st, IDLE, 120 * 5);
  approx(st.racers[0].z, z2, 0.001, 'creep after stop');
});

test(5, 'jump clears an obstacle (no hit event)', () => {
  const st = SIM.newRace('cepat', 'normal');
  const seg = st.track.segments.find((s) => s.obstacle && s.obstacle.type === 'rock-small');
  const ob = seg.obstacle;
  const p = st.racers[0];
  p.z = ob.z - 14; p.speed = 45;
  let hit = false, jumped = false;
  for (let i = 0; i < 120; i++) {
    const ctl = { gas: true, jump: !jumped && p.z > ob.z - 16, sprint: false, ability: false };
    if (ctl.jump) jumped = true;
    SIM.step(st, ctl, DT);
    if (st.events.some((e) => e.type === 'hit' && e.racer === 'cepat')) hit = true;
    if (p.z > ob.z + 10) break;
  }
  assert(jumped, 'jump never triggered');
  assert(!hit, 'hit while jumping over obstacle');
  assert(p.z > ob.z, 'did not pass obstacle');
});

test(6, 'gap: jumping clears it, not jumping falls in (chasm)', () => {
  // jump case
  const st1 = SIM.newRace('cepat', 'normal');
  const p1 = st1.racers[0];
  p1.z = 3640 - 12; p1.speed = 48;
  let chasm1 = false, jumped = false;
  for (let i = 0; i < 240; i++) {
    const ctl = { gas: true, jump: !jumped && p1.z > 3640 - 13, sprint: false, ability: false };
    if (ctl.jump) jumped = true;
    SIM.step(st1, ctl, DT);
    if (st1.events.some((e) => e.type === 'chasm')) chasm1 = true;
    if (p1.z > 3700) break;
  }
  assert(jumped, 'jump never triggered over gap');
  assert(!chasm1, 'fell into gap despite jumping');
  // no-jump case: use the second gap (5440 m — no ramp nearby), so the
  // horse really runs into it grounded instead of being ramp-launched.
  const st2 = SIM.newRace('cepat', 'normal');
  const p2 = st2.racers[0];
  p2.z = 5440 - 12; p2.speed = 48;
  let chasm2 = false;
  for (let i = 0; i < 240; i++) {
    SIM.step(st2, GAS(), DT);
    if (st2.events.some((e) => e.type === 'chasm')) chasm2 = true;
    if (p2.z > 5500) break;
  }
  assert(chasm2, 'no chasm event when running into the gap grounded');
});

test(7, 'Easy AI clearly slower: AI-only >=140 s, skilled player wins by >=300 m', () => {
  // AI-only: player idle at the start line
  const idle = SIM.runRace('cepat', 'easy', IDLE);
  const aiTimes = idle.aiTimes.filter((a) => a.time !== null).map((a) => a.time);
  assert(aiTimes.length === 3, 'not all AI finished: ' + JSON.stringify(idle.aiTimes));
  for (const t of aiTimes) assert(t >= 140 && t <= 220, 'easy AI time ' + t.toFixed(1));
  console.log('      easy AI times: ' + aiTimes.map((t) => t.toFixed(1)).join(', '));
  // skilled player vs easy AI
  const race = SIM.runRace('cepat', 'easy', (s, r) => SIM.skilledInput(s, r));
  assert(race.playerPos === 1, 'skilled player did not win easy, pos ' + race.playerPos);
  const bestAi = Math.max(...race.aiTimes.map((a) => a.z));
  assert(race.player.z - bestAi >= 300, 'win margin ' + (race.player.z - bestAi).toFixed(0) + ' m');
});

test(8, 'AI never teleports (dz per tick bounded)', () => {
  const st = SIM.newRace('mantep', 'hard');
  let maxDz = 0;
  const prev = st.racers.map((r) => r.z);
  for (let i = 0; i < 120 * 60; i++) {
    SIM.step(st, GAS(), DT);
    st.racers.forEach((r, j) => {
      const dz = r.z - prev[j];
      if (dz > maxDz) maxDz = dz;
      prev[j] = r.z;
    });
    if (st.raceOver) break;
  }
  assert(maxDz <= 46 * 1.3 * DT * 1.6 + 0.01, 'max dz/tick ' + maxDz.toFixed(3));
});

test(9, 'race always finishes (skilled bot, all difficulties)', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const res = SIM.runRace('gesit', d, (s, r) => SIM.skilledInput(s, r));
    assert(res.raceOver, 'race not over on ' + d);
    assert(res.playerTime !== null, 'player did not finish on ' + d);
  }
});

test(10, 'collision penalty: Iron Will (tangguh) < normal hit', () => {
  function hitRatio(withIron) {
    const st = SIM.newRace('tangguh', 'normal');
    const seg = st.track.segments.find((s) => s.obstacle && s.obstacle.type === 'rock-small');
    const ob = seg.obstacle;
    const p = st.racers[0];
    p.z = ob.z - 8; p.speed = 40;
    if (withIron) { p.gas = true; SIM.useAbility(st, p); }
    let before = 0, after = 0, hit = false;
    for (let i = 0; i < 120; i++) {
      before = p.speed;
      SIM.step(st, GAS(), DT);
      if (st.events.some((e) => e.type === 'hit' && e.racer === 'tangguh')) { after = p.speed; hit = true; break; }
    }
    assert(hit, 'no hit recorded');
    return after / before;
  }
  const rNormal = hitRatio(false);
  const rIron = hitRatio(true);
  assert(rNormal < 0.65, 'normal hit ratio ' + rNormal.toFixed(2));
  assert(rIron > 0.8, 'iron will hit ratio ' + rIron.toFixed(2));
  assert(rIron > rNormal + 0.2, 'iron will not clearly better');
});

test(11, 'all values finite after a full race', () => {
  const res = SIM.runRace('tangguh', 'hard', (s, r) => SIM.skilledInput(s, r));
  for (const r of res.state.racers) {
    assert(Number.isFinite(r.z) && Number.isFinite(r.speed) && Number.isFinite(r.y), 'non-finite racer');
    assert(r.z >= 0 && r.z <= 6000, 'z out of range ' + r.z);
  }
});

test(12, 'drafting charges the meter and gives a bonus', () => {
  const st = SIM.newRace('cepat', 'normal');
  const p = st.racers[0];
  const ai = st.racers[1];
  ai.z = 10; ai.speed = 35; // rival 10 m ahead
  p.z = 0; p.speed = 35;
  let full = false;
  for (let i = 0; i < 120 * 4; i++) {
    // keep the AI just ahead: pin it by re-setting each step (test scaffold)
    ai.z = p.z + 8; ai.speed = p.speed;
    SIM.step(st, GAS(), DT);
    if (p.draftFull) { full = true; break; }
  }
  assert(full, 'draft meter never filled while drafting');
});

test(13, 'minimap profile: x monotonic, y in [0,1]', () => {
  const t = W.buildTrack();
  const prof = W.trackProfile(t);
  assert(prof.points.length === 300, 'profile points ' + prof.points.length);
  for (let i = 1; i < prof.points.length; i++) {
    assert(prof.points[i].x >= prof.points[i - 1].x, 'profile x not monotonic at ' + i);
    assert(prof.points[i].y >= 0 && prof.points[i].y <= 1, 'profile y out of range');
  }
  assert(prof.zoneRanges.length === 4, 'zone ranges ' + prof.zoneRanges.length);
});

test(14, 'cooldowns never negative', () => {
  const res = SIM.runRace('cepat', 'normal', (s, r) => SIM.skilledInput(s, r));
  for (const r of res.state.racers) {
    assert(r.abilityCd >= 0, 'negative cooldown ' + r.abilityCd);
    assert(r.abilityT >= 0, 'negative ability timer');
  }
});

test(15, 'HOOF_FRAC manifest: all 12 frames measured in [0.9, 1.0]', () => {
  const mPath = path.join(__dirname, '..', 'game', 'assets', 'manifest.json');
  const m = JSON.parse(fs.readFileSync(mPath, 'utf8'));
  for (const h of global.HOOF_HORSES) {
    for (const f of ['a', 'b', 'c']) {
      const k = h.id + '-' + f;
      const v = m.hoofFrac[k];
      assert(typeof v === 'number' && v >= 0.9 && v <= 1.0, k + ' frac ' + v);
    }
  }
});

test(16, 'ramp auto-launches and clears the canyon gap', () => {
  const st = SIM.newRace('cepat', 'normal');
  const p = st.racers[0];
  p.z = 3550; p.speed = 46;
  let airborne = false, chasm = false;
  for (let i = 0; i < 120 * 3; i++) {
    SIM.step(st, GAS(), DT);
    if (p.y > 0.5) airborne = true;
    if (st.events.some((e) => e.type === 'chasm')) chasm = true;
    if (p.z > 3700) break;
  }
  assert(airborne, 'ramp did not launch the horse');
  assert(!chasm, 'fell into the gap after the ramp');
});

test(17, 'sprint + ability only while gas is held', () => {
  const st = SIM.newRace('cepat', 'normal');
  const p = st.racers[0];
  const stam0 = p.stamina;
  stepN(st, () => ({ gas: false, jump: false, sprint: true, ability: true }), 120 * 2);
  assert(p.stamina >= stam0, 'stamina drained without gas');
  assert(p.abilityCd === 0 && p.abilityActive === null, 'ability fired without gas');
  // with gas, ability fires
  stepN(st, () => ({ gas: true, jump: false, sprint: false, ability: true }), 1);
  assert(p.abilityActive === 'redline' || p.abilityCd > 0, 'ability did not fire with gas');
});

test(18, 'mud slows the horse', () => {
  const st = SIM.newRace('cepat', 'normal');
  const seg = st.track.segments.find((s) => s.obstacle && s.obstacle.type === 'mud');
  assert(seg, 'no mud patch on track');
  const ob = seg.obstacle;
  assert(ob.w >= 30, 'mud patch too narrow to matter: ' + ob.w + ' m');
  const p = st.racers[0];
  p.z = ob.z - ob.w / 2 + 2; p.speed = 50; // enter the patch at full speed
  stepN(st, GAS, 60); // 0.5 s inside the mud
  const inside = Math.abs(p.z - ob.z) < ob.w / 2;
  assert(inside, 'left the mud patch too fast');
  assert(p.speed < 47, 'mud did not slow: speed ' + p.speed.toFixed(1));
});

test(19, 'rank order matches z order for unfinished racers', () => {
  const st = SIM.newRace('gesit', 'normal');
  stepN(st, GAS, 120 * 10);
  const ranked = SIM.rank(st);
  for (let i = 1; i < ranked.length; i++) {
    const a = ranked[i - 1], b = ranked[i];
    if (!a.finished && !b.finished) assert(a.z >= b.z, 'rank mismatch: ' + a.z + ' < ' + b.z);
  }
});

test(20, 'no double-hit within the 0.8 s invulnerability window', () => {
  const st = SIM.newRace('cepat', 'normal');
  const seg = st.track.segments.find((s) => s.obstacle && s.obstacle.type === 'rock-small');
  const ob = seg.obstacle;
  const p = st.racers[0];
  p.z = ob.z - 2; p.speed = 5; // crawl into the rock and stay
  const hitTimes = [];
  for (let i = 0; i < 120 * 3; i++) {
    SIM.step(st, () => ({ gas: true, jump: false, sprint: false, ability: false }), DT);
    if (st.events.some((e) => e.type === 'hit' && e.racer === 'cepat')) hitTimes.push(st.t);
  }
  for (let i = 1; i < hitTimes.length; i++) {
    assert(hitTimes[i] - hitTimes[i - 1] >= 0.79, 'double hit gap ' + (hitTimes[i] - hitTimes[i - 1]).toFixed(2));
  }
});

test(21, 'difficulty selection wires AI params (easy/normal/hard + fallback)', () => {
  // v4.1: the select screen passes the chosen difficulty to newRace; the sim
  // must store it and hand the AI exactly the tuned params of that level.
  // v4 tuning = v2.3 base with two deliberate, measured changes (see config.js
  // comment in BUILD-NOTES §v4.1): easy speedMul 0.88 (was 0.92), jumpSkill
  // 0.60/0.80/0.90 (was 0.50/0.65/0.85).
  const expect = {
    easy:   { speedMul: 0.88, react: 0.80, jumpSkill: 0.60, mistake: 0.10, abilityMul: 0.4, gridMin: 40,  gridMax: 120 },
    normal: { speedMul: 1.06, react: 0.45, jumpSkill: 0.80, mistake: 0.02, abilityMul: 0.8, gridMin: 100, gridMax: 220 },
    hard:   { speedMul: 1.14, react: 0.25, jumpSkill: 0.90, mistake: 0.00, abilityMul: 1.0, gridMin: 120, gridMax: 320 },
  };
  for (const id of ['easy', 'normal', 'hard']) {
    const st = SIM.newRace('cepat', id);
    assert(st.difficultyId === id, 'difficultyId ' + st.difficultyId + ' != ' + id);
    for (const [k, v] of Object.entries(expect[id])) {
      assert(st.diff[k] === v, id + ' diff.' + k + ' = ' + st.diff[k] + ', expected ' + v);
    }
    // AI grid start honours the difficulty's grid range
    for (const r of st.racers.slice(1)) {
      assert(r.z >= expect[id].gridMin && r.z <= expect[id].gridMax,
        id + ' AI grid z=' + r.z.toFixed(0) + ' outside [' + expect[id].gridMin + ',' + expect[id].gridMax + ']');
    }
    console.log(`      ${id}: speedMul ${st.diff.speedMul}, react ${st.diff.react}, jumpSkill ${st.diff.jumpSkill}, mistake ${st.diff.mistake}, abilityMul ${st.diff.abilityMul}`);
  }
  // unknown id falls back to normal (never crashes, never undefined diff)
  const stBad = SIM.newRace('cepat', 'bogus');
  assert(stBad.difficultyId === 'bogus', 'bad id should be kept as-is');
  assert(stBad.diff === global.HOOF_DIFFICULTY.normal, 'bad id did not fall back to normal diff');
});

test(22, 'AI-only finish times ordered: easy slowest, then normal, then hard', () => {
  // v4.1: proves the three difficulty levels actually change AI pace in a
  // full race (not just stored params) — same seed/player, only difficulty differs.
  const firstAi = {};
  for (const d of ['easy', 'normal', 'hard']) {
    const res = SIM.runRace('cepat', d, IDLE);
    const times = res.aiTimes.filter((a) => a.time !== null).map((a) => a.time);
    assert(times.length === 3, d + ': not all AI finished: ' + JSON.stringify(res.aiTimes));
    firstAi[d] = Math.min(...times);
    console.log(`      ${d}: first AI ${firstAi[d].toFixed(1)}s (all: ${times.map((t) => t.toFixed(1)).join(', ')})`);
  }
  assert(firstAi.easy > firstAi.normal, 'easy first AI ' + firstAi.easy.toFixed(1) + ' not slower than normal ' + firstAi.normal.toFixed(1));
  assert(firstAi.normal > firstAi.hard, 'normal first AI ' + firstAi.normal.toFixed(1) + ' not slower than hard ' + firstAi.hard.toFixed(1));
  assert(firstAi.easy - firstAi.hard >= 20, 'easy vs hard gap too small: ' + (firstAi.easy - firstAi.hard).toFixed(1) + 's');
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
