#!/usr/bin/env python3
"""Count CVEs per CWE by publication year from NVD's JSON 2.0 yearly feeds.

Used for the chart in the security chapter ("computed from NVD data").

Usage: nvd-cwe-by-year.py [--cache DIR] [--since YEAR] [--json PATH] YEAR [YEAR ...]

Downloads https://nvd.nist.gov/feeds/json/cve/2.0/nvdcve-2.0-YEAR.json.gz
into the cache directory (default: ./nvd-cache) unless already there, then
prints one Markdown table row per publication year, from --since on if
given. With --json, writes the counts to PATH instead; the book's chart and
data table are rendered from manuscript/_data/nvdCwe.json at build time:

  nvd-cwe-by-year.py --since 2008 --json manuscript/_data/nvdCwe.json 2002 ... 2026

Method: a CVE is grouped by the year of its "published" date (not its ID),
rejected CVEs (vulnStatus "Rejected") are skipped, and a CVE counts for a
CWE if any weakness entry (NVD's or the CNA's) lists it. The yearly feeds
are grouped by CVE ID year, so a publication year can need neighboring
feeds: pass every year you want counted, plus the years around them.
"""

import datetime
import gzip
import json
import os
import sys
import urllib.request
from collections import Counter, defaultdict

FEED = "https://nvd.nist.gov/feeds/json/cve/2.0/nvdcve-2.0-{}.json.gz"
MEMORY_SAFETY = {
    "CWE-119", "CWE-120", "CWE-121", "CWE-122", "CWE-125", "CWE-131", "CWE-190",
    "CWE-401", "CWE-415", "CWE-416", "CWE-476", "CWE-680", "CWE-787", "CWE-824",
    "CWE-843", "CWE-908",
}


def load(year, cache):
    os.makedirs(cache, exist_ok=True)
    path = os.path.join(cache, f"nvdcve-2.0-{year}.json.gz")
    if not os.path.exists(path):
        urllib.request.urlretrieve(FEED.format(year), path)
    with gzip.open(path, "rt", encoding="utf-8") as f:
        return json.load(f)


def main(argv):
    cache = "nvd-cache"
    since = None
    json_path = None
    while argv[:1] and argv[0].startswith("--"):
        if argv[0] == "--cache":
            cache = argv[1]
        elif argv[0] == "--since":
            since = int(argv[1])
        elif argv[0] == "--json":
            json_path = argv[1]
        else:
            sys.exit(__doc__)
        argv = argv[2:]
    years = sorted(int(y) for y in argv)
    if not years:
        sys.exit(__doc__)
    total = Counter()
    tagged = Counter()
    per_cwe = defaultdict(Counter)
    for feed_year in years:
        for item in load(feed_year, cache)["vulnerabilities"]:
            cve = item["cve"]
            if cve.get("vulnStatus") == "Rejected":
                continue
            year = int(cve["published"][:4])
            cwes = {
                d["value"]
                for w in cve.get("weaknesses", [])
                for d in w.get("description", [])
                if d["value"].startswith("CWE-")
            }
            total[year] += 1
            if cwes:
                tagged[year] += 1
            for cwe in cwes:
                per_cwe[year][cwe] += 1
            if cwes & MEMORY_SAFETY:
                per_cwe[year]["memory-safety"] += 1
    shown = [y for y in sorted(total) if y in years and (since is None or y >= since)]
    if json_path:
        rows = [
            {
                "year": year,
                "total": total[year],
                "tagged": tagged[year],
                "xss": per_cwe[year]["CWE-79"],
                "memorySafety": per_cwe[year]["memory-safety"],
            }
            for year in shown
        ]
        data = {"generated": datetime.date.today().isoformat(), "years": rows}
        with open(json_path, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
            f.write("\n")
        return
    print("| Year | All CVEs | With a CWE | CWE-79 (XSS) | XSS share of CWE-tagged | Memory-safety CWEs | Memory-safety share |")
    print("|---|---|---|---|---|---|---|")
    for year in shown:
        t = tagged[year] or 1
        xss = per_cwe[year]["CWE-79"]
        mem = per_cwe[year]["memory-safety"]
        print(f"| {year} | {total[year]:,} | {tagged[year]:,} | {xss:,} | {xss / t:.1%} | {mem:,} | {mem / t:.1%} |")


if __name__ == "__main__":
    main(sys.argv[1:])
