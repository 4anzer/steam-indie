# Metode dan kamus data

## Unit pengamatan

Satu baris mewakili satu AppID yang lolos penyaringan. Penanda Indie berasal dari genre Steam. Sebuah studio kecil dapat tidak memasang label itu. Sebaliknya, studio besar juga bisa menerbitkan game berlabel Indie.

Katalog memakai [Steam Games Dataset dari Fronkon Games](https://www.kaggle.com/datasets/fronkongames/steam-games-dataset), versi 65, diterbitkan 13 Desember 2026. Metadata Kaggle menyatakan lisensi MIT. Sumber tersebut menggabungkan data Steam dan SteamSpy. Respons baru dari kedua API memperkaya sebagian katalog pada 14 Desember 2026 UTC. Dua sumber yang sama pada waktu berbeda tidak menjadi dua konfirmasi independen. [Penjelasan SteamSpy](https://steamspy.com/api.php) dan [contoh permintaan Steam Store](https://store.steampowered.com/api/appdetails?appids=400&cc=us&l=english&filters=basic,release_date,genres,price_overview,metacritic) menjelaskan bentuk masukan.

## Dari data mentah ke satu baris game

1. `bulk.py` menyimpan ZIP Kaggle dengan versi tetap dan sidik SHA-256. `source.py` membaca CSV di dalam ZIP sebaris demi sebaris dengan pembaca CSV yang menghormati tanda petik dan baris baru. Hanya 13 kolom mentah disimpan sebagai string. Daftar dan nama aslinya ada di `data/raw/projection.json`. Judul media, gambar dan deskripsi panjang tidak diperlukan untuk perhitungan.
2. `ingest.py` menyimpan satu JSON per respons. Folder `all` berisi halaman SteamSpy mulai nol. Folder `spy` dan `store` menggunakan nama AppID. Setiap JSON memuat URL, waktu UTC dan isi respons. SteamSpy menyembunyikan AppID tertentu dengan kode 999999. Kode itu diabaikan. Halaman terakhir yang pendek mengakhiri pengambilan.
3. Sampel detail menggunakan urutan tetap. Game Indie yang kehilangan tag dan/atau rentang pemilik mendapat prioritas dan diselingi sampel pembanding yang kedua atributnya tersedia. Benih pengacakan 42 dan 43. Empat AppID lama dilihat juga di Store untuk memeriksa pemetaan Metacritic. Ini sampel pengayaan terarah, bukan sampel acak untuk memperkirakan seluruh pasar.
4. `clean.py` mengurutkan pembaruan dari yang terbaru. AppID harus bilangan bulat positif dan nama harus ada. Duplikat menyisakan baris terbaru. Satu kamus per API mencegah baris berlipat ketika digabung. Respons detail lebih spesifik daripada halaman massal. Baris berjudul demo, playtest, soundtrack, atau server uji, genre perangkat lunak dan film, game tanpa genre yang dikenali, tanggal tidak lengkap atau setelah tanggal batas dikeluarkan. Penyaringan judul adalah pendekatan yang mungkin membuang judul valid. Tanggal menerima format Inggris dengan hari yang eksplisit.
5. Genre dan tag dinormalisasi dengan Unicode NFKC, penggabungan spasi, penghilangan token kosong, serta deduplikasi tanpa membedakan kapitalisasi. Ejaan yang paling sering muncul menjadi bentuk tampilan. Pemisah di Parquet adalah garis vertikal. Genre, tag, dan bulan yang sama pada tahun berbeda bisa bertumpuk dalam analisis. Jumlah kategori tidak boleh dijumlahkan untuk memperoleh jumlah game.
6. DuckDB menghitung fitur dan menulis hasil melalui Pandas ke Parquet terkompresi Zstandard. `audit.json` mencatat setiap penolakan dan jumlah nilai kosong. `audit.sql` menguji kontrak struktur, tanggal, harga, AppID, rasio, omzet, genre dan tag. Kelulusan uji struktur tidak menjamin representativitas data.

## Kolom yang memengaruhi keputusan

| Kolom | Definisi dan prioritas |
|---|---|
| `appid`, `name` | Kunci Steam dan nama dari Kaggle. Gunakan `https://store.steampowered.com/app/<appid>/` untuk memeriksa halaman saat ini. |
| `release_date`, `year`, `month` | Tanggal Store yang bisa diurai, lalu tanggal Kaggle. Bulan 1 sampai 12. Tanggal historis bisa mendahului keberadaan Steam. |
| `genres`, `tags`, `tag_count` | Genre Store jika tersedia, lalu Kaggle. Tag detail SteamSpy diutamakan. Tidak ada tag ditulis sebagai string kosong dengan jumlah nol. Label Free To Play dan Early Access tidak diperlakukan sebagai genre pesaing. |
| `price_usd` | Store wilayah AS, kemudian SteamSpy dan Kaggle. Angka sen dari API dibagi 100. Harga adalah harga akhir saat pengamatan, dapat terdiskon. |
| `price_bucket` | Harga nol, (0,5), [5,10), [10,20), [20,30], atau di atas 30 dolar. Batas anggaran diterapkan sebelum pengelompokan. |
| `is_free`, `is_f2p` | Harga nol dan penanda gratis dari Store atau genre. Harga nol mungkin promosi atau entri yang tidak lagi dijual. Filter Gratis menggunakan harga nol. |
| `owners`, `owner_low`, `owner_high` | Estimasi SteamSpy lalu Kaggle. Titik tengah dua batas. 0–0 dianggap tidak tersedia. Rentang 0–20.000 menghasilkan 10.000 dan tidak mengungkap angka sesungguhnya. |
| `revenue` | Estimasi pemilik × harga USD, dibulatkan ke sen. Tidak tersedia bila salah satu komponen kosong. Median dihitung dari hasil perkalian per game. |
| `positive`, `negative`, `reviews`, `positive_ratio` | SteamSpy lalu Kaggle. Positif dibagi jumlah positif dan negatif. Tanpa ulasan, rasio kosong. Rata-rata kelompok memberi setiap game dengan ulasan bobot sama. |
| `playtime_minutes`, `metacritic` | Rata-rata menit bermain seumur hidup dari SteamSpy atau Kaggle. Skor Metacritic dari Store lalu Kaggle, nol dianggap tidak tersedia. Nol menit pada sumber bisa berarti tidak terukur. |
| `spy_file`, `store_match`, `*_source` | Nama berkas SteamSpy, kecocokan Store dan asal nilai tiap bidang. Berkas Store adalah `data/raw/store/<appid>.json`. |

## Skor, persaingan, dan risiko

Semua perbandingan menggunakan kelompok hasil filter. Setiap AppID dihitung satu kali dalam satu genre atau tag. Persaingan adalah jumlah game yang diamati dalam kelompok, termasuk baris yang tidak memiliki data pemilik. Jumlah game yang terbit bersamaan bukan jumlah kompetitor aktif pada hari peluncuran.

- **Skor mentah** = median omzet × rata-rata rasio positif ÷ jumlah game. **Skor relatif** = 100 × skor mentah ÷ nilai tertinggi yang memenuhi syarat di tabel tersebut. Skor maksimum 100. Jika semua nilai nol, semua skor yang sah nol. Kelompok dengan bukti kurang tidak memperoleh skor. Skor genre hanya dibandingkan dengan genre. Skor tag dinormalisasi terpisah.
- **Batas bukti** ditentukan untuk proyek ini. Minimal 30 game memiliki estimasi omzet dan 30 memiliki rasio ulasan, masing-masing minimal separuh anggota kelompok. Kedua himpunan tidak harus identik. Ambang ini mengurangi pengaruh kelompok sangat kecil tanpa menjamin signifikansi statistik.
- **Musim rilis** membagi median pemilik dengan jumlah game dalam bulan kalender yang sama di seluruh tahun terpilih. Bila median pemilik seri, bulan lebih sepi diuntungkan. Grafik tren bulanan tetap memisahkan tahun.
- **Risiko** = proporsi game dengan batas bawah estimasi pemilik kurang dari 20.000 di antara game dengan estimasi tersedia. Angka ini menandai kelompok pemilik terbawah. Biaya produksi tidak diketahui sehingga peluang rugi tidak dapat dihitung.
- **Indeks pilihan** = skor mentah pada kombinasi genre, bulan dan kelas harga × (1 − risiko). Untuk harga nol, ganti median omzet dengan median pemilik. Angka indeks berguna untuk mengurutkan pilihan dalam satu skenario. Indeks ini berbeda dari skor peluang genre yang menggabungkan semua bulan dan kelas harga.
- **Mode otomatis** membandingkan genre permainan selain Indie pada semua pasangan harga dan bulan yang memenuhi syarat. Mode manual membatasi pencarian ke genre pengguna. Urutan seri mengutamakan risiko kecil, lalu jumlah observasi lebih besar, lalu bulan lebih awal. Harga acuan adalah median harga dalam kelompok terpilih. Kompetisi rendah, sedang, tinggi mengikuti sepertiga peringkat jumlah rilis antarkombinasi dalam genre terpilih. Peringkat seri memakai rata-rata.
- **Tag kandidat** dihitung ulang pada game dalam kombinasi tersebut. Tampilan utama menyisihkan label genre terpilih, Indie, Early Access dan Free to Play. Tabel lengkap tetap tersedia. Ubah filter tag untuk menguji suatu ide secara khusus.
- **Uji sensitivitas** menjalankan ulang pemeringkatan dengan tahun tertua atau terbaru dikeluarkan. Semakin besar perubahan, semakin hati-hati hasil perlu ditafsirkan.

## Model tambahan

Random Forest melatih 100 pohon dengan kedalaman maksimum 12, minimal 30 sampel per daun, bobot kelas seimbang, dan benih 41. Data latih adalah game rilis 2015–2023, data uji 2024–2025. Semua genre dikodekan menjadi kolom biner. Fitur lain meliputi bulan, harga dan jumlah tag. Target bernilai satu jika batas bawah pemilik mencapai 20.000. Pemilik, ulasan dan omzet tidak menjadi fitur. Kepentingan genre menjumlahkan kontribusi seluruh kolom genre.

ROC AUC mengukur pemisahan peringkat kedua kelas. Average precision menilai seberapa baik peringkat menemukan kelas pemilik tinggi dan dibandingkan dengan proporsinya. `holdout.parquet` menyimpan nilai model dan label asli per AppID pengujian. Skor model tidak dikalibrasi sebagai probabilitas. Tag dan harga bisa berubah setelah rilis. Karena itu model dipisahkan dari mesin keputusan.
