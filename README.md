# 🌋 MERAPI CROSSING — Jembatan Bambu di Atas Lava

[![make.fun bounty](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/AsepXy10/merapi-crossing/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/AsepXy10/merapi-crossing/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

**Build a bamboo bridge over a lava ravine and drive the supply truck across before the volcano blows.**

Di lereng Gunung Merapi, sebuah desa di seberang jurang lava menunggu kiriman beras.
Kamu yang membangun jalannya: seret bambu, tali, dan papan dari jangkar ke jangkar,
lalu kemudikan truk bantuan melewati jembatanmu sendiri — sementara Merapi bergemuruh
di belakangmu.

## Cara main

- **Bangun** — pilih Bambu / Tali / Papan di toolbar, lalu **seret mouse** dari satu
  titik ke titik lain. Bambu kaku dan patah kalau terlalu tegang (warnanya berubah
  hijau → kuning → merah), tali hanya menahan tarikan, papan jadi pijakan rata
  untuk roda truk. Jangkar hanya bisa ditancapkan di batu tebing.
- **Drive** — tekan **DRIVE** atau **Spasi**. Kemudikan dengan **A / D** (atau ← / →),
  rem dengan **S**. Truk harus sampai ke bendera merah di tebing seberang.
- **GEMPA** — tombol **G** mengguncang seluruh jembatan. Uji kestabilannya sebelum
  truk lewat… atau sesudah, kalau kamu berani.
- **Mode Bebas** — tanpa anggaran, tanpa truk: lempar peti, bola, dan tong ke jurang,
  bangun apa saja, gempa sesukamu. Ini sandbox-nya.
- **Kalah** kalau truk terbakar di lava atau jatuh ke jurang. **Menang** kalau truk
  sampai — bintang 1–3 tergantung kecepatan dan hematnya bambumu.

## Level

1. **Jurang Kecil** — 40 bambu, truk ringan, tanpa gempa.
2. **Jurang Lava** — 32 bambu, truk berat, gempa mengguncang di tengah penyeberangan.
3. **Jalur Panas** — 32 bambu, dua truk harus menyeberang bergantian.

## Fisika

Engine verlet 2D yang ditulis dari nol (`game/src/physics.js`): titik + constraint
jarak, gravitasi, tabrakan lingkaran-vs-segmen, balok yang patah saat regangan
melewati batas, tali yang hanya bekerja saat tegang. Truknya sendiri adalah
sasis verlet dengan dua roda bermotor. Tidak ada library fisika, tidak ada aset
eksternal — semua gambar dan suara dibuat prosedural di kode.

## Jalankan

```sh
node serve.ts        # http://localhost:8080/
```

## Struktur

- `game/index.html` — halaman + canvas + toolbar DOM
- `game/src/random.js` — RNG berseed + noise untuk dekorasi deterministik
- `game/src/physics.js` — engine verlet: titik, constraint, tabrakan, patah
- `game/src/terrain.js` — jurang, lava, Merapi, definisi level
- `game/src/parts.js` — bagian yang bisa dibangun + mainan sandbox
- `game/src/truck.js` — truk bantuan (sasis + roda bermotor)
- `game/src/render.js` — semua gambar canvas
- `game/src/audio.js` — suara prosedural WebAudio
- `game/src/input.js` — mouse bangun + keyboard kemudi
- `game/src/ui.js` — HUD, toolbar, layar judul/menang/kalah
- `game/src/stage.js` — staging screenshot (`?shot=…`)
- `game/src/main.js` — loop, mode, alur level
- `main.ts` — entrypoint: salin game + screenshot, tulis `dossier.json`
