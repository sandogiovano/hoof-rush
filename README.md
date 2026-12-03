# HOOF RUSH: DOWNHILL DERBY

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/sandogiovano/hoof-rush/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/sandogiovano/hoof-rush/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Balap kuda menuruni **WILD MOUNTAIN** — 6.000 m, 4 zona, 1 pemain vs 3 AI.
Side-view 2D, fully offline, tanpa network.

> Entry untuk bounty make.fun **"Make the best racing game"**
> (`best-racing-game-20261202-2000`).

## Main

Buka `game/index.html` di browser desktop (atau jalankan `node serve.ts`
lalu buka http://localhost:8080).

## Kontrol

| Tombol | Aksi |
|---|---|
| **W / ↑ (tahan)** atau tombol **TAHAN GAS** | Gas — kuda HANYA jalan saat gas ditekan; lepas = berhenti total |
| **Space** | Lompat (batu, batang kayu, pagar, jurang) |
| **Shift** | Sprint (pakai stamina) |
| **E** | Ability kuda |
| **P / Esc** | Jeda |
| **R** | Restart |
| **M** | Mute |

## Kuda

| Kuda | Stat (SPD/ACC/STA/HDL) | Ability |
|---|---|---|
| **SI CEPAT** | 5/4/2/3 | REDLINE BURST — kecepatan + akselerasi maks sementara |
| **SI TANGGUH** | 3/2/5/3 | IRON WILL — tabrakan hampir tidak mengurangi kecepatan (4 dtk) |
| **SI GESIT** | 3/4/2/5 | FLASH STEP — dash cepat ke depan |
| **SI MANTEP** | 4/4/4/4 | PERFECT RHYTHM — 5 dtk gallop mulus = boost 4 dtk |

## Lintasan — WILD MOUNTAIN (6.000 m)

1. **GREEN VALLEY** (0–1.500 m) — lembah hijau, pemanasan
2. **DARK FOREST** (1.500–3.000 m) — hutan gelap, rintangan rapat
3. **ROCKY CANYON** (3.000–4.500 m) — ngarai batu, jembatan kayu (3.320–3.580 m), jurang (3.640 m)
4. **FINAL DESCENT** (4.500–6.000 m) — turunan akhir keemasan, ramp besar (5.700 m), arch finis

Berlari tepat di belakang lawan mengisi meter **Draft** — kalau penuh,
kecepatan +12%.

## Kesulitan AI

- **Mudah** — AI jelas lebih lambat (~143–150 dtk), mudah dimenangkan
- **Normal** — kompetitif
- **Sulit** — menantang, harus main bersih

Bot terampil finis 102–113 dtk (target 90–120 dtk).

## Teknologi

- HTML5 Canvas + file JS biasa (`game/src/`), aset gambar lokal (`game/assets/`)
- Sim fixed timestep 120 Hz + interpolasi render, kamera follow lerp
- Audio WebAudio sintetis (tidak ada file audio)
- Debug hook: `window.__HOOF__` (state, racers, `start()`, `drive()`, `runRace()`)

## Tes

```sh
node tests/hoof-test.js          # 20 self-test logika (Node)
python tests/playtest-v4.py      # headless playtest 3 viewport + full race
```

CI (`.github/workflows/ci.yml`) menjalankan keduanya di setiap push/PR.

## Lisensi

MIT — lihat `LICENSE`.

<sub>Entered on [make.fun](https://make.fun/?ref=sando-giovano)</sub>
