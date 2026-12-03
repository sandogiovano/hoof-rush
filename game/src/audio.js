// WebAudio sound for HOOF RUSH v4 — synthesized, no audio files.
// Gallop hoofbeats paced by speed, wind by speed, jump/hit/ability/countdown/
// finish stingers, and a simple 8-step bass groove on a look-ahead scheduler.
// Fresh implementation.
'use strict';
window.HOOF_AUDIO = (function () {
  let ctx = null, master = null, musicGain = null, sfxGain = null;
  let muted = false;
  let musicTimer = null, nextNoteTime = 0, stepIdx = 0;
  let hoofTimer = 0, windSrc = null, windGain = null, windFilter = null;
  const TEMPO = 112; // bpm
  const STEP = 60 / TEMPO / 2; // 8th notes

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 6;
    comp.connect(ctx.destination);
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(comp);
    musicGain = ctx.createGain(); musicGain.gain.value = 0.32; musicGain.connect(master);
    sfxGain = ctx.createGain(); sfxGain.gain.value = 0.6; sfxGain.connect(master);
    // wind loop (noise buffer through lowpass, gain driven by speed)
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    windSrc = ctx.createBufferSource();
    windSrc.buffer = buf; windSrc.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass'; windFilter.frequency.value = 400;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    windSrc.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
    windSrc.start();
  }

  function setMuted(m) {
    muted = m;
    if (master) master.gain.value = m ? 0 : 0.9;
  }
  function isMuted() { return muted; }

  function blip(freq, dur, type, gain, when) {
    if (!ctx || muted) return;
    const t = when || ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain || 0.25, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(sfxGain);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function noiseBurst(dur, filterFreq, gain, when) {
    if (!ctx || muted) return;
    const t = when || ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = filterFreq || 800; f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.value = gain || 0.3;
    src.connect(f); f.connect(g); g.connect(sfxGain);
    src.start(t);
  }

  function hoofbeat(intensity) {
    if (!ctx || muted) return;
    noiseBurst(0.07, 700 + Math.random() * 300, 0.22 * intensity);
    blip(85 + Math.random() * 10, 0.09, 'sine', 0.28 * intensity);
  }

  function update(speed, maxSpeed, dt) {
    if (!ctx) return;
    // hoofbeat rate follows the stride
    if (speed > 2) {
      hoofTimer -= dt;
      const freq = Math.min(Math.max(speed / 18, 0.3), 2.6);
      if (hoofTimer <= 0) {
        hoofTimer = 1 / freq / 2; // two beats per stride cycle (audible gallop)
        hoofbeat(0.4 + 0.6 * (speed / maxSpeed));
      }
    }
    // wind gain follows speed
    if (windGain) {
      const target = muted ? 0 : Math.max(0, (speed / maxSpeed) * 0.10);
      windGain.gain.setTargetAtTime(target, ctx.currentTime, 0.2);
      windFilter.frequency.setTargetAtTime(300 + (speed / maxSpeed) * 900, ctx.currentTime, 0.2);
    }
  }

  function jump() { if (ctx && !muted) noiseBurst(0.25, 1400, 0.25); blip(500, 0.18, 'triangle', 0.12); }
  function land() { if (ctx && !muted) noiseBurst(0.08, 500, 0.3); }
  function hit() {
    if (!ctx || muted) return;
    blip(70, 0.25, 'sine', 0.5);
    noiseBurst(0.15, 300, 0.4);
  }
  function ability() { if (ctx && !muted) { blip(660, 0.12, 'triangle', 0.2); blip(990, 0.2, 'triangle', 0.2, ctx.currentTime + 0.09); } }
  function count(final) { if (ctx && !muted) blip(final ? 1320 : 880, final ? 0.35 : 0.15, 'square', 0.12); }
  function finish() {
    if (!ctx || muted) return;
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => blip(f, 0.25, 'triangle', 0.22, ctx.currentTime + i * 0.12));
  }
  function click() { if (ctx && !muted) blip(1200, 0.05, 'square', 0.08); }

  // --- music: 8-step bass groove (A minor), look-ahead scheduler ---
  const BASS = [110, 0, 110, 130.8, 110, 0, 164.8, 146.8]; // A2 A2 C3 E3 D3
  function scheduleStep(i, t) {
    if (muted || !ctx) return;
    const f = BASS[i % BASS.length];
    if (f > 0) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + STEP * 0.9);
      o.connect(g); g.connect(musicGain);
      o.start(t); o.stop(t + STEP);
    }
    if (i % 2 === 0) noiseBurst(0.03, 6000, 0.05, t); // hat tick
  }
  function startMusic() {
    ensure();
    if (!ctx || musicTimer) return;
    nextNoteTime = ctx.currentTime + 0.1;
    stepIdx = 0;
    musicTimer = setInterval(() => {
      if (muted) { nextNoteTime = ctx.currentTime + 0.1; return; }
      while (nextNoteTime < ctx.currentTime + 0.25) {
        scheduleStep(stepIdx, nextNoteTime);
        nextNoteTime += STEP;
        stepIdx = (stepIdx + 1) % 8;
      }
    }, 100);
  }
  function stopMusic() {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  }

  return {
    ensure, setMuted, isMuted, update, hoofbeat,
    jump, land, hit, ability, count, finish, click,
    startMusic, stopMusic,
  };
})();
