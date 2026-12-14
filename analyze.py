"""Satu mesin agregasi dipakai oleh CLI dan dasbor."""
import duckdb
import pandas as pd
from common import OUT, GAMES, BANDS

MIN = 30
DIMS = {"genre":"genres", "tag":"tags"}
METRICS = """
    count(*) AS n, count(owners) AS n_owners, count(positive_ratio) AS n_reviews,
    count(revenue) AS n_revenue, median(owners) AS med_owners,
    median(price_usd) AS med_price, median(revenue) AS med_revenue,
    median(owner_low*price_usd) AS low_revenue, median(owner_high*price_usd) AS high_revenue,
    avg(positive_ratio) AS approval, avg((owner_low < 20000)::INT) AS risk,
    count(revenue)/count(*) AS coverage, count(positive_ratio)/count(*) AS review_coverage
"""


def group(con, dim, *, cohort="sample"):
    # Hanya nama kolom tetap yang boleh masuk ke SQL. Nilai filter selalu parameter.
    if cohort not in {"sample","shortlist","affordable"}:
        raise ValueError("Kelompok data tidak dikenal")
    if dim in DIMS or dim=="cross":
        col = "tags" if dim=="tag" else "genres"
        source = f"(SELECT *, unnest(string_split({col},'|')) AS label FROM {cohort}) WHERE label<>''"
        if dim!="tag":
            source += " AND label NOT IN ('Free To Play','Early Access')"
        keys = "label"
        if dim=="cross":
            source += " AND label<>'Indie'"
            keys += ", price_bucket, month"
    else:
        source = cohort
        keys = {"price":"price_bucket", "month":"month", "joint":"price_bucket, month"}[dim]
    frame = con.sql(f"SELECT {keys}, {METRICS} FROM {source} GROUP BY {keys} ORDER BY {keys}").df()
    frame["eligible"] = ((frame.n_revenue >= MIN) & (frame.n_reviews >= MIN)
                         & (frame.coverage >= .5) & (frame.review_coverage >= .5))
    frame["raw_score"] = frame.med_revenue * frame.approval / frame.n
    frame["season"] = frame.med_owners / frame.n
    valid = frame.raw_score.where(frame.eligible)
    # Normalisasi terhadap nilai tertinggi. Nol berarti peluang terukur nol.
    peak = valid.max()
    frame["score"] = 100 * valid / peak if peak > 0 else valid * 0
    if "price_bucket" in frame:
        frame["order"] = frame.price_bucket.map(dict(zip(BANDS,range(6))))
        frame = frame.sort_values(["order"] + (["month"] if dim=="joint" else [])).drop(columns="order")
    return frame.reset_index(drop=True)


def connect(years=None, prices=None, genre=None, tag=None, mode="Semua", indie=False):
    con = duckdb.connect(config={"threads":4})
    con.read_parquet(str(GAMES)).create_view("catalog")
    clauses = ["true"]
    args = []
    for col, pair in [("year",years),("price_usd",prices)]:
        if pair:
            clauses.append(f"{col} BETWEEN ? AND ?")
            args.extend(pair)
    for col, label in [("genres","Indie" if indie else None),("genres",genre),("tags",tag)]:
        if label:
            clauses.append(f"list_contains(string_split({col},'|'),?)")
            args.append(label)
    if mode in ("Gratis","Berbayar"):
        clauses.append("price_usd=0" if mode=="Gratis" else "price_usd>0")
    con.execute("CREATE TEMP TABLE sample AS SELECT * FROM catalog WHERE " + " AND ".join(clauses),args)
    return con


def trends(con):
    return {
        "year":con.sql("SELECT year, count(*) n FROM sample GROUP BY year ORDER BY year").df(),
        "timeline":con.sql("""SELECT date_trunc('month', release_date) AS period, count(*) n
            FROM sample GROUP BY period ORDER BY period""").df(),
        "by_genre":con.sql("""SELECT year, label, count(*) n FROM
          (SELECT year, unnest(string_split(genres,'|')) AS label FROM sample)
          WHERE label NOT IN ('Free To Play','Early Access') GROUP BY year,label ORDER BY year,label""").df()
    }


def rank_joint(frame, free=False):
    # Hindari pemenang semu dengan mengabaikan sel tipis dan melaporkan seri.
    ok = frame[frame.eligible & ((frame.price_bucket=="Gratis")==free)].copy()
    if free:
        ok["index_value"] = ok.season * ok.approval * (1-ok.risk)
    else:
        ok["index_value"] = ok.raw_score * (1-ok.risk)
    return ok.sort_values(["index_value","risk","n","month"],ascending=[False,True,False,True])


