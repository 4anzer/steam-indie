"""Unduh arsip Kaggle versi tetap, dengan kelanjutan HTTP bila didukung."""
from pathlib import Path
import hashlib
import json
import os
import zipfile
from datetime import datetime, timezone
import time
import requests

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "data" / "raw"
RAW.mkdir(parents=True, exist_ok=True)
VERSION = 65
URL = "https://www.kaggle.com/api/v1/datasets/download/fronkongames/steam-games-dataset"
ZIP = RAW / f"steam-v{VERSION}.zip"


def save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf8")
    os.replace(tmp, path)


def now():
    return datetime.now(timezone.utc).isoformat()


def sha(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def download():
    meta = RAW / "kaggle.json"
    part = ZIP.with_suffix(".part")
    if ZIP.exists() and meta.exists():
        if sha(ZIP) != json.loads(meta.read_text("utf8"))["sha256"]:
            raise ValueError("Arsip lokal berubah. Periksa berkas Kaggle.")
        return
    if not ZIP.exists():
        for attempt in range(5):
            n = part.stat().st_size if part.exists() else 0
            try:
                headers = {"Range": f"bytes={n}-"} if n else {}
                with requests.get(URL, params={"datasetVersionNumber": VERSION},
                                  headers=headers, stream=True, timeout=(15, 100)) as r:
                    if r.status_code in (401, 403):
                        raise RuntimeError("Akses Kaggle ditolak. Periksa izin dataset.")
                    if r.status_code == 429:
                        time.sleep(max(60, int(r.headers.get("Retry-After", 60))))
                        continue
                    r.raise_for_status()
                    if "html" in r.headers.get("Content-Type", ""):
                        raise RuntimeError("Kaggle tidak mengirim ZIP. Periksa halaman dataset.")
                    append = n and r.status_code == 206
                    if append and not r.headers.get("Content-Range","").startswith(f"bytes {n}-"):
                        raise ValueError("Offset unduhan salah.")
                    with part.open("ab" if append else "wb") as out:
                        for c in r.iter_content(1024**2):
                            out.write(c)
                with zipfile.ZipFile(part) as z:
                    if "games.csv" not in z.namelist() or z.testzip():
                        raise ValueError("Arsip rusak atau format berubah.")
                part.replace(ZIP)
                break
            except requests.exceptions.SSLError:
                raise
            except requests.RequestException as e:
                print("Gangguan Kaggle", type(e).__name__, n, flush=True)
                time.sleep(3 * 2**attempt)
        if not ZIP.exists():
            raise RuntimeError("Unduhan belum selesai, jalankan lagi.")
    save(meta, dict(url=URL, version=VERSION, downloaded=now(),
                    bytes=ZIP.stat().st_size, sha256=sha(ZIP)))
    print("Arsip siap", ZIP)


if __name__ == "__main__":
    download()
