<p align="center"><img src="ekstensi/floaty.svg" width="96" height="96" alt="Logo Floaty"></p>
<h1 align="center">Floaty</h1>
<p align="center">Video yang tetap mengapung sambil kamu bekerja.</p>

<p align="center"><img src="gambar/pemutar.png" width="640" alt="Pemutar Floaty dengan satu bar kontrol di bawah video dan subtitle di atasnya"></p>

Floaty adalah ekstensi Picture-in-Picture untuk browser Chromium. Video apa pun bisa dipindah ke jendela kecil yang selalu di atas, lengkap dengan garis waktu, subtitle, volume, kecepatan, dan mode khusus untuk Reels dan Shorts.

**[Unduh versi terbaru](https://github.com/rdhrhmtllah/floaty/releases/latest)** · [Cara pakai lengkap](CARA-PAKAI.md)

## Yang bisa dilakukan

- **Satu bar untuk semua kontrol.** Muncul saat kursor bergerak, hilang saat kamu menonton. Pengaturan terbuka dari bar yang sama.
- **Subtitle ikut ke jendela kecil**, baik subtitle bawaan video maupun yang digambar situsnya. Ukuran, posisi, latar, dan waktunya bisa diatur.
- **Auto-PiP.** Pindah tab, video langsung mengapung. Kembali ke tab, video pulang ke tempatnya.
- **Reels, Shorts, dan TikTok** tanpa membuka tabnya: ganti video, suka, simpan, salin link, auto-scroll, lewati iklan, dan batas menonton.
- **Lanjut dari posisi terakhir**, episode berikutnya, ulang A–B, timer tidur, penguat suara sampai 300%, dan screenshot.
- **Diingat per situs:** lebar jendela, kecepatan, volume, dan subtitle.

<p align="center">
  <img src="gambar/reels.png" width="300" alt="Mode Reels dengan tombol suka, simpan, salin link, dan auto-scroll">
  <img src="gambar/reels-panel.png" width="300" alt="Panel pengaturan Reels: auto-scroll, ulang, durasi maksimal, lewati iklan, dan batas menonton">
</p>

## Pasang

### 1. Ekstensi

1. Unduh `Floaty-1.18.0.zip` dari [halaman rilis](https://github.com/rdhrhmtllah/floaty/releases/latest), lalu ekstrak ke folder tetap. Jangan hapus foldernya setelah dipasang.
2. Buka `chrome://extensions` (di Brave: `brave://extensions`) dan nyalakan **Developer mode**.
3. Klik **Load unpacked**, lalu pilih folder `ekstensi`.
4. Muat ulang tab video yang sudah terbuka.

### 2. Helper Windows (opsional)

Helper menambah hal yang tidak bisa dilakukan ekstensi: menyembunyikan bar jendela, menggeser jendela dari bagian mana pun, layar penuh di jendela yang sama, transparan, tembus klik, dan shortcut dari aplikasi lain.

1. Buka folder `helper`, lalu klik dua kali **Pasang Helper.cmd**. Tidak perlu akses administrator.
2. Muat ulang ekstensi Floaty di halaman ekstensi.

Helper menyala sendiri saat PiP dibuka. Program ini belum ditandatangani secara digital, jadi Windows SmartScreen mungkin memberi peringatan. Kodenya ada di [`helper/FloatyHelper.cs`](helper/FloatyHelper.cs) dan bisa kamu bangun sendiri. Untuk melepasnya, jalankan **Copot Helper.cmd**.

## Mulai cepat

Arahkan kursor ke video dan klik ikon PiP di sisi kanannya, atau tekan **Alt+Shift+P**.

| Di jendela PiP | Hasil |
|---|---|
| Klik sekali | Munculkan atau sembunyikan kontrol |
| Klik dua kali | Layar penuh (perlu helper) |
| Tahan klik | Putar 2× selama ditahan |
| Tarik gambar | Pindahkan jendela (perlu helper) |
| **Spasi** | Putar atau jeda |
| **←** / **→** | Mundur atau maju |
| **↑** / **↓** | Volume, atau ganti video di Reels |

Semua tombol dan fitur dijelaskan di [cara pakai lengkap](CARA-PAKAI.md).

<p align="center"><img src="gambar/pengaturan.png" width="720" alt="Halaman pengaturan Floaty"></p>

## Browser

| Browser | Ekstensi | Helper Windows |
|---|---|---|
| Chrome, Brave, Dia, Noe | Ya | Ya |
| Browser Chromium lain | Mungkin jalan, belum diuji | Tidak |

Diuji di Chrome 159 dan Noe; pakai browser versi terbaru. Auto-PiP bergantung pada dukungan browser; halaman Pengaturan menunjukkan statusnya.

## Batasan

- Video berproteksi DRM hanya bisa memakai PiP bawaan browser.
- Auto-PiP tidak berlaku untuk video di dalam iframe.
- Volume rata dan penguat suara tidak bisa dipakai di situs yang mengunci suaranya, misalnya TikTok.

## Privasi

Floaty berjalan sepenuhnya di komputermu. Tidak ada server, pelacakan, atau pengiriman data. Setelan, riwayat reels, dan posisi menonton hanya disimpan di browser dan bisa dihapus dari halaman Pengaturan.

## Untuk pengembang

JavaScript murni tanpa proses build, ditambah satu file C#.

```
ekstensi/   ekstensi Chrome (Manifest V3)
helper/     helper Windows, pemasang, dan pencopot
rilis.ps1   membangun helper dan membuat dist/Floaty-<versi>.zip
```

Membuat paket rilis cukup dengan Windows bawaan (.NET Framework 4):

```powershell
powershell -ExecutionPolicy Bypass -File rilis.ps1
```

`key` di `manifest.json` adalah kunci publik supaya ID ekstensi sama di semua komputer. Helper hanya menerima ID itu, jadi jangan diubah.