def affordable(con, budget):
    # Skor genre dibandingkan dengan genre lain dalam batas harga yang sama.
    price_clause = "price_usd = 0" if budget == 0 else "price_usd > 0 AND price_usd <= ?"
    con.execute("CREATE OR REPLACE TEMP TABLE affordable AS SELECT * FROM sample WHERE "+price_clause,
                [] if budget==0 else [budget])


def compare(con, budget):
    affordable(con,budget)
    return rank_joint(group(con,"cross",cohort="affordable"),budget==0)


def decision(con, genre, budget):
    affordable(con,budget)
    scores = group(con,"genre",cohort="affordable")
    con.execute("""CREATE OR REPLACE TEMP TABLE shortlist AS SELECT * FROM affordable WHERE
                 list_contains(string_split(genres,'|'),?)""",[genre])
    joint = group(con,"joint",cohort="shortlist")
    ranked = rank_joint(joint,budget==0)
    if not ranked.empty:
        top = ranked.iloc[0]
        con.execute("DELETE FROM shortlist WHERE month<>? OR price_bucket<>?",
                    [int(top.month),top.price_bucket])
    tags = group(con,"tag",cohort="shortlist")
    return scores, ranked, tags, joint


def sensitivity(con, budget, genre=None):
    """Bandingkan hasil setelah membuang satu tahun di tepi periode."""
    lo,hi = con.sql("SELECT min(year), max(year) FROM sample").fetchall()[0]
    if lo is None or lo==hi:
        return pd.DataFrame()
    affordable(con,budget)
    rows = []
    for start,end in [(lo,hi),(lo+1,hi),(lo,hi-1)]:
        clause = " AND list_contains(string_split(genres,'|'),?)" if genre else ""
        con.execute("CREATE OR REPLACE TEMP TABLE shortlist AS SELECT * FROM affordable WHERE year BETWEEN ? AND ?"+clause,
                    [start,end,genre] if genre else [start,end])
        frame = group(con,"joint" if genre else "cross",cohort="shortlist")
        valid = rank_joint(frame,budget==0)
        record = {"Periode":f"{start}–{end}","Kombinasi":len(valid)}
        if len(valid) and valid.iloc[0].index_value > 0:
            item = valid.iloc[0]
            record.update(label=genre or item.label,month=int(item.month),price_bucket=item.price_bucket,
                          med_price=item.med_price,n=int(item.n),risk=item.risk,index_value=item.index_value)
        rows.append(record)
    return pd.DataFrame(rows)


def main():
    # Jalankan dua SELECT terpisah agar hasil pemeriksaan pertama tetap terlihat.
    with duckdb.connect() as db:
        sql = (OUT.parents[1]/"audit.sql").read_text("utf-8-sig")
        sql = sql.replace("data/processed/games.parquet",GAMES.as_posix().replace("'","''"))
        check,examples = db.extract_statements(sql)
        audit = db.execute(check).df()
        audit.to_csv(OUT/"audit_sql.csv",index=False,encoding="utf-8-sig")
        failures = db.execute(examples).df()
        if not audit.lolos.all() or len(failures):
            raise ValueError(f"Audit gagal. Periksa audit_sql.csv dan contoh berikut {failures.head()}")
        print(len(audit),"pemeriksaan SQL lulus")
    with connect() as con:
        frames = trends(con)
        for dim in ["genre","tag","price","month"]:
            frames[dim] = group(con,dim)
        for name, data in frames.items():
            data.to_parquet(OUT/f"{name}.parquet", index=False)
            print(name, len(data))
    with connect(indie=True, years=(2020,2025)) as con:
        cross = compare(con,20.)
        if cross.empty:
            print("Tidak ada kelompok memadai.")
            return
        genre = cross.iloc[0].label
        scores, combos, tags, joint = decision(con, genre, 20.)
        for name, frame in [("lintas_genre",cross), ("kandidat",combos), ("tag_terpilih",tags)]:
            frame.to_csv(OUT/f"{name}.csv",index=False,encoding="utf-8-sig")
        con.sql("SELECT * FROM shortlist ORDER BY appid").df().to_parquet(OUT/"bukti.parquet",index=False)
        sensitivity(con,20.).to_csv(OUT/"sensitivitas.csv",index=False,encoding="utf-8-sig")
        print("Simulasi awal | Indie",genre,"2020-2025, maks. USD 20")
        print(scores[scores.label==genre].to_string(index=False))
        print(combos.head(3).to_string(index=False))
        print(tags[tags.eligible].nlargest(5,"score")[["label","n","score","risk"]].to_string(index=False))


if __name__ == "__main__":
    main()
