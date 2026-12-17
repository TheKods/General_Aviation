# Squadron Boldface Suite (OPS V3.0)

**Military Squadron Briefing Edition** — Platform evaluasi, latihan hafalan Bold Face, uji refleks prosedur darurat, dan analitik kesiapan kru penerbangan berbasis dokumen resmi *Aircraft Flight Manual* (AFM) & *Flight Checklist* untuk **8 armada pesawat** (479 soal terverifikasi).

## Apa yang Baru di V3.0 (Military Squadron Briefing)
- **Identitas Visual Baru (Military Squadron Briefing):** Palet taktis Slate/Olive/Amber dengan tipografi `Chakra Petch` + `Plus Jakarta Sans` + `JetBrains Mono`, ikon vektor SVG bersih, mode siang (*Daylight Briefing*), dan format cetak formal (`@media print`).
- **Flashcard & Spaced Repetition (SRS):** Kartu hafalan interaktif dengan sistem Leitner Box (Box 0–4) dan shortcut keyboard (`Space`, `1–4`).
- **Emergency Speed Drill (Reflex Timer):** Latihan berwaktu cepat (8–20 detik/soal) dengan streak counter, penilaian unit-aware otomatis, dan pencatatan titik lemah.
- **Squadron Readiness & Weak-Spot Radar:** Indeks kesiapan operasional per armada, grafik tren 10 sesi terakhir, dan antrean titik lemah dengan 1-klik latihan ulang.
- **Command Palette (`Ctrl+K`):** Pencarian cepat lintas armada, mode latihan, dan seluruh 479 soal AFM.
- **Profil Penerbang, Pengaturan & Backup JSON:** Auto-isi identitas kru ke Lembar Bold Face & Sertifikat Evaluasi Cetak, pengaturan Passing Score (70%–100%), Tactical Audio Tone (Web Audio API), dan Ekspor/Impor Backup JSON.
- **Offline PWA:** Dilengkapi `manifest.json` dan `sw.js` agar bisa dipakai 100% offline di hanggar atau saat standby.
- **Perbaikan Data:** Melengkapi deskripsi armada `BO-105` dan menyelaraskan jumlah soal `SIKORSKY S-300C` (21 soal).

## 8 Armada Pesawat
| No | Armada | Kategori | Jumlah Soal |
|---:|---|---|---:|
| 1 | AH-64E APACHE | Helikopter Tempur | 76 |
| 2 | ANKA MALE UAV | MALE UAV | 132 |
| 3 | BELL 412 EP | Helikopter Utilitas | 122 |
| 4 | BO-105 | Helikopter Scout | 79 |
| 5 | CASA 212-200 | Sayap Tetap | 9 (Multi-Item) |
| 6 | FENNEC AS550 | Helikopter Serbu Ringan | 15 (Multi-Item) |
| 7 | MI-17V5 | Helikopter Angkut Berat | 25 |
| 8 | SIKORSKY S-300C | Helikopter Latih | 21 |

## Menjalankan Lokal & Pengujian
```bash
# Jalankan server lokal
npm start

# Jalankan seluruh automated test suite
npm test
```

## Deploy ke GitHub Pages
Workflow `.github/workflows/deploy.yml` otomatis menjalankan `npm test` dan men-deploy ke GitHub Pages setiap push ke branch `main`.
