"use strict";
/* Dataset exploration and descriptive statistics. No data is uploaded. */
const dataState={source:"reference",year:"all",task:"stroop",condition:"all",outcome:"all",sort:"original",page:0,selected:null};
const PAGE_SIZE=15;
const roundDisplay=(n,d=1)=>Number.isFinite(n)?n.toFixed(d):"—";
const deltaLabel=(n,d=1)=>Number.isFinite(n)?(n>0?"+":"")+n.toFixed(d):"—";
function referenceStats(rows){
  const differences=rows.map(r=>r[2]-r[1]);
  const congruent=rows.map(r=>r[1]),incongruent=rows.map(r=>r[2]);
  const avg=rows.length?mean(differences):null;
  const sd=rows.length>1?Math.sqrt(differences.reduce((sum,d)=>sum+(d-avg)**2,0)/(rows.length-1)):null;
  return {n:rows.length,meanCongruent:rows.length?mean(congruent):null,meanIncongruent:rows.length?mean(incongruent):null,
    medianCongruent:rows.length?median(congruent):null,medianIncongruent:rows.length?median(incongruent):null,
    meanDifference:avg,medianDifference:rows.length?median(differences):null,slower:differences.filter(d=>d>0).length, faster:differences.filter(d=>d<0).length,equal:differences.filter(d=>d===0).length, dz:sd>0?avg/sd:null,ci:bootstrapMeanInterval(differences)};
}
function bootstrapMeanInterval(differences,reps=2000){
  if(differences.length<2)return null;
  // Reproducible pseudorandom resampling of entire participant differences.
  let seed=3301;
  const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  const means=[];
  for(let b=0;b<reps;b++){let total=0;for(let i=0;i<differences.length;i++)total+=differences[Math.floor(rng()*differences.length)];means.push(total/differences.length)}
  means.sort((a,b)=>a-b);
  return [means[Math.floor(.025*(reps-1))],means[Math.ceil(.975*(reps-1))]];
}
function referenceRows(){
  const rows=REFERENCE_STROOP.filter(r=>dataState.year==="all"||String(r[3])===dataState.year);
  if(dataState.sort==="delta-up")rows.sort((a,b)=>(a[2]-a[1])-(b[2]-b[1]));
  if(dataState.sort==="delta-down")rows.sort((a,b)=>(b[2]-b[1])-(a[2]-a[1]));
  return rows;
}
function localRows(){
  let rows=sessions.filter(r=>r.experiment===dataState.task).flatMap(r=>r.trials.map((t,i)=>({session:r.id,created:r.created_at,task:r.experiment,trial:i+1,condition:t.condition,rt:Number(t.rt_ms),correct:t.correct&&!t.omitted,omitted:t.omitted})));
  if(dataState.condition!=="all")rows=rows.filter(r=>r.condition===dataState.condition);
  if(dataState.outcome==="correct")rows=rows.filter(r=>r.correct);
  if(dataState.outcome==="incorrect")rows=rows.filter(r=>!r.correct&&!r.omitted);
  if(dataState.outcome==="omitted")rows=rows.filter(r=>r.omitted);
  if(dataState.sort==="fast")rows.sort((a,b)=>a.rt-b.rt);
  if(dataState.sort==="slow")rows.sort((a,b)=>b.rt-a.rt);
  return rows;
}
function localStats(rows){
  const correct=rows.filter(r=>r.correct&&!r.omitted),lower=correct.filter(r=>r.condition==="lower").map(r=>r.rt),higher=correct.filter(r=>r.condition==="higher").map(r=>r.rt);
  return {sessions:new Set(rows.map(r=>r.session)).size,n:rows.length,accuracy:rows.length?correct.length/rows.length:null,
    lower:lower.length?median(lower):null,higher:higher.length?median(higher):null,lowerN:lower.length,higherN:higher.length,omitted:rows.filter(r=>r.omitted).length};
}
function histogram(values,step){
  if(!values.length)return [];
  const min=Math.floor(Math.min(...values)/step)*step,max=Math.ceil(Math.max(...values)/step)*step;
  const n=Math.max(1,Math.ceil((max-min)/step));
  const bins=Array.from({length:n},(_,i)=>({start:min+i*step,end:min+(i+1)*step,count:0}));
  for(const v of values){bins[clamp(Math.floor((v-min)/step),0,n-1)].count++}
  return bins;
}
function cohortHistogram(rows){
  const values=rows.map(r=>r[2]-r[1]),bins=histogram(values,3),max=Math.max(...bins.map(b=>b.count),1);
  return '<div class="hist-chart" role="img" aria-label="Histogram of incongruent minus congruent block completion times, in seconds">'+bins.map(b=>'<div class="hist-col"><span>'+b.count+'</span><div class="hist-bar-slot"><i class="'+(b.end<=0?"neg":"pos")+'" style="height:'+b.count/max*100+'%" title="'+b.start+' to '+b.end+' seconds: '+b.count+' participants"></i></div><small>'+b.start+'–'+b.end+'</small></div>').join("")+'</div><div class="axis-caption">Difference in block completion time (seconds)</div><div class="chart-legend data-legend"><span><i class="legend-neg"></i> Faster in incongruent block</span><span><i class="legend-pos"></i> Slower in incongruent block</span></div>';
}
function referenceScatter(rows){
  const max=Math.ceil(Math.max(...rows.flatMap(r=>[r[1],r[2]]))/10)*10||10;
  return '<div class="scatter-shell"><div class="scatter-y">Incongruent time (s)</div><div class="scatter-tick-y"><span>'+max+'</span><span>'+max/2+'</span><span>0</span></div><div class="scatter-plot" aria-label="Paired block completion times">'+rows.map(r=>'<button type="button" tabindex="-1" class="scatter-point '+(r[3]===2014?"year14":"year13")+(dataState.selected===r[0]?" selected":"")+'" data-point="'+r[0]+'" style="left:'+r[1]/max*100+'%;bottom:'+r[2]/max*100+'%" title="Participant '+r[0]+': '+r[1]+' s, '+r[2]+' s" aria-label="Participant '+r[0]+': congruent '+r[1]+' seconds, incongruent '+r[2]+' seconds"></button>').join("")+'<span class="scatter-diagonal">Equal time</span></div><div class="scatter-tick-x"><span>0</span><span>'+max/2+'</span><span>'+max+'</span></div><div class="scatter-x">Congruent time (s)</div></div><div class="chart-legend data-legend"><span><i class="year13"></i> 2013</span><span><i class="year14"></i> 2014</span></div><div id="point-inspector" class="point-inspector">'+pointText(rows.find(r=>r[0]===dataState.selected))+'</div>';
}
function pointText(r){return r?'<strong>Participant '+r[0]+' · '+r[3]+'</strong><span>'+roundDisplay(r[1],2)+' s congruent · '+roundDisplay(r[2],2)+' s incongruent · '+deltaLabel(r[2]-r[1],2)+' s difference</span>':'<span>Select a dot to inspect an individual pair.</span>';}
function dataKpi(label,value,note){return '<div class="data-kpi"><span>'+label+'</span><strong>'+value+'</strong><small>'+note+'</small></div>'}
function pager(n){const pages=Math.max(1,Math.ceil(n/PAGE_SIZE));dataState.page=clamp(dataState.page,0,pages-1);return '<div class="data-pagination"><span>Showing '+(n?dataState.page*PAGE_SIZE+1:0)+'–'+Math.min((dataState.page+1)*PAGE_SIZE,n)+' of '+n+'</span><div><button class="button secondary" data-page="-1" '+(dataState.page===0?"disabled":"")+'>← Previous</button><button class="button secondary" data-page="1" '+(dataState.page>=pages-1?"disabled":"")+'>Next →</button></div></div>'}
function selectControl(label,id,choices,value){return '<label class="data-field"><span>'+esc(label)+'</span><select data-filter="'+id+'">'+choices.map(([v,l])=>'<option value="'+esc(v)+'" '+(String(v)===String(value)?"selected":"")+'>'+esc(l)+'</option>').join("")+'</select></label>'}
function dataIntro(){return '<div class="data-hero"><div><span class="eyebrow">Explore the evidence</span><h2>Find the pattern behind the response.</h2><p>Look at distributions, individual observations and paired changes, not just a single score.</p></div><div class="data-hero-motif" aria-hidden="true"><div>'+[38,60,42,79,52,92,68,45,27,56,35].map((h,i)=>'<i style="height:'+h+'%;opacity:'+(i%3===0?.55:1)+'"></i>').join("")+'</div><span>OBSERVATION → PATTERN</span></div></div><div class="data-tabs" role="group" aria-label="Data source"><button class="'+(dataState.source==="reference"?"active":"")+'" data-datasource="reference"><strong>Published Stroop study</strong><small>Real research data · 131 participants</small></button>'+(hasLongitudinal()?'<button class="'+(dataState.source==="longitudinal"?"active":"")+'" data-datasource="longitudinal"><strong>Longitudinal reaction time</strong><small>Real research data · 180 daily observations</small></button>':'')+'<button class="'+(dataState.source==="local"?"active":"")+'" data-datasource="local"><strong>Your session data</strong><small>Local experiment measurements · '+sessions.length+' sessions</small></button></div>'}
function renderReference(){
  const rows=referenceRows(),stats=referenceStats(rows),sortedPage=clamp(dataState.page,0,Math.max(0,Math.ceil(rows.length/PAGE_SIZE)-1));
  dataState.page=sortedPage;
  const p=rows.slice(dataState.page*PAGE_SIZE,(dataState.page+1)*PAGE_SIZE);
  return '<div class="data-source-note"><div><strong>Daniel Lakens · Stroop dataset</strong><p>Students timed themselves naming the colors in two blocks. Values are total block completion times in seconds (not individual response times). MIT licensed.</p></div><a class="source-link" href="https://github.com/Lakens/Stroop" target="_blank" rel="noopener">Original dataset ↗</a></div><div class="data-controls">'+selectControl("Collection year","year",[["all","All years"],["2013","2013"],["2014","2014"]],dataState.year)+'<button class="button secondary" data-download="reference">Export selected CSV ↓</button></div><div class="data-kpis">'+dataKpi("Paired observations",stats.n,"One pair per participant")+dataKpi("Congruent blocks",roundDisplay(stats.meanCongruent,2)+'<small> s</small>',"Mean total time")+dataKpi("Incongruent blocks",roundDisplay(stats.meanIncongruent,2)+'<small> s</small>',"Mean total time")+dataKpi("Paired difference",deltaLabel(stats.meanDifference,2)+'<small> s</small>',"Mean incongruent − congruent")+'</div><div class="insight-strip"><div class="insight-mark">↗</div><div><strong>'+stats.slower+' of '+stats.n+' participants were slower in the incongruent block ('+(stats.n?Math.round(stats.slower/stats.n*100):0)+'%).</strong><p>Median paired difference: '+deltaLabel(stats.medianDifference,2)+' s. These observations illustrate interference for this protocol; they do not measure an individual’s cognitive capacity.</p></div></div><section class="paired-analysis"><div><span>Mean paired difference</span><strong>'+deltaLabel(stats.meanDifference,2)+' s</strong></div><div><span>95% bootstrap interval</span><strong>'+(stats.ci?roundDisplay(stats.ci[0],2)+' to '+roundDisplay(stats.ci[1],2)+' s':"—")+'</strong></div><div><span>Paired effect size (Cohen’s d<sub>z</sub>)</span><strong>'+roundDisplay(stats.dz,2)+'</strong></div><p>2,000 seeded participant-pair resamples estimate uncertainty in the mean difference; the standardized difference divides the paired mean by its sample standard deviation. These are descriptive study estimates, not a population-wide or clinical benchmark.</p></section><div class="data-charts"><article class="card"><h3>Each participant, two conditions</h3><p>Points above the diagonal took longer on incongruent blocks.</p>'+referenceScatter(rows)+'</article><article class="card"><h3>Distribution of paired differences</h3><p>Individual variation matters. Some people did not slow down.</p>'+cohortHistogram(rows)+'</article></div><div class="data-table-head"><div><h2>Participant-level data</h2><p>All 131 observations are included in the source snapshot; filters change the displayed subset.</p></div>'+selectControl("Sort by","sort",[["original","Participant ID"],["delta-down","Largest slowdown"],["delta-up","Smallest slowdown"]],dataState.sort)+'</div><div class="card table-wrap data-table"><table class="table"><thead><tr><th>Participant</th><th>Year</th><th>Congruent (s)</th><th>Incongruent (s)</th><th>Difference (s)</th></tr></thead><tbody>'+p.map(r=>'<tr><td><button data-point="'+r[0]+'">P'+String(r[0]).padStart(3,"0")+'</button></td><td>'+r[3]+'</td><td>'+r[1].toFixed(3)+'</td><td>'+r[2].toFixed(3)+'</td><td class="'+(r[2]-r[1]>0?"positive-delta":"negative-delta")+'">'+deltaLabel(r[2]-r[1],3)+'</td></tr>').join("")+'</tbody></table>'+pager(rows.length)+'</div><div class="data-foot"><p>Data source: Daniel Lakens, <em>Stroop Dataset</em> (2013–2014). Reproduced from the MIT-licensed <a href="https://github.com/Lakens/Stroop/blob/master/stroop.csv" target="_blank" rel="noopener">repository</a>. No names or demographics are included. The study protocol is not interchangeable with our keyboard-based trials.</p></div>';
}
function localHistogram(rows){
  const valid=rows.filter(r=>r.correct&&!r.omitted),values=valid.map(r=>r.rt);
  if(!values.length)return '<div class="empty"><h3>No correct responses in this selection</h3><p>Change the filter or run another experiment to compare response times.</p></div>';
  const min=Math.min(...values),max=Math.max(...values),step=Math.max(50,Math.ceil((max-min)/9/50)*50);
  const bins=histogram(values,step);const groups=bins.map(b=>({...b,lower:0,higher:0}));
  const start=bins[0].start;
  for(const r of valid){const i=clamp(Math.floor((r.rt-start)/step),0,bins.length-1);groups[i][r.condition]++}
  const peak=Math.max(...groups.flatMap(g=>[g.lower,g.higher]),1);
  return '<div class="hist-chart paired-hist" role="img" aria-label="Histogram of correct local trial response times by condition">'+groups.map(g=>'<div class="hist-col"><span>'+g.count+'</span><div class="hist-bar-slot"><i class="low" style="height:'+g.lower/peak*100+'%" title="'+g.start+'–'+g.end+' ms: '+g.lower+' lower-demand trials"></i><i class="high" style="height:'+g.higher/peak*100+'%" title="'+g.start+'–'+g.end+' ms: '+g.higher+' higher-demand trials"></i></div><small>'+g.start+'–'+g.end+'</small></div>').join("")+'</div><div class="axis-caption">Correct response time (milliseconds)</div><div class="chart-legend data-legend"><span><i class="legend-lower"></i>'+esc(TASKS[dataState.task].lower)+'</span><span><i class="legend-higher"></i>'+esc(TASKS[dataState.task].higher)+'</span></div>'
}
function localSessionComparison(task){
  const records=sessions.filter(r=>r.experiment===task).sort((a,b)=>new Date(a.created_at)-new Date(b.created_at)),stats=records.map(r=>{let s=summarize(r);return {r,delay:s.lower.median&&s.higher.median?s.higher.median-s.lower.median:null}}).filter(x=>x.delay!==null);
  if(!stats.length)return '<div class="empty"><p>No sessions with a valid correct timing comparison in both conditions.</p></div>';
  const max = Math.max(...stats.map(x=>Math.abs(x.delay)),1);
  return '<div class="session-deltas">'+stats.slice(-10).map(({r,delay})=>'<div class="session-delta"><span>'+esc(dateString(r.created_at))+'</span><div class="delta-track"><i class="'+(delay>=0?"right":"left")+'" style="width:'+Math.abs(delay)/max*50+'%"></i></div><strong>'+deltaLabel(delay,0)+' ms</strong></div>').join("")+'</div><p class="chart-note">Last '+Math.min(10,stats.length)+' comparable sessions, chronological. Negative values indicate faster correct responses in higher-demand trials.</p>'
}
function renderLocal(){
  const rows=localRows(),stats=localStats(rows),t=TASKS[dataState.task],pages=Math.max(1,Math.ceil(rows.length/PAGE_SIZE));
  dataState.page=clamp(dataState.page,0,pages-1);
  const p=rows.slice(dataState.page*PAGE_SIZE,(dataState.page+1)*PAGE_SIZE);
  return '<div class="data-source-note local-note"><div><strong>Collected by this copy of CognitiveLens</strong><p>Your actual completed sessions. Choose one experiment at a time; combining raw timing values across tasks would be misleading.</p></div><button class="button primary" data-start="'+dataState.task+'">Run '+esc(t.name)+' →</button></div><div class="data-controls">'+selectControl("Experiment","task",Object.entries(TASKS).map(([id,v])=>[id,v.name]),dataState.task)+selectControl("Condition","condition",[["all","Both"],["lower",t.lower],["higher",t.higher]],dataState.condition)+selectControl("Outcome","outcome",[["all","All responses"],["correct","Correct only"],["incorrect","Incorrect only"],["omitted","Omitted only"]],dataState.outcome)+'<button class="button secondary" data-download="local" '+(!rows.length?"disabled":"")+'>Export filtered CSV ↓</button></div><div class="data-kpis">'+dataKpi("Sessions shown",stats.sessions,"Distinct session IDs")+dataKpi("Scored trials",stats.n,"Matching filters")+dataKpi("Accuracy",stats.accuracy===null?"—":Math.round(stats.accuracy*100)+'<small>%</small>',"Among selected rows")+dataKpi("Median timing change",stats.lower===null||stats.higher===null?"—":deltaLabel(stats.higher-stats.lower,0)+'<small> ms</small>',"Correct trials, higher − lower")+'</div>'+(!rows.length?'<div class="empty data-empty"><h3>No matching trials yet</h3><p>Start a session, complete its workload questions, and return here to explore your data. Public research data are available in the other tab.</p><button class="button primary" data-start="'+dataState.task+'">Start '+esc(t.name)+' →</button></div>':'<div class="data-charts"><article class="card"><h3>Response-time distribution</h3><p>Correct trials grouped by condition. Omitted and incorrect trials are excluded.</p>'+localHistogram(rows)+'</article><article class="card"><h3>Changes across sessions</h3><p>Within-session median timing gap, independent of trial filters.</p>'+localSessionComparison(dataState.task)+'</article></div><div class="data-table-head"><div><h2>Trial-level observations</h2><p>Response times use browser timing relative to stimulus presentation.</p></div>'+selectControl("Sort by","sort",[["original","Session and trial"],["fast","Fastest response"],["slow","Slowest response"]],dataState.sort)+'</div><div class="card table-wrap data-table"><table class="table"><thead><tr><th>Session</th><th>Trial</th><th>Condition</th><th>Response time (ms)</th><th>Outcome</th></tr></thead><tbody>'+p.map(r=>'<tr><td title="'+esc(r.session)+'">'+esc(String(r.session).slice(0,8))+'</td><td>'+r.trial+'</td><td>'+esc(t[r.condition])+'</td><td>'+roundDisplay(r.rt,1)+'</td><td><span class="outcome '+(r.correct?"correct":r.omitted?"omitted":"incorrect")+'">'+(r.correct?"Correct":r.omitted?"Omitted":"Incorrect")+'</span></td></tr>').join("")+'</tbody></table>'+pager(rows.length)+'</div>')+'<div class="data-foot"><p>Trial values are local measurements, not results from the published study. The demand index is descriptive, not a validated workload score. Exporting lets you analyze the data independently.</p></div>';
}
function renderDataLab(){
  const el=$("#view-data");if(!el)return;
  if(dataState.source==="longitudinal"&&!hasLongitudinal())dataState.source="reference";
  el.innerHTML=dataIntro()+(dataState.source==="reference"?renderReference():dataState.source==="longitudinal"?renderLongitudinal():renderLocal())+dataSources();
  if(location.protocol!=="file:")fetch("/api/health").then(r=>r.ok?r.json():null).then(h=>{if(h?.research_ui&&$("#view-data")===el){const action=el.querySelector(".research-react-link");if(action)action.classList.remove("hidden")}}).catch(()=>{});
}
const csvEscape=value=>{let s=String(value??"");return '"'+s.replace(/"/g,'""')+'"'};
function downloadLabDataset(source){
  let rows;
  if(source==="reference")rows=[["participant_id","year","congruent_block_s","incongruent_block_s","paired_difference_s"],...referenceRows().map(r=>[r[0],r[3],r[1],r[2],(r[2]-r[1]).toFixed(3)])];
  else if(source==="longitudinal")rows=[["subject_id","study_day","daily_mean_reaction_time_ms"],...sleepResearchRows(longitudinalSubject).map(r=>[r.subject,r.day,r.value])];
  else rows=[["session_id","created_at","experiment","trial","condition","rt_ms","correct","omitted"],...localRows().map(r=>[r.session,r.created,r.task,r.trial,r.condition,r.rt,r.correct,r.omitted])];
  download(rows.map(r=>r.map(csvEscape).join(",")).join("\n"),"text/csv",source==="reference"?"stroop-published-paired-data.csv":source==="longitudinal"?"reaction-time-study-selected.csv":"cognitivelens-filtered-trials.csv");
}
document.addEventListener("click",e=>{
  const button=e.target.closest("button");if(!button)return;
  if(button.dataset.datasource){dataState.source=button.dataset.datasource;dataState.page=0;dataState.sort="original";dataState.selected=null;if(dataState.source==="local"&&sessions.length&&!sessions.some(r=>r.experiment===dataState.task))dataState.task=sessions[0].experiment;renderDataLab()}
  if(button.dataset.page){dataState.page+=Number(button.dataset.page);renderDataLab()}
  if(button.dataset.download)downloadLabDataset(button.dataset.download);
  if(button.dataset.point){dataState.selected=Number(button.dataset.point);const selected=referenceRows().find(r=>r[0]===dataState.selected);$("#point-inspector").innerHTML=pointText(selected);$$(".scatter-point").forEach(dot=>dot.classList.toggle("selected",Number(dot.dataset.point)===dataState.selected));}
});
document.addEventListener("change",e=>{const name=e.target.dataset.filter;if(!name||!(name in dataState))return;dataState[name]=e.target.value;dataState.page=0;dataState.selected=null;if(name==="task"){dataState.condition="all";dataState.outcome="all"}renderDataLab()});

function dataSources(){return '<div class="section-head"><div><h2>Research library</h2><p>Track where data comes from and distinguish imported datasets from candidates for future ingestion.</p></div><a class="button secondary research-react-link hidden" href="/research/">Open research explorer ↗</a></div><div class="source-catalog"><article class="card"><span class="source-status imported">Imported · 131 paired observations</span><h3>Lakens Stroop study</h3><p>Self-timed block completion seconds, grouped by collection year. Drives the existing paired analysis and held-out performance benchmark.</p><a href="https://github.com/Lakens/Stroop" target="_blank" rel="noopener">View original dataset ↗</a></article>'+(hasLongitudinal()?'<article class="card"><span class="source-status imported">Imported · 180 daily observations</span><h3>Belenky et al. reaction time</h3><p>Participant-day mean reaction time from the lme4 sleepstudy subset; sources and licensing caveat are documented in the longitudinal tab.</p><button class="link-button" data-datasource="longitudinal">Explore imported data →</button></article>':'<article class="card"><span class="source-status">Optional · not imported</span><h3>Belenky et al. reaction time</h3><p>Optional local dataset; see the repository setup guide and licensing note.</p><a href="https://lme4.github.io/lme4/reference/sleepstudy.html" target="_blank" rel="noopener">Study documentation ↗</a></article>')+'<article class="card"><span class="source-status">Candidate · not imported</span><h3>NIMH OpenCogData</h3><p>A curated collection of open human cognitive-task datasets that include trial- or item-level records.</p><a href="https://github.com/nimh-dsst/OpenCogData" target="_blank" rel="noopener">Explore the catalog ↗</a></article><article class="card"><span class="source-status">Candidate · not imported</span><h3>OpenNeuro · Self-regulation dataset</h3><p>Behavioral event files for attention, cued task switching, Stroop and other cognitive tasks. Separate protocols from our browser tests.</p><a href="https://openneuro.org/datasets/ds004636" target="_blank" rel="noopener">Explore dataset ds004636 ↗</a> <a href="https://www.nature.com/articles/s41597-024-03636-y" target="_blank" rel="noopener">Data description ↗</a></article></div>'}
