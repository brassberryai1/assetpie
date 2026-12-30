#!/usr/bin/env python3
"""Daily analytics generator for MarketPulse Pro (zero third-party deps).

Reads real public NSE endpoints/files already stored in data/nse/ and emits compact
static JSONs consumed directly by js/app/research/edgehub.js:
  - data/nse/edge_breadth.json
  - data/nse/sector_rotation.json
  - data/nse/fii_dii.json

Fails closed: if a remote source refuses or returns malformed data, the existing
file is left untouched and no synthetic numbers are written.
"""
from __future__ import annotations

import json
import os
import urllib.request
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NSE_DIR = os.path.join(ROOT, "data", "nse")


def load_json(path: str):
    if not os.path.exists(path):
        return None
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def save_json(path: str, payload) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, separators=(",", ":"), ensure_ascii=False)


def build_breadth_and_rotation() -> None:
    eod = load_json(os.path.join(NSE_DIR, "eod.json"))
    ic = load_json(os.path.join(NSE_DIR, "index-constituents.json"))
    cnd = load_json(os.path.join(NSE_DIR, "candles.json"))
    if not eod or "q" not in eod:
        print("skip: eod.json missing")
        return

    q = eod["q"]
    adv = dec = unch = near_h = near_l = total = 0
    for arr in q.values():
        if not isinstance(arr, list) or len(arr) < 5:
            continue
        c, pc = float(arr[3] or 0), float(arr[4] or 0)
        h52 = float(arr[6] or 0) if len(arr) > 6 else 0.0
        l52 = float(arr[7] or 0) if len(arr) > 7 else 0.0
        if c <= 0 or pc <= 0:
            continue
        total += 1
        ch = (c / pc - 1.0) * 100.0
        if ch > 0.05:
            adv += 1
        elif ch < -0.05:
            dec += 1
        else:
            unch += 1
        if h52 > 0 and c >= h52 * 0.97:
            near_h += 1
        if l52 > 0 and c <= l52 * 1.03:
            near_l += 1

    breadth = {
        "asOf": eod.get("date", ""),
        "updated": datetime.now(timezone.utc).isoformat(),
        "total": total,
        "adv": adv,
        "dec": dec,
        "unch": unch,
        "adr": round(adv / dec, 2) if dec > 0 else None,
        "nearHigh": near_h,
        "nearLow": near_l,
        "above50Pct": cnd.get("above50") if isinstance(cnd, dict) else None,
    }
    save_json(os.path.join(NSE_DIR, "edge_breadth.json"), breadth)
    print(f"wrote edge_breadth.json ({total} stocks, {adv}/{dec})")

    if not ic or "indices" not in ic:
        return
    indices = ic["indices"]

    def extract_syms(entry):
        if isinstance(entry, list):
            return [x[0] if isinstance(x, list) else x for x in entry if x]
        if isinstance(entry, dict) and isinstance(entry.get("rows"), list):
            return [x[0] for x in entry["rows"] if isinstance(x, list) and x]
        return []

    def avg_chg(syms):
        s = n = up = 0
        for sym in syms:
            arr = q.get(sym)
            if not isinstance(arr, list) or len(arr) < 5:
                continue
            c, pc = float(arr[3] or 0), float(arr[4] or 0)
            if c > 0 and pc > 0:
                ch = (c / pc - 1.0) * 100.0
                s += ch
                n += 1
                if ch > 0:
                    up += 1
        return (s / n if n else 0.0), (up / n * 100.0 if n else 0.0), n

    nifty_chg, _, _ = avg_chg(extract_syms(indices.get("NIFTY 50", [])))
    sectors = []
    for name, entry in indices.items():
        if name.upper() in ("NIFTY 50", "NIFTY 100", "NIFTY MIDCAP 50", "NIFTY MIDCAP 100", "NIFTY SMALLCAP 100"):
            continue
        syms = extract_syms(entry)
        avg, br_pct, n = avg_chg(syms)
        if not n:
            continue
        rs_ratio = round(100.0 + (avg - nifty_chg) * 5.0, 2)
        rs_mom = round(100.0 + (br_pct - 50.0) * 0.14, 2)
        if rs_ratio >= 100 and rs_mom >= 100:
            quad = "Leading"
        elif rs_ratio >= 100:
            quad = "Weakening"
        elif rs_mom < 100:
            quad = "Lagging"
        else:
            quad = "Improving"
        sectors.append({
            "name": name.replace("NIFTY ", ""),
            "fullName": name,
            "avgChg": round(avg, 2),
            "breadthPct": round(br_pct, 1),
            "rsRatio": rs_ratio,
            "rsMom": rs_mom,
            "quad": quad,
            "count": n,
        })
    sectors.sort(key=lambda x: x["rsRatio"], reverse=True)
    save_json(os.path.join(NSE_DIR, "sector_rotation.json"), {
        "asOf": eod.get("date", ""),
        "updated": datetime.now(timezone.utc).isoformat(),
        "sectors": sectors,
    })
    print(f"wrote sector_rotation.json ({len(sectors)} sectors)")


def fetch_fii_dii() -> None:
    req = urllib.request.Request(
        "https://www.nseindia.com/api/fiidiiTradeReact",
        headers={
            "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36",
            "Accept": "application/json",
            "Referer": "https://www.nseindia.com/reports/fii-dii",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            if resp.status != 200:
                print(f"skip fii_dii: HTTP {resp.status}")
                return
            rows = json.loads(resp.read().decode("utf-8"))
    except Exception as exc:
        print(f"skip fii_dii: {exc}")
        return

    if not isinstance(rows, list) or not rows:
        print("skip fii_dii: empty response")
        return

    fii_net = dii_net = None
    day = ""
    for r in rows:
        cat = str(r.get("category", "")).upper()
        day = day or str(r.get("date", ""))
        try:
            net = float(r.get("netValue", 0))
        except Exception:
            continue
        if "FII" in cat or "FPI" in cat:
            fii_net = round(net, 2)
        elif "DII" in cat:
            dii_net = round(net, 2)

    if fii_net is None and dii_net is None:
        return

    out_path = os.path.join(NSE_DIR, "fii_dii.json")
    prev = load_json(out_path) or {"history": []}
    hist = [x for x in prev.get("history", []) if x.get("date") != day]
    latest = {"date": day, "fiiNet": fii_net, "diiNet": dii_net}
    hist.insert(0, latest)
    hist = hist[:60]
    fii5 = round(sum(float(x["fiiNet"] or 0) for x in hist[:5]), 2)
    dii5 = round(sum(float(x["diiNet"] or 0) for x in hist[:5]), 2)
    save_json(out_path, {
        "latest": latest,
        "fii5d": fii5,
        "dii5d": dii5,
        "history": hist,
        "updated": datetime.now(timezone.utc).isoformat(),
    })
    print(f"wrote fii_dii.json ({day}: FII={fii_net}, DII={dii_net})")


if __name__ == "__main__":
    build_breadth_and_rotation()
    fetch_fii_dii()
