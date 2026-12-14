"""Evaluasi historis, tanpa mengklaim prediksi penjualan masa depan."""
import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import average_precision_score, roc_auc_score, balanced_accuracy_score
from sklearn.preprocessing import MultiLabelBinarizer
from common import OUT, GAMES
from bulk import save, sha


def main():
    data = pd.read_parquet(GAMES)
    # Beri waktu akumulasi dan hindari tahun 2026 yang belum lengkap.
    data = data[data.year.between(2015,2025) & data.owner_low.notna() & data.price_usd.notna()].copy()
    train = data.year < 2024
    labels = data.genres.str.split("|",regex=False)
    mlb = MultiLabelBinarizer().fit(labels[train])
    genres = mlb.transform(labels)
    x = np.column_stack([data.price_usd, data.month, data.tag_count, genres])
    y = (data.owner_low >= 20000).astype(int).values
    clf = RandomForestClassifier(n_estimators=100, min_samples_leaf=30, max_depth=12,
                                 class_weight="balanced", n_jobs=3, random_state=41)
    clf.fit(x[train],y[train])
    pred = clf.predict_proba(x[~train])[:,1]
    imp = clf.feature_importances_
    test = data.loc[~train,["appid","year","owner_low"]].copy()
    test["model_score"] = pred
    test["actual_high"] = y[~train]
    test.to_parquet(OUT/"holdout.parquet", index=False)
    stats = dict(sha256=sha(GAMES),train=int(train.sum()),test=len(pred),share=float(y[~train].mean()),
                 roc=float(roc_auc_score(y[~train],pred)),
                 average_precision=float(average_precision_score(y[~train],pred)),
                 balanced_accuracy=float(balanced_accuracy_score(y[~train],pred>=.5)),
                 importance=dict(zip(["Harga","Bulan","Jumlah tag","Genre"],
                                     map(float,[*imp[:3],imp[3:].sum()]))))
    save(OUT/"model.json",stats)
    print(stats)


if __name__ == "__main__":
    main()
