// Side-view renderer for HOOF RUSH v4. Fresh implementation.
// Layers: sky gradient -> zone backdrop (parallax, crossfade) -> far decor
// (parallax 0.5) -> ground (textured strip chunks following the slope,
// chasms cut out, bridge deck) -> obstacles -> horses (gallop frames,
// contact shadows) -> particles -> flashes. Primitives only for particles,
// shadows, flashes and debug — all focal art is generated images.
'use strict';
window.HOOF_RENDER = (function () {
  const C = window.HOOF_CONFIG;
  const W = window.HOOF_WORLD;

  const ASSETS = {
    horses: {}, // horseId -> [imgA, imgB, imgC]
    rock: null, log: null, fence: null, bridge: null, arch: null,
    pine: null, bush: null, ground: null,
    bg: {}, // zone name -> img
  };
  let manifest = null; // assets/manifest.json (HOOF_FRAC per frame)

  function loadImage(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  async function loadAssets() {
    const jobs = [];
    for (const h of window.HOOF_HORSES) {
      ASSETS.horses[h.id] = [null, null, null];
      h.frames.forEach((src, i) => {
        jobs.push(loadImage(src).then((img) => { ASSETS.horses[h.id][i] = img; }));
      });
    }
    const env = [['rock', 'assets/env-rock.png'], ['log', 'assets/env-log.png'],
      ['fence', 'assets/env-fence.png'], ['bridge', 'assets/env-bridge.png'],
      ['arch', 'assets/env-arch.png'], ['pine', 'assets/env-pine.png'],
      ['bush', 'assets/env-bush.png'], ['ground', 'assets/env-ground.png']];
    for (const [k, src] of env) jobs.push(loadImage(src).then((img) => { ASSETS[k] = img; }));
    for (const z of window.HOOF_ZONES) {
      jobs.push(loadImage(z.bg).then((img) => { ASSETS.bg[z.name] = img; }));
    }
    jobs.push(fetch('assets/manifest.json').then((r) => r.json()).then((m) => { manifest = m; }).catch(() => { manifest = null; }));
    await Promise.all(jobs);
    if (manifest && manifest.hoofFrac) {
      for (const k of Object.keys(manifest.hoofFrac)) {
        if (C.HOOF_FRAC[k] !== undefined) C.HOOF_FRAC[k] = manifest.hoofFrac[k];
      }
    }
    return { assets: ASSETS, manifest };
  }

  function assetsReady() {
    for (const h of window.HOOF_HORSES) {
      if (!ASSETS.horses[h.id] || ASSETS.horses[h.id].some((i) => !i)) return false;
    }
    return !!(ASSETS.ground && ASSETS.bg['GREEN VALLEY']);
  }

  // --- camera + projection ---
  function makeCamera() {
    return { z: 0, elev: 0, trauma: 0, shakeX: 0, shakeY: 0 };
  }
  function pxPerM(viewW) { return viewW / C.VIEW_M; }
  function elevScale(viewH) { return 2.0 * (viewH / 720); }
  function groundScreenY(state, cam, z, viewH) {
    const baseY = viewH * 0.66;
    const elev = W.elevAt(state.track, z);
    return baseY - (elev - cam.elev) * elevScale(viewH);
  }
  function screenX(cam, z, viewW) {
    return C.PLAYER_ANCHOR_X * viewW + (z - cam.z) * pxPerM(viewW);
  }

  function lerpCam(cam, state, dt) {
    const k = 1 - Math.exp(-C.CAM_LERP * dt);
    cam.z += (state.camZ - cam.z) * k;
    cam.elev += (state.camElev - cam.elev) * k;
    cam.trauma = Math.max(0, cam.trauma - dt * 1.6);
    const sh = cam.trauma * cam.trauma * 14;
    cam.shakeX = (Math.random() * 2 - 1) * sh;
    cam.shakeY = (Math.random() * 2 - 1) * sh;
  }

  function frameIndex(r) {
    if (r.speed < 0.5) return 1; // tucked stance when standing still
    if (r.y > 0.3) return 0;     // extended while airborne
    const f = ((r.gallop % 1) + 1) % 1;
    return f < 0.34 ? 0 : f < 0.67 ? 1 : 2;
  }

  function drawHorse(ctx, r, x, hoofY, hPx, opts) {
    const imgs = ASSETS.horses[r.horse.id];
    if (!imgs) return;
    const fi = frameIndex(r);
    const img = imgs[fi] || imgs[0];
    if (!img) return;
    const fracKey = r.horse.id + '-' + ['a', 'b', 'c'][fi];
    const frac = C.HOOF_FRAC[fracKey] || 0.97;
    const wPx = hPx * (img.width / img.height);
    let sy = 1, sx = 1;
    if (r.squash > 0) { sy = 0.92; sx = 1.06; }
    // contact shadow (ellipse on the ground, fades with jump height)
    const shA = Math.max(0.08, 0.35 - r.y * 0.12);
    ctx.save();
    ctx.globalAlpha = shA;
    ctx.fillStyle = '#1a1208';
    ctx.beginPath();
    ctx.ellipse(x, hoofY + 4, wPx * 0.32, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // ability glow
    if (r.abilityActive === 'redline') {
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.15 * Math.sin(performance.now() / 90);
      ctx.fillStyle = '#ff5a2e';
      ctx.beginPath();
      ctx.ellipse(x, hoofY - hPx * 0.45, wPx * 0.62, hPx * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (r.draftFull) {
      ctx.save();
      ctx.globalAlpha = 0.30;
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.ellipse(x, hoofY - hPx * 0.45, wPx * 0.58, hPx * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    const topY = C.hoofTopY(hPx, frac, hoofY);
    ctx.save();
    ctx.translate(x, topY + hPx * frac);
    ctx.scale(sx, sy);
    ctx.drawImage(img, -wPx / 2, -hPx * frac, wPx, hPx);
    ctx.restore();
    // name tag for AI horses
    if (!r.isPlayer && opts && opts.showTags) {
      const label = r.horse.name + (r.finished ? ' ✓' : '');
      ctx.save();
      ctx.font = 'bold 13px system-ui, sans-serif';
      const tw = ctx.measureText(label).width + 12;
      const ty = topY - 26;
      ctx.fillStyle = 'rgba(20,16,10,0.72)';
      ctx.beginPath();
      ctx.roundRect(x - tw / 2, ty, tw, 20, 6);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x, ty + 10);
      ctx.restore();
    }
    // player marker: gold chevron above the horse
    if (r.isPlayer) {
      ctx.save();
      ctx.fillStyle = '#ffd23e';
      ctx.strokeStyle = '#7a5b00';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, topY - 34);
      ctx.lineTo(x - 9, topY - 46);
      ctx.lineTo(x + 9, topY - 46);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawObstacle(ctx, ob, x, groundY, scale, ppm) {
    const key = ob.type === 'rock-small' || ob.type === 'rock-large' ? 'rock'
      : ob.type === 'log' ? 'log' : ob.type === 'fence' ? 'fence' : null;
    if (ob.type === 'mud') {
      // flat mud patch on the ground (terrain detail, not a focal object)
      ctx.save();
      ctx.fillStyle = 'rgba(74,52,28,0.85)';
      ctx.beginPath();
      ctx.ellipse(x, groundY + 2, (ob.w * ppm) / 2, 9 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(52,36,18,0.7)';
      ctx.beginPath();
      ctx.ellipse(x - 14, groundY + 3, 10 * scale, 4 * scale, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 18, groundY + 2, 8 * scale, 3.5 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    const img = ASSETS[key];
    if (!img) return;
    const wM = ob.w * 0.9; // draw slightly narrower than the hitbox (fair)
    const hPx = (ob.h + 0.4) * 46 * scale;
    const wPx = hPx * (img.width / img.height);
    ctx.save();
    ctx.globalAlpha = 0.95;
    ctx.drawImage(img, x - wPx / 2, groundY - hPx + 4, wPx, hPx);
    ctx.restore();
    // contact shadow
    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = '#1a1208';
    ctx.beginPath();
    ctx.ellipse(x, groundY + 3, wPx * 0.4, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Main frame render. `interp` racers carry interpolated z/y/gallop.
  function render(ctx, state, cam, interpRacers, viewW, viewH, particles, flash) {
    // unified world scale: height-based, but capped by width so the horse
    // never overflows a narrow portrait screen.
    const scale = Math.min(viewH / 720, viewW / 1000);
    const ppm = pxPerM(viewW);
    const es = elevScale(viewH);
    ctx.save();
    ctx.translate(cam.shakeX, cam.shakeY);

    // --- sky: blend of current zone sky + next zone sky near the boundary ---
    const zone = state.playerZone;
    const zi = window.HOOF_ZONES.indexOf(zone);
    const next = window.HOOF_ZONES[Math.min(zi + 1, window.HOOF_ZONES.length - 1)];
    const toBoundary = zone.to - state.racers[0].z;
    const blend = next === zone ? 0 : Math.max(0, Math.min(1, 1 - toBoundary / 200));
    const skyGrad = ctx.createLinearGradient(0, 0, 0, viewH * 0.66);
    skyGrad.addColorStop(0, zone.sky[0]);
    skyGrad.addColorStop(1, zone.sky[1]);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(-20, -20, viewW + 40, viewH * 0.66 + 20);
    if (blend > 0) {
      ctx.globalAlpha = blend * 0.9;
      const g2 = ctx.createLinearGradient(0, 0, 0, viewH * 0.66);
      g2.addColorStop(0, next.sky[0]);
      g2.addColorStop(1, next.sky[1]);
      ctx.fillStyle = g2;
      ctx.fillRect(-20, -20, viewW + 40, viewH * 0.66 + 20);
      ctx.globalAlpha = 1;
    }

    // --- zone backdrop painting (parallax 0.15, crossfade) ---
    const bgImg = ASSETS.bg[zone.name];
    const bgNext = ASSETS.bg[next.name];
    function drawBg(img, alpha) {
      if (!img) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      const bw = viewW, bh = viewH * 0.66;
      const off = -((cam.z * 0.15 * ppm) % (bw * 0.5));
      ctx.drawImage(img, off, 0, bw, bh);
      ctx.drawImage(img, off + bw, 0, bw, bh);
      ctx.restore();
    }
    drawBg(bgImg, 1 - blend);
    if (blend > 0) drawBg(bgNext, blend);

    // --- far decor trees (parallax 0.5, behind the track) ---
    const visZ0 = cam.z - 140, visZ1 = cam.z + C.VIEW_M + 60;
    for (const d of state.track.decor) {
      if (d.z < visZ0 || d.z > visZ1) continue;
      const img = ASSETS[d.sprite];
      if (!img) continue;
      const px = C.PLAYER_ANCHOR_X * viewW + ((d.z - cam.z) * 0.5) * ppm;
      const gy = groundScreenY(state, cam, d.z, viewH);
      const hPx = (d.sprite === 'pine' ? 150 : d.sprite === 'rock' ? 70 : 46) * d.scale * scale;
      const wPx = hPx * (img.width / img.height);
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.drawImage(img, px - wPx / 2, gy - hPx + 6, wPx, hPx);
      ctx.restore();
    }

    // --- ground: fill below the profile + textured strip chunks ---
    // zStart must cover the whole visible width BEHIND the player
    // (anchor 0.35 * VIEW_M = 112 m) or the page background shows through.
    const zStart = Math.max(0, cam.z - 140);
    const zEnd = cam.z + C.VIEW_M + 50;
    ctx.beginPath();
    ctx.moveTo(screenX(cam, zStart, viewW), viewH + 20);
    for (let z = zStart; z <= zEnd; z += 8) {
      ctx.lineTo(screenX(cam, z, viewW), groundScreenY(state, cam, z, viewH));
    }
    ctx.lineTo(screenX(cam, zEnd, viewW), viewH + 20);
    ctx.closePath();
    ctx.fillStyle = zone.ground;
    ctx.fill();
    // dirt band along the top of the ground (the track surface)
    ctx.beginPath();
    ctx.moveTo(screenX(cam, zStart, viewW), groundScreenY(state, cam, zStart, viewH));
    for (let z = zStart; z <= zEnd; z += 8) {
      ctx.lineTo(screenX(cam, z, viewW), groundScreenY(state, cam, z, viewH));
    }
    for (let z = zEnd; z >= zStart; z -= 8) {
      ctx.lineTo(screenX(cam, z, viewW), groundScreenY(state, cam, z, viewH) + 56 * scale);
    }
    ctx.closePath();
    ctx.fillStyle = zone.dirt;
    ctx.fill();

    // slope-face texture: grass tufts / small rocks scattered below the
    // track line so the ground is not a flat empty field.
    const bushImg = ASSETS.bush, rockImg = ASSETS.rock;
    for (let z = Math.floor(zStart / 90) * 90; z < zEnd; z += 90) {
      const h = window.HOOF_RNG.hash(z);
      if (h > 0.55) continue;
      const x = screenX(cam, z + h * 40, viewW);
      const gy = groundScreenY(state, cam, z + h * 40, viewH);
      const img = h < 0.3 ? rockImg : bushImg;
      if (!img) continue;
      const hh = (h < 0.3 ? 34 : 40) * scale;
      const ww = hh * (img.width / img.height);
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.drawImage(img, x - ww / 2, gy + (26 + h * 70) * scale, ww, hh);
      ctx.restore();
    }

    // textured ground strip chunks (skip over gaps; bridge deck drawn instead)
    const strip = ASSETS.ground;
    if (strip) {
      const chunkM = 32;
      for (let z = zStart; z < zEnd; z += chunkM) {
        const seg = W.segAt(state.track, z);
        if (seg.gap) continue;
        const x0 = screenX(cam, z, viewW);
        const x1 = screenX(cam, z + chunkM, viewW);
        const y0 = groundScreenY(state, cam, z, viewH);
        const y1 = groundScreenY(state, cam, z + chunkM, viewH);
        const ang = Math.atan2(y1 - y0, x1 - x0);
        const stripH = 56 * scale;
        ctx.save();
        ctx.translate(x0, y0 - 8 * scale);
        ctx.rotate(ang);
        const sx = ((Math.floor(z / chunkM) % 4) * strip.width) / 4;
        ctx.drawImage(strip, sx, 0, strip.width / 4, strip.height, 0, 0, x1 - x0 + 2, stripH);
        ctx.restore();
      }
    }

    // bridge deck (3320..3580 m): wooden deck band along the ground line
    const bridgeImg = ASSETS.bridge;
    if (bridgeImg) {
      const bz0 = 166 * C.SEG_LEN, bz1 = 179 * C.SEG_LEN;
      if (bz1 > zStart && bz0 < zEnd) {
        const x0 = screenX(cam, Math.max(bz0, zStart), viewW);
        const x1 = screenX(cam, Math.min(bz1, zEnd), viewW);
        const y0 = groundScreenY(state, cam, Math.max(bz0, zStart), viewH);
        const y1 = groundScreenY(state, cam, Math.min(bz1, zEnd), viewH);
        const ang = Math.atan2(y1 - y0, x1 - x0);
        ctx.save();
        ctx.translate(x0, y0 - 14 * scale);
        ctx.rotate(ang);
        ctx.drawImage(bridgeImg, 0, 0, x1 - x0 + 2, 22 * scale);
        ctx.restore();
      }
    }

    // chasms: dark pits where the ground is cut out
    for (let i = 0; i < C.SEGMENTS; i++) {
      const s = state.track.segments[i];
      if (!s.gap) continue;
      const x0 = screenX(cam, s.z0, viewW);
      const x1 = screenX(cam, s.z0 + C.SEG_LEN, viewW);
      if (x1 < -50 || x0 > viewW + 50) continue;
      const y0 = groundScreenY(state, cam, s.z0, viewH);
      const y1 = groundScreenY(state, cam, s.z0 + C.SEG_LEN, viewH);
      ctx.save();
      const pitGrad = ctx.createLinearGradient(0, Math.min(y0, y1), 0, viewH + 20);
      pitGrad.addColorStop(0, '#4a2f16');
      pitGrad.addColorStop(0.25, '#241608');
      pitGrad.addColorStop(1, '#0e0702');
      ctx.fillStyle = pitGrad;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x1, viewH + 20);
      ctx.lineTo(x0, viewH + 20);
      ctx.closePath();
      ctx.fill();
      // cliff edges
      ctx.strokeStyle = '#4a2f16';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x0, y0); ctx.lineTo(x0, y0 + 30 * scale);
      ctx.moveTo(x1, y1); ctx.lineTo(x1, y1 + 30 * scale);
      ctx.stroke();
      ctx.restore();
    }

    // finish arch + checkered strip
    const archImg = ASSETS.arch;
    const fz = C.TRACK_LEN - 20;
    const fx = screenX(cam, fz, viewW);
    if (fx > -200 && fx < viewW + 200) {
      const fy = groundScreenY(state, cam, fz, viewH);
      if (archImg) {
        const ah = 260 * scale;
        const aw = ah * (archImg.width / archImg.height);
        ctx.drawImage(archImg, fx - aw / 2, fy - ah + 6, aw, ah);
      }
      // checkered ground strip at the finish
      const cw = 26 * ppm;
      for (let k = 0; k < 8; k++) {
        ctx.fillStyle = k % 2 === 0 ? '#111' : '#fff';
        ctx.fillRect(fx - cw / 2 + (k * cw) / 8, fy - 2, cw / 8, 8);
      }
    }

    // --- obstacles (visible window) ---
    for (let i = 0; i < C.SEGMENTS; i++) {
      const s = state.track.segments[i];
      if (!s.obstacle) continue;
      const ob = s.obstacle;
      const x = screenX(cam, ob.z, viewW);
      if (x < -160 || x > viewW + 160) continue;
      const gy = groundScreenY(state, cam, ob.z, viewH);
      drawObstacle(ctx, ob, x, gy, scale, ppm);
    }

    // --- horses (further first so nearer ones overlap) ---
    const ordered = interpRacers.slice().sort((a, b) => a.z - b.z);
    for (const r of ordered) {
      const x = screenX(cam, r.z, viewW);
      if (x < -260 || x > viewW + 260) continue;
      const gy = groundScreenY(state, cam, r.z, viewH);
      const hoofY = gy - r.y * es;
      const hPx = (r.isPlayer ? C.PLAYER_HORSE_H : C.AI_HORSE_H) * scale;
      drawHorse(ctx, r, x, hoofY, hPx, { showTags: true });
    }

    // --- particles ---
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife) * 0.5;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    // --- red edge flash on hit ---
    if (flash > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.5, flash);
      ctx.strokeStyle = '#ff2e1e';
      ctx.lineWidth = 14;
      ctx.strokeRect(4, 4, viewW - 8, viewH - 8);
      ctx.restore();
    }
  }

  // Minimap on a small canvas: track elevation profile + zone bands + dots.
  function drawMinimap(canvas, state) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const prof = W.trackProfile(state.track);
    ctx.fillStyle = 'rgba(12,10,8,0.55)';
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 6);
    ctx.fill();
    // zone bands
    for (const zr of prof.zoneRanges) {
      ctx.fillStyle = zr.color;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(zr.from * w, 0, (zr.to - zr.from) * w, h);
    }
    ctx.globalAlpha = 1;
    // profile line
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    prof.points.forEach((p, i) => {
      const x = 4 + p.x * (w - 8);
      const y = 4 + p.y * (h - 8);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    // finish flag
    ctx.fillStyle = '#fff';
    ctx.fillRect(w - 6, 4, 3, 10);
    // dots
    for (const r of state.racers) {
      const x = 4 + (r.z / C.TRACK_LEN) * (w - 8);
      const zi = Math.max(0, Math.min(prof.points.length - 1, Math.floor((r.z / C.TRACK_LEN) * (prof.points.length - 1))));
      const y = 4 + prof.points[zi].y * (h - 8);
      ctx.beginPath();
      ctx.arc(x, y, r.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = r.isPlayer ? '#ffd23e' : r.horse.color;
      ctx.fill();
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  return { loadAssets, assetsReady, ASSETS, makeCamera, lerpCam, render, drawMinimap, screenX, groundScreenY, pxPerM };
})();
