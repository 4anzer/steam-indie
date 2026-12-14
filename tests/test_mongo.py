"""Uji baca-saja koleksi steam_indie.games lewat PyMongo.

PyMongo opsional. URI dari MONGODB_URI, bawaan mongodb://127.0.0.1:27017.
Skip jika paket, server, atau data belum ada. Tidak menulis database.
URI tidak dicetak.
"""
import os
import unittest

try:
    from pymongo import MongoClient
    from pymongo.errors import PyMongoError
except ImportError:
    MongoClient = None
    PyMongoError = Exception

URI = os.environ.get("MONGODB_URI", "mongodb://127.0.0.1:27017")
JUMLAH = 144946
SIMULASI = 126
# Saringan sama dengan audit Mongo: Simulation + Indie, April, 2020–2025, USD 10 s.d. <20.
SARINGAN = {
    "genres": {"$all": ["Indie", "Simulation"]},
    "year": {"$gte": 2020, "$lte": 2025},
    "month": 4,
    "price_usd": {"$gte": 10, "$lt": 20},
}


def sebagai_long(kolom):
    return {"$convert": {"input": kolom, "to": "long", "onError": None, "onNull": None}}


class TestMongo(unittest.TestCase):
    client = None
    games = None

    @classmethod
    def setUpClass(cls):
        if MongoClient is None:
            raise unittest.SkipTest("PyMongo belum terpasang")
        try:
            cls.client = MongoClient(
                URI, serverSelectionTimeoutMS=3000, appname="TesaQA"
            )
            cls.client.admin.command("ping")
        except PyMongoError:
            if cls.client is not None:
                cls.client.close()
                cls.client = None
            raise unittest.SkipTest("server MongoDB belum ada")
        cls.games = cls.client.get_database("steam_indie").get_collection("games")
        if cls.games.estimated_document_count() == 0:
            cls.client.close()
            cls.client = None
            raise unittest.SkipTest("koleksi steam_indie.games belum ada")

    @classmethod
    def tearDownClass(cls):
        if cls.client is not None:
            cls.client.close()
            cls.client = None

    def test_jumlah(self):
        n = self.games.count_documents({})
        self.assertEqual(n, JUMLAH, f"jumlah={n}")

    def test_id_sama_appid(self):
        # Bandingkan sebagai long agar int dan long dianggap sama.
        beda = list(self.games.aggregate([
            {"$match": {"$expr": {
                "$ne": [sebagai_long("$_id"), sebagai_long("$appid")]
            }}},
            {"$count": "n"},
        ]))
        n = beda[0]["n"] if beda else 0
        self.assertEqual(n, 0, f"_id berbeda appid: {n}")

    def test_simulasi_april(self):
        n = self.games.count_documents(SARINGAN)
        self.assertEqual(n, SIMULASI, f"subset={n}")


if __name__ == "__main__":
    unittest.main()
