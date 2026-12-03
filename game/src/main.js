// HOOF RUSH v4 — main: state machine, fixed-timestep loop (120 Hz) with
// render interpolation, HUD, particles, events, debug hook. Fresh code.
'use strict';
(function () {
  const SIM = window.HOOF_SIM;
  const RND = window.HOOF_RENDER;
  const IN = window.HOOF_INPUT;
  const AU = window.HOOF_AUDIO;
  const C = window.HOOF_CONFIG;

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const $ = (id) => document.getElementById(id);

  let state = 'BOOT'; // BOOT MENU SELECT COUNTDOWN RACING PAUSED FINISHED RESULTS
  let simState = null;
  let horseId = 'cepat';
  let difficultyId = 'normal';
  let cam = RND.makeCamera();
  let particles = [];
  let flash = 0;
  let hitStopT = 0;
  let countdownT = 0, countdownStep = -1;
  let finishDelayT = 0;
  let prevRacers = null;
  let acc = 0, lastTs = 0;
  let virtualCtl = null; // playtest override: {gas, jump, sprint, ability}
  let dustT = 0;
  let zoneShown = '';
  let fps = 0, fpsCount = 0, fpsT = 0;
  let viewW = 0, viewH = 0, dpr = 1;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    canvas.style.width = viewW + 'px';
    canvas.style.height = viewH + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function fmtTime(t) {
    const m = Math.floor(t / 60), s = t - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }
  function ordinal(n) { return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : n + 'th'; }

  function snapshotRacers() {
    return simState.racers.map((r) => ({ z: r.z, y: r.y, gallop: r.gallop, speed: r.speed }));
  }
  function interpRacers(alpha) {
    if (!prevRacers) return simState.racers;
    return simState.racers.map((r, i) => {
      const p = prevRacers[i];
      if (!p) return r;
      const c = Object.assign(Object.create(Object.getPrototypeOf(r)), r);
      c.z = p.z + (r.z - p.z) * alpha;
      c.y = p.y + (r.y - p.y) * alpha;
      c.gallop = p.gallop + (r.gallop - p.gallop) * alpha;
      c.speed = p.speed + (r.speed - p.speed) * alpha;
      return c;
    });
  }

  // --- particles ---
  function spawnDust(x, y, n, spread) {
    for (let i = 0; i < n; i++) {
      particles.push({
        x: x + (Math.random() - 0.5) * spread, y: y - Math.random() * 6,
        vx: -20 - Math.random() * 40, vy: -10 - Math.random() * 25,
        r: 2 + Math.random() * 4, life: 0.5 + Math.random() * 0.4, maxLife: 0.9,
        color: '#c9a06a',
      });
    }
  }

  // --- events from the sim ---
  function drainEvents() {
    for (const ev of simState.events) {
      const r = simState.racers.find((x) => x.horse.id === ev.racer);
      if (!r) continue;
      const px = RND.screenX(cam, r.z, viewW);
      const py = RND.groundScreenY(simState, cam, r.z, viewH);
      if (ev.type === 'hit') {
        if (r.isPlayer) {
          cam.trauma = Math.min(0.7, cam.trauma + 0.4);
          hitStopT = 0.06;
          flash = 0.6;
          AU.hit();
          spawnDust(px, py, 20, 30);
        } else {
          spawnDust(px, py, 8, 20);
        }
        showHitText(r);
      } else if (ev.type === 'jump' || ev.type === 'ramp') {
        if (r.isPlayer) AU.jump();
        spawnDust(px, py, 6, 16);
      } else if (ev.type === 'land') {
        if (r.isPlayer) { AU.land(); spawnDust(px, py, 8, 20); }
      } else if (ev.type === 'chasm') {
        if (r.isPlayer) { cam.trauma = Math.min(0.7, cam.trauma + 0.5); AU.hit(); }
        spawnDust(px, py, 14, 24);
      } else if (ev.type === 'ability' || ev.type === 'dash' || ev.type === 'rhythm') {
        if (r.isPlayer) AU.ability();
      } else if (ev.type === 'finish') {
        if (r.isPlayer) { AU.finish(); }
      }
    }
  }

  function showHitText(r) {
    if (!r.isPlayer) return;
    const el = $('hitText');
    el.textContent = '💥 TERTABRAK!';
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 700);
  }

  // --- HUD ---
  function updateHUD() {
    document.body.setAttribute('data-state', state);
    if (!simState) return;
    const p = simState.racers[0];
    const ranked = SIM.rank(simState);
    const pos = ranked.indexOf(p) + 1;
    $('hudPos').textContent = ordinal(pos);
    // v4.1: show the chosen difficulty in the HUD so the player always
    // knows which AI tuning is in play (e.g. "POSISI · LAP 1/1 · MUDAH (Easy)")
    $('hudPosSub').textContent = 'POSISI · LAP 1/1 · ' +
      simState.diff.labelId.toUpperCase() + ' (' + simState.diff.label + ')';
    $('hudTime').textContent = fmtTime(simState.t);
    $('hudDist').textContent = Math.floor(Math.min(p.z, C.TRACK_LEN)) + ' / ' + C.TRACK_LEN + ' m';
    $('hudSpeed').textContent = Math.round(p.speed * 3.6) + ' km/h';
    const st = $('staminaFill');
    st.style.width = Math.round((p.stamina / p.perf.staminaMax) * 100) + '%';
    st.className = 'fill' + (p.stamina < 25 ? ' low' : '');
    const ab = $('abilityBtn');
    const abName = p.horse.ability.key;
    if (p.horse.id === 'mantep') {
      ab.textContent = '🎵 RHYTHM ' + Math.floor(p.rhythm) + '/5';
      ab.className = 'ability' + (p.rhythmT > 0 ? ' active' : '');
    } else if (p.abilityCd > 0) {
      ab.textContent = abName + ' ' + p.abilityCd.toFixed(0) + 's';
      ab.className = 'ability cd';
    } else {
      ab.textContent = '⚡ ' + abName + ' [E]';
      ab.className = 'ability ready';
    }
    const dr = $('draftFill');
    dr.style.width = Math.round(Math.min(1, p.draft / C.draftChargeTime) * 100) + '%';
    dr.parentElement.classList.toggle('full', p.draftFull);
    // zone toast + zone row (the row must follow the player's current zone)
    const zn = simState.playerZone.name;
    $('zoneRow').textContent = zn;
    if (zn !== zoneShown) {
      zoneShown = zn;
      const zt = $('zoneToast');
      zt.innerHTML = '<b>' + zn + '</b><span>' + simState.playerZone.sub + '</span>';
      zt.classList.add('show');
      setTimeout(() => zt.classList.remove('show'), 2600);
    }
    // minimap
    RND.drawMinimap($('minimap'), simState);
    // no-input hint (v3.1 lesson: keyboard may not reach the iframe)
    const hint = $('noInputHint');
    if (state === 'RACING' && simState.t > 4 && !IN.seenInput && p.speed < 1 && p.z < 5) {
      hint.classList.add('show');
    } else {
      hint.classList.remove('show');
    }
    // touch bar visible during countdown/racing on all devices
    document.body.classList.toggle('racing', state === 'RACING' || state === 'COUNTDOWN');
    // data-state is set at the top of updateHUD (also when simState is null)
  }

  // --- state transitions ---
  function showOnly(id) {
    ['menu', 'select', 'countdown', 'results', 'pauseOv', 'howto'].forEach((x) => {
      $(x).classList.toggle('hidden', x !== id);
    });
    if (!id) {
      ['menu', 'select', 'countdown', 'results', 'pauseOv', 'howto'].forEach((x) => $(x).classList.add('hidden'));
    }
  }

  function toMenu() {
    state = 'MENU';
    showOnly('menu');
    buildMenuHorses();
    AU.stopMusic();
  }

  function buildMenuHorses() {
    const row = $('menuHorses');
    row.innerHTML = '';
    for (const h of window.HOOF_HORSES) {
      const img = document.createElement('img');
      img.src = h.frames[1];
      img.alt = h.name;
      img.title = h.name;
      row.appendChild(img);
    }
  }

  function toSelect() {
    state = 'SELECT';
    showOnly('select');
    buildSelectCards();
  }

  function buildSelectCards() {
    const wrap = $('horseCards');
    wrap.innerHTML = '';
    for (const h of window.HOOF_HORSES) {
      const card = document.createElement('div');
      card.className = 'horseCard' + (h.id === horseId ? ' sel' : '');
      card.innerHTML =
        '<img src="' + h.frames[1] + '" alt="' + h.name + '">' +
        '<div class="hcName" style="color:' + h.color + '">' + h.name + '</div>' +
        '<div class="hcTitle">' + h.title + '</div>' +
        '<div class="hcStats">' +
        statBar('SPD', h.stats.speed) + statBar('ACC', h.stats.accel) +
        statBar('STA', h.stats.stamina) + statBar('HDL', h.stats.handling) +
        '</div>' +
        '<div class="hcAbility">⚡ ' + h.ability.key + '<span>' + h.ability.desc + '</span></div>' +
        '<div class="hcDesc">' + h.desc + '</div>';
      card.onclick = () => { horseId = h.id; AU.click(); buildSelectCards(); };
      wrap.appendChild(card);
    }
    // difficulty buttons
    const dWrap = $('diffRow');
    dWrap.innerHTML = '';
    for (const [id, d] of Object.entries(window.HOOF_DIFFICULTY)) {
      const b = document.createElement('button');
      b.className = 'diffBtn' + (id === difficultyId ? ' sel' : '');
      b.textContent = d.labelId + ' (' + d.label + ')';
      b.onclick = () => { difficultyId = id; AU.click(); buildSelectCards(); };
      dWrap.appendChild(b);
    }
  }
  function statBar(label, v) {
    let bars = '';
    for (let i = 0; i < 5; i++) bars += '<i class="' + (i < v ? 'on' : '') + '"></i>';
    return '<div class="stat"><span>' + label + '</span><div class="bars">' + bars + '</div></div>';
  }

  function startRace() {
    simState = SIM.newRace(horseId, difficultyId);
    cam = RND.makeCamera();
    cam.z = 0;
    cam.elev = simState.camElev;
    particles = [];
    flash = 0;
    hitStopT = 0;
    zoneShown = '';
    IN.resetSeen();
    IN.clearHeld();
    prevRacers = snapshotRacers();
    acc = 0;
    state = 'COUNTDOWN';
    showOnly('countdown');
    countdownT = 0;
    countdownStep = -1;
    IN.focusGame();
    AU.ensure();
    AU.startMusic();
  }

  function doCountdown(dt) {
    countdownT += dt;
    const step = Math.floor(countdownT / 0.8); // 0,1,2 = 3,2,1 ; 3 = GO
    if (step !== countdownStep) {
      countdownStep = step;
      const el = $('countdown');
      if (step < 3) {
        el.textContent = String(3 - step);
        AU.count(false);
      } else {
        el.textContent = 'GO!';
        AU.count(true);
        state = 'RACING';
        showOnly(null);
        IN.focusGame();
      }
    }
  }

  function showResults() {
    state = 'RESULTS';
    showOnly('results');
    const ranked = SIM.rank(simState);
    const p = simState.racers[0];
    const pos = ranked.indexOf(p) + 1;
    $('resTitle').textContent = pos === 1 ? '🏆 JUARA 1!' : 'FINISH — ' + ordinal(pos);
    const rows = ranked.map((r, i) => {
      const t = r.finished ? fmtTime(r.finishTime) : fmtTime(simState.t) + ' (DNF)';
      return '<div class="resRow' + (r.isPlayer ? ' me' : '') + '"><span>' + (i + 1) + '. ' + r.horse.name +
        '</span><span>' + t + '</span><span>' + r.hits + ' tabrakan</span></div>';
    }).join('');
    $('resRows').innerHTML = rows;
    // best time
    const key = 'hoof-rush-v4-best-' + p.horse.id;
    const prev = parseFloat(localStorage.getItem(key) || '0');
    let bestMsg = '';
    if (p.finished && (!prev || p.finishTime < prev)) {
      localStorage.setItem(key, String(p.finishTime));
      bestMsg = '⭐ Best time baru: ' + fmtTime(p.finishTime);
    } else if (prev) {
      bestMsg = 'Best time: ' + fmtTime(prev) + (p.finished ? ' — waktumu ' + fmtTime(p.finishTime) : '');
    }
    $('resBest').textContent = bestMsg;
    AU.stopMusic();
  }

  function pauseGame() {
    if (state !== 'RACING' && state !== 'COUNTDOWN') return;
    state = 'PAUSED';
    showOnly('pauseOv');
    AU.stopMusic();
  }
  function resumeGame() {
    if (state !== 'PAUSED') return;
    state = 'RACING';
    showOnly(null);
    IN.focusGame();
    AU.startMusic();
  }

  // --- main loop ---
  const DT = 1 / 120;
  function loop(ts) {
    requestAnimationFrame(loop);
    if (!lastTs) lastTs = ts;
    let frameDt = Math.min((ts - lastTs) / 1000, 0.1);
    lastTs = ts;
    fpsCount++; fpsT += frameDt;
    if (fpsT >= 1) { fps = fpsCount; fpsCount = 0; fpsT = 0; }

    if (state === 'COUNTDOWN') {
      doCountdown(frameDt);
    } else if (state === 'RACING' && simState) {
      if (hitStopT > 0) {
        hitStopT -= frameDt;
      } else {
        acc += frameDt;
        let n = 0;
        prevRacers = snapshotRacers();
        while (acc >= DT && n < 10) {
          const ctl = virtualCtl || IN.poll();
          SIM.step(simState, ctl, DT);
          acc -= DT;
          n++;
        }
        if (n === 10) acc = 0; // avoid spiral of death
        drainEvents();
        // gallop dust
        const p = simState.racers[0];
        dustT -= frameDt;
        if (p.speed > 8 && p.y === 0 && dustT <= 0) {
          dustT = 0.07;
          const px = RND.screenX(cam, p.z, viewW);
          const py = RND.groundScreenY(simState, cam, p.z, viewH);
          spawnDust(px - 30, py, 1, 10);
        }
        if (simState.raceOver) {
          finishDelayT = 1.2;
          state = 'FINISHED';
        }
      }
    } else if (state === 'FINISHED') {
      finishDelayT -= frameDt;
      if (finishDelayT <= 0) showResults();
    }

    // camera + particles always update (smooth even when paused)
    if (simState) {
      RND.lerpCam(cam, simState, frameDt);
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life -= frameDt;
        pt.x += pt.vx * frameDt;
        pt.y += pt.vy * frameDt;
        pt.vy += 30 * frameDt;
        if (pt.life <= 0) particles.splice(i, 1);
      }
      if (flash > 0) flash = Math.max(0, flash - frameDt * 1.8);
    }

    // --- render ---
    ctx.clearRect(0, 0, viewW, viewH);
    if (simState) {
      const alpha = state === 'RACING' ? Math.min(1, acc / DT) : 1;
      const interp = state === 'RACING' ? interpRacers(alpha) : simState.racers;
      RND.render(ctx, simState, cam, interp, viewW, viewH, particles, flash);
    }
    updateHUD();
    const fpsEl = $('fps');
    if (fpsEl) fpsEl.textContent = fps + ' FPS';
  }

  // --- wiring ---
  function init() {
    IN.bind(canvas);
    IN.bindTouch(document.body); // all [data-act] buttons, incl. HUD ability
    IN.onPause = () => { if (state === 'RACING' || state === 'COUNTDOWN') pauseGame(); else if (state === 'PAUSED') resumeGame(); };
    IN.onRestart = () => { if (state === 'RACING' || state === 'PAUSED' || state === 'RESULTS' || state === 'FINISHED') startRace(); };
    IN.onMute = () => {
      AU.ensure();
      AU.setMuted(!AU.isMuted());
      $('muteBtn').textContent = AU.isMuted() ? '🔇' : '🔊';
    };
    $('playBtn').onclick = () => { AU.ensure(); AU.click(); toSelect(); };
    $('howtoBtn').onclick = () => { AU.click(); state = 'HOWTO'; showOnly('howto'); };
    $('howtoBack').onclick = () => { AU.click(); toMenu(); };
    $('startBtn').onclick = () => { AU.click(); startRace(); };
    $('backBtn').onclick = () => { AU.click(); toMenu(); };
    $('againBtn').onclick = () => { AU.click(); startRace(); };
    $('menuBtn').onclick = () => { AU.click(); toMenu(); };
    $('resumeBtn').onclick = () => { AU.click(); resumeGame(); };
    $('quitBtn').onclick = () => { AU.click(); toMenu(); };
    $('muteBtn').onclick = () => { AU.ensure(); AU.setMuted(!AU.isMuted()); $('muteBtn').textContent = AU.isMuted() ? '🔇' : '🔊'; };

    // debug hook
    window.__HOOF__ = {
      version: 'v4-sideview',
      get state() { return state; },
      get sim() { return simState; },
      get racers() { return simState ? simState.racers : []; },
      get fps() { return fps; },
      start: (h, d) => { if (h) horseId = h; if (d) difficultyId = d; startRace(); },
      restart: () => startRace(),
      drive: (ctl) => { virtualCtl = ctl; },
      stopDrive: () => { virtualCtl = null; },
      runRace: (h, d, ctlFn, seed) => SIM.runRace(h, d, ctlFn, seed),
      skilledInput: SIM.skilledInput,
      config: C,
    };

    // load assets then show menu
    RND.loadAssets().then(() => {
      if (!RND.assetsReady()) {
        $('loading').innerHTML = '⚠️ Sebagian aset gagal dimuat — cek koneksi/file game/assets/. ' +
          'Game tetap bisa jalan dengan fallback.';
      } else {
        $('loading').classList.add('hidden');
      }
      toMenu();
      requestAnimationFrame(loop);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
