"""Gabungkan per AppID, buat satu observasi per game dan audit perubahan."""
from collections import Counter
import json
import math
import re
import unicodedata
import pandas as pd
import duckdb
from bulk import RAW, save, now, sha
from common import GAMES, OUT, band
from source import base, GAME, EXCLUDE

CUTOFF = "2026-12-13"  # Tanggal publikasi versi 65, bukan tanggal komputer.


def number(v):
    try:
        n = float(v)
        return n if 0 <= n < math.inf else None
    except (ValueError, TypeError):
        return None


def interval(v):
    pair = re.fullmatch(r"\s*(\d+)\s*(?:-|\.\.)\s*(\d+)\s*", str(v).replace(",", ""))
    if pair:
        lo, hi = map(int, pair.groups())
        if 0 < hi and lo <= hi:
            return lo, hi
    return None


def labels(seq):
    if isinstance(seq, str):
        seq = seq.split(",")
    if not isinstance(seq, (list, dict, tuple)):
        return []
    unique = {}
    for item in seq:
        s = " ".join(unicodedata.normalize("NFKC", str(item)).replace("|"," ").split())
        if s and s.casefold() not in ("none", "nan", "null"):
            unique.setdefault(s.casefold(), s)
    return list(unique.values())


def sources():
    spy, store = {}, {}
    for group in ["all", "spy", "store"]:
        for p in sorted((RAW / group).glob("*.json")):
            d = json.loads(p.read_text("utf8"))["data"]
            if group == "store":
                row = d[p.stem]
                if row.get("success") and str(row["data"].get("steam_appid")) == p.stem:
                    store[int(p.stem)] = row["data"]
                continue
            for item in d.values() if group == "all" else [d]:
                k = int(item["appid"])
                if k > 0 and k != 999999:
                    spy[k] = (item, f"{group}/{p.name}")
    return spy, store


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    raw = base()
    spy, store = sources()
    counts = Counter()
    examples = {}
    def omit(reason, key):
        counts[reason] += 1
        if len(examples.setdefault(reason, [])) < 3:
            examples[reason].append(str(key))
    data = raw.copy()
    data["appid"] = pd.to_numeric(data.appid, errors="coerce")
    good = data.appid.gt(0) & data.appid.mod(1).eq(0) & data.name.str.strip().ne("")
    for k in data.loc[~good, "appid"]:
        omit("identitas tidak valid", k)
    data = data.loc[good].sort_values("updated", ascending=False, kind="stable")
    dup = data.duplicated("appid")
    for k in data.loc[dup, "appid"]:
        omit("AppID ganda", k)
    data = data.loc[~dup]
    rows = []
    for r in data.itertuples(index=False):
        k = int(r.appid)
        a, ref = spy.get(k, ({}, None))
        b = store.get(k, {})
        rel = b.get("release_date") or {}
        if b and (b.get("type") != "game" or rel.get("coming_soon")):
            omit("Store non-game atau belum terbit", k)
            continue
        if re.search(EXCLUDE, r.name):
            omit("indikasi demo, playtest atau konten tambahan", k)
            continue
        bg = labels([g["description"] for g in b.get("genres", [])])
        original = bg or labels(r.genre_text)
        genres = [g for g in original if g.casefold() in GAME]
        software = {"utilities", "game development", "audio production", "photo editing",
                    "video production", "design & illustration", "software training",
                    "animation & modeling", "web publishing", "accounting", "movie", "documentary"}
        if any(g.casefold() in software for g in original):
            omit("indikasi perangkat lunak atau film", k)
            continue
        if not genres:
            omit("genre game tidak teridentifikasi", k)
            continue
        spytags = labels(a.get("tags"))
        tags = spytags or labels(r.tag_text)
        bounds = interval(a.get("owners"))
        owner_src = "SteamSpy" if bounds else "Kaggle"
        bounds = bounds or interval(r.owner_text)
        lo, hi = bounds or (None, None)
        owners = (lo+hi)/2 if bounds else None
        price = number(r.price)
        price_src = "Kaggle"
        detail = b.get("price_overview") or {}
        if b.get("is_free") is True:
            price, price_src = 0., "Store"
        elif detail.get("currency") == "USD" and number(detail.get("final")) is not None:
            price, price_src = float(detail["final"])/100, "Store"
        elif number(a.get("price")) is not None:
            price, price_src = float(a["price"])/100, "SteamSpy"
        pos, neg = number(r.positive), number(r.negative)
        review_src = "Kaggle"
        if number(a.get("positive")) is not None and number(a.get("negative")) is not None:
            pos, neg = number(a["positive"]), number(a["negative"])
            review_src = "SteamSpy"
        play = number(a.get("average_forever"))
        meta = number((b.get("metacritic") or {}).get("score"))
        rows.append(dict(appid=k, name=r.name.strip(), bulk_date=r.date_text,
             store_date=rel.get("date"), genres="|".join(genres), tags="|".join(tags),
             price_usd=price, is_f2p=bool(b.get("is_free")) or "Free To Play" in genres,
             owner_low=lo, owner_high=hi, owners=owners, positive=pos, negative=neg,
             metacritic=meta or number(r.meta) or None,
             playtime_minutes=play if play is not None else number(r.playtime),
             spy_file=ref, store_match=bool(b), price_source=price_src if price is not None else None,
             owners_source=owner_src if bounds else None, review_source=review_src,
             genres_source="Store" if bg else "Kaggle", tags_source="SteamSpy" if spytags else ("Kaggle" if tags else None),
             metacritic_source="Store" if meta else ("Kaggle" if number(r.meta) else None),
             playtime_source="SteamSpy" if play is not None else "Kaggle"))
    df = pd.DataFrame(rows)

    def dates(col):
        # Jangan mengarang hari pertama untuk tanggal tanpa hari.
        return pd.to_datetime(col, format="%b %d, %Y", errors="coerce").fillna(
               pd.to_datetime(col, format="%d %b, %Y", errors="coerce"))
    detail = dates(df.pop("store_date"))
    df["date_source"] = detail.notna().map({True:"Store",False:"Kaggle"})
    df["release_date"] = detail.fillna(dates(df.pop("bulk_date")))
    invalid = df.release_date.isna() | (df.release_date > CUTOFF)
    for k in df.loc[invalid, "appid"]:
        omit("tanggal tidak lengkap atau melewati snapshot", k)
    df = df.loc[~invalid].copy()
    for col in ["genres","tags"]:
        vocab = Counter(x for s in df[col] for x in s.split("|") if x)
        canonical = {}
        for s, _ in vocab.most_common():
            canonical.setdefault(s.casefold(), s)
        df[col] = df[col].map(lambda s: "|".join(canonical[x.casefold()] for x in s.split("|") if x))
    df["price_bucket"] = df.price_usd.map(band, na_action="ignore")
    # DuckDB menghitung fitur tanpa menggandakan baris untuk setiap tag.
    with duckdb.connect() as con:
        con.register("staging", df)
        result = con.sql("""
          SELECT * EXCLUDE(release_date), release_date::DATE AS release_date,
                 year(release_date) AS year, month(release_date) AS month,
                 price_usd = 0 AS is_free, CASE WHEN tags='' THEN 0 ELSE len(string_split(tags,'|')) END AS tag_count,
                 round(owners*price_usd, 2) AS revenue,
                 positive + negative AS reviews, positive/nullif(positive+negative,0) AS positive_ratio
          FROM staging ORDER BY appid
        """).df()
    assert len(result) == result.appid.nunique() >= 50000
    assert len(raw) == len(result) + sum(counts.values())
    assert result.positive_ratio.dropna().between(0,1).all()
    assert result.price_usd.dropna().ge(0).all()
    tmp = GAMES.with_suffix(".tmp")
    result.to_parquet(tmp, compression="zstd", index=False)
    tmp.replace(GAMES)
    checks = {}
    for c in ["owners","price_usd","positive_ratio","tags","metacritic","playtime_minutes","revenue"]:
        v = result[c]
        missing = v.isna() if c != "tags" else v.eq("")
        checks[c] = dict(missing=int(missing.sum()), zero=int((v==0).sum()) if c!="tags" else None,
                         examples=result.loc[missing,"appid"].head(3).tolist())
        if c in ["price_usd","revenue","owners"]:
            p25,p75 = v.quantile([.25,.75])
            high = v > p75+3*(p75-p25)
            checks[c].update(outliers=int(high.sum()), high_examples=result.loc[high,"appid"].head(3).tolist())
    stats = dict(created=now(), cutoff=CUTOFF, before=len(raw), after=len(result),
                 duplicate=int(dup.sum()), rejected=counts, examples=examples, fields=checks,
                 spy_unique=len(spy), spy_matches=int(result.spy_file.notna().sum()),
                 store_success=len(store), store_matches=int(result.store_match.sum()),
                 api_files={k:len(list((RAW/k).glob("*.json"))) for k in ("all","spy","store")},
                 start=str(result.release_date.min().date()), end=str(result.release_date.max().date()),
                 sha256=sha(GAMES), kaggle=json.loads((RAW/"kaggle.json").read_text("utf8")))
    save(OUT/"audit.json", stats)
    print(json.dumps(stats, indent=2))


if __name__ == "__main__":
    main()
