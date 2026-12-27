/* Pure experiment-generator and scoring tests. Does not automate a browser. */
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const element={addEventListener(){}};
const context=vm.createContext({console,document:{querySelector:()=>element,querySelectorAll:()=>[],addEventListener(){}},Math,location:{protocol:"file:"},performance:{now:()=>0}});
const base=require("node:path").join(__dirname,"../static");
for(const f of ["reference-data.js","research-data.js","research-explorer.js","data-lab.js","model-core.js","model-lab.js","profile.js","science.js","account.js"])vm.runInContext(fs.readFileSync(require("node:path").join(base,f),"utf8"),context);
const src=fs.readFileSync(require("node:path").join(base,"app.js"),"utf8");
vm.runInContext(src.replace(/renderOverview\(\);renderExperiments\(\);renderResults\(\);renderMethodology\(\);refreshAccount\(\)\.then\(loadSessions\);\s*$/,""),context);
const evaluate=expression=>JSON.parse(vm.runInContext("JSON.stringify("+expression+")",context));
const trials=id=>evaluate('makeTrials("'+id+'")');
for(const id of ["stroop","reaction","switch","search","typing","nback"]){
 for(let run=0;run<30;run++){
  const list=trials(id),scored=list.filter(x=>!x.warmup);
  const counts=["lower","higher"].map(c=>scored.filter(x=>x.condition===c).length);
  assert.equal(counts[0],counts[1],id+" balanced");
  assert.equal(counts[0],({stroop:12,reaction:12,switch:12,search:12,typing:1,nback:14})[id]);
  if(id==="stroop")for(const t of scored){assert.equal(t.answer,t.ink);assert.equal(t.word===t.ink,t.condition==="lower")}
  if(id==="search")for(const t of scored){assert.equal(t.cells.length,16);assert.equal(t.cells.includes("pink diamond"),t.answer===0)}
  if(id==="switch")for(let i=1;i<list.length;i++){assert.equal(list[i].rule===list[i-1].rule,list[i].condition==="lower");assert.equal(list[i].answer,list[i].rule==="parity"?(list[i].number%2?0:1):(list[i].number<5?0:1))}
  if(id==="nback")for(const cond of ["lower","higher"]){const group=list.filter(x=>x.condition===cond);for(let i=0;i<group.length;i++){const t=group[i];if(i<t.n)assert.equal(t.warmup,true);else assert.equal(t.answer,t.letter===group[i-t.n].letter?0:1)}}
 }
 console.log("PASS",id);
}
const sample=evaluate("exampleRecord()");
assert.equal(sample.trials.length,24);
assert.equal(sample.pointer_heatmaps.lower.length,96);
assert.equal(sample.pointer_heatmaps.higher.length,96);
const testScore=evaluate('summarize({trials:[{condition:"lower",correct:true,rt_ms:500,omitted:false},{condition:"higher",correct:true,rt_ms:750,omitted:false}]})');
assert.equal(testScore.score,25);
assert.equal(testScore.lower.median,500);
assert.equal(testScore.higher.median,750);
console.log("PASS sample and demand-change calculation");

const sourceStats=evaluate("referenceStats(REFERENCE_STROOP)");
assert.equal(sourceStats.n,131);
assert.equal(sourceStats.slower,127);
assert.equal(sourceStats.faster,4);
assert.ok(sourceStats.ci[0]<sourceStats.meanDifference&&sourceStats.ci[1]>sourceStats.meanDifference);
assert.deepEqual(sourceStats.ci,evaluate("referenceStats(REFERENCE_STROOP).ci"));
assert.ok(sourceStats.dz>0);
console.log("Published study:",JSON.stringify(sourceStats));
assert.equal(Math.round(sourceStats.meanDifference*1000),7903);
assert.equal(Math.round(sourceStats.medianDifference*100),772);
assert.equal(evaluate("REFERENCE_STROOP.every((r,i)=>r[0]===i+1)"),true);
assert.equal(evaluate('histogram(REFERENCE_STROOP.map(r=>r[2]-r[1]),3).reduce((n,b)=>n+b.count,0)'),131);
const rendered=evaluate("renderReference()");
assert.match(rendered,/127 of 131/);
assert.match(rendered,/Mean incongruent/);
assert.match(rendered,/Participant-level data/);
vm.runInContext('dataState.year="2013"',context);
assert.equal(evaluate("referenceRows().length"),83);
vm.runInContext('dataState.year="2014"',context);
assert.equal(evaluate("referenceRows().length"),48);
vm.runInContext('dataState.year="all";dataState.sort="delta-down"',context);
assert.equal(evaluate("referenceRows().every((r,i,a)=>i===0||(a[i-1][2]-a[i-1][1])>=(r[2]-r[1]))"),true);
vm.runInContext('dataState.source="local";dataState.task="stroop";dataState.sort="original"',context);
assert.match(evaluate("renderLocal()"),/No matching trials yet/);
vm.runInContext("sessions=[{...exampleRecord(),id:'test-1',created_at:'2026-01-01T10:00:00Z'}]",context);
assert.equal(evaluate("localRows().length"),24);
vm.runInContext('dataState.condition="higher";dataState.outcome="correct"',context);
assert.equal(evaluate("localRows().length"),10);
assert.match(evaluate("renderLocal()"),/Trial-level observations/);
assert.match(evaluate("renderLocal()"),/Response-time distribution/);
console.log("PASS 131 real data rows, paired summaries, histogram totals, year filters, sorting, local filtering and rendered data-page markup");

