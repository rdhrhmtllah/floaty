# Cara pakai Floaty

Belum dipasang? [Ke sini dulu](https://github.com/rdhrhmtllah/floaty#cara-pasang).

Yang ada tulisan *(helper)* butuh helper Windows. Kalau kamu pasang lewat PowerShell, helper-nya sudah ikut.

## Buka dan tutup

Arahkan kursor ke video, klik ikon PiP di sebelah kanannya. Bisa juga pakai `Alt+Shift+P`.

Kalau kamu pindah tab pas video lagi jalan, PiP kebuka sendiri, dan nutup lagi waktu kamu balik ke tab itu. Kalau kamu yang buka manual, dia nggak akan nutup sendiri.

Di pojok kanan atas ada tiga tombol: balik ke tab video, minimalkan *(helper)*, dan tutup.

## Pakai mouse

- Klik sekali: munculin atau sembunyiin tombol. Videonya nggak ke-pause.
- Klik dua kali: layar penuh *(helper)*
- Tahan: ngebut 2× selama ditahan
- Tarik gambarnya: pindahin jendela *(helper)*. Dia nempel sendiri di pinggir layar, tahan `Ctrl` kalau nggak mau nempel.
- Tarik pojok kanan bawah: ubah ukuran. Pakai helper, semua sisi bisa ditarik.
- Scroll: volume. Di Reels, scroll buat ganti video.

## Pakai keyboard

| Tombol | Buat apa |
|---|---|
| `Spasi` | play / pause |
| `←` `→` | mundur / maju 10 detik (bisa diganti 5 atau 15) |
| `↑` `↓` | volume, atau ganti video di Reels |
| `M` | mute |
| `K` | pilih kecepatan |
| `F` | layar penuh *(helper)* |
| `S` | maju 20 detik, buat video di atas 5 menit |
| `N` | episode berikutnya, kalau situsnya punya |
| `B` | tandai awal, tekan lagi tandai akhir, tekan lagi buat berhenti ngulang |
| `C` | screenshot, masuk ke folder unduhan |
| `L` `D` | like / simpan di Reels |
| `Esc` | tutup |

Yang ini jalan dari aplikasi mana aja selama PiP kebuka, asal helper-nya terpasang:

| Tombol | Buat apa |
|---|---|
| `Ctrl+Alt+P` | play / pause |
| `Ctrl+Alt+←` `→` | mundur / maju |
| `Ctrl+Alt+↑` `↓` | volume |
| `Ctrl+Alt+N` | episode berikutnya |
| `Ctrl+Alt+F` | layar penuh |
| `Ctrl+Alt+M` | minimalkan / munculin lagi |
| `Ctrl+Alt+H` | munculin / sembunyiin bar jendela |
| `Ctrl+Alt+T` | tembus klik |

## Subtitle

Nyala-matiin dari tombol subtitle di bar. Ukuran, posisi, latar, dan timing-nya ada di ikon slider, tab **Subtitle**.

Kalau subtitle telat atau kecepetan, geser timing-nya di situ. Khusus subtitle yang digambar sama situsnya sendiri, cuma bisa dibikin lebih lambat.

## Reels, Shorts, TikTok

Buka dulu Reels, Shorts, atau TikTok-nya, baru buka PiP. Habis itu tabnya boleh ditinggal.

Like dan simpan itu mencet tombol asli situsnya, jadi harus sudah login. Kalau situsnya nggak punya tombol simpan, videonya ditandai bintang di riwayat Floaty.

Ikon panah ke bawah di bar itu auto-scroll. Pengaturannya di ikon slider, tab **Reels**:

- **Ulang**: tiap video diputar berapa kali sebelum pindah
- **Maks**: pindah setelah 15, 30, atau 60 detik walau belum selesai
- **Lewati iklan**: ya, dilewatin
- **Berhenti**: pause setelah 10 atau 20 video, atau 15 atau 30 menit
- **Volume rata**: biar nggak kaget kalau ada video yang tiba-tiba kencang. Nggak bisa di TikTok.

Reels yang pernah kamu tonton ada di halaman pengaturan. Bisa dicari, dibintangi, atau dihapus.

## Isi ikon slider

- **Umum**: kecepatan, buka otomatis di situs ini, lanjut posisi terakhir, lompatan
- **Subtitle**: yang tadi
- **Jendela** *(helper)*: tempel ke pojok, ukuran, transparan, tembus klik
- **Alat**: penguat suara, timer tidur, ulang A–B, screenshot

Pengaturan yang lebih lengkap ada di klik kanan ikon Floaty, lalu **Options**.

## Google Meet

Pilih ikon PiP di presentasi atau orang yang mau dilihat. Suara dan tombol rapatnya tetap di tab Meet. Buka otomatis dimatiin di sini karena Meet sudah punya sendiri.

## Kok nggak jalan?

**Ikon PiP-nya nggak ada.** Refresh dulu tabnya. Tab yang sudah kebuka sebelum Floaty dipasang nggak langsung kebaca.

**Muncul "Helper belum terhubung".** Jalankan `Pasang Helper.cmd` di folder `Floaty\helper`, muat ulang ekstensinya, lalu refresh tab video.

**Jendelanya nggak bisa diklik.** Tembus kliknya lagi nyala. Tekan `Ctrl+Alt+T`, atau klik kanan ikon Floaty di dekat jam.

**Yang kebuka malah PiP biasa.** Videonya dikunci DRM, atau situsnya emang nolak.

**Diklik malah keluar iklan.** Itu dari situsnya. Tutup iklannya, klik lagi ikon PiP-nya.

**Suara nggak mau dikuatkan.** Beberapa situs ngunci suaranya, jadi nggak bisa diapa-apain.

**Bar di atas jendela masih kelihatan.** Di Brave dan Noe, jalankan `Hilangkan Bar.cmd` di `Floaty\helper`. Windows mungkin minta izin admin, karena pintasan Brave dipakai semua pengguna. Setelah itu tutup browsernya sampai benar-benar mati, lalu buka lagi lewat pintasannya. Kalau pakai Chrome, buka PowerShell di folder itu dan jalankan `.\pintasan.ps1 -Browser Chrome`. Mau balik seperti semula? Tambahkan `-Kembalikan`.

Masih nggak bisa juga? [Kabarin di Issues](https://github.com/rdhrhmtllah/floaty/issues), sekalian tulis browser sama situsnya.
