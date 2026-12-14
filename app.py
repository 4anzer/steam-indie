"""Jalankan dari direktori proyek dengan python -m streamlit run app.py."""
import json
import duckdb
import streamlit as st
from analyze import connect, METRICS
from common import GAMES, OUT
from display import fmt, audit_rows
from pages_ui import summary, releases, competition, prices, seasons, recommend

st.set_page_config(page_title="Rilis Indie · Steam", page_icon=":material/sports_esports:",
                   layout="wide", initial_sidebar_state="auto")
st.html("""
<style>
.block-container{padding-top:3.6rem;max-width:1500px}
[data-testid="stSidebar"] [data-testid="stRadio"] label {padding:.16rem 0}
[data-testid="stMetricValue"]{font-size:clamp(1.15rem,2vw,1.95rem);font-weight:650;letter-spacing:-.04em}
[data-testid="stMetric"]{border-top:3px solid #14ad9e}
h1,h2,h3{letter-spacing:-.035em;line-height:1.16}
h1{font-size:clamp(1.85rem,3.3vw,2.85rem)!important}
h3{font-size:1.26rem!important}
.brand{display:flex;align-items:center;gap:.55rem;font-size:1.4rem;font-weight:760;letter-spacing:-.05em}
.signal{background:#108d80;border-radius:10px;display:flex;gap:3px;align-items:end;padding:9px;width:37px;height:37px}
.signal i{width:4px;border-radius:2px;background:white}
.kicker{font-weight:700;font-size:.75rem;letter-spacing:.13em;color:#11998b}
@media(max-width:700px){.block-container{padding:3.8rem 1rem 2rem} [data-testid="stMetricValue"]{font-size:1.5rem}}
</style>""")
if not GAMES.exists() or not (OUT/"audit.json").exists():
    st.error("Katalog belum siap. Jalankan python ingest.py, python clean.py, lalu python analyze.py dari folder proyek.")
    st.stop()
audit = json.loads((OUT/"audit.json").read_text("utf8"))


@st.cache_data(show_spinner=False)
def options(version):
    with duckdb.connect() as db:
        db.read_parquet(str(GAMES)).create_view("catalog")
        def values(col):
            return [r[0] for r in db.sql(f"""SELECT DISTINCT val FROM (
                SELECT unnest(string_split({col},'|')) val FROM catalog)
                WHERE val<>'' ORDER BY val""").fetchall()]
        return (*db.sql("SELECT min(year),max(year),max(price_usd) FROM catalog").fetchall()[0],
                values("genres"), values("tags"))


y0,y1,pmax,genres,tags = options(GAMES.stat().st_mtime_ns)
menus = ["Ringkasan","Tren rilis","Persaingan","Harga","Musim rilis","Rekomendasi"]
titles = ["Pasar game indie di Steam","Kapan jumlah rilis meningkat?",
          "Peta persaingan genre dan tag","Harga, pemilik, dan ulasan",
          "Bulan rilis dan jumlah pesaing","Pilih harga dan bulan rilis"]


def reset():
    for name in ["years","indie","genre","tag","mode","lo","hi"]:
        st.session_state.pop(name,None)


with st.sidebar:
    st.html("""<div class="brand"><span class="signal"><i style="height:35%"></i><i style="height:65%"></i>
             <i style="height:100%"></i></span>Rilis Indie</div>""")
    page = st.radio("Halaman",menus,label_visibility="collapsed", key="page")
    st.divider()
    st.markdown("**Filter katalog**")
    indie = st.toggle("Hanya game berlabel Indie",True,key="indie")
    years = st.slider("Tahun rilis",int(y0),int(y1),(2020,2025),step=1,key="years")
    genre = st.selectbox("Genre",["Semua"]+[g for g in genres if g not in ("Free To Play","Early Access")],key="genre")
    tag = st.selectbox("Tag",["Semua"]+tags,key="tag")
    mode = st.radio("Akses",["Semua","Gratis","Berbayar"],horizontal=True,key="mode")
    a,b = st.columns(2)
    lo = a.number_input("Min. USD",0.,float(pmax),0.,step=1.,key="lo")
    hi = b.number_input("Maks. USD",0.,float(pmax),float(pmax),step=1.,key="hi")
    st.button("Atur ulang filter",on_click=reset,icon=":material/restart_alt:",width="stretch")
    st.caption("Tema terang atau gelap tersedia di menu ⋮ → Settings → Theme.")
