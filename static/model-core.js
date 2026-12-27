"use strict";
/* Inspectable prediction and participant-grouped evaluation, without external dependencies. */
function modelMean(values){return values.length?values.reduce((sum,x)=>sum+x,0)/values.length:0}
function modelMedian(values){const a=values.filter(Number.isFinite).sort((x,y)=>x-y);return !a.length?null:a.length%2?a[(a.length-1)/2]:(a[a.length/2-1]+a[a.length/2])/2}
function regressionMetrics(actual,predicted){
  if(actual.length!==predicted.length||!actual.length)return null;
  const errors=actual.map((y,i)=>predicted[i]-y);
  const sse=errors.reduce((s,e)=>s+e*e,0),avg=modelMean(actual);
  const sst=actual.reduce((s,y)=>s+(y-avg)**2,0);
  return {n:actual.length,mae:modelMean(errors.map(Math.abs)),rmse:Math.sqrt(sse/errors.length),r2:sst>1e-12?1-sse/sst:null,bias:modelMean(errors)};
}
function evaluatePublished(rows){
  const train=rows.filter(r=>r[3]===2013),test=rows.filter(r=>r[3]===2014);
  if(!train.length||!test.length)throw new Error("Missing published cohorts");
  const xmean=modelMean(train.map(r=>r[1])),ymean=modelMean(train.map(r=>r[2]));
  const varx=train.reduce((s,r)=>s+(r[1]-xmean)**2,0);
  const slope=varx?train.reduce((s,r)=>s+(r[1]-xmean)*(r[2]-ymean),0)/varx:0;
  const intercept=ymean-slope*xmean,offset=modelMean(train.map(r=>r[2]-r[1]));
  const models={
    mean:{name:"Training mean",predict:x=>ymean,reason:"Ignores baseline; predicts the 2013 mean."},
    offset:{name:"Baseline + offset",predict:x=>x+offset,reason:"Adds the average 2013 paired slowdown to the baseline."},
    linear:{name:"Linear regression",predict:x=>intercept+slope*x,reason:"Learns slope and intercept from the 2013 cohort."}
  };
  const actual=test.map(r=>r[2]);
  const comparison=Object.entries(models).map(([id,m])=>({id,name:m.name,reason:m.reason,...regressionMetrics(actual,test.map(r=>m.predict(r[1])))}));
  const predictions=test.map(r=>({participant:r[0],baseline:r[1],actual:r[2],mean:models.mean.predict(r[1]),offset:models.offset.predict(r[1]),linear:models.linear.predict(r[1])}));
  return {trainCount:train.length,testCount:test.length,trainRange:[Math.min(...train.map(r=>r[1])),Math.max(...train.map(r=>r[1]))],trained:{ymean,offset,slope,intercept},comparison,predictions};
}
const STUDY_FEATURES=["log lower correct RT","log higher/lower RT","accuracy drop","omission fraction","log cursor distance per trial","log pointer events per trial"];
const STUDY_MIN_GROUPS=12,STUDY_MIN_SESSIONS=24;
const VALID_STUDY_CODE=/^P-[A-F0-9]{8}$/;
function newStudyCode(){
  const bytes=new Uint8Array(4);
  if(typeof crypto!=="undefined"&&crypto.getRandomValues)crypto.getRandomValues(bytes);else for(let i=0;i<bytes.length;i++)bytes[i]=Math.floor(Math.random()*256);
  return "P-"+Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("").toUpperCase()
}
function featureRow(record,task){
  if(!record||record.experiment!==task||task==="typing"||!VALID_STUDY_CODE.test(record.participant_id||"")||record.ratings_confirmed!==true)return null;
  if(!record.ratings||!Number.isFinite(record.ratings.mental)||record.ratings.mental<0||record.ratings.mental>10)return null;
  const trials=record.trials;if(!Array.isArray(trials)||!trials.length)return null;
  const lower=trials.filter(t=>t.condition==="lower"),higher=trials.filter(t=>t.condition==="higher");
  const ok=t=>t.correct&&!t.omitted&&Number.isFinite(t.rt_ms)&&t.rt_ms>0;
  const low=lower.filter(ok),high=higher.filter(ok);
  if(low.length<3||high.length<3)return null;
  const lowMedian=modelMedian(low.map(t=>t.rt_ms)),highMedian=modelMedian(high.map(t=>t.rt_ms)),b=record.behavior||{};
  if(!Number.isFinite(b.cursor_distance_px)||b.cursor_distance_px<0||!Number.isFinite(b.cursor_events)||b.cursor_events<0)return null;
  const x=[Math.log(lowMedian),Math.log(highMedian/lowMedian),low.length/lower.length-high.length/higher.length,trials.filter(t=>t.omitted).length/trials.length,Math.log1p(b.cursor_distance_px/trials.length),Math.log1p(b.cursor_events/trials.length)];
  if(!x.every(Number.isFinite))return null;
  return {participant:record.participant_id,session:record.id,x,y:record.ratings.mental};
}
function groupHoldout(rows){
  const ids=[...new Set(rows.map(r=>r.participant))].sort();
  let seed=20271223;
  for(let i=ids.length-1;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;let j=Math.floor(seed/4294967296*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]]}
  const nTest=Math.max(1,Math.round(ids.length*.25)),testIds=new Set(ids.slice(0,nTest));
  return {train:rows.filter(r=>!testIds.has(r.participant)),test:rows.filter(r=>testIds.has(r.participant)),trainGroups:ids.length-nTest,testGroups:nTest};
}
function fitRidge(rows,lambda=2){
  const k=rows[0].x.length,mu=Array.from({length:k},(_,j)=>modelMean(rows.map(r=>r.x[j]))),scale=mu.map((m,j)=>Math.sqrt(modelMean(rows.map(r=>(r.x[j]-m)**2)))||1),ym=modelMean(rows.map(r=>r.y));
  const normalized=rows.map(r=>({z:r.x.map((v,j)=>(v-mu[j])/scale[j]),dy:r.y-ym}));
  const matrix=Array.from({length:k},(_,i)=>Array.from({length:k+1},(_,j)=>j===k?normalized.reduce((s,r)=>s+r.z[i]*r.dy,0):normalized.reduce((s,r)=>s+r.z[i]*r.z[j],0)+(i===j?lambda:0)));
  // Gauss-Jordan solve for the regularized, standardized coefficients.
  for(let i=0;i<k;i++){
    let pivot=i;for(let j=i+1;j<k;j++)if(Math.abs(matrix[j][i])>Math.abs(matrix[pivot][i]))pivot=j;
    [matrix[i],matrix[pivot]]=[matrix[pivot],matrix[i]];
    const d=matrix[i][i];if(Math.abs(d)<1e-12)throw new Error("Singular regression");
    for(let j=i;j<=k;j++)matrix[i][j]/=d;
    for(let l=0;l<k;l++)if(l!==i){const w=matrix[l][i];for(let j=i;j<=k;j++)matrix[l][j]-=w*matrix[i][j]}
  }
  return {mu,scale,intercept:ym,coefficients:matrix.map(r=>r[k]),lambda};
}
function predictRidge(model,x){
  const val=model.intercept+x.reduce((s,xi,i)=>s+model.coefficients[i]*(xi-model.mu[i])/model.scale[i],0);
  return Math.max(0,Math.min(10,val))
}
function studyReadiness(records,task){
  const matching=records.filter(r=>r.experiment===task),rows=matching.map(r=>featureRow(r,task)).filter(Boolean),groups=new Set(rows.map(r=>r.participant)).size;
  if(rows.length<STUDY_MIN_SESSIONS||groups<STUDY_MIN_GROUPS)return {rows,groups,matching:matching.length,ready:false,reason:"Collect at least "+STUDY_MIN_SESSIONS+" eligible sessions from "+STUDY_MIN_GROUPS+" distinct participant codes for an exploratory grouped evaluation."};
  const split=groupHoldout(rows);
  if(split.train.length<12||split.test.length<6||split.trainGroups<8||split.testGroups<3)return {rows,groups,matching:matching.length,ready:false,reason:"The deterministic split needs at least 12 training sessions and 6 held-out sessions; collect more repeated sessions."};
  if(new Set(split.train.map(r=>r.y)).size<2)return {rows,groups,matching:matching.length,ready:false,reason:"Training ratings have no variation. Collect varied, honestly reported mental-demand ratings."};
  return {rows,groups,matching:matching.length,ready:true,reason:null,split};
}
function evaluateStudy(records,task){
  const state=studyReadiness(records,task);if(!state.ready)return {ready:false,reason:state.reason};
  const {train,test,trainGroups,testGroups}=state.split,model=fitRidge(train,2),baseline=modelMean(train.map(r=>r.y)),actual=test.map(r=>r.y);
  const preds=test.map(r=>predictRidge(model,r.x));
  return {ready:true,experiment:task,trainSessions:train.length,testSessions:test.length,trainGroups,testGroups,
    comparison:[{id:"mean",name:"Training mean",...regressionMetrics(actual,test.map(()=>baseline))},{id:"ridge",name:"Ridge regression",...regressionMetrics(actual,preds)}],
    model:{intercept:model.intercept,coefficients:model.coefficients,feature_names:STUDY_FEATURES,lambda:model.lambda,scaling_mean:model.mu,scaling_sd:model.scale},
    predictions:test.map((r,i)=>({participant:r.participant,session:r.session,actual:r.y,predicted:preds[i],baseline}))};
}
