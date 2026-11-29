# Bubble Telemetry Dashboard

Dashboard analisis statistik & pelacakan spin lokal untuk permainan roda 13-slot (`1-12` + `piala` / `piala pecah`), dibangun dengan **Next.js 16**, **React 19**, **Tailwind CSS v4**, **HeroUI v3**, **Solar Icons**, dan engine chart `@visx/*` + `motion`.

## Fitur Utama

- **Fixed-Share Hedge Ensemble v4.3 (7 Expert Online)**:
  - `Uniform Prior (1/13)` (jangkar deteksi meja acak)
  - `Wheel-Sector Kernel` (klaster tetangga melingkar roda 13-slot)
  - `Hawkes-v2 & Pecah Echo` (repeat lag-1, tetangga `+/-1`, lag-2 echo, serta follow-through `pecah_*`)
  - `Short-Burst (12 Spin)` (jendela keras 12 spin terakhir)
  - `Bayes Global (+Pecah)` & `EWMA Medium (gamma 0.95)`
  - `Markov-1 Smoothed`
- **Piala = Selalu Pasang (6 Slot)**: Mode default menghitung slot `piala` (termasuk `pecah_*`) sebagai menang hijau (`+6 unit` pada payout `12x`, impas `50.0%`).
- **Dual-Skill Auto-Skip Gate & Saran Pindah Room**: Menahan bet otomatis saat meja terdeteksi acak datar (`Uniform >= 15.7%` atau `Dual-Skill <= 0%`) atau saat fase panas berakhir (`Page-Hinkley Drift` / 3 miss beruntun).
- **Persistensi CSV Langsung**: Setiap spin yang dicatat lewat input teks, keypad 1-klik, atau modal *Paste Spin* langsung tersimpan ke file `*.csv` di folder root repository.

## Struktur Folder

- `dashboard/` — Aplikasi web Next.js (UI, API routes CSV, dan engine statistik `lib/stats.ts`)
- `*.csv` — Riwayat spin per room
- `main.md` — Catatan aturan dasar game 13-slot

## Menjalankan Secara Lokal

```bash
cd dashboard
npm install
npm run build
npm start
```

Atau mode pengembangan:

```bash
cd dashboard
npm run dev
```

Buka `http://127.0.0.1:4173` di browser.
