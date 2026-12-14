# Panduan demo kelas (3 menit)

Alur singkat untuk mempresentasikan temuan di `docs/hasil.md`. Pakai angka dari dokumen itu saja; jangan menambah estimasi baru. Buka dashboard atau ringkasan visual bila sudah siap; bila belum, cukup layar teks hasil.

## Tujuan demo

Dalam tiga menit, kelas memahami: **kisaran harga lebih konsisten daripada genre dan bulan**, lalu mendengar satu rekomendasi awal yang hati-hati beserta batas datanya.

## Alur waktu

| Menit | Langkah | Apa yang dikatakan / ditunjuk |
| ---: | --- | --- |
| 0:00–0:20 | Buka & janji | “Saya paparkan satu keputusan harga dari data Steam indie, lalu satu kandidat jadwal—dan apa yang tidak bisa saya klaim.” |
| 0:20–0:50 | Temuan utama | Tunjuk kalimat kunci: kelompok **US$10 hingga di bawah US$20** memimpin indeks pilihan di **tiga** periode pembanding. Genre/bulan juara bisa berganti. |
| 0:50–1:40 | Kandidat awal | Filter Indie 2020–2025: katalog terlihat **58.490** game. Pilihan teratas skenario awal: **Simulation + April**, kelas harga 10–&lt;20, **126** game pembanding, median harga **US$13,99**. Sebut risiko: **63/126** masih di rentang pemilik terendah (**50%**). |
| 1:40–2:20 | Sensitivitas | Tunjuk tabel tiga periode: 2020–2025 → Simulation April; 2021–2025 → **Strategy Februari**; 2020–2024 → Simulation April lagi. “Jadi saya uji konsep dulu, belum kunci bulan produksi.” |
| 2:20–2:45 | Batas data | Satu napas: owners = estimasi rentang; omzet = proksi kotor; banyak game tanpa pemilik/ulasan; model historis **bukan** ramalan penjualan. |
| 2:45–3:00 | Tutup | Bacakan kalimat simpulan di bawah (atau parafrase singkat). |

## Kalimat simpulan (dari hasil.md)

> “Dari data yang saya analisis, hal yang paling konsisten adalah rentang harga sepuluh sampai di bawah dua puluh dolar. Pada periode awal, game simulasi yang rilis bulan April memberi kombinasi paling menarik. Ketika periode dipersempit, pilihan itu berubah. Saya akan menguji konsep dan harga lebih dulu sebelum menetapkan bulan peluncuran. Data pemilik masih berupa rentang, dan biaya produksi belum tersedia untuk menghitung laba.”

## Yang ditunjuk di layar (opsional)

1. Kartu atau teks: “harga 10–&lt;20 konsisten”
2. Baris tabel sensitivitas (tiga periode)
3. Satu angka risiko 50% pada kelompok 126 game
4. Kalimat simpulan di atas

Jangan membuka audit SQL, pipeline, atau model Random Forest kecuali ada pertanyaan—itu melebihi tiga menit.

## Yang tidak dikatakan

- Klaim “Simulation April pasti sukses”
- Klaim laba atau penjualan resmi Steam
- Angka di luar `docs/hasil.md`
- Janji bahwa menambah tag Exploration/Sandbox menaikkan penjualan (hasil.md melarang kesimpulan itu)

## Cadangan bila ada pertanyaan (15–30 dtk)

| Pertanyaan tipikal | Jawaban singkat dari hasil.md |
| --- | --- |
| Kenapa skor genre Simulation hanya 5/100? | Pembandingnya seluruh 10.881 Simulation dalam anggaran; ranking kombinasi memakai 126 game sekelas harga & bulan—pertanyaan berbeda. |
| Tag apa yang diuji? | Exploration skor peluang relatif tinggi tapi sampel kecil; Sandbox risiko lebih rendah; keduanya bisa beririsan—jangan simpulkan kausal. |
| Data dari mana? | Kaggle v65 → bersih **144.946** game unik; owners/ulasan tidak lengkap untuk banyak baris. |

## Checklist sebelum masuk kelas

- [ ] Baca ulang `docs/hasil.md` (bagian keputusan awal + sensitivitas + kalimat simpulan)
- [ ] Siapkan satu layar: harga konsisten + tabel 3 periode
- [ ] Hafalkan angka inti: 10–&lt;20, Simulation April, 126, US$13,99, risiko 50%, Strategy Februari saat 2021–2025
- [ ] Siapkan satu kalimat batas: “ini proksi, bukan laba”

Sumber tunggal angka: `docs/hasil.md`. Detail keterbatasan panjang: `docs/keterbatasan.md`.