idx = menus.index(page)
st.html(f'<div class="kicker">STEAM &nbsp; / &nbsp; ANALISIS RILIS &nbsp; · &nbsp; 0{idx+1} / 06</div>')
st.title(titles[idx] if indie or idx else "Pasar game di Steam")
if lo>hi:
    st.warning("Harga minimum melebihi harga maksimum. Sesuaikan filter harga.")
    st.stop()
if years[1]>=2026:
    st.warning(f"Tahun 2026 belum lengkap. Tanggal rilis terakhir di katalog {audit['end']}.")
with connect(years,(lo,hi),None if genre=="Semua" else genre,None if tag=="Semua" else tag,mode,indie) as con:
    k = con.sql(f"SELECT {METRICS}, count(*) FILTER (WHERE is_free) AS free_n FROM sample").df().iloc[0]
    if not k.n:
        st.info("Tidak ada game yang cocok. Longgarkan rentang harga, tahun, atau pilihan label.")
        st.stop()
    desc = [f"{years[0]}–{years[1]}", "Indie" if indie else "Seluruh katalog"]
    desc.extend(v for v in (genre,tag,mode) if v!="Semua")
    if lo>0 or hi<pmax:
        desc.append(f"USD {fmt(lo,2)}–{fmt(hi,2)}")
    desc.append(f"{fmt(k.n)} game")
    st.caption("   /   ".join(desc))
    if idx==0:
        summary(con,k,audit)
    elif idx==5:
        recommend(con,mode,(lo,hi),genre)
    else:
        [releases,competition,prices,seasons][idx-1](con)
    if idx not in (2,5):
        audit_rows(con)
    with st.expander("Cara membaca angka dan batas analisis",icon=":material/info:"):
        st.markdown("""
- **Pemilik** memakai titik tengah rentang estimasi. Rentang 0–0 dianggap kosong. Banyak game memiliki titik tengah yang sama persis.
- **Omzet** memakai estimasi pemilik × harga USD saat pengambilan. Diskon historis, bundel, biaya produksi, pajak, pengembalian dana, dan bagian Steam tidak dihitung. Angka ini tidak menunjukkan laba.
- **Ulasan positif** memakai rata-rata rasio positif per game yang memiliki ulasan. Setiap game berbobot sama. Data kosong dilewati ketika menghitung median atau rata-rata.
- **Skor peluang** = median omzet × rata-rata rasio positif ÷ jumlah game. Skor relatif = 100 × skor mentah ÷ skor tertinggi dalam kelompok yang dibandingkan. Bila semuanya nol, skornya nol. Skor bukan persentase sukses.
- **Syarat skor** minimal 30 game dengan omzet dan 30 dengan ulasan, masing-masing mencakup minimal 50% kelompok. Rumus menguntungkan ceruk kecil. Genre dan tag tumpang tindih.
- **Risiko** mengukur bagian game dengan batas bawah pemilik di bawah 20.000 dari game yang estimasinya tersedia. Angka rendah lebih disukai. Kelompok dengan banyak data kosong bisa bias.
- **Usia game** dan hilangnya game yang ditarik dari toko bisa memengaruhi hasil. Uji ulang dengan tahun lebih sempit. Genre Indie merupakan label katalog, bukan verifikasi ukuran studio.
""")
        st.caption("Sumber • [Kaggle v65](https://www.kaggle.com/datasets/fronkongames/steam-games-dataset/versions/65) · "
                   "[SteamSpy](https://steamspy.com/api.php) · [Steam Store](https://store.steampowered.com/) · "
                   "Proyek akademik independen tanpa afiliasi dengan Valve.")
