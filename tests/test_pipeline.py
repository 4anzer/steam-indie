"""Uji silang angka memakai Pandas, independen dari agregasi DuckDB."""
from datetime import datetime
import json
from unittest import TestCase
from unittest.mock import patch

import pandas as pd
from analyze import connect, group, compare, decision
from common import band, BANDS, OUT, GAMES
from bulk import RAW, sha
from clean import interval, labels
from ingest import fetch, SPY


class Pipeline(TestCase):
    def test_batas(self):
        # Hanya masukan unit test, tidak masuk ke data analisis.
        self.assertEqual([band(v) for v in [0,4.99,5,10,20,30,30.01]],BANDS[:5]+BANDS[4:])
        self.assertEqual(interval("20,000 .. 50,000"),(20000,50000))
        self.assertIsNone(interval("0 - 0"))
        self.assertIsNone(interval("500 - 1"))
        self.assertEqual(labels(" A , a, ,RPG"),["A","RPG"])

    def test_jejak(self):
        audit = json.loads((OUT/"audit.json").read_text("utf8"))
        self.assertEqual(audit["before"],audit["after"]+sum(audit["rejected"].values()))
        self.assertEqual(audit["sha256"],sha(GAMES))
        df = pd.read_parquet(GAMES)
        self.assertEqual(len(df),audit["after"])
        self.assertEqual(df.spy_file.notna().sum(),audit["spy_matches"])
        self.assertEqual(df.store_match.sum(),audit["store_matches"])
        self.assertTrue((df.loc[df.reviews==0,"positive_ratio"].isna()).all())
        self.assertEqual(df.tag_count.tolist(),[len(v.split("|")) if v else 0 for v in df.tags])
        self.assertTrue(df.price_usd.map(band,na_action="ignore").equals(df.price_bucket))

    def test_checkpoint(self):
        for folder,seconds in [("all",60),("spy",1),("store",2)]:
            dates = sorted(datetime.fromisoformat(json.loads(p.read_text("utf8"))["retrieved"])
                           for p in (RAW/folder).glob("*.json"))
            self.assertTrue(dates)
            # Respons bisa bervariasi dalam latensi. Jam permintaan dikendalikan ingest.
            self.assertGreaterEqual((dates[-1]-dates[0]).total_seconds(),(len(dates)-1)*seconds-2)
        with patch("ingest.requests.get",side_effect=AssertionError("Checkpoint dilewati")):
            fetch("all",0,SPY,{"request":"all","page":0})

    def test_rekomendasi(self):
        with connect(years=(2020,2025),indie=True) as db:
            best = compare(db,20.).iloc[0]
            scores,ranked,tags,_ = decision(db,best.label,20.)
            choice = ranked.iloc[0]
            self.assertEqual(choice.month,best.month)
            self.assertEqual(choice.price_bucket,best.price_bucket)
            self.assertTrue(scores.score.dropna().between(0,100.000001).all())
            self.assertTrue(tags.score.dropna().between(0,100.000001).all())
            self.assertTrue(group(db,"tag").query("eligible==False").score.isna().all())
        full = pd.read_parquet(GAMES)
        subset = full.loc[full.year.between(2020,2025) & full.genres.str.split("|",regex=False).map(
            lambda x: "Indie" in x and best.label in x) & (full.price_usd>0) & (full.price_usd<=20)
            & (full.price_bucket==choice.price_bucket) & (full.month==choice.month)]
        self.assertEqual(set(subset.appid),set(pd.read_parquet(OUT/"bukti.parquet").appid))
        self.assertEqual(len(subset),choice.n)
        self.assertAlmostEqual(subset.price_usd.median(),choice.med_price)
        ratio = (subset.positive/(subset.positive+subset.negative)).mean()
        risk = (subset.owner_low.dropna()<20000).mean()
        median = (((subset.owner_high+subset.owner_low)/2)*subset.price_usd).median()
        self.assertAlmostEqual(median*ratio/len(subset)*(1-risk),choice.index_value)
        self.assertAlmostEqual(risk,choice.risk)

    def test_kosong(self):
        with connect(prices=(0,0),mode="Berbayar") as db:
            self.assertTrue(group(db,"genre").empty)
            self.assertTrue(compare(db,20.).empty)
