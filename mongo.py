"""Sinkronkan game ke MongoDB dan ekspor versi baca untuk web, tanpa kredensial."""
import argparse
import base64
import gzip
import hashlib
import json
import os
from pathlib import Path
from datetime import datetime, timezone
from itertools import islice

import pyarrow.parquet as pq
from pymongo import MongoClient, ReplaceOne
from pymongo.errors import PyMongoError
from common import GAMES, ROOT, OUT
from bulk import sha, save

DEST = ROOT / "web" / "server"
SOURCE = "steam-indie/v1"


def batch(cursor, size=1500):
    it = iter(cursor)
    while rows := list(islice(it, size)):
        yield rows


def documents():
    for page in pq.ParquetFile(GAMES).iter_batches(batch_size=2000):
        for game in page.to_pylist():
            game["_id"] = game["appid"]
            game["_source"] = SOURCE
            for key in ("genres", "tags"):
                game[key] = game[key].split("|") if game[key] else []
            yield game


def sync(db):
    col = db.games
    if col.find_one({"_source":{"$ne":SOURCE}}, {"_id":1}):
        raise ValueError("Koleksi berisi data lain. Sinkronisasi dibatalkan.")
    for rows in batch(documents()):
        # AppID yang sama hanya diperbarui pada dokumen milik proyek ini.
        ops = [ReplaceOne({"_id":r["_id"], "_source":SOURCE},r,upsert=True) for r in rows]
        col.bulk_write(ops,ordered=False)
    for field in ("genres","tags"):
        col.create_index([(field,1),("year",1),("price_usd",1)])
    col.create_index([("year",1),("month",1)])
    print("MongoDB • dokumen game",col.count_documents({}),flush=True)


def export(db):
    audit = json.loads((OUT/"audit.json").read_text("utf8"))
    if sha(GAMES)!=audit["sha256"]:
        raise ValueError("Sidik sumber berbeda. Jalankan clean.py kembali.")
    games = db.games
    n = games.count_documents({"_source":SOURCE})
    if n!=audit["after"] or n!=games.count_documents({}):
        raise ValueError("Jumlah MongoDB berbeda dari audit. Periksa koleksi sebelum ekspor.")
    yearly = list(games.aggregate([
        {"$match":{"genres":"Indie"}},
        {"$group":{"_id":"$year","n":{"$sum":1}}},
        {"$sort":{"_id":1}}
    ]))
    # Verifikasi lewat agregasi MongoDB, tanpa mengambil nilai dari tabel hasil contoh.
    scope = {"genres":{"$all":["Indie","Simulation"]},"year":{"$gte":2020,"$lte":2025},
             "month":4,"price_usd":{"$gte":10,"$lt":20}}
    check = list(games.aggregate([{"$match":scope},{"$group":{"_id":None,"n":{"$sum":1},
        "positive":{"$avg":"$positive_ratio"},"at_risk":{"$sum":{"$cond":[{"$and":[
            {"$ne":["$owner_low",None]},{"$lt":["$owner_low",20000]}]},1,0]}}}}]))
    # MongoDB dapat menyertakan null dari indeks multikey untuk larik kosong.
    def vocabulary(key):
        return sorted(x for x in games.distinct(key) if isinstance(x,str) and x.strip())
    genres = vocabulary("genres")
    tags = vocabulary("tags")
    gi,ti = [{name:i for i,name in enumerate(seq)} for seq in (genres,tags)]
    cols = ["appid","name","year","month","price_usd","owner_low","owner_high",
            "positive","negative","genres","tags","release_date"]
    data = []
    cursor = games.find({"_source":SOURCE},{k:1 for k in cols}).sort("_id",1).batch_size(2000)
    for g in cursor:
        values = [g[k] for k in cols[:9]]
        values.extend([[gi[t] for t in g["genres"]],[ti[t] for t in g["tags"]],g["release_date"].day])
        data.append(values)
    if len(data)!=n:
        raise ValueError("Jumlah dokumen berubah saat ekspor")
    # Server hanya memuat kolom analitik dan identitas game untuk bukti perhitungan.
    payload = {"genres":genres,"tags":tags,"rows":data}
    body = gzip.compress(json.dumps(payload,ensure_ascii=False,separators=(",",":"),allow_nan=False).encode(),
                         compresslevel=6,mtime=0)
    digest = hashlib.sha256(body).hexdigest()
    DEST.mkdir(exist_ok=True,parents=True)
    # Simpan salinan terkompresi di MongoDB agar server dengan koneksi aktif
    # bisa memuat semua baris menggunakan satu pembacaan setelah proses sinkronisasi.
    if len(body) >= 15*1024**2:
        raise ValueError("Snapshot melebihi batas aman satu dokumen MongoDB")
    meta = dict(total=n, before=audit["before"], cutoff=audit["cutoff"], sha256=digest,
                parquet=audit["sha256"], spy=audit["spy_matches"],store=audit["store_matches"],
                first=min(r[2] for r in data),last=max(r[2] for r in data),
                maxPrice=max(r[4] for r in data if r[4] is not None),
                indieYears=yearly, simulationApril=check)
    db.exports.replace_one({"_id":SOURCE},{"_id":SOURCE,"gzip":body,"meta":meta},upsert=True)
    if hashlib.sha256(db.exports.find_one({"_id":SOURCE})["gzip"]).hexdigest()!=digest:
        raise ValueError("Verifikasi ekspor MongoDB gagal")
    # Modul JSON diimpor secara statis agar pengemas server menyertakannya.
    save(DEST/"snapshot.json",{"gzip":base64.b64encode(body).decode("ascii")})
    save(DEST/"manifest.json",meta)
    print("Ekspor MongoDB",n,"game,",len(body),"byte. Audit Simulation",check)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--export-only",action="store_true",help="Gunakan koleksi yang sudah terisi")
    args = p.parse_args()
    uri = os.environ.get("MONGODB_URI","mongodb://127.0.0.1:27017")
    try:
        with MongoClient(uri,serverSelectionTimeoutMS=8000,appname="RilisIndie") as client:
            client.admin.command("ping")
            db = client.steam_indie
            if not args.export_only:
                sync(db)
            export(db)
    except (PyMongoError, ValueError) as err:
        raise SystemExit(f"Sinkronisasi gagal ({type(err).__name__}). Periksa layanan, hak akses dan konsistensi data. URI tidak dicetak.") from None


if __name__=="__main__":
    main()
