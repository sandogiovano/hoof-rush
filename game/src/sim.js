// Race simulation: fixed-timestep (120 Hz) side-view physics, AI, abilities.
// Fresh implementation for v4. All distances in metres, speeds in m/s.
// Input per step: { gas, jump (one-shot), sprint, ability (one-shot) } for the
// player; AI inputs are computed internally by aiThink.
'use strict';
window.HOOF_SIM = (function () {
  const C = window.HOOF_CONFIG;
  const W = window.HOOF_WORLD;
  const RNG = window.HOOF_RNG;

  function makeRacer(horse, isPlayer, z, aiPersonality) {
    const perf = W.horsePerf(horse);
    return {
      horse, isPlayer, z, speed: 0, y: 0, vy: 0,
      stamina: perf.staminaMax, perf,
      abilityCd: 0, abilityT: 0, abilityActive: null,
      gallop: Math.random(), draft: 0, draftFull: false,
      rhythm: 0, rhythmT: 0, lastHitT: -99,
      invuln: 0, hitT: 0, chasm: false, chasmEnd: 0,
      finished: false, finishTime: 0, hits: 0, jumps: 0,
      sprinting: false, gas: false, jumpQueued: false, jumpBuffer: 0,
      squash: 0, // landing squash timer (visual)
      ai: aiPersonality ? {
        personality: aiPersonality, thinkT: 0, brakeT: 0, sprintT: 0,
        phase: Math.random() * 6.28, targetMul: 1.0,
      } : null,
    };
  }

  function newRace(horseId, difficultyId, seed) {
    const sd = seed || 20261203;
    const track = W.buildTrack(sd);
    const diff = window.HOOF_DIFFICULTY[difficultyId] || window.HOOF_DIFFICULTY.normal;
    const horses = window.HOOF_HORSES;
    const playerHorse = horses.find((h) => h.id === horseId) || horses[0];
    const aiHorses = horses.filter((h) => h.id !== playerHorse.id);
    const persKeys = ['aggressive', 'defensive', 'balanced'];
    const rand = RNG.mulberry32(sd + 7);
    const racers = [makeRacer(playerHorse, true, 0, null)];
    aiHorses.forEach((h, i) => {
      const z = diff.gridMin + rand() * (diff.gridMax - diff.gridMin);
      const pers = window.HOOF_AI_PERSONALITIES[persKeys[i % persKeys.length]];
      racers.push(makeRacer(h, false, z, pers));
    });
    return {
      version: 'v4-sideview', track, diff, difficultyId,
      racers, t: 0, events: [], lastEvent: null,
      raceOver: false, winner: null, timeLimit: C.raceTimeLimit,
      rand, camZ: 0, camElev: 0, playerZone: track.zoneAt(0),
    };
  }

  function useAbility(state, r) {
    if (r.abilityCd > 0) return false;
    if (r.isPlayer && !r.gas) return false; // invariant 13: ability only while gassing
    const id = r.horse.id;
    if (id === 'cepat') {
      r.abilityActive = 'redline'; r.abilityT = 4; r.abilityCd = r.horse.ability.cd;
    } else if (id === 'tangguh') {
      r.abilityActive = 'ironwill'; r.abilityT = 4; r.abilityCd = r.horse.ability.cd;
    } else if (id === 'gesit') {
      r.speed = Math.min(r.speed + 12, r.perf.maxSpeed * 1.3);
      r.invuln = Math.max(r.invuln, 0.6);
      r.abilityActive = 'flash'; r.abilityT = 0.5; r.abilityCd = r.horse.ability.cd;
      pushEvent(state, 'dash', r);
    } else {
      return false; // mantep: Perfect Rhythm is passive
    }
    if (id !== 'gesit') pushEvent(state, 'ability', r);
    return true;
  }

  function pushEvent(state, type, r, extra) {
    const ev = Object.assign({ type, racer: r.horse.id, t: state.t }, extra || {});
    state.events.push(ev);
    state.lastEvent = ev;
  }

  // --- AI: decide gas/brake/jump/sprint/ability. Called every think interval.
  function aiThink(state, r, dt) {
    const ai = r.ai;
    const diff = state.diff;
    ai.thinkT -= dt;
    if (ai.thinkT > 0) return;
    ai.thinkT = diff.react;
    const rand = state.rand;
    // scan ahead for the nearest threat (obstacle or gap) within 90 m
    let threat = null; // {dist, kind, obs}
    const ahead = 90;
    const seg0 = Math.floor(r.z / C.SEG_LEN);
    for (let i = seg0; i < Math.min(C.SEGMENTS, seg0 + 6); i++) {
      const s = state.track.segments[i];
      if (s.gap) {
        const d = s.z0 - r.z;
        if (d > 0 && d < ahead && (!threat || d < threat.dist)) threat = { dist: d, kind: 'gap' };
      }
      if (s.obstacle) {
        const d = s.obstacle.z - r.z;
        if (d > 0 && d < ahead && (!threat || d < threat.dist)) threat = { dist: d, kind: 'obstacle', obs: s.obstacle };
      }
    }
    const brakeDist = r.speed * diff.react * 1.5 + 12;
    if (threat && threat.dist < brakeDist) {
      // Jump window follows speed: jump so the crossing happens mid-flight
      // (~0.45 s after take-off, y ~2.5 m). A fixed window is missed between
      // think ticks at race speed (v4 diagnosis 2026-12-03).
      const jumpWindow = threat.kind === 'gap'
        ? Math.min(35, Math.max(6, r.speed * 0.7))
        : Math.min(30, Math.max(8, r.speed * 0.6));
      if (rand() < diff.mistake) {
        // mistake: ignore this threat for one think cycle
      } else if (rand() < diff.jumpSkill && threat.dist < jumpWindow && threat.dist > 2 && r.y === 0) {
        r.jumpQueued = true;
      } else {
        // braking does not avoid an obstacle in side view — it only softens
        // the hit. Retry the jump decision quickly instead of waiting a
        // full reaction interval.
        ai.brakeT = 0.6;
        ai.thinkT = Math.min(ai.thinkT, 0.15);
      }
    }
    // ability use
    if (r.abilityCd <= 0 && rand() < ai.personality.abilityUse * diff.abilityMul * 0.35) {
      r.gas = true; // ability requires gas
      useAbility(state, r);
    }
    // opportunistic sprint on clear road
    if (!threat && r.stamina > 40 && rand() < 0.3) ai.sprintT = 1.0;
  }

  function stepRacer(state, r, ctl, dt) {
    const Cfg = C;
    const track = state.track;
    const seg = W.segAt(track, r.z);
    const zone = seg.zone;
    const diff = state.diff;

    r.gas = !!ctl.gas;
    // --- target speed ---
    let target = r.perf.maxSpeed;
    if (!r.isPlayer) {
      target *= diff.speedMul * r.ai.personality.speedMul;
      target *= 1 + Math.sin(state.t * 0.7 + r.ai.phase) * r.ai.personality.wobble * 0.2;
    }
    // downhill bonus: steeper slope = faster (max +30% on the steepest zone)
    target *= 1 + (zone.slope / 0.08) * Cfg.downhillBonus;
    // drafting
    let drafting = false;
    if (r.speed > 10) {
      for (const o of state.racers) {
        if (o === r) continue;
        const dz = o.z - r.z;
        if (dz > 0 && dz <= Cfg.draftRange) { drafting = true; break; }
      }
    }
    if (drafting) {
      r.draft += dt;
      if (r.draft >= Cfg.draftChargeTime) r.draftFull = true;
    } else {
      r.draft = Math.max(0, r.draft - dt * 2);
      if (r.draft < Cfg.draftChargeTime) r.draftFull = false;
    }
    if (r.draftFull && drafting) target *= 1 + Cfg.draftBonus;
    // Perfect Rhythm (mantep, passive)
    if (r.horse.id === 'mantep') {
      if (r.speed > 0.8 * r.perf.maxSpeed && state.t - r.lastHitT > 5) {
        r.rhythm += dt;
        if (r.rhythm >= 5) { r.rhythm = 0; r.rhythmT = 4; pushEvent(state, 'rhythm', r); }
      } else if (r.speed < 0.5 * r.perf.maxSpeed) {
        r.rhythm = 0;
      }
      if (r.rhythmT > 0) target *= 1.08;
    }
    // sprint
    r.sprinting = false;
    if (ctl.sprint && r.gas && r.stamina > 0) {
      r.sprinting = true;
      target *= 1.15;
      r.stamina = Math.max(0, r.stamina - Cfg.staminaDrain * r.perf.staminaDrainMul * dt);
    } else {
      r.stamina = Math.min(r.perf.staminaMax, r.stamina + Cfg.staminaRegen * dt);
    }
    // Redline Burst
    let accelMul = 1;
    if (r.abilityActive === 'redline' && r.abilityT > 0) {
      target *= 1.25; accelMul = 1.5;
      r.stamina = Math.max(0, r.stamina - Cfg.staminaDrain * 2 * dt);
    }
    // Cap the combined multiplier: downhill + sprint + draft + redline must
    // not stack into absurd speeds (was up to 77 m/s = 277 km/h).
    target = Math.min(target, r.perf.maxSpeed * 1.35);
    // AI braking
    if (r.ai && r.ai.brakeT > 0) {
      r.ai.brakeT -= dt;
      target = Math.min(target, r.perf.maxSpeed * 0.55);
    }
    // mud slows the horse while inside it (grounded) — distance-based so
    // the whole (wide) patch counts, not just its centre segment.
    let inMud = false;
    if (r.y < 0.5) {
      const ms0 = Math.max(0, Math.floor(r.z / C.SEG_LEN) - 1);
      for (let i = ms0; i < Math.min(C.SEGMENTS, ms0 + 3); i++) {
        const o = track.segments[i].obstacle;
        if (o && o.type === 'mud' && Math.abs(r.z - o.z) < o.w / 2) { inMud = true; break; }
      }
    }
    if (inMud) {
      target *= Cfg.mudSlow;
    }
    // chasm crawl: fell into a gap, climb out at 9 m/s
    if (r.chasm) target = Math.min(target, 9);

    // --- accelerate / brake ---
    if (r.gas) {
      const a = r.perf.accel * accelMul * (r.sprinting ? 1.4 : 1);
      if (r.speed < target) r.speed = Math.min(target, r.speed + a * dt);
      else r.speed = Math.max(target, r.speed - a * 0.5 * dt);
    } else {
      r.speed = Math.max(0, r.speed - Cfg.brakeRate * dt);
    }
    r.z += r.speed * dt;

    // --- jump (with a 0.12 s buffer so a press just before landing still fires) ---
    if (ctl.jump) {
      if (r.y === 0) {
        const onRamp = seg.ramp;
        r.vy = onRamp ? Cfg.rampVy : Cfg.jumpVy;
        r.y = 0.001;
        r.jumps++;
        pushEvent(state, 'jump', r);
      } else {
        r.jumpBuffer = 0.12;
      }
    }
    if (r.y > 0 || r.vy !== 0) {
      r.y += r.vy * dt;
      r.vy -= Cfg.gravity * dt;
      if (r.y <= 0) {
        r.y = 0; r.vy = 0;
        r.squash = 0.12;
        pushEvent(state, 'land', r);
        if (r.jumpBuffer > 0) {
          r.jumpBuffer = 0;
          r.vy = Cfg.jumpVy; r.y = 0.001; r.jumps++;
          pushEvent(state, 'jump', r);
        }
      }
    }
    if (r.jumpBuffer > 0) r.jumpBuffer -= dt;
    // ramp auto-launch
    const segNow = W.segAt(track, r.z);
    if (segNow.ramp && r.y === 0 && r.speed > 20) {
      r.vy = Cfg.rampVy; r.y = 0.001; r.jumps++;
      pushEvent(state, 'ramp', r);
    }

    // --- gallop animation phase (presentation only) ---
    const strideFreq = Math.min(Math.max(r.speed / 18, 0), 2.6);
    r.gallop += strideFreq * dt;
    if (r.squash > 0) r.squash -= dt;

    // --- timers (clamped at 0 — never negative) ---
    if (r.abilityCd > 0) r.abilityCd = Math.max(0, r.abilityCd - dt);
    if (r.abilityT > 0) {
      r.abilityT = Math.max(0, r.abilityT - dt);
      if (r.abilityT <= 0) r.abilityActive = null;
    }
    if (r.rhythmT > 0) r.rhythmT = Math.max(0, r.rhythmT - dt);
    if (r.invuln > 0) r.invuln = Math.max(0, r.invuln - dt);
    if (r.hitT > 0) r.hitT = Math.max(0, r.hitT - dt);

    // --- collisions with obstacles ---
    const s0 = Math.max(0, Math.floor(r.z / C.SEG_LEN) - 1);
    for (let i = s0; i < Math.min(C.SEGMENTS, s0 + 3); i++) {
      const s = track.segments[i];
      if (!s.obstacle || s.obstacle.type === 'mud') continue;
      const ob = s.obstacle;
      if (Math.abs(r.z - ob.z) < ob.w / 2 + 1.2 && r.y < Cfg.jumpClearH) {
        if (r.invuln <= 0) {
          const iron = r.abilityActive === 'ironwill';
          const pen = Cfg.collisionPenalty * (iron ? 0.15 : 1);
          r.speed *= (1 - pen);
          r.invuln = Cfg.collisionInvuln;
          r.hitT = 0.35;
          r.hits++;
          r.lastHitT = state.t;
          r.rhythm = 0;
          pushEvent(state, 'hit', r, { penalty: pen });
        }
      }
    }

    // --- gaps: fall in if grounded over a gap ---
    const sg = W.segAt(track, r.z);
    if (sg.gap && r.y < 0.05 && !r.chasm) {
      r.chasm = true;
      // end of the gap run (consecutive gap segments)
      let j = sg.index;
      while (j + 1 < C.SEGMENTS && track.segments[j + 1].gap) j++;
      r.chasmEnd = track.segments[j].z0 + C.SEG_LEN;
      r.speed *= 0.25;
      r.invuln = Math.max(r.invuln, 0.5);
      r.hits++;
      r.lastHitT = state.t;
      pushEvent(state, 'chasm', r);
    }
    if (r.chasm && r.z >= r.chasmEnd) {
      r.chasm = false;
      pushEvent(state, 'climb', r);
    }

    // --- finish ---
    if (!r.finished && r.z >= C.TRACK_LEN) {
      r.finished = true;
      r.finishTime = state.t;
      r.z = C.TRACK_LEN;
      pushEvent(state, 'finish', r);
    }
  }

  function rank(state) {
    const rs = state.racers.slice();
    rs.sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.z - a.z;
    });
    return rs;
  }

  function step(state, playerCtl, dt) {
    state.events = [];
    state.t += dt;
    for (const r of state.racers) {
      if (r.finished) continue;
      if (r.isPlayer) {
        r.gas = !!playerCtl.gas; // set before useAbility (it requires gas)
        if (playerCtl.ability) useAbility(state, r);
        stepRacer(state, r, playerCtl, dt);
      } else {
        aiThink(state, r, dt);
        const ctl = {
          gas: true,
          jump: r.jumpQueued,
          sprint: r.ai.sprintT > 0,
          ability: false,
        };
        if (r.ai.sprintT > 0) r.ai.sprintT -= dt;
        if (ctl.jump) r.jumpQueued = false;
        stepRacer(state, r, ctl, dt);
      }
    }
    const player = state.racers[0];
    state.playerZone = W.segAt(state.track, player.z).zone;
    // camera follows the player (lerp happens in render; camZ tracks here)
    state.camZ = player.z;
    state.camElev = W.elevAt(state.track, player.z);
    if (!state.raceOver) {
      const ranked = rank(state);
      if (ranked[0].finished && ranked[0].isPlayer) {
        state.raceOver = true; state.winner = ranked[0];
      } else if (player.finished) {
        state.raceOver = true; state.winner = ranked[0];
      } else if (state.t >= state.timeLimit) {
        state.raceOver = true; state.winner = ranked[0];
      }
    }
  }

  // --- scripted skilled bot (tests): holds gas, jumps threats, sprints clear road.
  function skilledInput(state, r) {
    const seg0 = Math.floor(r.z / C.SEG_LEN);
    let threatDist = Infinity;
    for (let i = seg0; i < Math.min(C.SEGMENTS, seg0 + 3); i++) {
      const s = state.track.segments[i];
      if (s.gap) threatDist = Math.min(threatDist, s.z0 - r.z);
      if (s.obstacle && s.obstacle.type !== 'mud') threatDist = Math.min(threatDist, s.obstacle.z - r.z);
    }
    const jump = threatDist < 16 && threatDist > 0 && r.y === 0;
    const sprint = r.stamina > 50 && threatDist > 40;
    const ability = r.abilityCd <= 0 && r.horse.id !== 'mantep' && (r.speed > 30 || threatDist < 25);
    return { gas: true, jump, sprint, ability };
  }

  // Run a full race headlessly with a controller function.
  // ctlFn(state, racer) -> {gas, jump, sprint, ability} for the PLAYER.
  // AI racers always use aiThink. Returns stats.
  function runRace(horseId, difficultyId, ctlFn, seed, maxT) {
    const state = newRace(horseId, difficultyId, seed);
    const dt = 1 / 120;
    const limit = maxT || 400;
    let steps = 0;
    while (!state.raceOver && state.t < limit && steps < 120 * limit) {
      const ctl = ctlFn(state, state.racers[0]);
      step(state, ctl, dt);
      steps++;
    }
    const ranked = rank(state);
    return {
      state, ranked,
      player: state.racers[0],
      playerPos: ranked.indexOf(state.racers[0]) + 1,
      playerTime: state.racers[0].finished ? state.racers[0].finishTime : null,
      aiTimes: state.racers.slice(1).map((r) => ({ id: r.horse.id, time: r.finished ? r.finishTime : null, z: r.z })),
      raceOver: state.raceOver, t: state.t,
    };
  }

  return { newRace, step, rank, useAbility, skilledInput, runRace, makeRacer };
})();
