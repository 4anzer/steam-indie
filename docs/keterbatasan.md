# Keterbatasan data dan interpretasi

Gunakan [kamus data dan metode](metode.md) untuk membaca kolom dalam `data/processed/games.parquet`. Bagian ini merangkum keterbatasan untuk laporan.

## 1. Estimasi owners dari rentang SteamSpy

Kolom `owners` bukan hitungan resmi Steam. Sumber tipikal (SteamSpy dan turunannya) sering memberi **rentang pemilik** (batas bawah–atas), lalu pipeline mengubah rentang itu menjadi satu angka untuk diolah.

| Yang tampak di data | Arti sebenarnya |
| --- | --- |
| Satu nilai `owners` | Ringkasan dari rentang atau metode estimasi, bukan sensus |
| Nilai kosong | Game belum punya estimasi yang bisa dipakai, atau sumber gagal |
| Perbandingan antar game | Boleh untuk urutan kasar; jangan baca sebagai selisih pasti |

Akibatnya: ranking “paling banyak pemilik” bisa berubah bila metode pengambilan titik tengah rentang diganti. Jangan laporkan owners sebagai “jumlah pemain aktif” atau “penjualan unit resmi”.

## 2. Proksi omzet vs laba

Kolom `revenue` di kontrak proyek adalah **proksi omzet kasar**: `owners × price_usd` (dengan pembulatan sekali saat menulis). Itu bukan laba.

Yang tidak masuk dalam proksi:

- Potongan platform (Steam dan sejenisnya)
- Pajak, potongan regional, dan biaya pembayaran
- Diskon historis (lihat bagian 5)
- Biaya produksi, pemasaran, dan dukungan
- Pendapatan DLC, kosmetik, langganan, atau iklan dalam game

```mermaid
flowchart LR
  owners["owners estimasi"] --> rumus["owners × price_usd"]
  price["price_usd saat potret"] --> rumus
  rumus --> omzet["proksi omzet"]
  omzet -.->|"bukan"| laba["laba bersih studio"]
```

Pakai `revenue` untuk membandingkan skala kasar antar judul dalam dataset yang sama. Jangan pakai sebagai prediksi cash flow atau valuasi studio.

## 3. Survivorship (yang terlihat adalah yang bertahan)

Katalog yang masuk pipeline biasanya didominasi game yang **masih ada di Store**, punya metadata cukup lengkap, atau sempat tercatat di sumber pihak ketiga.

Yang sering hilang atau under-represented:

- Judul yang dihapus, diganti nama, atau digabung
- Soft launch singkat yang gagal sebelum data terkumpul
- Prototipe / Early Access yang tidak pernah “jadi” rilis penuh di sumber yang sama

Kesimpulan “genre X selalu sukses” mudah bias: yang gagal total jarang muncul dengan owners dan ulasan lengkap. Bandingkan hanya dalam populasi yang sama (misalnya hanya game yang lolos filter ingest yang sama).

## 4. Bias usia (lama di Store vs baru rilis)

Game yang sudah lama di Store punya waktu lebih panjang untuk:

- Mengumpulkan owners estimasi
- Mengumpulkan ulasan (maka `positive_ratio` lebih stabil)
- Melewati beberapa siklus diskon dan bundel

Game baru bisa tampak “lemah” hanya karena usianya pendek, bukan karena kualitas atau harga. Saat membandingkan:

- Pertimbangkan `release_date` bersama owners / revenue / rasio
- Pisahkan kohort usia bila membuat ranking atau model
- Jangan campur Early Access dan rilis penuh tanpa menandai statusnya (bila status itu tidak ada di skema, catat di README analisis)

## 5. Diskon dan harga potret

`price_usd` adalah harga pada **saat data diambil**, bukan harga peluncuran dan bukan harga rata-rata yang dibayar pemain.

| Situasi | Efek pada proksi |
| --- | --- |
| Sedang diskon saat potret | `price_usd` rendah → `revenue` cenderung under-estimate |
| Harga penuh saat potret, historis sering sale | `revenue` bisa over-estimate bila owners banyak dari masa sale |
| Gratis saat potret (harga nol) | Proksi omzet menjadi nol meski ada owners |

Owners dari masa lalu tidak “tahu” harga hari ini. Perkalian owners × harga potret mencampur dua waktu yang berbeda. Itu alasan lain `revenue` tetap proksi, bukan omzet historis yang diaudit.

## 6. Multi-genre dan tag

`genres` dan `tags` boleh berisi beberapa nilai dipisah garis tegak (`|`), sesuai kontrak kolom.

Akibat analisis:

- Satu game masuk beberapa ember genre sekaligus → **hitung ganda** bila dijumlah per genre tanpa bobot
- Tag komunitas lebih berisik daripada genre resmi Store; ejaan dan sinonim bisa pecah
- Tren “genre X naik” bisa sebenarnya tren tag populer atau bundling label, bukan perubahan permintaan murni

Untuk ringkasan per genre yang adil: pecah string, hitung dengan aturan eksplisit (misalnya frekuensi kehadiran, atau bobot 1/n genre), dan tulis aturan itu di samping grafik.

## Cara memakai data ini dengan aman

1. **Sebut sumber ketidakpastian** di teks UI atau README: owners estimasi, revenue proksi, harga potret.
2. **Bandingkan relatif**, bukan absolut: urutan dan sebaran dalam dataset ini, bukan klaim pasar Steam global.
3. **Gabungkan filter**: usia rilis, ketersediaan harga, dan kelengkapan kolom sebelum ranking.
4. **Jangan mengarang angka** untuk mengisi null; biarkan kosong dan tampilkan sebagai “tidak tersedia”.
5. **Uji kontrak** lewat `audit.sql` dan `tests/test_data.py` sebelum menarik kesimpulan dari grafik.

## Ringkas

| Kolom / topik | Batas utama |
| --- | --- |
| `owners` | Estimasi dari rentang / metode pihak ketiga, bukan sensus Steam |
| `revenue` | Proksi omzet kasar, bukan laba dan bukan omzet historis diaudit |
| Populasi sampel | Cenderung survivorship: yang gagal total kurang terlihat |
| Usia rilis | Game lama punya lebih banyak waktu akumulasi |
| `price_usd` | Harga potret; diskon menggeser proksi |
| `genres` / `tags` | Multi-label → risiko hitung ganda dan noise tag |

Dokumen ini tidak mengubah skema. Perubahan rumus atau sumber data harus dicatat di README proyek dan diuji ulang.
