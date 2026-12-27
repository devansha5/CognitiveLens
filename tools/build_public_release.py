"""Create a GitHub-safe source archive without optional dataset rows or private state."""
from pathlib import Path
import tempfile, shutil, sys
from zipfile import ZipFile, ZIP_DEFLATED
from tools.ingest_research import load_data,write_snapshot
from tools.build_standalone import build
ROOT=Path(__file__).resolve().parents[1]
EXCLUDE_NAMES={"data","__pycache__",".DS_Store",".git",".env",".venv","node_modules","dist"}
EXCLUDE_PATHS={"references/sleepstudy.csv","static/research-data.js","static/research-data.json","CognitiveLens.html"}
def build_public(out:Path):
    with tempfile.TemporaryDirectory() as td:
        dst=Path(td)/"CognitiveLens";dst.mkdir()
        for src in sorted(ROOT.rglob("*")):
            if not src.is_file():continue
            rel=src.relative_to(ROOT)
            if any(x in EXCLUDE_NAMES for x in rel.parts) or rel.as_posix() in EXCLUDE_PATHS:continue
            target=dst/rel;target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(src,target)
        docs=load_data(dst/"references")
        assert len(docs)==1 and docs[0]["metadata"]["id"]=="lakens-stroop"
        write_snapshot(docs,dst);build(dst)
        with ZipFile(out,"w",ZIP_DEFLATED) as z:
            for src in sorted(dst.rglob("*")):
                if src.is_file():z.write(src,"CognitiveLens/"+src.relative_to(dst).as_posix())
        with ZipFile(out) as z:
            assert z.testzip() is None
            assert not any(n.endswith("/references/sleepstudy.csv") or "/data/" in n for n in z.namelist())
            js=z.read("CognitiveLens/static/research-data.js").decode()
            assert "belenky-sleepstudy" not in js
        return out
if __name__=="__main__":print(build_public(Path(sys.argv[1]).resolve()))
