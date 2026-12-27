"""Optional scikit-learn reproduction and group-held-out benchmark on published records."""
import argparse
import json
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.dummy import DummyRegressor
from sklearn.linear_model import LinearRegression, Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

ROOT=Path(__file__).resolve().parents[1]
def metrics(y,p):
    return {"n":len(y),"mae":float(mean_absolute_error(y,p)),"rmse":float(np.sqrt(mean_squared_error(y,p))),"r2":float(r2_score(y,p))}
def stroop_benchmark():
    df=pd.read_csv(ROOT/"references/lakens-stroop.csv")
    tr=df[df.Year==2013];te=df[df.Year==2014]
    assert set(tr.PPNR).isdisjoint(te.PPNR)
    xtr=tr[["Congruent"]];xte=te[["Congruent"]];ytr=tr.Incongruent;yte=te.Incongruent
    models={"training_mean":DummyRegressor(strategy="mean"),"linear_regression":LinearRegression()}
    out={name:metrics(yte,m.fit(xtr,ytr).predict(xte)) for name,m in models.items()}
    out["paired_offset"]=metrics(yte,xte.Congruent.to_numpy()+(ytr-tr.Congruent).mean())
    return {"train_participants":len(tr),"test_participants":len(te),"metrics":out,"unit":"s"}
def reaction_benchmark():
    path=ROOT/"references/sleepstudy.csv"
    if not path.exists():return {"status":"optional dataset not downloaded"}
    df=pd.read_csv(path);baseline=df.loc[df.Days==2,["Subject","Reaction"]].rename(columns={"Reaction":"Baseline"})
    df=df[df.Days>=3].merge(baseline,on="Subject",validate="many_to_one").reset_index(drop=True)
    x=df[["Baseline","Days"]];y=df.Reaction.to_numpy();predictions={k:np.full(len(df),np.nan) for k in ("training_mean","personal_baseline","ridge")}
    folds=GroupKFold(n_splits=6)
    for tr,te in folds.split(x,y,groups=df.Subject):
        assert set(df.Subject.iloc[tr]).isdisjoint(df.Subject.iloc[te])
        predictions["training_mean"][te]=np.mean(y[tr])
        predictions["personal_baseline"][te]=df.Baseline.iloc[te].to_numpy()
        predictions["ridge"][te]=make_pipeline(StandardScaler(),Ridge(alpha=2.0)).fit(x.iloc[tr],y[tr]).predict(x.iloc[te])
    assert all(np.isfinite(p).all() for p in predictions.values())
    return {"status":"exploratory benchmark","participants":int(df.Subject.nunique()),"folds":6,"metrics":{k:metrics(y,p) for k,p in predictions.items()},"unit":"ms","limitation":"Single study group; day-2 baseline observed for each test participant. Predictions are not personal clinical or sleep advice."}
if __name__=="__main__":
    parser=argparse.ArgumentParser();parser.add_argument("--output",type=Path);args=parser.parse_args()
    result={"stroop":stroop_benchmark(),"longitudinal":reaction_benchmark()}
    txt=json.dumps(result,indent=2,allow_nan=False)
    if args.output:args.output.write_text(txt+"\n")
    print(txt)
