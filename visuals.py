"""Gaya grafik Plotly untuk st.plotly_chart: responsif dan mengikuti tema Streamlit otomatis."""

from __future__ import annotations

import plotly.graph_objects as go

# Dipakai bersama style_chart(fig) saat memanggil st.plotly_chart.
PLOTLY_CHART_CONFIG: dict = {
    "displaylogo": False,
    "responsive": True,
    "displayModeBar": False,
    "scrollZoom": False,
}


def style_chart(fig: go.Figure) -> go.Figure:
    """Kembalikan figure yang lebih rapi untuk embed Streamlit.

    Hanya menyentuh latar transparan, autosize, margin, dan label hover.
    Tidak mengubah sumbu, legenda, warna jejak, tinggi, templat Plotly, atau judul figure.
    Tema terang/gelap tetap dari Streamlit (tanpa menetapkan template di sini).
    """
    fig.update_layout(
        autosize=True,
        paper_bgcolor="rgba(0,0,0,0)",
        plot_bgcolor="rgba(0,0,0,0)",
        margin=dict(t=8, b=8, l=8, r=8, autoexpand=True),
        hoverlabel=dict(align="left", namelength=-1),
        hovermode="closest",
    )
    return fig