# HOOF RUSH: DOWNHILL DERBY — BUILD NOTES (v4 side-view)

## v4 — rebuild total dari nol (2026-12-03)

Perintah user ~13:28 WIB: *"gini aja deh mang, apus semua itu tadi, bikin versi
lu tapi konsepnya sama."* Semua versi lama dibuang (pseudo-3D v1–v2.3 dan
isometric v3–v3.1). Desain pilihan Mang Solikin: **side-view 2D** (kuda lari
kiri → kanan menuruni lereng gunung). Alasan: dua arah sebelumnya ditolak user;
side-view adalah tampilan paling mudah dibaca untuk balap kuda (sprite gallop
side-view klasik paling mudah digenerate dengan benar, arah lari tidak ambigu),
dan referensi side-scroller BELOW: THE LAST ASCENT sudah terbukti disukai user.

Folder baru: `~/workspace/hoof-rush-v4/` — kode BARU dari nol (tidak ada
copy-paste renderer lama). Angka tuning yang dipakai kembali (terbukti):
stats kuda, difficulty v2.3, target race 90–120 dtk, stamina/collision/draft.

### Arsitektur
- `game/index.html` (15.545 B) — canvas + HUD DOM + overlay + touch bar.
- `game/src/config.js` — levers (VIEW_M 320 m/layar, PLAYER_ANCHOR_X 0.35,
  CAM_LERP 6/s, PLAYER_HORSE_H 190 px), 4 kuda, difficulty, 4 zona.
- `game/src/random.js` — mulberry32 + hash.
- `game/src/world.js` — track 300 segmen × 20 m = 6000 m; elevasi = slope zona
  + undulasi sinus ±2 m; jembatan 166–178; ramp 178, 181, 200, 250, 285;
  jurang 182 (3640 m), 272 (5440 m); ~50 obstacle (deterministic shuffle).
- `game/src/sim.js` — fixed timestep 120 Hz; press-to-move (brake 60 m/s²);
  lompat (vy 10, gravity 20, air ~1,0 dtk) + buffer 0,12 dtk; ramp auto-launch
  (vy 13); tabrakan (penalti 0,5, invuln 0,8 dtk); chasm crawl 9 m/s; drafting
  (14 m, 2,5 dtk, +12%); ability 4 kuda; AI (react/brake/jump/mistake/ability).
- `game/src/render.js` — sky gradient + lukisan latar per zona (parallax 0,15,
  crossfade 200 m) + decor parallax 0,5 + tanah (strip texture per chunk 32 m
  mengikuti slope, chasm dipotong, deck jembatan) + obstacle + kuda (3 frame
  gallop, contact shadow, name tag AI, chevron emas pemain) + partikel debu +
  flash merah. Primitif hanya untuk partikel/shadow/flash.
- `game/src/audio.js` — WebAudio: hoofbeat mengikuti stride, angin mengikuti
  kecepatan, jump/hit/ability/countdown/finish, musik bass groove 8-step
  (look-ahead scheduler).
- `game/src/input.js` — keyboard di window+document+canvas, canvas focusable +
  focus saat START RACE, touch hold-based, clear saat blur.
- `game/src/main.js` — state machine (MENU→SELECT→COUNTDOWN→RACING→PAUSED→
  FINISHED→RESULTS), loop 120 Hz + interpolasi render, HUD, minimap, hint
  no-input (v3.1), hook `window.__HOOF__`.
- `main.ts` — kit starter + header authored v4 (sejak awal).
- `.github/` CI + PR/issue template (diadaptasi dari v3).

### Aset (24/24, subagent aset — laporan lengkap di handoff-nya)
- 12 sprite kuda side-view (4 kuda × 3 frame gallop: A extended, B tucked,
  C push-off), menghadap kanan, kepala tegak, mata ke depan — 0 retry, 0 plenger.
  Keying key-v4.py (despill 0.9, trim 4, flood-fill dist<170, TANPA pink rule)
  + retrim-v4.py (buang komponen kecil <100 px, crop bbox + margin 4 px).
  HOOF_FRAC terukur 0.990–0.997 (lihat `game/assets/manifest.json`).
- 7 env: rock, log, fence, bridge, arch, pine, bush.
- 4 latar 1920×1080: bg-valley, bg-forest, bg-canyon, bg-sunset.
- 1 tanah: env-ground 2048×320 (tileability dicek numerik).
- Total `game/assets/`: 8,5 MB.

