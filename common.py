"""Definisi bersama agar label pada laporan dan web identik."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "data" / "processed"
GAMES = OUT / "games.parquet"
MONTH = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli",
         "Agustus", "September", "Oktober", "November", "Desember"]
BANDS = ["Gratis", "<5", "5–<10", "10–<20", "20–30", ">30"]


def band(price):
    if price == 0:
        return BANDS[0]
    for i, ceiling in enumerate((5, 10, 20), 1):
        if price < ceiling:
            return BANDS[i]
    return BANDS[4 if price <= 30 else 5]
