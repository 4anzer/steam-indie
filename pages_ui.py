"""Isi enam halaman. Semua angka mengikuti filter kecuali panel berlabel global."""
import json
import pandas as pd
import streamlit as st
import plotly.express as px
from analyze import group, trends, decision, compare, sensitivity
from common import OUT, MONTH
from display import (cards, pct, fmt, usd, month, show, bars, league, table, audit_rows,
                     COLORS, TEAL, CORAL, BLUE, LABELS)


def summary(c, k, audit):
    cards(("Game unik",fmt(k.n)),("Median pemilik",fmt(k.med_owners)),
          ("Median omzet",usd(k.med_revenue)),("Ulasan positif",pct(k.approval)))
    st.caption(f"Pemilik tersedia untuk {fmt(k.n_owners)} game • Ulasan untuk {fmt(k.n_reviews)} game • "
               f"{fmt(k.free_n)} game berharga nol. Omzet adalah estimasi kotor berdasarkan harga saat data diambil.")
    left,right = st.columns([1.25,1])
    series = trends(c)["year"]
    g = group(c,"genre")
    with left,st.container(border=True):
        st.subheader("Jumlah rilis per tahun")
        bars(series,"year","n","Total rilis tahunan",height=320)
        high = series.nlargest(1,"n").iloc[0]
        st.caption(f"Puncak dalam pilihan ini tercatat pada {int(high.year)} dengan {fmt(high.n)} rilis.")
    with right,st.container(border=True):
        st.subheader("Genre dengan rilis terbanyak")
        league(g[g.label!="Indie"],"n",6)
        st.caption("Label Indie dikeluarkan dari grafik ini agar genre lain terlihat. Satu game bisa masuk beberapa genre.")
    st.subheader("Dari arsip ke katalog")
    st.caption("Cakupan seluruh katalog sebelum filter")
    cards(("Baris Kaggle",fmt(audit["before"])),("Dikeluarkan",fmt(audit["before"]-audit["after"])),
          ("Game bersih",fmt(audit["after"])),("AppID ganda",fmt(audit["duplicate"])))
    with st.expander("Lihat audit dan cakupan API"):
        st.write(f"SteamSpy cocok dengan **{fmt(audit['spy_matches'])}** game dan Steam Store cocok dengan "
                 f"**{fmt(audit['store_matches'])}** game. Nilai lainnya berasal dari Kaggle v65.")
        st.dataframe(pd.DataFrame(audit["rejected"].items(),columns=["Alasan","Baris"]),hide_index=True)
        st.dataframe(pd.DataFrame(audit["fields"]).T[["missing","zero"]].rename(
            columns={"missing":"Kosong","zero":"Nol"}),width="stretch")
        st.caption("Tanda kosong pada kolom nol berarti pemeriksaan itu tidak berlaku.")
        st.download_button("Unduh audit JSON",json.dumps(audit,ensure_ascii=False,indent=2),
                           "audit.json","application/json",on_click="ignore")
    path = OUT/"model.json"
    if path.exists():
        model = json.loads(path.read_text("utf8"))
        if model["sha256"]==audit["sha256"]:
            with st.expander("Eksperimen Random Forest · seluruh katalog"):
                st.write("Targetnya adalah game dengan batas bawah estimasi minimal 20.000 pemilik. "
                         "Model dilatih pada rilis 2015–2023 dan diuji pada rilis 2024–2025 dengan harga serta pemilik tersedia.")
                cards(("Game uji",fmt(model["test"])),("ROC AUC",fmt(model["roc"],3)),
                      ("Presisi rata-rata",pct(model["average_precision"])),("Proporsi target",pct(model["share"])))
                imp = pd.DataFrame(model["importance"].items(),columns=["Fitur","Kontribusi"])
                bars(imp,"Fitur","Kontribusi","Kepentingan relatif fitur Random Forest",BLUE,235)
                st.caption("Kontribusi adalah proporsi penurunan ketidakmurnian pohon. Harga dan tag bisa berubah setelah rilis. "
                           "Ini evaluasi historis, sehingga hasilnya belum membuktikan kemampuan memprediksi game baru.")


