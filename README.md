# Analisis Tren Rilis Game Steam untuk Keputusan Developer Indie

[**Buka Rilis Indie di Vercel ↗**](https://rilis-indie.vercel.app/) · [Langsung ke rekomendasi](https://rilis-indie.vercel.app/#choice) · [Panduan demo kelas](docs/panduan-demo.md)

**Rilis Indie** membandingkan genre, tag, harga, dan bulan rilis menggunakan 144.946 game unik dari 155.369 baris sumber. Dasbor web mengambil data hasil agregasi dari server. Versi Streamlit tersedia untuk analisis lokal, audit dan percobaan model.

[![Ringkasan pasar game indie di Vercel](docs/rilis-indie.png)](https://rilis-indie.vercel.app/)

**Coba tanpa instalasi.** Buka [Rekomendasi](https://rilis-indie.vercel.app/#choice) dengan batas harga US$20. Ubah periode dari 2020–2025 menjadi 2021–2025. Perhatikan perubahan genre dan bulan yang disarankan, lalu bandingkan jumlah game yang mendasari masing-masing hasil.

## Cara kerja MongoDB dan web

```mermaid
flowchart LR
    A[Kaggle dan API Steam] --> B[Pandas dan DuckDB]
    B --> C[Parquet]
    C --> D[MongoDB • games]
    D --> E[MongoDB • exports]
    E --> F[Server Node lokal]
    E --> G[Ekspor terkompresi]
    G --> H[Vercel Function]
    F --> I[Dasbor interaktif]
    H --> I
    C --> J[Streamlit dan Random Forest]
```

**Dua cara membaca katalog yang sama**

- **Lokal** menggunakan MongoDB Community Server di `127.0.0.1:27017`. Setiap game adalah satu dokumen di `steam_indie.games`, dengan `_id` sama dengan AppID. Genre dan tag berupa larik. `mongo.py` membuat indeks gabungan dan menjalankan agregasi tahunan Indie serta audit terhadap 126 game Simulation. Perintah dapat diulang karena pembaruan memakai AppID. Koleksi yang sudah memuat dokumen di luar proyek akan ditolak.
- **Vercel** membaca ekspor MongoDB yang sudah dibuat dan diperiksa. Berkasnya berada di `web/server/`, di luar direktori publik. Server menerapkan filter dan menghitung metrik setiap kali kombinasi pilihan berubah. Situs tetap berjalan ketika komputer lokal mati. Perubahan di database lokal baru muncul setelah ekspor, commit dan deploy berikutnya. Ini bukan koneksi langsung ke Atlas.

Server lokal membaca dokumen terkompresi `steam_indie.exports` dari MongoDB setiap kali cache 60 detik kedaluwarsa. Dokumen itu dibuat langsung dari koleksi game. Satu ekspor dibatasi 15 MiB. Berkas `manifest.json` mencatat SHA-256, jumlah game, dan hasil agregasi pembanding. API hanya mengirim ringkasan, daftar label, dan maksimal 30 contoh game per permintaan. Halaman publik dapat dilihat oleh siapa pun yang memiliki URL. Kode di GitHub bersifat privat.

### Menjalankan web lokal dengan MongoDB

Siapkan Python 3.14, Node.js 24, dan MongoDB Community Server aktif. Setelah mengambil repositori, jalankan di PowerShell dari direktori utama. Data Parquet sudah disertakan.

```powershell
py -3.14 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe mongo.py
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
cd web
npm ci
npm run build
npm test
npm start
```

Buka [dasbor Node lokal](http://127.0.0.1:4173). Untuk menjalankan ulang web setelah pemasangan, cukup jalankan `npm start` dari `web`. Untuk menguji ekspor yang sama dengan Vercel tanpa server MongoDB, jalankan `$env:SNAPSHOT='1'` sebelum `npm start` di sesi PowerShell baru. Teks sumber data pada navigasi menampilkan mode yang dipakai.

### Memeriksa data dan memperbarui situs

1. Di MongoDB Compass, hubungkan ke server lokal dan buka `steam_indie.games`. Periksa `genres`, `tags`, `owner_low`, `owner_high`, `price_usd` dan `revenue`. Bila tersedia, jalankan `mongosh --quiet --file mongo-audit.js` dari folder utama untuk pemeriksaan baca-saja.
2. Setelah pipeline Python dijalankan ulang, jalankan `python mongo.py` dari lingkungan virtual untuk memasukkan hasil baru. `python mongo.py --export-only` membuat ekspor dari koleksi yang sudah ada. Berkas ekspor tidak memuat kata sandi.
3. Di folder `web`, jalankan `npm test` dan `npm run build`. Konfigurasi Vercel memakai root `web`, build `npm run build`, hasil statis `dist`, dan fungsi `api/analisis.js`. Perubahan di cabang `main` yang terhubung ke Vercel memicu deployment.
4. Opsional untuk server MongoDB terkelola yang sudah diisi, gunakan variabel server `MONGODB_URI` dengan akun baca-saja untuk web. Proses impor memerlukan akses tulis terpisah. Jangan memasukkan nilai koneksi ke repositori atau JavaScript browser. Tanpa variabel ini, Vercel memakai snapshot bawaan.

[Metode dan rumus](docs/metode.md) · [Hasil dan uji sensitivitas](docs/hasil.md) · [Demo kelas](docs/panduan-demo.md)

## Streamlit untuk analisis lokal

![Ringkasan dasbor](docs/dashboard.png)

### Menjalankan Streamlit

Ekstrak seluruh ZIP ke direktori pendek, misalnya `C:\Kuliah\steam-indie`. Pada Windows dengan Python 3.14 64-bit, klik dua kali **jalankan.bat** dan buka alamat lokal yang tercetak. Biarkan jendela tersebut berjalan selama presentasi. Instalasi pustaka pertama memerlukan internet. Setelah terpasang, dasbor dan proses pengolahan ulang dari paket bisa dijalankan tanpa internet.

Cara manual di PowerShell, dari dalam folder berisi `app.py`:

```powershell
py -3.14 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m streamlit run app.py --server.port 8517
```

Buka [dasbor lokal](http://127.0.0.1:8517). Tekan Ctrl+C di terminal untuk berhenti. Jika port sudah dipakai, buka dasbor yang masih berjalan atau pilih nomor lain. Gunakan menu ⋮, Settings, Theme untuk tema terang atau gelap. Di ponsel, buka panel samping dengan ikon panah.

Cara manual di macOS atau Linux dengan Python versi yang sama:

```bash
python3.14 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m streamlit run app.py --server.port 8517
```

Pengujian dilakukan di Windows, Python 3.14.7. Jalur macOS dan Linux belum diuji. Pada Windows, ganti `python` dalam perintah lanjutan dengan `.\.venv\Scripts\python.exe` bila lingkungan virtual belum aktif.

## Alur presentasi di Streamlit

1. **Ringkasan** menampilkan game unik, median pemilik dan omzet, rata-rata rasio positif, cakupan API, audit dan model tambahan.
2. **Tren rilis** membandingkan tahun, bulan kalender, atau beberapa genre. Panel samping memfilter rentang tahun dan harga USD, genre, tag, serta akses gratis atau berbayar. Semua filter berlaku bersamaan.
3. **Persaingan** memetakan jumlah pesaing terhadap median pemilik atau omzet. Pilih Genre atau Tag. Periksa game pembentuk tiap kelompok di bagian bawah.
4. **Harga** membandingkan enam kelas harga. Periksa jumlah game dengan dan tanpa estimasi melalui tabel.
5. **Musim rilis** membandingkan median pemilik relatif terhadap jumlah rilis per bulan. Hasilnya bisa berbeda dari rekomendasi yang juga memperhitungkan harga, genre dan risiko.
6. **Rekomendasi** menerima genre manual atau Otomatis dan batas harga jual per salinan dalam USD. Masukkan nol untuk membandingkan game gratis. Lihat rekomendasi, alternatif risiko rendah, tag dan perbandingan jika tahun awal atau akhir dihilangkan. Buka panel bukti untuk melihat AppID dan mengunduh data.

**Contoh pembacaan.** Filter awal memakai 58.490 game berlabel Indie dari 2020–2025. Dalam mode Otomatis dengan batas harga US$20, Simulation pada April dengan harga US$10 hingga di bawah US$20 unggul dari 243 kombinasi yang memenuhi syarat. Harga median adalah US$13,99. [Hasil dan alasan lengkap](docs/hasil.md) membahas pergeseran hasil saat tahun awal diubah.

## Struktur dan pemrosesan

```text
steam-indie/
  mongo.py               Impor ke MongoDB dan ekspor katalog untuk web
  mongo-audit.js         Pemeriksaan koleksi dengan mongosh
  web/public/            Navigasi, filter, tema, grafik dan tabel web
  web/api/               Fungsi Vercel untuk permintaan analisis
  web/server/            Katalog ekspor MongoDB dan rumus perhitungan
  web/tests/             Pengujian data dan rekomendasi web
  web/vercel.json        Konfigurasi build dan hosting
  app.py                 Navigasi, filter dan penjelasan indikator
  pages_ui.py            Enam tampilan dan penjelasan rekomendasi
  display.py, visuals.py Grafik Plotly, tabel dan ekspor
  ingest.py, bulk.py     Unduhan per sumber, batas laju, checkpoint
  source.py              Pemilihan kolom dan daftar AppID pengayaan
  clean.py, common.py    Pembersihan, fitur dan definisi harga
  analyze.py, audit.sql  Pengelompokan, peringkat dan pengujian SQL
  model.py               Random Forest dan pengujian berdasarkan waktu
  requirements.txt       Versi pustaka utama
  jalankan.bat           Peluncur Windows
  .streamlit/            Tema dan konfigurasi server lokal
  data/raw/              Kolom mentah Kaggle, respons JSON dan progres
  data/processed/        Parquet, tabel keputusan, audit dan hasil model
  tests/                 Uji kontrak data, pipeline dan antarmuka
  docs/                  Metode, temuan, batasan dan gambar dasbor
```

```mermaid
flowchart LR
  K[Kaggle CSV] --> R[Kolom mentah]
  S[SteamSpy] --> J[JSON per respons]
  T[Steam Store] --> J
  R --> C[Pandas dan DuckDB]
  J --> C
  C --> P[games.parquet]
  P --> A[Agregasi dan audit]
  P --> M[Random Forest]
  P --> D[Streamlit]
  M --> D
```

Pandas dan DuckDB dipilih untuk pemrosesan lokal. Komputer uji Windows tidak memiliki winutils atau server Spark Connect yang siap digunakan. Pembacaan CSV secara bertahap menghindari pemuatan kolom media dan deskripsi panjang ke memori. Pengelompokan DuckDB membaca Parquet lokal tanpa layanan basis data terpisah.

### Mengolah ulang secara luring

Paket menyediakan 13 kolom mentah dari **seluruh** baris Kaggle beserta JSON API. Arsip Kaggle lengkap berukuran 384.839.871 byte dapat diambil kembali, sehingga tidak perlu disalin ke ZIP distribusi. Hentikan proses yang sedang menulis data sebelum mengolah ulang.

```bash
python clean.py
python analyze.py
python model.py
python -m unittest discover -s tests -v
```

`clean.py` memeriksa SHA-256, menggabungkan sumber dengan AppID, menandai harga nol dan free-to-play, menormalkan label, mengurai tanggal, menghitung fitur, dan mencetak jumlah baris sebelum dan sesudah. `analyze.py` menjalankan audit SQL dan membuat tabel Parquet serta bukti simulasi awal. `model.py` opsional untuk dasbor. Panel model disembunyikan jika sidik data tidak cocok. Semua keluaran bisa dibuat kembali dengan perintah di atas.

### Mengambil kembali sumber dan melanjutkan proses

```bash
python ingest.py
python clean.py
python analyze.py
python model.py
```

`python ingest.py --only bulk` hanya mengambil ZIP resmi Kaggle v65. Untuk reproduksi langsung dari CSV di ZIP, mulai dari salinan kode dengan folder data kosong dan jalankan urutan lengkap. Pada salinan yang sudah mempunyai data mentah, proyeksi yang lolos pemeriksaan digunakan kembali. Untuk memperluas sampel detail menjadi total 100 game, gunakan `python ingest.py --only details --details 100`. Setelah itu jalankan kembali pembersihan, analisis dan model. Jangan menjalankan beberapa pengambil data sekaligus.

- Unduhan Kaggle menggunakan `.part`. Bila server mendukung permintaan Range, proses berlanjut dari posisi sebelumnya. Bila server mengirim berkas utuh, unduhan dimulai dari awal. ZIP diperiksa sebelum digunakan.
- `data/raw/progress.json` menyimpan waktu paling awal untuk permintaan berikutnya. Satu respons sukses disimpan atomik ke satu berkas JSON. Jalankan ulang perintah yang sama setelah terputus. Respons yang sudah ada dilewati, termasuk Store yang menyatakan data tidak tersedia. Proyek menyimpan potret tetap dan tidak melakukan penyegaran otomatis.
- [SteamSpy](https://steamspy.com/api.php) membatasi `all` satu kali per 60 detik dan permintaan lain satu kali per detik. Skrip memberi jarak 62 detik dan 1,2 detik. Tiga halaman pada pengambilan ini berisi 1.000, 1.000 dan 118 hasil. Respons pendek menghentikan paginasi.
- [Steam Store appdetails](https://store.steampowered.com/api/appdetails?appids=400&cc=us&l=english) dipanggil satu AppID per permintaan dengan jeda minimal 2,5 detik. Ini pilihan konservatif untuk endpoint yang dapat berubah. Server bisa menerapkan batas lain. Periksa [ketentuan Steam](https://steamcommunity.com/dev/apiterms) dan [referensi teknis komunitas](https://jslth.github.io/steamr/reference/appdetails.html) sebelum menambah skala.
- Permintaan API yang gagal sementara memakai jeda eksponensial hingga lima percobaan dan menunggu setidaknya 120 detik pada HTTP 429 atau lebih lama sesuai `Retry-After`. Penolakan akses lain menghentikan proses. Tidak ada penggantian IP atau pengabaian sertifikat.

## Hasil, bukti dan keterbatasan

- [Metode dan kamus data](docs/metode.md) menjelaskan rumus, batas bukti, satuan dan pemilihan sampel.
- [Temuan untuk laporan](docs/hasil.md) menyajikan keputusan awal, sensitivitas, kualitas data dan hasil model.
- [Keterbatasan](docs/keterbatasan.md) membahas estimasi SteamSpy, bias game yang bertahan, usia game dan harga setelah diskon.
- `data/processed/audit.json` dan `audit_sql.csv` berisi asal data, jumlah baris, contoh AppID, nilai kosong dan hasil pemeriksaan.
- `lintas_genre.csv`, `kandidat.csv`, `tag_terpilih.csv`, `sensitivitas.csv` dan `bukti.parquet` memuat perhitungan skenario awal. Streamlit menghitung ulang filter dari `games.parquet`. Dasbor Vercel menghitungnya dari ekspor MongoDB. Keduanya mempertahankan tabel contoh.
- `data/raw/kaggle.json`, `projection.json`, `all/`, `spy/` dan `store/` memungkinkan pemeriksaan sampai ke baris asal. Tautan aktif Steam dapat berbeda dari potret saat data diambil.

Game tidak memiliki data biaya produksi dan pemasaran di sini. Skor membantu memilih hipotesis yang layak diuji. Skor tidak membuktikan laba optimal atau menjamin jumlah pembeli. Proyek akademik ini independen dan tidak mewakili Valve, SteamSpy atau Kaggle.
