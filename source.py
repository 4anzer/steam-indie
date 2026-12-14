"""Baca kolom analitik saja tanpa mengekstrak deskripsi dan media."""
import csv
import io
import zipfile
import json
import pandas as pd
from bulk import ZIP, RAW, VERSION, sha, save

COLUMNS = {"AppID":"appid", "Name":"name", "Release date":"date_text",
           "Estimated owners":"owner_text", "Price":"price", "Initial price":"initial",
           "Metacritic score":"meta", "Positive":"positive", "Negative":"negative",
           "Average playtime forever":"playtime", "Genres":"genre_text", "Tags":"tag_text",
           "Last updated":"updated"}
GAME = {"action","adventure","casual","indie","massively multiplayer","racing",
        "rpg","simulation","sports","strategy","free to play","early access"}
EXCLUDE = r"(?i)\b(?:playtest|soundtrack|demo|dedicated server|beta test|test server|artbook|play test)\b"


def base():
    stamp = json.loads((RAW / "kaggle.json").read_text("utf8"))["sha256"]
    if ZIP.exists() and sha(ZIP) != stamp:
        raise ValueError("SHA-256 arsip tidak cocok")
    path = RAW / f"kaggle-v{VERSION}.parquet"
    receipt = RAW / "projection.json"
    if path.exists() and receipt.exists():
        info = json.loads(receipt.read_text("utf8"))
        if info["zip"] != stamp or info["sha256"] != sha(path):
            raise ValueError("Salinan kolom sumber tidak sesuai dengan catatan SHA-256.")
    else:
        if not ZIP.exists():
            raise FileNotFoundError("Jalankan python ingest.py --only bulk terlebih dahulu.")
        csv.field_size_limit(8_000_000)
        with zipfile.ZipFile(ZIP) as z, io.TextIOWrapper(z.open("games.csv"), encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f)
            data = pd.DataFrame.from_records(
                ([row[c] for c in COLUMNS] for row in reader), columns=list(COLUMNS.values()))
        data.to_parquet(path.with_suffix(".tmp"), index=False)
        path.with_suffix(".tmp").replace(path)
        save(receipt,dict(sha256=sha(path),zip=stamp,rows=len(data),columns=COLUMNS))
    return pd.read_parquet(path)


def targets(limit):
    # Sampel deterministik, utamakan game indie yang belum memiliki tags atau owners.
    df = base()
    keep = df.genre_text.str.contains(r"(?:^|,)Indie(?:,|$)", regex=True) & ~df.name.str.contains(EXCLUDE)
    df = df[keep].drop_duplicates("appid").copy()
    df["priority"] = (df.tag_text == "").astype(int) + (df.owner_text == "0 - 0").astype(int)
    ids = df.sample(frac=1, random_state=42).sort_values("priority", ascending=False, kind="stable")
    # Sisipkan game pembanding dari kelompok lain agar cakupan detail tidak hanya data kosong.
    other = df[df.priority == 0].sample(frac=1, random_state=43).appid.to_list()
    pool = ids.appid.to_list()
    order = [x for pair in zip(pool, other) for x in pair] + pool
    return list(dict.fromkeys(map(int, order)))[:limit]
