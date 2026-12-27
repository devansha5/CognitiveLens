"""Independent dependency-free reproduction of the published Stroop benchmark."""
from pathlib import Path
import argparse
import csv
import json
import math
from statistics import mean

ROOT = Path(__file__).resolve().parents[1]
def metrics(actual, predicted):
    errors = [p-y for p,y in zip(predicted,actual)]
    sse = sum(e*e for e in errors)
    center = mean(actual)
    sst = sum((y-center)**2 for y in actual)
    return {"n":len(actual),"mae":mean(abs(e) for e in errors),"rmse":math.sqrt(mean(e*e for e in errors)),
            "r2":1-sse/sst if sst>1e-12 else None,"bias":mean(errors)}

def evaluate(path=ROOT/"references"/"lakens-stroop.csv"):
    with open(path, newline="") as fp:
        rows = [(int(r["PPNR"]),float(r["Congruent"]),float(r["Incongruent"]),int(r["Year"])) for r in csv.DictReader(fp)]
    train = [r for r in rows if r[3]==2013]
    test = [r for r in rows if r[3]==2014]
    assert set(r[0] for r in train).isdisjoint(r[0] for r in test)
    xm,ym = mean(r[1] for r in train),mean(r[2] for r in train)
    denom = sum((r[1]-xm)**2 for r in train)
    slope = sum((r[1]-xm)*(r[2]-ym) for r in train)/denom
    intercept = ym-slope*xm
    offset = mean(r[2]-r[1] for r in train)
    funcs = {"mean":lambda x:ym,"offset":lambda x:x+offset,"linear":lambda x:intercept+slope*x}
    actual = [r[2] for r in test]
    return {"train_count":len(train),"test_count":len(test),"coefficients":{"mean":ym,"offset":offset,"slope":slope,"intercept":intercept},
            "metrics":{key:metrics(actual,[f(r[1]) for r in test]) for key,f in funcs.items()},
            "predictions":[{"participant_id":r[0],"congruent_s":r[1],"observed_incongruent_s":r[2],**{key:f(r[1]) for key,f in funcs.items()}} for r in test]}

if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output",type=Path)
    args=parser.parse_args()
    result=evaluate()
    if args.output:
        args.output.write_text(json.dumps(result,indent=2))
    print(json.dumps({k:v for k,v in result.items() if k!="predictions"},indent=2))
