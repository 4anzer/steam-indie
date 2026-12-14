"""Checkpoint per respons, satu proses, jeda permanen per layanan."""
import argparse
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import json
from pathlib import Path
import time
import requests
from bulk import RAW, download, now, save
from filelock import FileLock

SPY = "https://steamspy.com/api.php"
STORE = "https://store.steampowered.com/api/appdetails"
STATE = RAW / "progress.json"


def wait_seconds(header):
    if not header:
        return 0
    try:
        return max(0, float(header))
    except ValueError:
        return max(0, (parsedate_to_datetime(header) - datetime.now(timezone.utc)).total_seconds())


def fetch(service, key, url, params):
    dest = RAW / service / f"{key}.json"
    if dest.is_file():
        return
    state = json.loads(STATE.read_text("utf8")) if STATE.exists() else {}
    host = "store" if service == "store" else "spy"
    interval = {"store": 2.5, "spy": 1.2}[host]
    for i in range(5):
        deadline = max(state.get(host, 0), state.get(service, 0))
        time.sleep(max(0, deadline - time.time()))
        state[host] = time.time() + interval
        if service == "all":
            state["all"] = time.time() + 62
        save(STATE, state)
        retry = 0
        try:
            r = requests.get(url, params=params, timeout=(12, 50),
                             headers={"User-Agent": "SteamIndieStudy/1.0 (academic analysis)"})
            if r.status_code == 429:
                retry = max(120, wait_seconds(r.headers.get("Retry-After")))
            elif 400 <= r.status_code < 500:
                raise RuntimeError(f"{service} menolak permintaan HTTP {r.status_code}, dihentikan.")
            r.raise_for_status()
            data = r.json()
            if service == "all" and data in ([], {}):
                save(dest, {"retrieved": now(), "url": r.url, "data": {}})
                return
            valid = (isinstance(data, dict) and
                     ((service == "store" and isinstance(data.get(str(key)), dict)
                       and "success" in data[str(key)]) or
                      (service == "spy" and str(data.get("appid")) in {str(key), "999999"}) or
                      (service == "all" and data and all(str(k).isdigit() for k in data))))
            if not valid:
                raise ValueError("Format respons berubah atau halaman kosong")
            save(dest, {"retrieved": now(), "url": r.url, "data": data})
            print(service, key, len(data), flush=True)
            return
        except requests.exceptions.SSLError:
            raise
        except (requests.RequestException, ValueError) as e:
            state[host] = time.time() + max(5 * 2**i, retry)
            save(STATE, state)
            print(service, key, type(e).__name__, "percobaan", i+1, flush=True)
    raise RuntimeError(f"{service}/{key} gagal. Progres tersimpan, ulang perintah.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pages", type=int, default=3, help="Total halaman SteamSpy mulai 0")
    parser.add_argument("--details", type=int, default=40, help="Total game untuk detail kedua API")
    parser.add_argument("--store-ids", type=int, nargs="*", default=[400,620,550,413150],
                        help="AppID tambahan untuk mengecek kelengkapan Metacritic")
    parser.add_argument("--only", choices=["bulk","pages","details","all"], default="all")
    args = parser.parse_args()
    if args.pages < 0 or args.details < 0:
        parser.error("Jumlah tidak boleh negatif.")
    with FileLock(str(RAW / "ingest.lock"), timeout=0):
        if args.only in ("bulk", "all"):
            download()
        if args.only in ("pages", "all"):
            for page in range(args.pages):
                fetch("all", page, SPY, {"request":"all","page":page})
                if len(json.loads((RAW/"all"/f"{page}.json").read_text("utf8"))["data"]) < 1000:
                    break
        if args.only in ("details", "all"):
            from source import targets
            ids = targets(args.details) if args.details else []
            for appid in dict.fromkeys(ids + args.store_ids):
                if appid in ids:
                    fetch("spy", appid, SPY, {"request":"appdetails", "appid":appid})
                fetch("store", appid, STORE, {"appids":appid, "cc":"us", "l":"english",
                      "filters":"basic,release_date,genres,price_overview,metacritic"})


if __name__ == "__main__":
    main()