def releases(c):
    frames = trends(c)
    mode = st.radio("Interval",["Tahunan","Bulanan","Per genre"],horizontal=True)
    if mode=="Tahunan":
        data = frames["year"]
        bars(data,"year","n","Rilis tiap tahun",height=390)
    elif mode=="Bulanan":
        data = frames["timeline"]
        fig = px.bar(data,x="period",y="n",labels=LABELS,color_discrete_sequence=[TEAL])
        fig.update_xaxes(rangeslider_visible=True,tickformat="%b %Y")
        show(fig,"Rilis tiap bulan kalender",425)
    else:
        all_rows = frames["by_genre"]
        top = all_rows.groupby("label").n.sum().sort_values(ascending=False).index.tolist()
        chosen = st.multiselect("Genre pembanding",top,default=top[:4])
        data = all_rows[all_rows.label.isin(chosen)]
        if data.empty:
            st.info("Pilih satu atau beberapa genre untuk melihat perbandingan.")
            return
        grid = pd.MultiIndex.from_product([frames["year"].year,chosen],names=["year","label"])
        data = data.set_index(["year","label"]).reindex(grid,fill_value=0).reset_index()
        fig = px.line(data,x="year",y="n",color="label",markers=True,labels=LABELS,color_discrete_sequence=COLORS)
        fig.update_xaxes(tickformat="d")
        show(fig,"Tren genre pilihan",405)
    st.caption("Periode tanpa observasi bisa mencerminkan celah arsip. Jumlah lintas genre tidak boleh dijumlahkan.")
    table(data,"tren")


def competition(c):
    dim = st.radio("Bandingkan",["Genre","Tag"],horizontal=True)
    data = group(c,dim.lower()).sort_values("score",ascending=False)
    value = st.selectbox("Sumbu vertikal",["med_revenue","med_owners"],format_func=LABELS.get)
    view = data[data.eligible]
    if not view.empty:
        fig = px.scatter(view,x="n",y=value,color="score",hover_name="label",log_x=True,
                         hover_data={"risk":":.1%","approval":":.1%","score":":.2f"},
                         color_continuous_scale=["#8595B0",TEAL,"#F6B254"],range_color=(0,100),
                         labels=LABELS,text="label" if dim=="Genre" else None)
        fig.update_traces(marker_size=13 if dim=="Genre" else 9,textposition="top center",cliponaxis=False)
        fig.update_xaxes(title="Jumlah game · skala logaritmik")
        show(fig,"Sebaran kompetisi dan nilai median",400)
        st.caption("Kiri atas berarti lebih sedikit pesaing dan median lebih tinggi. Arahkan ke titik untuk melihat detail.")
        st.subheader("Skor peluang tertinggi")
        league(view,"score")
    else:
        st.info("Belum ada kelompok yang memenuhi syarat skor. Perluas filter untuk membandingkan.")
    st.caption("Tabel juga mencakup kelompok yang datanya terlalu sedikit untuk diberi skor.")
    table(data,"persaingan-"+dim)
    if len(data):
        member = st.selectbox("Periksa anggota kelompok",data.label.tolist())
        col = "genres" if dim=="Genre" else "tags"
        audit_rows(c,f"list_contains(string_split({col},'|'),?)",[member],"kelompok")


def prices(c):
    data = group(c,"price")
    a,b = st.columns(2)
    with a:
        st.subheader("Median pemilik")
        bars(data,"price_bucket","med_owners","Median pemilik per kelas harga")
    with b:
        st.subheader("Rata-rata ulasan positif")
        bars(data,"price_bucket","approval","Rasio ulasan per kelas harga",CORAL)
    st.caption("Harga dalam USD. Gratis berarti harga tercatat nol. Kelas 20–30 mencakup tepat USD 30.")
    st.subheader("Omzet dan jumlah pesaing")
    bars(data,"price_bucket","med_revenue","Median omzet kotor per kelas harga",BLUE,245)
    table(data,"harga")
    st.caption("Omzet game gratis hanya memodelkan pembelian awal. Pendapatan iklan dan transaksi dalam game tidak tercakup.")