// Public benchmark: distinct cohorts, exact independent replication, baseline honesty.
const published=evaluate("evaluatePublished(REFERENCE_STROOP)");
assert.equal(published.trainCount,83);
assert.equal(published.testCount,48);
assert.equal(Math.round(published.comparison[0].mae*1000),3976);
assert.equal(Math.round(published.comparison[1].mae*1000),3336);
assert.equal(Math.round(published.comparison[2].mae*1000),3602);
assert.ok(published.comparison[1].mae<published.comparison[2].mae);
assert.match(evaluate("renderPublicModel()"),/83 people/);
assert.match(evaluate("renderPublicModel()"),/48 people/);
assert.match(evaluate("renderPublicModel()"),/Baseline \+ offset had the lowest held-out MAE/);
assert.equal(evaluate("studyReadiness([exampleRecord()],'stroop').ready"),false);
assert.match(evaluate("renderStudyModel()"),/Waiting for enough labeled data/);
assert.equal(evaluate("featureRow({...exampleRecord(),participant_id:'P-ABCDEF12',ratings_confirmed:false},'stroop')"),null);
assert.equal(evaluate("featureRow({...exampleRecord(),participant_id:'Not an ID',ratings_confirmed:true},'stroop')"),null);
assert.ok(evaluate("featureRow({...exampleRecord(),participant_id:'P-ABCDEF12',ratings_confirmed:true},'stroop')").x.length===6);
// Synthetic fixtures strictly for unit testing the gate, fits and group separation.
// They are not included in the user dataset or displayed in the production UI.
vm.runInContext(`const fixture=Array.from({length:24},(_,i)=>{const g=Math.floor(i/2),r=exampleRecord();return {...r,id:"test-"+i,participant_id:"P-"+g.toString(16).toUpperCase().padStart(8,"0"),ratings_confirmed:true,ratings:{...r.ratings,mental:((g+i)%8)+1},trials:r.trials.map((t,j)=>({...t,rt_ms:t.rt_ms+g*15+(j%2)*g*5})),behavior:{...r.behavior,cursor_distance_px:r.behavior.cursor_distance_px+g*10}}});`,context);
assert.equal(evaluate("studyReadiness(fixture,'stroop').ready"),true);
assert.equal(evaluate("studyReadiness(fixture.slice(0,23),'stroop').ready"),false);
assert.equal(evaluate("studyReadiness(fixture.map(r=>({...r,participant_id:'P-00000000'})),'stroop').ready"),false);
assert.equal(evaluate(`(()=>{const s=studyReadiness(fixture,"stroop").split;const ids=new Set(s.train.map(r=>r.participant));return s.test.every(r=>!ids.has(r.participant))})()`),true);
const fit=evaluate("evaluateStudy(fixture,'stroop')");
assert.equal(fit.trainGroups,9);assert.equal(fit.testGroups,3);
assert.equal(fit.trainSessions,18);assert.equal(fit.testSessions,6);
assert.ok(fit.predictions.every(r=>r.predicted>=0&&r.predicted<=10));
assert.ok(fit.comparison.every(m=>Number.isFinite(m.mae)&&Number.isFinite(m.rmse)));
assert.equal(fit.model.coefficients.length,6);
console.log("PASS public benchmark 83/48 cohort, exact errors, participant eligibility, no leakage, minimum data gate, fitted ridge and predicted bounds");

// Profile rewards depend only on completion. Separate participant codes stay separate.
assert.equal(evaluate("profileProgress([]).rewards.every(r=>!r.earned)"),true);
assert.equal(evaluate("profileProgress([exampleRecord()]).unique"),1);
assert.equal(evaluate("profileProgress([exampleRecord()]).rewards[0].earned"),true);
assert.equal(evaluate("profileProgress([exampleRecord(),exampleRecord()]).rewards[2].earned"),true);
assert.equal(evaluate("profileProgress([exampleRecord(),exampleRecord()]).unique"),1);
assert.equal(evaluate("profileScope([{...exampleRecord(),id:'owned',participant_id:'P-ABCDEF12'},{...exampleRecord(),id:'guest'}],'').length"),1);
assert.equal(evaluate("profileScope([{...exampleRecord(),id:'owned',participant_id:'P-ABCDEF12'},{...exampleRecord(),id:'guest'}],'P-ABCDEF12').length"),1);
assert.match(evaluate("profileReportHTML(profileProgress([exampleRecord()]),'<Visitor>')"),/&lt;Visitor&gt;/);
assert.match(evaluate("profileReportHTML(profileProgress([exampleRecord()]))"),/Stroop task/);
assert.match(evaluate("profileSummaryText(profileProgress([exampleRecord()]))"),/not intelligence/);
assert.match(evaluate("profileCoachAnswer(profileProgress([]),'learning')"),/cannot identify/);
assert.match(evaluate("scienceExplorer()"),/Rotate the model/);
console.log("PASS completed-challenge rewards, scope separation, report escaping, coach and interactive science markup");

const hasOptional = evaluate("hasLongitudinal()");
assert.equal(evaluate("RESEARCH_DATA.studies.reduce((n,s)=>n+s.metadata.observation_count,0)"),hasOptional?442:262);
if(hasOptional){
  assert.equal(evaluate("sleepResearchRows().length"),180);
  assert.equal(evaluate("sleepResearchRows('308').length"),10);
  assert.equal(evaluate("Math.round(dailyMeans(sleepResearchRows())[2].mean*1000)"),265362);
  assert.equal(evaluate("Math.round(dailyMeans(sleepResearchRows())[9].mean*1000)"),350851);
  assert.match(evaluate("renderLongitudinal()"),/Day 2 baseline/);
  assert.match(evaluate("dataSources()"),/Imported · 180 daily observations/);
  console.log("PASS optional longitudinal dataset, daily means and subject filtering");
}else{
  assert.equal(evaluate("sleepResearchRows().length"),0);
  assert.match(evaluate("dataSources()"),/Optional · not imported/);
  console.log("PASS public-safe data snapshot and optional-study absence");
}
