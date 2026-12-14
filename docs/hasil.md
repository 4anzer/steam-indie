# Hasil analisis dan bahan presentasi

**Kisaran harga lebih konsisten daripada genre dan bulan.** Pada tiga periode pembanding, kelompok US$10 hingga di bawah US$20 selalu memimpin indeks pilihan. Genre dan bulan yang menempati peringkat pertama berubah ketika rilis tahun 2020 dikeluarkan.

## Keputusan awal untuk developer

Filter awal memakai label Indie, periode 2020–2025 dan semua tag. Katalog yang terlihat berisi 58.490 game. Dari jumlah tersebut, 51.129 memiliki estimasi pemilik dan 38.176 memiliki ulasan. Batas harga jual US$20 dalam mode otomatis mengecualikan game gratis.

**Simulation pada April** menempati urutan pertama dari 243 kombinasi genre, kelas harga, dan bulan yang memenuhi ambang bukti. Dalam kelas US$10 hingga di bawah US$20 terdapat 126 game pembanding. Harga median **US$13,99** layak digunakan sebagai harga awal dalam uji minat. Pada kelompok ini, 63 dari 126 game masih berada dalam rentang pemilik terendah. Proporsi 50% ini yang terkecil di antara seluruh kandidat dalam skenario awal. Risiko tetap besar.

| Ukuran kelompok terpilih | Hasil |
|---|---:|
| Game dengan estimasi pemilik | 126 |
| Game dengan ulasan | 112 |
| Median estimasi pemilik | 22.500 |
| Rata-rata rasio ulasan positif | 78,25% |
| Median estimasi omzet kotor | US$283.525 |
| Median jika semua memakai batas bawah pemilik | US$104.900 |
| Median jika semua memakai batas atas pemilik | US$462.150 |

Batas atas dan bawah menggambarkan pengaruh ketidakpastian estimasi pemilik. Angka tersebut tidak membentuk interval kepercayaan. Harga median dikali median pemilik dapat berbeda dari median omzet karena perkalian dilakukan per game terlebih dahulu.

**Tag yang patut diuji.** Exploration meraih skor peluang relatif 100 dari 31 game dengan risiko 38,7%. Sandbox memiliki risiko lebih rendah, 35,6% dari 45 game. Kedua kelompok bisa beririsan. Sampel Exploration hanya satu game di atas ambang 30. Jangan menyimpulkan bahwa menambahkan salah satu tag akan meningkatkan penjualan.

**Mengapa skor genre Simulation hanya 5,00 dari 100?** Skor genre membagi median omzet yang disesuaikan rasio ulasan dengan seluruh 10.881 game Simulation dalam anggaran. Genre yang sangat kecil dapat memiliki skor jauh lebih tinggi. Pemilihan kombinasi memakai pembagi 126 game yang berada pada kelas harga dan bulan yang sama, kemudian menyesuaikan hasil dengan risiko. Karena ukuran kelompok dan dasar pembanding berbeda, kedua peringkat menjawab pertanyaan berbeda.

## Uji sensitivitas

| Periode | Kombinasi yang memenuhi syarat | Pilihan teratas | Harga median | Sampel | Risiko |
|---|---:|---|---:|---:|---:|
| 2020–2025 | 243 | Simulation, April | US$13,99 | 126 | 50,0% |
| 2021–2025 | 235 | Strategy, Februari | US$13,19 | 56 | 60,0% |
| 2020–2024 | 240 | Simulation, April | US$14,69 | 88 | 45,5% |

Uji tambahan yang masuk akal adalah membandingkan minat calon pemain terhadap konsep Simulation dan Strategy pada harga serupa sebelum menetapkan jadwal produksi. Tabel di atas berasal dari `data/processed/sensitivitas.csv`. Daftar game pada pilihan awal ada di `bukti.parquet`.

## Kualitas dan cakupan

| Tahap | Jumlah |
|---|---:|
| Baris Kaggle versi 65 | 155.369 |
| Identitas tidak lengkap | 3 |
| Indikasi demo, playtest atau konten tambahan | 8.246 |
| Indikasi perangkat lunak atau film | 1.781 |
| Genre game tidak teridentifikasi | 393 |
| AppID ganda | 0 |
| Game unik setelah pembersihan | 144.946 |

Terdapat 2.137 kecocokan SteamSpy dan 44 kecocokan Steam Store pada katalog akhir. Sebanyak empat game memperoleh skor Metacritic langsung dari Store. Data API hanya memperkaya sebagian baris dan tidak menambah jumlah game. Sebanyak 35.881 game tidak memiliki estimasi pemilik yang dapat digunakan, 62.927 tidak memiliki rasio ulasan dan 62.741 tidak memiliki tag. Ketiadaan data ini membatasi generalisasi. Metrik berbasis pemilik atau ulasan hanya menggambarkan game dengan pengamatan yang tersedia.

Seluruh 12 baris pemeriksaan SQL, termasuk ringkasan akhir, lolos. Pencilan harga dan pemilik dipertahankan agar game bernilai tinggi tidak hilang secara sistematis. Median membantu mengurangi pengaruhnya. Tinjau `audit.json` untuk jumlah, contoh AppID dan sidik sumber. Tahun 2026 belum lengkap dan tidak masuk filter awal.

## Eksperimen model historis

Random Forest menggunakan 66.457 game latih dan 31.327 game uji. Proporsi game uji dengan batas bawah pemilik minimal 20.000 adalah 10,15%. ROC AUC mencapai 0,851 dan average precision 35,18%. Kontribusi pemisahan pohon terbesar berasal dari jumlah tag (60,59%), disusul genre (26,90%), harga (10,66%) dan bulan (1,85%).

Jumlah tag bisa meningkat sesudah game populer. Ketidaklengkapan tag juga dapat berhubungan dengan visibilitas game. Model bisa memanfaatkan kedua pola ini. Pengujian berdasarkan tahun membatasi sebagian kebocoran waktu, tetapi tidak mengembalikan harga dan tag persis seperti pada hari rilis. Karena itu hasil model tidak dijadikan ramalan penjualan.

## Kalimat simpulan untuk presentasi

“Dari data yang saya analisis, hal yang paling konsisten adalah rentang harga sepuluh sampai di bawah dua puluh dolar. Pada periode awal, game simulasi yang rilis bulan April memberi kombinasi paling menarik. Ketika periode dipersempit, pilihan itu berubah. Saya akan menguji konsep dan harga lebih dulu sebelum menetapkan bulan peluncuran. Data pemilik masih berupa rentang, dan biaya produksi belum tersedia untuk menghitung laba.”
