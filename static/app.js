"use strict";
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const TASKS = {
  stroop:{name:"Stroop task",icon:"Aa",domain:"Selective attention",duration:"2–3 min",description:"Identify the ink color, ignoring the word itself.",lower:"Congruent",higher:"Incongruent",instruction:"Respond with the ink color, not the word. Use keys 1–4 or the buttons. Some words match their ink; others conflict."},
  nback:{name:"N-back task",icon:"↶",domain:"Working memory",duration:"3–4 min",description:"Compare a stream of letters with earlier items in memory.",lower:"1-back",higher:"2-back",instruction:"Decide if the current letter matches the letter shown one or two positions earlier. Respond with M (match) or N (not a match)."},
  switch:{name:"Task switching",icon:"⇄",domain:"Cognitive flexibility",duration:"2–3 min",description:"Alternate between parity and magnitude judgments.",lower:"Repeat rule",higher:"Switch rule",instruction:"Follow the displayed rule. Pick left (1) or right (2). The rule may change each trial."},
  reaction:{name:"Reaction time",icon:"◷",domain:"Processing speed",duration:"2–3 min",description:"Compare a simple response with a choice response.",lower:"Simple",higher:"Choice",instruction:"Wait until the signal appears. In simple trials, press space or the button. In choice trials, select the displayed direction."},
  typing:{name:"Typing under distraction",icon:"⌨",domain:"Divided attention",duration:"1–2 min",description:"Can you keep your rhythm when something pulls at your attention?",lower:"Quiet",higher:"Distractor",instruction:"Copy the passage exactly. You have up to 35 seconds for each. Ignore the changing distractor when it appears."},
  search:{name:"Visual search",icon:"◈",domain:"Visual attention",duration:"2–3 min",description:"Find the pink diamond among increasingly distracting shapes.",lower:"Feature search",higher:"Conjunction search",instruction:"Is there a pink diamond? Press Y if you see one and N if you do not. Some arrays contain no target."}
};
const COLORS = [
  {word:"RED", hex:"#bc403b"},
  {word:"GREEN",hex:"#13865e"},
  {word:"BLUE",hex:"#346bc4"},
  {word:"ORANGE",hex:"#c47127"}
];
let sessions=[],current=null,pendingTask=null,timer=null,interval=null,toastTimer=null,activeView="overview";
const RATING_LABELS=[["mental","Mental demand","How much thinking did the task require?"],["physical","Physical demand","How physically demanding was it?"],["time","Time pressure","Did you feel rushed?"],["difficulty","Performance difficulty","How difficult was it to perform well?"],["effort","Effort","How hard did you have to work?"],["frustration","Frustration","How frustrated or stressed did you feel?"]];
const HEAT_W=12,HEAT_H=8,emptyHeat=()=>Array(HEAT_W*HEAT_H).fill(0);
let quick={index:0,times:[],begun:0,active:false};
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0;
const median=a=>{if(!a.length)return 0;const b=[...a].sort((x,y)=>x-y);return b.length%2?b[(b.length-1)/2]:(b[b.length/2-1]+b[b.length/2])/2};
const shuffle=a=>{const b=[...a];for(let i=b.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[b[i],b[j]]=[b[j],b[i]]}return b};
const pick=a=>a[Math.floor(Math.random()*a.length)];
const round=n=>Math.round(n*100)/100;
const pct=n=>Math.round(100*n)+"%";
const esc=s=>String(s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));
const dateString=s=>{try{return new Date(s).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})}catch{return "Unknown"}};
const taskVisual = id => {
  if(id==="stroop")return '<div class="task-art stroop-art"><strong>GREEN</strong><div><i></i><i></i><i></i><i></i></div></div>';
  if(id==="nback")return '<div class="task-art memory-art"><span>A</span><span>K</span><span>A</span><span class="question">?</span></div>';
  if(id==="switch")return '<div class="task-art switch-art"><span>ODD / EVEN</span><b>7</b><span>LESS / MORE</span></div>';
  if(id==="reaction")return '<div class="task-art reaction-art"><div class="target"><i></i></div><strong>GO!</strong></div>';
  if(id==="typing")return '<div class="task-art typing-art"><span>slow down and</span><span>focus on the<em></em></span><div><i></i><i></i><i></i><i></i><i></i></div></div>';
  return '<div class="task-art visual-art">'+Array.from({length:24},(_,i)=>'<i class="'+(i===15?"pink diamond":i%3===0?"pink":"blue")+(i%4===0&&i!==15?" diamond":"")+'"></i>').join("")+'</div>';
};
const taskCards=()=>Object.entries(TASKS).map(([id,t])=>'<article class="card experiment">' + taskVisual(id) + '<div class="experiment-body"><div class="experiment-top"><span class="task-domain">'+esc(t.domain)+'</span><span class="duration">'+esc(t.duration)+'</span></div><h3>'+esc(CHALLENGES[id].title)+'</h3><p>'+esc(CHALLENGES[id].question)+'</p><button class="link-button" data-start="'+id+'">Start challenge <span>→</span></button></div></article>').join("");
function notify(message){const el=$("#toast");el.textContent=message;el.classList.remove("hidden");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.add("hidden"),3600)}
let memoryStore=[];
const storageKey="cognitivelens.sessions.v1";
let offlinePersistent=true;
function offlineRead(){
  try{return JSON.parse(localStorage.getItem(storageKey)||"[]")}
  catch(e){offlinePersistent=false;return memoryStore}
}
function offlineWrite(records){
  memoryStore=records;
  if(offlinePersistent)try{localStorage.setItem(storageKey,JSON.stringify(records))}catch(e){offlinePersistent=false}
  if(!offlinePersistent)notify("Browser storage is unavailable. Export your results before closing.")
}
async function api(path,options={}){
  if(location.protocol==="file:"){
    if(path!=="/api/sessions")throw new Error("Unknown local endpoint");
    if(options.method==="DELETE"){offlineWrite([]);return {deleted:true}}
    if(options.method==="POST"){
      const payload=JSON.parse(options.body);
      const id=typeof crypto.randomUUID==="function"?crypto.randomUUID():String(Date.now())+"-"+Math.random().toString(36).slice(2);
      const record={id,created_at:new Date().toISOString(),...payload};
      offlineWrite([record,...offlineRead()].slice(0,200));return record;
    }
    return offlineRead();
  }
  const response=await fetch(path,options);if(!response.ok)throw new Error((await response.json()).error||"Request failed");return await response.json()
}
async function loadSessions(){try{sessions=await api("/api/sessions")}catch(e){notify("Could not connect to the local data store.");}renderOverview();renderResults();if(activeView==="data")renderDataLab();if(activeView==="model")renderModelLab();if(activeView==="profile")renderProfile()}
const summarize=record=>{
  let values={};
  for(const cond of ["lower","higher"]){
    const trials=record.trials.filter(t=>t.condition===cond);
    const correct=trials.filter(t=>t.correct&&!t.omitted);
    values[cond]={count:trials.length,accuracy:trials.length?correct.length/trials.length:0,median:median(correct.map(t=>t.rt_ms)),omission:trials.length?trials.filter(t=>t.omitted).length/trials.length:0};
  }
  const l=values.lower,h=values.higher;
  const delay=l.median>0&&h.median>0?clamp((h.median-l.median)/l.median,0,1):null;
  const acc=clamp(l.accuracy-h.accuracy,0,1);
  const miss=clamp(h.omission-l.omission,0,1);
  const parts=[{name:"Relative slowing",value:delay,weight:.5},{name:"Accuracy drop",value:acc,weight:.35},{name:"Added omissions",value:miss,weight:.15}];
  const usable=parts.filter(p=>p.value!==null);
  const score=Math.round(100*usable.reduce((s,p)=>s+p.value*p.weight,0)/usable.reduce((s,p)=>s+p.weight,0));
  return {...values,score,parts};
};
function table(records){if(!records.length)return '<div class="empty"><h3>No completed experiments</h3><p>Run an experiment to see your results and compare task conditions.</p><button class="button primary" data-go="experiments">Browse experiments</button></div>';
return '<div class="card table-wrap"><table class="table"><thead><tr><th>Experiment</th><th>Completed</th><th>Trials</th><th>Effort</th><th>Load change</th><th></th></tr></thead><tbody>'+records.map(r=>'<tr><td><strong>'+esc(TASKS[r.experiment]?.name||r.experiment)+'</strong></td><td>'+esc(dateString(r.created_at))+'</td><td>'+r.trials.length+'</td><td>'+r.effort+'/10</td><td>'+summarize(r).score+'/100</td><td><button data-result="'+esc(r.id)+'">View →</button></td></tr>').join("")+'</tbody></table></div>'}
function renderOverview(){
  const trials=sessions.flatMap(r=>r.trials);
  $("#view-overview").innerHTML='<div class="new-hero"><div class="hero-copy"><span class="eyebrow">The science of everyday attention</span><h2>Get to know the way your mind works.</h2><p>Explore interactive cognitive challenges, unlock your personal profile, and discover the science behind your results.</p><div class="hero-actions"><button class="button primary" data-go="experiments">Explore the challenges →</button><button class="button text-button" data-go="profile">See my profile</button></div><div class="hero-meta"><span>6 experiments</span><span>Private, local data</span></div></div><div class="quick-card"><div class="quick-head"><span>Try it now</span><span id="quick-count">30 sec demo</span></div><div id="quick-stage"><p>Which color is the word printed in?</p><div class="quick-word">BLUE</div><p class="quick-note">Ignore what it says. Look at the ink.</p><button class="button quick-button" id="quick-start">Try the color challenge</button></div><div class="quick-foot"><span>Stroop effect</span><span>Not saved to your results</span></div></div></div><div class="section-head"><div><h2>Explore your cognition</h2><p>Each task isolates a different part of how you pay attention, remember or make decisions.</p></div><button class="link-button" data-go="experiments">All experiments →</button></div><div class="experiments-grid">'+taskCards()+'</div><div class="section-head"><div><h2>What your movements can tell us</h2><p>Move your pointer in the field below to see a live density map. It is an illustration, not a workload reading.</p></div></div><div class="trace-demo"><div class="trace-copy"><span class="eyebrow">Interactive signal lab</span><h3>Every movement leaves a pattern.</h3><p>Where you pause and how you move can add detail that a speed score alone misses. During a task, CognitiveLens summarizes these signals into privacy-preserving measurements.</p><div class="trace-stat"><span>Pointer samples</span><strong id="trace-count">0</strong></div><button class="button secondary" id="trace-reset">Clear trace</button></div><div id="trace-pad" tabindex="0" aria-label="Interactive pointer density field"><canvas id="trace-canvas" width="600" height="300"></canvas><span>Move your cursor here</span></div></div><div class="dataset-callout"><div><span class="eyebrow">Open Data Lab</span><h3>Start with actual research data.</h3><p>Explore 131 paired Stroop observations from a published dataset, compare conditions or export your own recorded trials.</p></div><button class="button primary" data-go="data">Explore the data →</button></div><div class="dataset-callout model-callout"><div><span class="eyebrow">Model Lab</span><h3>Test a prediction on unseen people.</h3><p>Compare three models on actual published cohorts and prepare a local, participant-grouped study.</p></div><button class="button primary" data-go="model">Explore prediction →</button></div><div class="section-head"><div><h2>Your sessions</h2><p>'+ (sessions.length?sessions.length+' completed · '+trials.length+' scored responses':'Your personal results appear here once you finish a task.')+'</p></div><button class="link-button" data-go="results">Session history →</button></div>'+table(sessions.slice(0,4));
  quick={index:0,times:[],begun:0,active:false};setupTraceDemo()
}
const QUICK_TRIALS=[{word:"BLUE",ink:3},{word:"RED",ink:0},{word:"GREEN",ink:2},{word:"ORANGE",ink:3},{word:"BLUE",ink:1},{word:"GREEN",ink:0}];
function quickStart(){quick={index:0,times:[],begun:0,active:true};quickRender()}
function quickRender(){
  const item=QUICK_TRIALS[quick.index];const stage=$("#quick-stage");if(!stage)return;
  if(!item){quick.active=false;const correct=quick.times.filter(x=>x.correct);$("#quick-count").textContent="Complete";stage.innerHTML='<div class="quick-finished"><span>Nice work.</span><strong>'+correct.length+' / '+quick.times.length+'</strong><p>Correct answers · '+(correct.length?Math.round(median(correct.map(x=>x.ms)))+' ms median response':'no correct response time')+'</p><button class="button quick-button" data-start="stroop">Try the full experiment →</button><button class="link-button" id="quick-start">Try again</button></div>';return}
  $("#quick-count").textContent=(quick.index+1)+' / '+QUICK_TRIALS.length;
  stage.innerHTML='<p>Choose the ink color</p><div class="quick-word" style="color:'+COLORS[item.ink].hex+'">'+item.word+'</div><div class="quick-options">'+COLORS.map((c,i)=>'<button class="quick-color" data-quick="'+i+'" style="border-color:'+c.hex+'"><i style="background:'+c.hex+'"></i>'+c.word.toLowerCase()+'</button>').join("")+'</div><p class="quick-note">Ignore the written word.</p>';
  quick.begun=performance.now()
}
function quickAnswer(answer){if(!quick.active)return;const item=QUICK_TRIALS[quick.index];quick.times.push({correct:answer===item.ink,ms:performance.now()-quick.begun});quick.index++;quickRender()}
function setupTraceDemo(){
  const pad=$("#trace-pad"),canvas=$("#trace-canvas"),ctx=canvas?.getContext("2d");
  if(!pad||!ctx)return;
  let bins=Array(20*10).fill(0),points=0,last=null;
  function draw(){
    const w=canvas.width,h=canvas.height,cw=w/20,ch=h/10;
    ctx.fillStyle="#101823";ctx.fillRect(0,0,w,h);
    ctx.strokeStyle="#30465a";ctx.lineWidth=.55;
    for(let x=0;x<=20;x++){ctx.beginPath();ctx.moveTo(x*cw,0);ctx.lineTo(x*cw,h);ctx.stroke()}
    for(let y=0;y<=10;y++){ctx.beginPath();ctx.moveTo(0,y*ch);ctx.lineTo(w,y*ch);ctx.stroke()}
    let max=Math.max(...bins,1);
    bins.forEach((n,i)=>{if(!n)return;let t=n/max;ctx.fillStyle="rgba("+Math.round(40+211*t)+","+Math.round(180+30*t)+","+Math.round(202-100*t)+","+(0.18+.8*t)+")";ctx.fillRect(i%20*cw+1,Math.floor(i/20)*ch+1,cw-2,ch-2)});
    if(last){ctx.beginPath();ctx.arc(last[0]*w,last[1]*h,5,0,Math.PI*2);ctx.fillStyle="#efffb1";ctx.fill()}
  }
  draw();pad.addEventListener("pointermove",e=>{const r=pad.getBoundingClientRect(),x=clamp((e.clientX-r.left)/r.width,0,.9999),y=clamp((e.clientY-r.top)/r.height,0,.9999);last=[x,y];bins[Math.floor(y*10)*20+Math.floor(x*20)]++;points++;$("#trace-count").textContent=points;pad.classList.add("active");draw()});
  $("#trace-reset")?.addEventListener("click",()=>{bins.fill(0);points=0;last=null;$("#trace-count").textContent="0";pad.classList.remove("active");draw()})
}
function renderExperiments(){$("#view-experiments").innerHTML='<div class="page-intro"><h2>Find your next discovery.</h2><p>Every challenge adds a piece to your personal profile. You can explore at your own pace and view the scientific results after each task.</p></div><div class="experiments-grid">'+taskCards()+'</div><div class="notice" style="margin-top:20px"><strong>About these tasks</strong><p>These simplified experiments demonstrate behavioral measurement. They are not diagnostic or clinically validated assessments.</p></div>'}
function renderResults(){$("#view-results").innerHTML='<div class="section-head"><h2>Session history</h2><div class="actions"><button class="button primary" data-go="profile">My profile →</button><button class="button secondary" data-example="true">Example results</button><button class="button secondary" data-export="json" '+(!sessions.length?"disabled":"")+'>Export JSON</button><button class="button secondary" data-export="csv" '+(!sessions.length?"disabled":"")+'>Export CSV</button></div></div>'+table(sessions)+'<div id="result-detail"></div><div class="section-head"><div><h3>Data management</h3><p>Remove all locally saved sessions.</p></div><button class="button danger" id="delete-sessions" '+(!sessions.length?"disabled":"")+'>Delete session history</button></div>'}
function renderMethodology(){
  $("#view-methodology").innerHTML=scienceExplorer()+'<article class="card method-card"><h2>Experimental design</h2><p>Each task compares two demand conditions: for example congruent vs. incongruent Stroop stimuli, repeated vs. switched rules, or 1-back vs. 2-back memory demands. Trials provide a baseline for within-session comparisons.</p><p>Task switching uses randomized repeat/switch transitions. Stroop trials are shuffled. Reaction time, N-back, and typing use randomized block order to reduce systematic order effects across repeated sessions. Visual search uses mixed feature vs. conjunction trials.</p></article><article class="card method-card"><h2>Behavioral measures</h2><p>Response times use performance.now() relative to stimulus presentation; accuracy and omissions are recorded by trial. Pointer distance, a coarse 12 × 8 density grid per condition, and inter-key intervals are summarized within active trials. No key identities, typed text, or raw cursor trajectories are persisted.</p><p>Browser timing, input hardware, attention, motor ability, and familiarity affect observed behavior.</p></article><article class="card method-card"><h2>Transparent demand-change index</h2><p>The index (0–100) is an exploratory heuristic, not a trained model or absolute cognitive workload score. It weights within-session performance differences: 50% relative slowing, 35% accuracy drop, and 15% increase in omissions. Negative changes are clipped to zero, positive changes capped at 100%; unavailable response-time comparisons are excluded and remaining weights renormalized.</p><p>Six simplified self-report questions (0–10) are inspired by NASA TLX. They are reported separately and do not implement the official weighted TLX procedure. Cursor and keystroke summaries are exploratory measures, pending labeled and validated data.</p></article><article class="card method-card"><h2>Study limitations and next steps</h2><p>Collect repeated, counterbalanced sessions from consenting participants, use a validated workload measure, and split evaluation data by participant to avoid leakage. Compare simple baseline models with a trained model using held-out data and report uncertainty. The Model Lab uses separate published performance predictions and, after sufficient data collection, an exploratory participant-held-out self-report model. Neither establishes clinical validity.</p></article><article class="card method-card"><h2>Privacy</h2><p>The application runs locally, using SQLite in server mode or browser storage in standalone mode. It does not transmit session data externally. Export or delete recorded sessions from Results.</p></article><article class="card method-card"><h2>Research behind the lab</h2><div class="research-links"><a href="https://www.nasa.gov/human-systems-integration-division/nasa-task-load-index-tlx/" target="_blank" rel="noopener">NASA Task Load Index <span>Multidimensional self-reported workload</span></a><a href="https://pubmed.ncbi.nlm.nih.gov/29731415/" target="_blank" rel="noopener">Stillman, Shen & Ferguson (2018) <span>Mouse tracking and the dynamics of cognitive conflict</span></a><a href="https://pubmed.ncbi.nlm.nih.gov/30756261/" target="_blank" rel="noopener">Maldonado, Dunbar & Chemla (2019) <span>Spatial features in decision trajectories</span></a><a href="https://www.jspsych.org/" target="_blank" rel="noopener">jsPsych <span>Browser-based experiment design</span></a><a href="https://psytoolkit.org/experiment-library/" target="_blank" rel="noopener">PsyToolkit experiment library <span>Interactive cognitive psychology tasks</span></a></div></article>';
}
function show(view){
  if(current&&activeView==="run"&&view!=="run"&&!current.saved){if(!confirm("Leave this experiment? Unsaved data will be discarded."))return false;cancelRun()}
  activeView=view;
  $$(".view").forEach(v=>v.classList.toggle("hidden",v.id!=="view-"+view));
  $$(".nav").forEach(n=>n.classList.toggle("active",n.dataset.view===view));
  $("#page-title").textContent={overview:"Home",experiments:"Challenges",profile:"My profile",account:"Your account",results:"Science results",data:"Data Lab",model:"Model Lab",methodology:"Behind the science",run:"Experiment"}[view];
  $("#crumb").textContent=view==="run"?"ACTIVE SESSION":"COGNITIVE SCIENCE / HCI";
  $("#new-session").classList.toggle("hidden",view==="run");
  if(view==="data")renderDataLab();
  if(view==="model")renderModelLab();
  if(view==="profile")renderProfile();
  if(view==="account")renderAccount();
  if(view!=="run")window.scrollTo(0,0);
  return true;
}
function askConsent(id){
  if(!TASKS[id])return;pendingTask=id;
  $("#consent-title").textContent=CHALLENGES[id].title+" · "+TASKS[id].name;
  $("#consent-description").textContent=TASKS[id].instruction;
  $("#consent-check").checked=false;$("#consent-start").disabled=true;
  $("#participant-code").value="";$("#participant-error").textContent="";
  $("#consent-dialog").showModal();
}
function makeTrials(id){
  if(id==="stroop")return shuffle(Array.from({length:24},(_,i)=>{const word=Math.floor(Math.random()*4);let ink=word;if(i>=12)ink=pick([0,1,2,3].filter(x=>x!==word));return {condition:i<12?"lower":"higher",word,ink,answer:ink}}));
  if(id==="switch"){
    let rule=pick(["parity","magnitude"]);
    return [{condition:"lower",warmup:true,rule,number:3,answer:rule==="parity"?0:0},...shuffle(Array(12).fill("lower").concat(Array(12).fill("higher"))).map(condition=>{if(condition==="higher")rule=rule==="parity"?"magnitude":"parity";const number=pick([1,2,3,4,6,7,8,9]);const answer=rule==="parity"?(number%2===1?0:1):(number<5?0:1);return {condition,rule,number,answer}})];
  }
  if(id==="reaction")return shuffle(["lower","higher"]).flatMap(condition=>Array.from({length:12},()=>({condition,answer:condition==="lower"?0:pick([0,1])})));
  if(id==="search"){
    const trials=[];
    for(const condition of ["lower","higher"]){
      for(let k=0;k<12;k++){
        const present=k<6,spot=Math.floor(Math.random()*16);
        const cells=Array.from({length:16},(_,i)=>present&&i===spot?"pink diamond":condition==="lower"?"blue circle":pick(["pink circle","blue diamond"]));
        trials.push({condition,cells,answer:present?0:1});
      }
    }return shuffle(trials);
  }
  if(id==="nback"){
    let out=[];
    for(let n of shuffle([1,2])){
      const condition=n===1?"lower":"higher",seq=[];
      const flags=shuffle(Array(6).fill(true).concat(Array(8).fill(false)));
      for(let i=0;i<n+14;i++){let letter;if(i<n)letter=pick("ABCDEFGH".split(""));else if(flags[i-n])letter=seq[i-n];else letter=pick("ABCDEFGH".split("").filter(x=>x!==seq[i-n]));seq.push(letter);out.push({condition,n,letter,warmup:i<n,answer:i<n?null:(letter===seq[i-n]?0:1)})}
    }return out;
  }
  const prompts=shuffle(["The morning light moved across the quiet kitchen as the kettle began to warm.","Gentle rain fell beside the garden path while the windows glowed in the dusk."]);
  return shuffle(["lower","higher"]).map((condition,i)=>({condition,prompt:prompts[i]}));
}
function start(id,participantId=null){
  if(current&&!current.saved)cancelRun();
  current={id,participantId,ratingsConfirmed:false,queue:makeTrials(id),idx:0,trials:[],behavior:{distance:0,events:0,intervals:[]},heatmaps:{lower:emptyHeat(),higher:emptyHeat()},lastPointer:null,lastKey:null,collect:false,awaiting:false,started:0,effort:5,ratings:Object.fromEntries(RATING_LABELS.map(([id])=>[id,5])),saved:false};
  show("run");blockIntro();
}
function clearTimers(){clearTimeout(timer);clearInterval(interval);timer=null;interval=null}
function cancelRun(){clearTimers();current=null}
function renderRun(content){
  const t=TASKS[current.id],count=current.queue.length;
  $("#view-run").innerHTML='<div class="card run-card"><div class="run-header"><div><div class="eyebrow">'+esc(t.domain)+'</div><h3>'+esc(t.name)+'</h3></div><button class="button secondary" id="abort">Exit</button></div><div class="progress" aria-label="Experiment progress"><div style="width:'+Math.min(100,current.idx/count*100)+'%"></div></div><div class="run-stage">'+content+'</div></div>';
}
function blockIntro(){
  clearTimers();current.collect=false;current.awaiting=false;
  const t=current.queue[current.idx],spec=TASKS[current.id];
  let details=spec.instruction;
  if(current.id==="nback") details=t.n+"-back: match the current letter with the letter "+(t.n===1?"one position":"two positions")+" earlier. The first "+t.n+" item(s) are for memorization.";
  if(current.id==="reaction") details=t.condition==="lower"?"Wait for the green light, then press space or click Respond.":"When the arrow appears, select its direction with 1 (left) or 2 (right).";
  if(current.id==="typing") details=t.condition==="lower"?"Copy the displayed passage exactly, with no distractor.":"Copy the displayed passage exactly while ignoring the changing distractor.";
  renderRun('<span class="rule">'+esc(current.id==="stroop"||current.id==="switch"||current.id==="search"?"Mixed trials":(t.condition==="lower"?spec.lower:spec.higher))+'</span><h2>Ready?</h2><p>'+esc(details)+'</p><button class="button primary" id="block-begin">Start block</button>');
}
function next(){
  if(!current)return;
  clearTimers();current.collect=false;current.awaiting=false;current.lastPointer=null;current.lastKey=null;
  if(current.idx>=current.queue.length)return finish();
  const t=current.queue[current.idx],last=current.queue[current.idx-1];
  if(current.idx>0&&["nback","reaction","typing"].includes(current.id)&&t.condition!==last.condition)return blockIntro();
  showTrial()
}
function buttons(items){return '<div class="response-row">'+items.map(([label,key,value])=>'<button class="response" data-answer="'+value+'">'+esc(label)+'<small>'+esc(key)+'</small></button>').join("")+'</div>'}
function showTrial(){
  if(!current)return;clearTimers();
  const t=current.queue[current.idx],step='<span class="eyebrow">ITEM '+(current.idx+1)+' OF '+current.queue.length+'</span>';
  current.lastPointer=null;current.lastKey=null;
  const common=step;
  if(current.id==="stroop"){
    renderRun(common+'<span class="rule">Choose the ink color</span><div class="stimulus" style="color:'+COLORS[t.ink].hex+'">'+COLORS[t.word].word+'</div>'+buttons(COLORS.map((c,i)=>[c.word,String(i+1),i])));
    beginTiming(4200);
  }else if(current.id==="switch"){
    const parity=t.rule==="parity";
    renderRun(common+'<span class="rule">'+(parity?"ODD OR EVEN?":"LESS OR GREATER THAN FIVE?")+'</span><div class="stimulus">'+t.number+'</div>'+buttons(parity?[["Odd","1",0],["Even","2",1]]:[["Less","1",0],["Greater","2",1]]));
    beginTiming(4500);
  }else if(current.id==="search"){
    renderRun(common+'<span class="rule">Find the pink diamond</span><div class="search-grid">'+t.cells.map(c=>'<div><i class="'+c+'"></i></div>').join("")+'</div>'+buttons([["Target present","Y",0],["Not present","N",1]]));
    beginTiming(5500);
  }else if(current.id==="nback"){
    renderRun(common+'<span class="rule">'+t.n+'-BACK</span><div class="stimulus">'+t.letter+'</div>'+(t.warmup?'<p>Remember this letter.</p><button id="warmup-next" class="button secondary">Continue</button>':buttons([["Match","M",0],["Not a match","N",1]])));
    if(t.warmup){timer=setTimeout(advanceWarmup,1500)}else beginTiming(5000);
  }else if(current.id==="reaction"){
    renderRun(common+'<span class="rule">Wait for the signal</span><div class="stimulus">…</div><p>Respond only when the signal appears.</p>');
    timer=setTimeout(()=>{if(!current)return;renderRun(common+'<span class="rule">Respond now</span>'+(t.condition==="lower"?'<div class="stimulus circle">•</div>'+buttons([["Respond","Space",0]]):'<div class="stimulus">'+(t.answer===0?"←":"→")+'</div>'+buttons([["Left","1",0],["Right","2",1]])));beginTiming(2500)},800+Math.random()*1200)
  }else if(current.id==="typing"){
    renderRun(common+'<span class="rule">'+(t.condition==="lower"?"Quiet condition":"Distractor condition")+'</span><p class="prompt">'+esc(t.prompt)+'</p>'+(t.condition==="higher"?'<div id="distractor" class="rule" aria-hidden="true">7 × 3 = ?</div>':"")+'<textarea id="typing-field" class="typing-field" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Type the passage here"></textarea><div class="response-row"><button class="button primary" id="typing-done">Submit passage</button><span id="countdown" class="tag">35s left</span></div>');
    current.started=performance.now();current.collect=true;current.awaiting=true;
    $("#typing-field").focus();
    const distractors=["7 × 3 = ?","19 − 8 = ?","Blue • 5 • Red","2 × 9 = ?","14 + 7 = ?"];
    let j=0;interval=setInterval(()=>{if(!current)return;$("#countdown").textContent=Math.max(0,35-Math.floor((performance.now()-current.started)/1000))+"s left";if($("#distractor"))$("#distractor").textContent=distractors[++j%distractors.length]},1000);
    timer=setTimeout(()=>submitTyping(true),35000);
  }
}
function beginTiming(ms){current.started=performance.now();current.awaiting=true;current.collect=true;timer=setTimeout(()=>answer(-1,true),ms)}
function advanceWarmup(){if(!current)return;clearTimers();current.idx++;next()}
function answer(choice,omitted=false){
  if(!current||!current.awaiting||current.id==="typing")return;
  const t=current.queue[current.idx],rt=round(performance.now()-current.started);
  clearTimers();current.awaiting=false;current.collect=false;
  if(!t.warmup)current.trials.push({condition:t.condition,correct:!omitted&&choice===t.answer,rt_ms:rt,omitted});
  current.idx++;next()
}
function editDistance(a,b){let prev=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));prev=next}return prev[b.length]}
function submitTyping(timed=false){
  if(!current||!current.awaiting)return;
  const text=$("#typing-field").value,t=current.queue[current.idx];
  const accuracy=clamp(1-editDistance(text,t.prompt)/Math.max(text.length,t.prompt.length),0,1);
  const rt=round(performance.now()-current.started);
  current.trials.push({condition:t.condition,correct:accuracy>=.95,rt_ms:rt,omitted:timed&&!text.length});
  // Only derived response timing and correctness are saved, never the input.
  current.awaiting=false;current.collect=false;clearTimers();current.idx++;next()
}
function finish(){
  clearTimers();current.collect=false;current.awaiting=false;
  renderRun('<div class="rating-intro"><h2>How did that feel?</h2><p>Tell us about your experience. These six questions are inspired by NASA’s Task Load Index, but are a simplified self-report, not the official instrument.</p></div><div class="ratings-grid">'+RATING_LABELS.map(([id,name,desc])=>'<div class="rating-card"><div><strong>'+name+'</strong><b data-rating-value="'+id+'">5 / 10</b></div><p>'+desc+'</p><input type="range" class="range" min="0" max="10" step="1" value="5" data-rating="'+id+'" aria-label="'+name+'"><div class="rating-ends"><span>Low</span><span>High</span></div></div>').join("")+'</div><label class="check ratings-confirm"><input type="checkbox" id="ratings-confirm"> I reviewed these ratings and they reflect my experience.</label><button class="button primary" id="save-result" disabled>Unlock my results →</button>');
}
async function save(){
  if(!current||current.saved||!current.ratingsConfirmed)return;
  const saveButton=$("#save-result");saveButton.disabled=true;saveButton.textContent="Saving...";
  const b=current.behavior;
  const data={experiment:current.id,ratings_confirmed:current.ratingsConfirmed,...(current.participantId?{participant_id:current.participantId}:{}),trials:current.trials,effort:current.ratings.effort,ratings:current.ratings,pointer_heatmaps:current.heatmaps,behavior:{cursor_distance_px:round(b.distance),cursor_events:b.events,key_intervals:b.intervals.length,mean_key_interval_ms:round(mean(b.intervals)),key_pause_fraction:b.intervals.length?round(b.intervals.filter(x=>x>500).length/b.intervals.length):0}};
  try{const record=await api("/api/sessions",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});current.saved=true;profileGroup=record.participant_id||"";await loadSessions();current=null;show("profile");notify("Challenge completed! Your profile has been updated.")}
  catch(e){saveButton.disabled=false;saveButton.textContent="Try saving again";notify("Could not save: "+e.message)}
}
function bar(label,val,max,display,high){return '<div class="bar-row"><span>'+esc(label)+'</span><div class="bar-track"><div class="bar-fill '+(high?"high":"")+'" style="width:'+clamp(val/Math.max(max,1)*100,0,100)+'%"></div></div><strong>'+esc(display)+'</strong></div>'}
function exampleRecord(){
  return {id:"example",created_at:null,experiment:"stroop",trials:[520,647,558,709,840,595,560,734,602,905,540,682,573,726,699,820,560,675,582,910,597,745,611,790].map((ms,i)=>({condition:i%2?"higher":"lower",correct:![4,9,19].includes(i),rt_ms:ms,omitted:false})),effort:6,ratings:{mental:8,physical:1,time:6,difficulty:5,effort:6,frustration:4},behavior:{cursor_distance_px:2821,cursor_events:436,key_intervals:0,mean_key_interval_ms:0,key_pause_fraction:0},pointer_heatmaps:{lower:Array.from({length:96},(_,i)=>i%12>3&&i%12<9&&i>30&&i<65?i%5+1:0),higher:Array.from({length:96},(_,i)=>i%12>1&&i%12<11&&i>10&&i<85?i%8+1:0)}}
}
function timeline(record){
  const t=TASKS[record.experiment],trials=record.trials;
  const upper=Math.max(100,Math.ceil(Math.max(...trials.map(x=>x.rt_ms))/100)*100);
  return '<div class="trial-chart"><div class="chart-scale"><span>'+upper.toLocaleString()+' ms</span><span>'+Math.round(upper/2).toLocaleString()+' ms</span><span>0 ms</span></div><div class="trial-plot"><div class="chart-gridline top"></div><div class="chart-gridline middle"></div><div class="chart-gridline floor"></div>'+trials.map((x,i)=>'<div class="trial-column" tabindex="0" aria-label="Trial '+(i+1)+', '+esc(t[x.condition])+', '+Math.round(x.rt_ms)+' milliseconds, '+(x.omitted?'omitted':x.correct?'correct':'incorrect')+'"><div class="trial-stem '+x.condition+(x.correct&&!x.omitted?"":" error")+'" style="height:'+clamp(x.rt_ms/upper*100,1,100)+'%"><i></i></div><span class="trial-tip">'+(i+1)+' · '+Math.round(x.rt_ms)+' ms · '+(x.omitted?"Omitted":x.correct?"Correct":"Incorrect")+'</span></div>').join("")+'</div></div><div class="chart-axis"><span>First trial</span><span>Trial order →</span><span>Last trial</span></div><div class="chart-legend"><span><i class="legend-lower"></i>'+esc(t.lower)+'</span><span><i class="legend-higher"></i>'+esc(t.higher)+'</span><span><i class="legend-error"></i>Incorrect / omitted</span></div>'
}
function getHeatmap(bins,max){
  return '<div class="heat-grid">'+bins.map(n=>{const t=n/max;const c=n?'rgba('+Math.round(51+180*t)+','+Math.round(116+103*t)+','+Math.round(185-103*t)+','+(.2+.8*t)+')':'#f1f1ef';return '<i style="background:'+c+'" title="'+n+' pointer samples"></i>'}).join("")+'</div>'
}
function showResult(record,example=false){
  const t=TASKS[record.experiment],s=summarize(record),b=record.behavior;
  const max=Math.max(s.lower.median,s.higher.median,1),heat=record.pointer_heatmaps;
  const heatMax=heat?Math.max(...heat.lower,...heat.higher,1):1;
  const ratingSection=record.ratings?'<div class="card"><h3>How the task felt</h3><p>Self-reported ratings, separate from the performance index.</p>'+RATING_LABELS.map(([key,name])=>bar(name,record.ratings[key],10,record.ratings[key]+'/10',key==="mental"||key==="effort")).join("")+'</div>':'';
  const sampleBanner=example?'<div class="example-banner"><strong>Example data, not your results.</strong><span>This fictional session shows what the analysis looks like after an experiment. Nothing is saved.</span></div>':'';
  const delay=s.lower.median&&s.higher.median?Math.round(s.higher.median-s.lower.median):null;
  const delta=(s.higher.accuracy-s.lower.accuracy)*100;
  $("#result-detail").innerHTML=sampleBanner+'<div class="section-head" style="margin-top:26px"><div><h2>'+esc(t.name)+' · Your analysis</h2><p>'+(example?'Illustrative example':esc(dateString(record.created_at)))+'</p></div><button class="button secondary" data-start="'+record.experiment+'">Run this task</button></div><div class="result-summary"><div><span>Response time change</span><strong>'+(delay===null?'—':(delay>0?'+':'')+delay+'<small> ms</small>')+'</strong><p>Higher vs. lower demand</p></div><div><span>Accuracy change</span><strong>'+(delta>0?'+':'')+Math.round(delta)+'<small> pp</small></strong><p>Percentage-point difference</p></div><div><span>Self-rated effort</span><strong>'+record.effort+'<small> / 10</small></strong><p>How demanding it felt</p></div></div><div class="card timeline-card"><div class="section-head"><div><h3>Every response, in sequence</h3><p>Each dot represents a trial. Hover or focus for its response time.</p></div><span class="tag">'+record.trials.length+' trials</span></div>'+timeline(record)+'</div><div class="content-grid"><div class="card"><h3>Condition comparison</h3><div class="chart-title">MEDIAN CORRECT RESPONSE TIME</div>'+bar(t.lower,s.lower.median,max,s.lower.median?Math.round(s.lower.median)+" ms":"—",false)+bar(t.higher,s.higher.median,max,s.higher.median?Math.round(s.higher.median)+" ms":"—",true)+'<div class="chart-title">ACCURACY</div>'+bar(t.lower,s.lower.accuracy,1,pct(s.lower.accuracy),false)+bar(t.higher,s.higher.accuracy,1,pct(s.higher.accuracy),true)+'<p class="chart-note">Trials: '+s.lower.count+' lower / '+s.higher.count+' higher. Incorrect and omitted trials are excluded from correct-response medians.</p></div><div class="card"><h3>Exploratory demand-change index</h3><div class="score">'+s.score+' <strong>/ 100</strong></div><p>This descriptive index summarizes performance differences. It does not measure absolute workload or diagnose anything.</p>'+s.parts.map(p=>'<div class="metric-row"><span>'+esc(p.name)+'</span><strong>'+(p.value===null?"Unavailable":pct(p.value))+'</strong></div>').join("")+'</div>'+(heat?'<div class="card heat-card"><h3>Where your pointer was active</h3><p>Coarse cursor density by condition, normalized to the same scale. This is not an eye-tracking map.</p><div class="heatmaps"><div><strong>'+esc(t.lower)+'</strong>'+getHeatmap(heat.lower,heatMax)+'</div><div><strong>'+esc(t.higher)+'</strong>'+getHeatmap(heat.higher,heatMax)+'</div></div><div class="heat-key"><span>Fewer samples</span><i></i><span>More samples</span></div></div>':'')+'<div class="card"><h3>Interaction signals</h3><div class="metric-row"><span>Pointer distance</span><strong>'+Math.round(b.cursor_distance_px).toLocaleString()+' px</strong></div><div class="metric-row"><span>Pointer events</span><strong>'+b.cursor_events+'</strong></div><div class="metric-row"><span>Mean inter-key interval</span><strong>'+(b.key_intervals?Math.round(b.mean_key_interval_ms)+" ms":"No typing sample")+'</strong></div><div class="metric-row"><span>Intervals greater than 500 ms</span><strong>'+(b.key_intervals?pct(b.key_pause_fraction):"No typing sample")+'</strong></div></div>'+ratingSection+'<div class="card"><h3>What can we infer?</h3><p>Compare repeated sessions across conditions. Slower responses or errors can reflect attention, unfamiliarity, motor demands, fatigue, or device differences. These visualizations are intended for research exploration, not personal judgment.</p><button class="link-button" data-go="methodology" style="margin-top:16px">Read the methods →</button></div></div>';
  $("#result-detail").scrollIntoView({behavior:"smooth",block:"start"});
}
function download(content,type,name){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function exportData(format){
  if(format==="json")return download(JSON.stringify(sessions,null,2),"application/json","cognitivelens-sessions.json");
  const rows=[["session_id","participant_code","ratings_confirmed","created_at","experiment","condition","correct","rt_ms","omitted","effort","cursor_distance_px","cursor_events","key_intervals","mean_key_interval_ms","key_pause_fraction",...RATING_LABELS.map(([id])=>"rating_"+id)]];
  for(const r of sessions)for(const t of r.trials)rows.push([r.id,r.participant_id||"",r.ratings_confirmed===true,r.created_at,r.experiment,t.condition,t.correct,t.rt_ms,t.omitted,r.effort,r.behavior.cursor_distance_px,r.behavior.cursor_events,r.behavior.key_intervals,r.behavior.mean_key_interval_ms,r.behavior.key_pause_fraction,...RATING_LABELS.map(([id])=>r.ratings?.[id]??"")]);
  download(rows.map(row=>row.join(",")).join("\n"),"text/csv","cognitivelens-trials.csv")
}
document.addEventListener("click",async e=>{
  const btn=e.target.closest("button");if(!btn)return;
  if(btn.dataset.example){if(show("results"))showResult(exampleRecord(),true);return}
  if(btn.dataset.view)return show(btn.dataset.view);
  if(btn.dataset.go)return show(btn.dataset.go);
  if(btn.dataset.start)return askConsent(btn.dataset.start);
  if(btn.dataset.result){const r=sessions.find(r=>r.id===btn.dataset.result);if(r){show("results");showResult(r)}return}
  if(btn.dataset.answer!==undefined)return answer(Number(btn.dataset.answer));
  if(btn.dataset.quick!==undefined)return quickAnswer(Number(btn.dataset.quick));
  if(btn.dataset.export)return exportData(btn.dataset.export);
  switch(btn.id){
    case "new-session":return show("experiments");
    case "quick-start":return quickStart();
    
    case "consent-cancel":return $("#consent-dialog").close();
    case "generate-participant":$("#participant-code").value=newStudyCode();refreshConsent();return;
    case "consent-start":if($("#consent-check").checked){const code=$("#participant-code").value.trim().toUpperCase();if(code&&!VALID_STUDY_CODE.test(code)){refreshConsent();return}$("#consent-dialog").close();start(pendingTask,code||null)}return;
    case "block-begin":return showTrial();
    case "warmup-next":return advanceWarmup();
    case "typing-done":return submitTyping();
    case "save-result":return save();
    case "abort":return show("experiments");
    case "delete-sessions":if(confirm("Permanently delete all local session history?")){try{await api("/api/sessions",{method:"DELETE"});await loadSessions();notify("Session history deleted.")}catch{notify("Unable to delete session history.")}}return;
  }
});
function refreshConsent(){const code=$("#participant-code").value.trim().toUpperCase(),valid=!code||VALID_STUDY_CODE.test(code);$("#participant-error").textContent=valid?"":"Use a generated code: P- followed by eight hexadecimal characters.";$("#consent-start").disabled=!$("#consent-check").checked||!valid}
$("#consent-check").addEventListener("change",refreshConsent);
$("#participant-code").addEventListener("input",refreshConsent);
document.addEventListener("change",e=>{if(e.target.id==="ratings-confirm"&&current){current.ratingsConfirmed=e.target.checked;$("#save-result").disabled=!current.ratingsConfirmed}});

document.addEventListener("input",e=>{if(e.target.dataset.rating&&current){const id=e.target.dataset.rating;current.ratings[id]=Number(e.target.value);$('[data-rating-value="'+id+'"]').textContent=current.ratings[id]+' / 10';if(current.ratingsConfirmed){current.ratingsConfirmed=false;$("#ratings-confirm").checked=false;$("#save-result").disabled=true}}});
document.addEventListener("pointermove",e=>{if(!current?.collect||!e.target.closest("#view-run"))return;const pt=[e.clientX,e.clientY];if(current.lastPointer)current.behavior.distance+=Math.hypot(pt[0]-current.lastPointer[0],pt[1]-current.lastPointer[1]);current.lastPointer=pt;current.behavior.events++;
  const rect=$("#view-run").getBoundingClientRect(),trial=current.queue[current.idx];if(rect.width&&rect.height&&trial){const x=clamp(Math.floor((e.clientX-rect.left)/rect.width*HEAT_W),0,HEAT_W-1),y=clamp(Math.floor((e.clientY-rect.top)/rect.height*HEAT_H),0,HEAT_H-1);current.heatmaps[trial.condition][y*HEAT_W+x]++}
});
document.addEventListener("keydown",e=>{
  if(!current?.collect||e.repeat||!e.target.closest("#main")&&e.target!==document.body)return;
  const now=performance.now();
  if(current.id==="typing"&&e.target.id==="typing-field"&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&(e.key.length===1||e.key==="Backspace")){if(current.lastKey)current.behavior.intervals.push(now-current.lastKey);current.lastKey=now;return}
  if(current.id==="typing")return;
  let value=null;
  if(current.id==="stroop"&&/^[1-4]$/.test(e.key))value=Number(e.key)-1;
  else if(current.id==="switch"&&/^[12]$/.test(e.key))value=Number(e.key)-1;
  else if(current.id==="search"&&["y","n"].includes(e.key.toLowerCase()))value=e.key.toLowerCase()==="y"?0:1;
  else if(current.id==="nback"&&["m","n"].includes(e.key.toLowerCase()))value=e.key.toLowerCase()==="m"?0:1;
  else if(current.id==="reaction"){const t=current.queue[current.idx];if(t.condition==="lower"&&e.code==="Space")value=0;else if(t.condition==="higher"&&(["1","2","ArrowLeft","ArrowRight"].includes(e.key)))value=["1","ArrowLeft"].includes(e.key)?0:1}
  if(value!==null){e.preventDefault();answer(value)}
});
document.querySelector(".brand").addEventListener("click",e=>{e.preventDefault();show("overview")});
renderOverview();renderExperiments();renderResults();renderMethodology();refreshAccount().then(loadSessions);