def seasons(c):
    data = group(c,"month")
    ok = data[data.eligible].sort_values(["season","n"],ascending=[False,True])
    if len(ok):
        win = ok.iloc[0]
        cards(("Bulan teratas",month(win.month)),("Game",fmt(win.n)),
              ("Median pemilik",fmt(win.med_owners)),("Pemilik per pesaing",fmt(win.season,2)))
        st.caption(f"Dari {len(ok)} bulan yang memenuhi syarat. Indeks membagi median pemilik dengan jumlah rilis pada bulan tersebut di semua tahun terpilih.")
    else:
        st.info("Belum cukup data untuk menetapkan bulan teratas.")
    plot = data.copy()
    plot["month"] = plot.month.map(lambda x:month(x)[:3])
    plot["season"] = plot.season.where(plot.eligible)
    bars(plot,"month","season","Perbandingan daya tarik bulanan",height=260)
    bars(plot,"month","n","Jumlah pesaing pada setiap bulan",CORAL,230)
    table(data,"musim")
    st.caption("Jika median pemilik sama, indeks mengutamakan bulan yang lebih sepi. Ini tidak membuktikan pengaruh tanggal peluncuran.")


def recommend(c, mode, limits, selected):
    opts = group(c,"genre").label.tolist()
    if not opts:
        st.info("Tidak ada genre yang tersedia.")
        return
    opts = ["Otomatis"] + opts
    default = selected if selected in opts else opts[0]
    a,b = st.columns(2)
    genre = a.selectbox("Genre yang akan dikembangkan",opts,index=opts.index(default))
    budget = b.number_input("Batas harga jual (USD)",min_value=0., max_value=float(limits[1]),
        value=0. if mode=="Gratis" else min(20.,float(limits[1])) if limits[0]<=20 else float(limits[1]),
        step=1.,disabled=mode=="Gratis",help="Isi 0 untuk game gratis. Nilai positif hanya memilih game berbayar.")
    if budget<limits[0] or (budget==0 and mode=="Berbayar"):
        st.warning("Batas harga bertentangan dengan filter. Sesuaikan harga atau jenis akses di panel samping.")
        return
    cross = compare(c,budget)
    automatic = genre=="Otomatis"
    if automatic:
        if cross.empty or cross.index_value.max()<=0:
            st.warning("Data lintas genre belum memadai. Perluas filter atau pilih genre secara manual.")
            return
        genre = cross.iloc[0].label
        st.caption(f"Mode otomatis memilih {genre} dari {len(cross)} kombinasi genre, harga, dan bulan berdasarkan indeks tertinggi. Label Indie tidak dipakai sebagai genre pesaing.")
    scores,ranked,tags,raw = decision(c,genre,budget)
    pick = scores[scores.label==genre]
    if pick.empty:
        st.info("Tidak ada game untuk genre dan anggaran tersebut. Coba rentang harga lain.")
        return
    g = pick.iloc[0]
    st.caption(f"Pembanding memuat {fmt(g.n)} game {genre} setelah filter dan batas harga. "
               +("Skor omzet semua game gratis adalah nol. Peringkat kombinasinya memakai pemilik." if budget==0 else "Game gratis dikeluarkan dari rekomendasi harga berbayar."))
    if ranked.empty or ranked.index_value.max()<=0:
        st.warning("Belum cukup bukti untuk memilih kombinasi harga dan bulan. Perluas tahun, genre, tag atau batas harga.")
        table(raw,"kombinasi-terbatas")
        return
    top = ranked.iloc[0]
    safe = ranked.sort_values(["risk","index_value"],ascending=[True,False]).iloc[0]
    p = ranked.n.rank(method="average",pct=True).loc[top.name]
    level = "Rendah" if p<=1/3 else "Sedang" if p<=2/3 else "Tinggi"
    if ranked.n.nunique()==1:
        level = "Setara"
    cards(("Skor genre / 100",fmt(g.score,2)),("Harga acuan",usd(top.med_price,2)),
          ("Bulan rilis",month(top.month)),("Kompetisi",level))
    st.caption("Skor genre membandingkan semua bulan sekaligus. Indeks pilihan membandingkan kombinasi harga dan bulan setelah memperhitungkan risiko.")
    st.subheader(f"{genre} · {month(top.month)}")
    if not bool(g.eligible):
        st.caption("Skor genre dikosongkan karena cakupan keseluruhan rendah meski ada kombinasi yang memadai.")
    st.write(f"Di kelompok **{top.price_bucket} USD**, ada **{fmt(top.n)} game** yang rilis pada bulan ini. "
             f"Median estimasi pemiliknya **{fmt(top.med_owners)}** dan rata-rata ulasan positifnya **{pct(top.approval)}**. "
             f"Harga acuan mengikuti median harga pada kelompok tersebut.")
    st.write(f"Pilihan ini mendapat indeks tertinggi dari {len(ranked)} kombinasi yang memenuhi syarat. "
             f"Kompetisi dihitung dari posisi jumlah game terhadap kombinasi lain, dibagi menjadi tiga tingkat.")
    if budget:
        st.caption(f"Estimasi omzet median {usd(top.med_revenue)}. Jika semua game dihitung dengan ujung bawah dan atas rentang pemilik, "
                   f"mediannya menjadi {usd(top.low_revenue)} hingga {usd(top.high_revenue)}. Ini bukan laba atau selang kepercayaan.")
    if (ranked.index_value==top.index_value).sum()>1:
        st.info("Ada indeks yang sama. Urutan berikutnya mempertimbangkan risiko, ukuran sampel, lalu urutan bulan.")
    st.subheader("Jika ingin menekan risiko")
    if safe.risk == top.risk:
        st.write(f"Pilihan **{month(top.month)}** juga mencapai risiko terendah untuk genre ini. "
                 f"Sebanyak **{pct(top.risk)}** dari {fmt(top.n_owners)} game yang punya estimasi berada di rentang pemilik terbawah.")
    else:
        st.write(f"Risiko terendah tercatat pada **{month(safe.month)}**, kelompok **{safe.price_bucket} USD**, "
                 f"dengan {fmt(safe.n)} game. Sebanyak **{pct(safe.risk)}** game yang punya data pemilik masih berada di rentang terbawah, "
                 f"dibanding **{pct(top.risk)}** pada opsi indeks tertinggi.")
    st.caption("Risiko di sini adalah proporsi game dengan batas bawah pemilik di bawah 20.000. Angka ini tidak mengukur kemungkinan rugi.")
    valid_tags = tags[tags.eligible & ~tags.label.isin([genre,"Indie","Early Access","Free to Play"])]
    if len(valid_tags) and budget>0:
        lead = valid_tags.sort_values(["score","risk"],ascending=[False,True]).iloc[0]
        low = valid_tags.sort_values(["risk","score"],ascending=[True,False]).iloc[0]
        st.subheader("Tag untuk diuji bersama genre ini")
        st.write(f"Di antara tag pembanding pada {fmt(top.n)} game pilihan, **{lead.label}** memiliki skor peluang tertinggi "
                 f"({fmt(lead.score,1)}/100 dari {fmt(lead.n)} game, risiko {pct(lead.risk)}). "
                 f"**{low.label}** mencatat risiko terendah ({pct(low.risk)} dari {fmt(low.n)} game).")
        st.caption("Tag yang mendekati ambang 30 game sensitif terhadap perubahan kecil. Gunakan temuan ini sebagai hipotesis desain.")
    st.subheader("Genre dan tag pembanding")
    left,right = st.columns(2)
    with left:
        st.markdown("**Genre dalam batas harga**")
        league(scores[scores.label!="Indie"],"score" if budget else "med_owners",6)
    with right:
        st.markdown(f"**Tag pada pilihan {genre} · {month(top.month)}**")
        league(valid_tags,"score" if budget else "med_owners",6)
    st.caption("Skor genre dan tag dihitung terpisah. Tag hanya memakai kelompok harga dan bulan terpilih. "
               "Untuk menguji tag tertentu bersama bulan dan harga, pilih tag itu di panel samping.")
    with st.expander("Apakah hasilnya berubah jika periode digeser?"):
        st.caption("Perbandingan ini mengeluarkan satu tahun pertama atau terakhir dari sampel. Perubahan hasil menandakan pilihan sensitif terhadap tahun rilis.")
        check = sensitivity(c,budget,None if automatic else genre)
        if check.empty:
            st.info("Pilih lebih dari satu tahun untuk melakukan perbandingan ini.")
        else:
            table(check,"sensitivitas")
    with st.expander("Periksa perhitungan dan semua kombinasi"):
        st.write("Indeks pilihan = skor mentah kombinasi × (1 − risiko). Untuk game gratis, ganti omzet dengan pemilik. "
                 "Baris dengan cakupan rendah tidak ikut menentukan pilihan.")
        table(ranked,"kandidat")
        table(scores.sort_values("score",ascending=False),"genre-anggaran")
        table(tags.sort_values("score",ascending=False),"tag-pilihan")
        table(cross,"lintas-genre")
        table(raw,"semua-kombinasi")
    audit_rows(c,"list_contains(string_split(genres,'|'),?) AND price_bucket=? AND month=? AND price_usd<=?",
               [genre,top.price_bucket,int(top.month),budget],"pilihan")
