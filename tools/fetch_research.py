"""For local development: fetch optional upstream data and verify the pinned snapshot checksum."""
from pathlib import Path
from urllib.request import urlopen, Request
import hashlib
import os

ROOT=Path(__file__).resolve().parents[1]
URL="https://raw.githubusercontent.com/vincentarelbundock/Rdatasets/master/csv/lme4/sleepstudy.csv"
EXPECTED="20922ddc87d538bf2344f73d49000eeb2d7e14934b6191a3e071fefc329942c4"
target=ROOT/"references/sleepstudy.csv"
if __name__=="__main__":
    print("Optional sleepstudy data has unresolved row-level redistribution terms. Use it for local research; do not publicly host without verifying permission.")
    if target.exists():
        raw=target.read_bytes()
    else:
        with urlopen(Request(URL,headers={"User-Agent":"CognitiveLens research importer"}),timeout=20) as response:
            raw=response.read(500_001)
    if len(raw)>500_000 or hashlib.sha256(raw).hexdigest()!=EXPECTED:
        raise RuntimeError("Upstream changed or file checksum differs; review before updating.")
    if not target.exists():
        target.write_bytes(raw)
    print("Verified:",target.name,EXPECTED)
