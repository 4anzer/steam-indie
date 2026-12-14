"""Pengujian Streamlit di data asli, tanpa browser eksternal."""
import unittest
from pathlib import Path
from streamlit.testing.v1 import AppTest

ROOT = Path(__file__).resolve().parents[1]


class TestUI(unittest.TestCase):
    def start(self):
        self.app = AppTest.from_file(str(ROOT/"app.py"),default_timeout=70)
        self.check()

    def check(self):
        self.app.run()
        self.assertFalse(self.app.exception, str(self.app.exception))
        self.assertFalse(self.app.error, str(self.app.error))

    def page(self, name):
        self.app.radio(key="page").set_value(name)
        self.check()

    def test_navigasi(self):
        self.start()
        for p in self.app.radio(key="page").options:
            self.page(p)
            self.assertTrue(self.app.title)
            self.assertTrue(self.app.get("plotly_chart"), p)
            if p=="Tren rilis":
                for val in ["Bulanan","Per genre"]:
                    next(r for r in self.app.radio if r.label=="Interval").set_value(val)
                    self.check()
            if p=="Persaingan":
                next(r for r in self.app.radio if r.label=="Bandingkan").set_value("Tag")
                self.check()
            if p=="Rekomendasi":
                budget = next(r for r in self.app.number_input if "Batas harga" in r.label)
                budget.set_value(12.)
                self.check()
                self.assertTrue(self.app.metric)

    def test_filter(self):
        self.start()
        self.app.toggle(key="indie").set_value(False)
        self.app.selectbox(key="genre").set_value("RPG")
        self.app.selectbox(key="tag").set_value("Action")
        self.app.radio(key="mode").set_value("Berbayar")
        self.app.slider(key="years").set_range(2018,2023)
        self.app.number_input(key="hi").set_value(20.)
        self.check()
        self.assertTrue(self.app.metric)
        self.app.number_input(key="lo").set_value(21.)
        self.check()
        self.assertTrue(self.app.warning)
        self.app.number_input(key="lo").set_value(5.)
        self.app.radio(key="mode").set_value("Gratis")
        self.check()
        self.assertTrue(self.app.info)
        next(b for b in self.app.button if "Atur ulang" in b.label).click()
        self.check()
        self.assertTrue(self.app.metric)
        self.app.radio(key="mode").set_value("Gratis")
        self.page("Rekomendasi")
        self.assertTrue(self.app.info or self.app.warning or self.app.metric)


if __name__=="__main__":
    unittest.main()