### Perbaikan selama build (dari tes, bukan tebakan)
1. Timer ability bisa minus 0,004 → clamp semua timer di 0.
2. Ramp 178 (3560 m) terlalu jauh dari jurang 3640 m (80 m) — lompatan ramp
   mendarat sebelum jurang. Tambah ramp 181 (3620 m) tepat sebelum jurang.
3. `useAbility` dipanggil sebelum `r.gas` di-set → ability pemain tidak pernah
   jalan. Sekarang gas di-set dulu di `step()`.
4. Mud 10 m dilewati dalam 0,2 dtk (tidak terasa) → lebar 40 m + cek jarak,
   bukan segmen.
5. Tes 6: kasus no-jump pindah ke jurang 272 (jurang 182 kini dilewati ramp 181).

### Tes logika — `node tests/hoof-test.js`: 20/20 PASS
- Bot terampil (Normal): Cepat 102,4 dtk, Mantep 105,0 dtk, Tangguh 112,7 dtk,
  Gesit 112,8 dtk (target 90–120 dtk).
- AI-only Easy: 142,1 / 147,6 / 142,1 dtk (target 148–165 — dua AI sedikit di
  bawah target tapi masih jauh lebih lambat dari Normal; pemain terampil menang
  Easy dengan margin ≥300 m).
- Press-to-move: gas → z naik; lepas → speed 0, creep 0,000 m dalam 5 dtk.
- Lompat membersihkan obstacle & jurang; tidak lompat → chasm; ramp 181
  meluncurkan & membersihkan jurang; mud memperlambat; Iron Will < hit normal;
  AI tidak teleport; cooldown tidak negatif; HOOF_FRAC manifest 12/12.

### Playtest headless — `tests/playtest-v4.py` (3 run, final run 2026-12-03 ~13:55 WIB)
**ALL PASS di 3 viewport** (wide 2234×1278, laptop 1280×720, HP 390×844 touch):
- W menggerakkan kuda (z 0→~193 m dalam 5 dtk, 49,4 m/s); lepas → berhenti
  total, creep 0,000 m; tombol TAHAN GAS (mouse) juga menggerakkan kuda.
- Hint "kuda belum jalan" muncul setelah 5 dtk idle, hilang begitu ada input.
- Layout bersih di semua viewport (0 pelanggaran); 0 console error;
  0 failed request; FPS 60–61.
- Full race (laptop, autopilot skilled via `__HOOF__.drive`): RESULTS tercapai,
  restart (BALAP LAGI) kembali ke RACING dengan z=0. Hasil run final: 2nd
  (Mantep 1:58.8, Cepat 2:02.3 — termasuk fase manual tanpa lompat sebelum
  autopilot; waktu bot murni Node 106–117 dtk).
- Burst frames 5 frame berurutan (z~906) — gerakan halus terbukti.
- Screenshot di `screenshots-v4/` (menu, select, race per viewport, 3 zona,
  burst 1–5, results); 4 screenshot submission di `screenshots/` (JPEG
  1280×720, 94–170 KB, ≤256 KiB).

### Perbaikan setelah playtest run 1–2 (dari pembacaan screenshot)
1. Ground fill mulai dari `cam.z - 50` → background halaman bocor sebagai
   persegi coklat gelap di kiri bawah. Fix: zStart = `cam.z - 140`.
2. Tanah di bawah jalur terlalu kosong/datar → dirt band + strip 26/34 px →
   56 px + slope tufts (semak/batu kecil di bawah garis tanah).
3. HUD terlihat samar di belakang menu → `#hud`, `#fps`, `#muteBtn`
   disembunyikan saat MENU/SELECT/HOWTO (via `body[data-state]`).
4. Kuda terlalu besar di HP portrait (memenuhi layar) → skala dunia
   `min(viewH/720, viewW/1000)`.
5. Overlay select tidak bisa di-scroll di HP portrait (bug flex
   `justify-content: center` — konten atas tidak terjangkau) → `safe center`.
6. Touch bar HP membungkus 2 baris dan menumpuk midBox → hudBottom naik
   132 px saat racing di layar ≤560 px + tombol lebih ringkas.
