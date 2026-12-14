"""Uji kontrak data/processed/games.parquet lewat DuckDB.

Data boleh belum ada: seluruh kelas dilewati, bukan dianggap gagal.
Tidak mengunduh, tidak menginstal, tidak menulis berkas data.
"""
import unittest
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[1]
GAMES = ROOT / "data" / "processed" / "games.parquet"
# Jalur POSIX agar DuckDB di Windows tidak bingung dengan backslash.
PARQUET = GAMES.as_posix().replace("'", "''")
KOLOM = (
    "appid",
    "name",
    "release_date",
    "price_usd",
    "owners",
    "revenue",
    "positive_ratio",
    "genres",
    "tags",
)
# Kolom selain appid boleh kosong.
KOLOM_OPSIONAL = KOLOM[1:]


def baca(query):
    """Satu kueri SELECT ke Parquet, koneksi ditutup setelahnya."""
    with duckdb.connect() as con:
        return con.execute(query).fetchall()


class TestData(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not GAMES.is_file():
            raise unittest.SkipTest("data/processed/games.parquet belum ada")

    def test_skema(self):
        nama = {baris[0] for baris in baca(
            f"DESCRIBE SELECT * FROM read_parquet('{PARQUET}')"
        )}
        hilang = [kolom for kolom in KOLOM if kolom not in nama]
        self.assertEqual(hilang, [], f"kolom wajib hilang: {hilang}")

    def test_kunci_unik_dan_jumlah(self):
        n, unik, kosong = baca(f"""
            SELECT count(*),
                   count(DISTINCT appid),
                   count(*) FILTER (WHERE appid IS NULL)
            FROM read_parquet('{PARQUET}')
        """)[0]
        self.assertGreaterEqual(n, 50000, f"baris={n}")
        self.assertEqual(n, unik, "appid duplikat")
        self.assertEqual(kosong, 0, "appid kosong")

    def test_null_diizinkan(self):
        # appid wajib terisi; kolom lain boleh NULL tanpa menggagalkan uji.
        kosong_appid = baca(f"""
            SELECT count(*) FROM read_parquet('{PARQUET}')
            WHERE appid IS NULL
        """)[0][0]
        self.assertEqual(kosong_appid, 0)
        daftar = ", ".join(KOLOM_OPSIONAL)
        baca(f"SELECT {daftar} FROM read_parquet('{PARQUET}') LIMIT 1")

    def test_revenue_satu_sen(self):
        # Rumus sama dengan kontrak: round(owners * price_usd) ke sen.
        # Bandingkan di DuckDB agar pecahan biner Pandas tidak ikut campur.
        salah = baca(f"""
            SELECT count(*) FROM read_parquet('{PARQUET}')
            WHERE owners IS NOT NULL
              AND price_usd IS NOT NULL
              AND (
                    revenue IS NULL
                    OR abs(
                         revenue - round(
                           cast(owners AS DECIMAL(18, 2))
                           * cast(price_usd AS DECIMAL(18, 2)),
                           2
                         )
                       ) > 0.01
                  )
        """)[0][0]
        self.assertEqual(salah, 0, f"baris revenue di luar 1 sen: {salah}")
        # Bila owners atau harga kosong, omzet juga kosong.
        yatim = baca(f"""
            SELECT count(*) FROM read_parquet('{PARQUET}')
            WHERE (owners IS NULL OR price_usd IS NULL)
              AND revenue IS NOT NULL
        """)[0][0]
        self.assertEqual(yatim, 0, f"revenue terisi saat owners/harga kosong: {yatim}")

    def test_rasio(self):
        # Nilai terisi harus di [0, 1]; NULL diizinkan.
        salah = baca(f"""
            SELECT count(*) FROM read_parquet('{PARQUET}')
            WHERE positive_ratio IS NOT NULL
              AND (positive_ratio < 0 OR positive_ratio > 1)
        """)[0][0]
        self.assertEqual(salah, 0, f"rasio di luar 0..1: {salah}")


if __name__ == "__main__":
    unittest.main()
