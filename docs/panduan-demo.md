# Demo Rilis Indie dalam tiga menit

Buka [Ringkasan](https://rilis-indie.vercel.app/) dengan periode 2020–2025 dan filter Indie. Untuk mengulang demo, muat ulang halaman dan periksa kembali filter. Gunakan [hasil analisis](hasil.md) sebagai acuan.

### 0:00–0:30 · Tunjukkan cakupan data

“Kalau saya mau membuat game indie, berapa harga yang layak saya uji dan kapan sebaiknya saya rilis? Dari 144.946 game di katalog, ada 58.490 game berlabel Indie yang dirilis pada 2020 sampai 2025. Saya pakai kelompok ini sebagai pembanding.”

### 0:30–1:25 · Pilih [Rekomendasi](https://rilis-indie.vercel.app/#choice)

Biarkan genre otomatis dan batas harga US$20. Tunjukkan jumlah pembanding dan indikator risiko.

“Dari 243 kombinasi yang memenuhi syarat, pilihan pertama adalah game simulasi yang dirilis pada April. Ada 126 game pembanding di kisaran sepuluh sampai di bawah dua puluh dolar. Harga tengahnya 13,99 dolar. Tapi lihat angka risiko ini. Separuh dari 126 game tadi masih berada di rentang jumlah pemilik terendah. Jadi, saya akan menguji minat pemain dulu.”

### 1:25–2:10 · Ubah Periode menjadi 2021–2025

“Begitu data tahun 2020 kita keluarkan, hasilnya berubah menjadi Strategy pada Februari. Ada 56 game pembanding. Kisaran harganya tetap sama. Artinya, saya lebih yakin untuk mulai menguji harga daripada langsung menentukan bulan rilis.”

### 2:10–3:00 · Jelaskan batas keputusan

Buka **Metode & sumber** untuk memperlihatkan definisi indikator.

“Jumlah pemilik di sini adalah estimasi. Harga juga bisa berubah karena diskon. Saat jumlah pemilik dikalikan dengan harga, hasilnya hanya perkiraan omzet kotor. Kita belum punya biaya produksi dan pemasaran untuk menghitung laba. Langkah berikutnya adalah menguji satu konsep game dengan harga acuan 13,99 dolar dan melihat tanggapan calon pemain.”

## Jika ditanya dosen

- **Mengapa skor Simulation hanya 5 dari 100?** Skor genre menggunakan semua bulan dalam batas harga. Peringkat kombinasi membandingkan kelompok yang lebih spesifik menurut genre, bulan dan kelas harga, dengan penyesuaian risiko.
- **Apakah risiko 50% berarti peluang gagal 50%?** Angka itu menunjukkan 63 dari 126 game pembanding berada di rentang pemilik terendah. Peluang gagal sebuah proyek baru belum diketahui.
- **Di mana MongoDB digunakan?** Koleksi `steam_indie.games` menyimpan satu dokumen per game. Versi lokal mengambil hasil ekspor dari MongoDB. Server Vercel menghitung analisis dari salinan ekspor yang disertakan saat situs diterbitkan. Lihat [cara menjalankan dan memperbarui data](../README.md#cara-kerja-mongodb-dan-web).
- **Bagaimana memeriksa angkanya?** Lihat [metode dan rumus](metode.md), [hasil lengkap](hasil.md) dan [keterbatasan](keterbatasan.md).