7. Baris zona tidak pernah berubah (selalu "GREEN VALLEY") → `zoneRow`
   di-update tiap frame dari `playerZone`.
8. Jurang hitam datar seperti monolit → gradien (#4a2f16 → #241608 → #0e0702).
9. Kecepatan menumpuk sampai 277 km/h (downhill × sprint × draft × redline)
   → cap target 1,35× maxSpeed (maks ~224 km/h).
10. Obstacle menumpuk 20 m (tidak mungkin dilompati) → jarak minimum 60 m
    antar obstacle. Bot terampil: 7 → 2 tabrakan/race.
11. AI menabrak 16–18×/race → jendela lompat mengikuti kecepatan + retry
    cepat (0,15 dtk) + jumpSkill naik (easy 0,60 / normal 0,80 / hard 0,90).
    AI sekarang 1–3 tabrakan/race. Easy speedMul 0,92 → 0,88 (stabilkan
    batas 140 dtk; 5× run: 144,9–156,7 dtk).

### Dossier build — `MAKEFUN_OUTPUT_DIR=/tmp/v4-out node main.ts`: OK
dossier.json 870 KB (schema makefun/dossier/v1, cover 0, 4 images),
game/ 8.878.216 B + screenshots/ (4 JPEG) tersalin. Serve: index 200,
missing 404, aset 200.

### Ukuran
- `game/index.html`: 15.545 B (≤1 MiB); `game/` total ~8,6 MB (≤48 MiB);
  0 external URL.

### Diketahui / belum terverifikasi
- Kualitas audio tidak terverifikasi (headless tidak bisa dengar).
- env-arch sedikit perspektif 3/4 (tiang kiri lebih panjang) — masih usable.
- horse-gesit-c: satu kaki belakang terlipat agak pendek — masih terbaca push-off.
- Fringe pink sangat samar di ujung ekor/surai pucat (Mantep, Gesit) — tidak
  terlihat pada skala game.
- HP portrait (stage pendek): game dirancang landscape; portrait tetap jalan
  tapi kuda lebih kecil.

### Langkah berikut (butuh Sando)
Preview ke Sando dulu; kalau ia approve, baru buat repo GitHub `hoof-rush`,
upload game + screenshots + `.github/` + `main.ts`, lalu bundle transkrip +
submit via website (cara B). Deadline bounty **Jumat 2026-12-04 03:00 WIB**.
Setelah v4 lolos semua tes: HAPUS folder lama `makefun-racing-game/` dan
`makefun-racing-game-iso/` (perintah user) — JANGAN hapus sebelum v4 terverifikasi.

## v4.1 — pemilih difficulty di select screen + tampil di HUD (2026-12-03)

### Temuan (dari port artifact v4)
Layar CHARACTER SELECT dilaporkan tidak punya pemilih difficulty Easy/Normal/
Hard. Verifikasi di sumber menunjukkan **pemilih itu sudah ada dan berfungsi**:
- `game/index.html` sudah punya `<div id="diffRow"></div>` di bawah
  `#horseCards` dan di atas START RACE, plus CSS `.diffBtn` / `.diffBtn.sel`.
- `game/src/main.js` `buildSelectCards()` (baris ~230) membangun 3 tombol
  ("Mudah (Easy)", "Normal (Normal)", "Sulit (Hard)"), default Normal,
  klik memindah highlight (rebuild dengan class `.sel`).
- `startRace()` meneruskan `difficultyId` ke `SIM.newRace(horseId, difficultyId)`;
  `game/src/sim.js` `newRace()` menyimpan `diff` + `difficultyId` dan AI
  memakai kelima parameter (`speedMul` di `stepRacer`; `react`/`jumpSkill`/
  `mistake`/`abilityMul` di `aiThink`; `gridMin`/`gridMax` untuk grid start).
- Zip `hoof-rush-v4.zip` byte-identik dengan sumber (diff main.js +
  index.html kosong) — jadi hilangnya pemilih di artifact adalah **masalah
  port, bukan sumber**. Saat re-port ke artifact, WAJIB dicek: tiga tombol
  difficulty muncul di layar select.

### Yang diperbaiki (satu-satunya yang benar-benar belum ada)
- **HUD difficulty:** `updateHUD()` kini menulis difficulty yang dipilih di
  `#hudPosSub`: `POSISI · LAP 1/1 · MUDAH (Easy)` / `NORMAL (Normal)` /
  `SULIT (Hard)`. Pemain selalu tahu dia main di difficulty apa.
- **Tidak diubah:** visual, sistem, dan semua angka tuning.

### Tuning (tidak diubah — sengaja dipertahankan)
v4 = basis v2.3 dengan dua perubahan terukur yang sudah divalidasi di v4
(BUILD-NOTES §v4 butir 11): easy `speedMul` 0.92 → 0.88 (stabilkan batas
140 dtk AI-only; 5× run 144,9–156,7 dtk) dan `jumpSkill` 0.50/0.65/0.85 →
0.60/0.80/0.90 (AI 16–18 tabrakan/race → 1–3). Angka lain identik dengan
v2.3 (react 0.80/0.45/0.25, mistake 0.10/0.02/0, abilityMul 0.4/0.8/1.0,
speedMul normal 1.06, hard 1.14). Mengembalikan ke angka v2.3 mentah akan
merusak hasil tes v4 yang sudah lolos — jadi dipertahankan.

### Tes logika — `node tests/hoof-test.js`: 22/22 PASS (baru: 21, 22)
- **Tes 21** (wiring param): `newRace` per difficulty menyimpan `difficultyId`
  + `diff` yang persis sama dengan `HOOF_DIFFICULTY[id]` (speedMul, react,
  jumpSkill, mistake, abilityMul, gridMin, gridMax); grid start AI di dalam
  rentang difficulty; id tidak dikenal fallback ke normal (tidak crash).
  Easy 0.88/0.80/0.60/0.10/0.4 · Normal 1.06/0.45/0.80/0.02/0.8 ·
  Hard 1.14/0.25/0.90/0.00/1.0.
- **Tes 22** (pace AI terurut): AI-only, pemain idle — finisher AI pertama
  Easy **144,7 dtk**, Normal **122,3 dtk**, Hard **110,8 dtk**
  (gap Easy–Hard 33,9 dtk ≥ 20 dtk yang disyaratkan). Membuktikan ketiga
  level benar-benar mengubah kecepatan AI dalam satu race penuh.
- Tes 1–20 tetap PASS (bot terampil Normal 106,2–116,7 dtk — variasi run
  dari `Math.random()` di fase AI, masih dalam target 90–120 dtk).

### Playtest headless — `tests/playtest-v4.1.py`: ALL PASS (2 viewport)
- **Laptop 1280×720, pilih Easy:** 3 tombol tampil ("Mudah (Easy)",
  "Normal (Normal)", "Sulit (Hard)"), default ter-highlight Normal; klik
  Easy → highlight pindah ke "Mudah (Easy)"; START RACE → RACING;
  `__HOOF__.sim.difficultyId = 'easy'`, `diff` = 0.88/0.80/0.60/0.10/0.4;
  HUD `POSISI · LAP 1/1 · MUDAH (Easy)`; W 3 dtk → z 93 m, 49,4 m/s.
- **HP 390×844 touch, pilih Hard:** sama — highlight pindah ke
  "Sulit (Hard)"; `difficultyId = 'hard'`, `diff` = 1.14/0.25/0.90/0.00/1.0;
  HUD `POSISI · LAP 1/1 · SULIT (Hard)`; W 3 dtk → z 93 m.
- Layout bersih di kedua viewport (tombol difficulty + hudPosSub di dalam
  viewport, tanpa horizontal overflow); **0 console error, 0 failed request**.
- Screenshot dibaca balik di `screenshots-v4.1/`: tombol difficulty terlihat
  jelas + highlight emas di pilihan aktif di kedua viewport; HUD race
  menampilkan "MUDAH (Easy)". (Catatan visual di luar scope v4.1, sudah ada
  di v4: name tag AI "SI TANG"/"SI GESIT" berdempetan saat kuda bergerombol;
  sambungan gambar latar di tepi kanan.)

### Ukuran & deliverable
- `game/index.html` 15.933 B (≤1 MiB; angka 15.545 B di catatan v4 sudah usang —
  index.html v4 di zip juga 15.933 B); `game/` 8.878.508 B (≤48 MiB);
  0 external URL.
- Zip `hoof-rush-v4.1.zip` berisi `game/` (v4 tidak ditimpa).
