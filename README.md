<p align="center"><img src="ekstensi/floaty.svg" width="96" height="96" alt="Logo Floaty"></p>
<h1 align="center">Floaty</h1>
<p align="center">Ekstensi PiP buat yang suka nonton sambil ngerjain hal lain.</p>

<p align="center"><img src="gambar/pemutar.png" width="640" alt="Tampilan pemutar Floaty"></p>

PiP bawaan browser itu tombolnya sedikit dan subtitlenya sering ketinggalan di tab. Di Floaty, subtitle ikut, videonya bisa digeser maju mundur, kecepatan dan volume bisa diatur, dan jendelanya bisa ditaruh di mana aja. Buat nonton Reels atau Shorts juga bisa, tabnya nggak perlu dibuka-buka lagi.

## Cara pasang

Buka PowerShell, tempel ini, Enter:

```powershell
irm https://raw.githubusercontent.com/rdhrhmtllah/floaty/main/install.ps1 | iex
```

Habis itu tinggal kenalkan ke browser. Sekali aja kok:

1. Buka `chrome://extensions` (kalau Brave, `brave://extensions`)
2. Nyalakan **Developer mode**
3. Klik **Load unpacked**, tempel alamat foldernya (sudah otomatis tersalin), pilih

Langkah terakhir ini memang harus manual, soalnya Chrome nggak ngizinin ekstensi dari luar Web Store masuk sendiri.

Kalau ada versi baru, jalankan perintah yang sama lagi, lalu klik tombol muat ulang di kartu Floaty.

<details>
<summary>Mau pasang manual aja?</summary>

Ambil ZIP-nya di [halaman rilis](https://github.com/rdhrhmtllah/floaty/releases/latest), ekstrak ke folder yang nggak bakal kamu hapus, lalu **Load unpacked** folder `ekstensi`. Buat helper-nya, klik dua kali `helper\Pasang Helper.cmd`, terus muat ulang ekstensinya.

Windows mungkin ngasih peringatan SmartScreen karena helper-nya belum punya tanda tangan digital. Kodenya ada di [`helper/FloatyHelper.cs`](helper/FloatyHelper.cs) kalau mau dicek dulu atau di-build sendiri.
</details>

## Cara pakai

Arahkan kursor ke video, nanti muncul ikon PiP di sebelah kanannya. Klik itu, atau tekan `Alt+Shift+P`. Kalau kamu pindah tab pas video lagi jalan, jendelanya kebuka sendiri.

Klik sekali di gambar buat munculin atau sembunyiin tombol, klik dua kali buat layar penuh, tahan buat ngebut 2×. Mau mindahin jendelanya? Tarik aja gambarnya.

Sisanya, termasuk daftar tombol keyboard, ada di [CARA-PAKAI.md](CARA-PAKAI.md).

## Buat Reels, Shorts, dan TikTok

<p align="center">
  <img src="gambar/reels.png" width="300" alt="Floaty memutar reel">
  <img src="gambar/reels-panel.png" width="300" alt="Pengaturan Reels di Floaty">
</p>

Scroll buat ganti video. Like, simpan, dan salin link bisa langsung dari jendelanya. Ada auto-scroll juga, bisa sekalian lewatin iklan, dan bisa disuruh berhenti setelah 10 atau 20 video kalau takut kebablasan.

## Hal lain yang ada di dalamnya

- lanjut nonton dari posisi terakhir
- tombol episode berikutnya dan maju 20 detik
- atur ukuran, posisi, dan timing subtitle
- timer tidur
- suara dikuatkan sampai 300%
- ulang bagian tertentu (A–B) dan screenshot
- jendela transparan atau tembus klik
- ukuran, volume, dan kecepatan diingat per situs

<p align="center"><img src="gambar/pengaturan.png" width="720" alt="Halaman pengaturan Floaty"></p>

## Helper itu apa?

Ada hal yang nggak bisa dilakukan ekstensi sendirian, misalnya mindahin jendela, ngilangin bar di atasnya, atau layar penuh. Itu tugas helper, program kecil yang jalan di Windows. Dia nyala sendiri waktu PiP dibuka.

Di Brave dan Noe, bar atasnya baru hilang setelah kamu jalankan `Hilangkan Bar.cmd` di `Floaty\helper` sekali, lalu buka ulang browsernya.

Perintah pasang di atas sudah termasuk helper. Tanpa helper pun Floaty tetap bisa dipakai, cuma fitur-fitur tadi nggak ada. Kalau mau dicopot, jalankan `Copot Helper.cmd` di `Floaty\helper`.

## Jalan di mana?

Windows, di Chrome, Brave, Dia, dan Noe. Browser Chromium lain kemungkinan bisa, tapi belum dicoba, dan helper-nya nggak akan jalan di sana.

Yang belum bisa:

- Video yang dikunci DRM kebukanya di PiP bawaan browser.
- Kalau videonya ada di dalam iframe, PiP harus dibuka manual.
- Suara di TikTok nggak bisa dikuatkan atau diratakan.

## Soal data

Floaty nggak punya server dan nggak ngumpulin apa-apa. Riwayat reels dan posisi nonton cuma disimpan di browser kamu, bisa dihapus kapan aja dari halaman pengaturan. Selengkapnya di [PRIVASI.md](PRIVASI.md).

## Mau ngoprek?

Ekstensinya JavaScript biasa, nggak perlu build. Helper-nya satu file C#. Buat bikin ZIP rilis:

```powershell
powershell -ExecutionPolicy Bypass -File rilis.ps1
```

`key` di `manifest.json` jangan diganti ya, itu yang bikin ID ekstensinya sama di semua komputer. Kalau beda, helper-nya nggak mau nyambung.

Nemu bug? [Tulis di Issues](https://github.com/rdhrhmtllah/floaty/issues).
