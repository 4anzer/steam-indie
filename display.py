"""Format tampilan dan grafik interaktif yang dipakai lintas halaman."""
import io
import pandas as pd
import plotly.express as px
from visuals import style_chart, PLOTLY_CHART_CONFIG
import streamlit as st
from common import MONTH, BANDS

TEAL = "#14AD9E"
CORAL = "#F17D60"
BLUE = "#5597E7"
COLORS = [TEAL, CORAL, BLUE, "#B38BEA", "#D4AA40", "#7299A8", "#A49E62", "#D75E9A", "#3BB9DC", "#6571CE"]
LABELS = dict(label="Kelompok", n="Game", year="Tahun", period="Periode", month="Bulan",
              med_revenue="Median omzet (USD)", med_price="Median harga (USD)",
              med_owners="Median pemilik", approval="Ulasan positif", risk="Risiko",
              price_bucket="Harga (USD)", score="Skor", season="Pemilik per pesaing",
              n_reviews="Ada ulasan", n_owners="Ada pemilik", n_revenue="Ada omzet",
              coverage="Cakupan omzet", review_coverage="Cakupan ulasan", raw_score="Skor mentah",
              low_revenue="Median bawah (USD)", high_revenue="Median atas (USD)",
              eligible="Memadai", index_value="Indeks pilihan")


def fmt(v, places=0):
    return "—" if pd.isna(v) else f"{v:,.{places}f}".translate(str.maketrans(",.",".,"))


def usd(v, places=0):
    return "—" if pd.isna(v) else "US$" + fmt(v, places)


def pct(v):
    return "—" if pd.isna(v) else fmt(100*v,1)+"%"


def month(v):
    return MONTH[int(v)-1]


def cards(*items):
    for col, (title,value) in zip(st.columns(len(items)),items):
        col.metric(title,value,border=True)


def show(fig, alt, height=325):
    style_chart(fig)
    fig.update_layout(height=height, margin=dict(t=24,b=10,l=8,r=12), font_size=13,
                      legend=dict(orientation="h",y=1.05,yanchor="bottom",title=None))
    fig.update_yaxes(gridcolor="rgba(125,145,155,.18)",zeroline=False)
    fig.update_xaxes(showgrid=False,automargin=True)
    st.plotly_chart(fig, width="stretch", config=PLOTLY_CHART_CONFIG, alt=alt)


def bars(df,x,y,alt,color=TEAL,height=310):
    if not df[y].notna().any():
        st.info("Data metrik ini belum tersedia untuk filter tersebut.")
        return
    fig = px.bar(df, x=x, y=y, labels=LABELS, color_discrete_sequence=[color])
    fig.update_xaxes(title=None, type="category")
    fig.update_traces(marker_line_width=0,marker_cornerradius=5)
    if y in ("risk","approval"):
        fig.update_yaxes(tickformat=".0%", range=[0,1])
    show(fig,alt,height)


def league(df, key, limit=8):
    view = df.dropna(subset=[key]).nlargest(limit,key).sort_values(key)
    if view.empty:
        st.info("Belum ada kelompok dengan data memadai.")
        return
    fig = px.bar(view, y="label", x=key, labels=LABELS, orientation="h",
                 color_discrete_sequence=[TEAL], text=[fmt(v,1 if key=="score" else 0) for v in view[key]])
    fig.update_yaxes(title=None)
    fig.update_traces(marker_cornerradius=5,textposition="auto")
    show(fig,"Peringkat "+LABELS[key],max(220,40*len(view)+55))


def table(df, key, height=320):
    view = df.copy()
    if "month" in view:
        view["month"] = view.month.map(month,na_action="ignore")
    for c in ["risk","approval","coverage","review_coverage"]:
        if c in view:
            view[c] = view[c].map(pct)
    for col in view.select_dtypes(include="float").columns:
        view[col] = view[col].round(3)
    view = view.rename(columns=LABELS)
    st.dataframe(view, hide_index=True, width="stretch", height=min(height,38+36*len(view)))
    st.download_button("Unduh tabel CSV",df.to_csv(index=False).encode("utf-8-sig"),
                       f"{key}.csv", "text/csv", key=key, on_click="ignore",icon=":material/download:")


def audit_rows(con, clause="true", args=None, key="bukti"):
    with st.expander("Telusuri game dan sumber data",icon=":material/database:"):
        st.caption("50 contoh pertama menurut AppID. Ekspor Parquet memuat seluruh baris yang dipilih dan sumber tiap kolom.")
        sql = "SELECT * FROM sample WHERE "+clause+" ORDER BY appid"
        rows = con.execute(sql+" LIMIT 50", args or []).df()
        rows.insert(0,"Steam","https://store.steampowered.com/app/"+rows.appid.astype(str))
        st.dataframe(rows,hide_index=True,height=250,column_config={
            "Steam":st.column_config.LinkColumn(display_text="Buka")})
        if st.button("Siapkan semua baris",key=key+"-prepare"):
            buf = io.BytesIO()
            con.execute(sql,args or []).df().to_parquet(buf,index=False,compression="zstd")
            st.download_button("Unduh Parquet",buf.getvalue(),f"{key}.parquet",
                               key=key+"-file",on_click="ignore")
