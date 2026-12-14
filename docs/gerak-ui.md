# Gerak UI Rilis Indie

Spesifikasi gerak saja. Warna, huruf, susunan, dan teks yang sudah ada tidak diubah. Tidak ada pustaka animasi baru. Terapkan dengan CSS dan pengaturan Chart.js yang sudah dipakai.

Gerak hanya saat keadaan berubah. Jangan memutar ulang saat kursor lewat, saat gulir, atau pada jadwal.

## Saat laporan diganti

Berlaku pada isi `#report` yang baru: kartu angka (`.stat`), kotak bagian (`.box`), dan hasil rekomendasi (`.result`).

- Muncul berurutan, dari atas ke bawah.
- Tiap langkah: redup ke jelas, dan geser 8px ke atas sampai posisi akhir.
- Durasi tiap langkah 280–420ms, ease-out.
- Jeda antar langkah 40ms.
- Paling banyak 8 langkah. Sisanya ikut langkah ke-8, tanpa jeda tambahan.
- Satu kotak dihitung satu langkah, termasuk grafik atau tabel di dalamnya. Jangan menganimasikan tiap baris tabel.

Angka yang tertulis langsung angka akhir. Jangan animasi hitung naik.

## Batang peringkat

Pada `.track span` di daftar peringkat.

- Batang tumbuh dari kiri, sekitar 500ms, ease-out.
- Lebar data tetap persentase yang sudah dihitung. Jangan menganimasikan `width`.
- Pakai skala dari kiri (`scaleX` 0 ke 1, titik asal kiri) supaya panjang akhir sama dengan data.

## Grafik

Grafik Chart.js menggambar sekali, sekitar 700ms, ease-out. Tidak berulang.

- Sekali saat grafik laporan itu dibuat. Mengganti laporan boleh menggambar lagi, sekali.
- Jangan loop, jangan gambar ulang hanya karena kursor atau tema.

## Panel, dialog, menu HP

Masuk pelan, 180–220ms, ease-out.

- Panel filter: `#panel`.
- Dialog metode: `dialog#info`.
- Menu samping di HP: `aside` yang masuk dari kiri saat menu dibuka. Di layar lebar menu tetap di tempat, tanpa gerak ini.

Tutup dengan durasi yang sama, arah kebalikan. Lapisan redup mengikuti, tanpa gerak sendiri.

## Tombol dan menu

Tombol, tautan menu, dan sakelar hanya berganti warna, 160ms.

Kartu tidak membesar, tidak terangkat, dan tidak memantul. Hover baris tabel yang sudah ada tetap hanya ganti warna.

## Status memuat

Teks status yang sudah ada (`.loading`) berkedip pelan. Tidak ada spinner baru.

Kedip hanya pada teks itu, selama data belum tampil. Berhenti saat laporan atau pesan gagal menggantikannya.

## `prefers-reduced-motion`

Jika pengguna meminta gerak dikurangi, matikan gerak non-esensial.

- Kartu, kotak, dan rekomendasi langsung jelas di posisi akhir.
- Batang peringkat langsung di panjang data.
- Grafik langsung tergambar, durasi 0.
- Panel, dialog, dan menu HP langsung di posisi akhir.
- Tombol langsung di warna akhir.
- Teks memuat tetap ada, tanpa kedip.

Fokus, `aria-live`, dan pesan gagal tidak bergantung pada gerak.

## Dilarang

- Partikel.
- Gradien bergerak.
- Bola mengambang.
- Pustaka animasi.
- Loop tanpa henti, selain kedip status memuat.

## Catatan supaya tidak terlihat murahan

Kedip status memuat mudah terlihat murahan jika teks hampir hilang atau berkedip cepat. Keputusan kedip pelan tetap. Yang aman: opasitas hanya turun sedikit (sekitar 0,55 sampai 1) dan satu putaran sekitar 1,4 detik. Jangan kedip terang-gelap penuh.
