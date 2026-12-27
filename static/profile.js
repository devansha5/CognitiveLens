"use strict";
/* A personal, descriptive profile. Rewards count completion, never ability. */
const CHALLENGES = {
  stroop:{title:"Color Trap",question:"Can you ignore what you read?",topic:"Attention",accent:"#b95e75",meaning:"This task measures how competing word meanings interfere with color naming."},
  nback:{title:"Memory Loop",question:"How much can you keep in mind?",topic:"Learning & memory",accent:"#7772c8",meaning:"Updating working memory is useful for learning, but this task does not establish a learning style."},
  switch:{title:"Switch It Up",question:"Can you adapt when the rules change?",topic:"Flexibility",accent:"#719367",meaning:"Changing a rule can require reconfiguring the response you have prepared."},
  reaction:{title:"Quick Draw",question:"How quickly can you make a choice?",topic:"Processing speed",accent:"#4e89ab",meaning:"Choosing between responses often takes longer than making a simple response."},
  typing:{title:"Focus Mode",question:"Can you stay on track with distractions?",topic:"Distraction",accent:"#c39046",meaning:"Typing under distraction explores attention, but one attempt per condition is only a rough comparison."},
  search:{title:"Spot It",question:"Can you find the target in the crowd?",topic:"Visual search",accent:"#9b6db5",meaning:"Visual search compares a distinctive target with a target that shares features with distractors."}
};
const PROFILE_REWARDS=[
  {id:"first",name:"First spark",desc:"Finish your first challenge",symbol:"✦",test:p=>p.total>=1},
  {id:"three",name:"Curious mind",desc:"Explore three different challenges",symbol:"◈",test:p=>p.unique>=3},
  {id:"repeat",name:"Second look",desc:"Revisit a challenge",symbol:"↻",test:p=>p.total>p.unique},
  {id:"complete",name:"Full spectrum",desc:"Explore all six challenges",symbol:"✧",test:p=>p.unique===6}
];
let profileGroup="",profileName="",profileHint="",profileQuestion="";
function profileScope(records,group=""){return records.filter(r=>TASKS[r.experiment]&&(r.participant_id||"")===group&&r.id!=="example")}
function profileProgress(records){
 const ordered=[...records].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
 const latest={};
 for(const r of ordered)if(!latest[r.experiment])latest[r.experiment]=r;
 const p={total:ordered.length,unique:Object.keys(latest).length,latest,ordered};
 return {...p,rewards:PROFILE_REWARDS.map(r=>({id:r.id,name:r.name,desc:r.desc,symbol:r.symbol,earned:r.test(p)}))};
}
function profileFinding(record){
 const s=summarize(record),t=TASKS[record.experiment];
 const delta=s.higher.median&&s.lower.median?Math.round(s.higher.median-s.lower.median):null;
 const accuracyDelta=Math.round((s.higher.accuracy-s.lower.accuracy)*100);
 const correct=record.trials.filter(x=>x.correct&&!x.omitted).length;
 const title=record.experiment==="typing"?"A first look at focus":delta===null?"An incomplete timing comparison":delta>0&&accuracyDelta>=0?"Taking a little more time":delta<0&&accuracyDelta<0?"Speed and accuracy moved apart":accuracyDelta<0?"Accuracy dipped with demand":delta===0&&accuracyDelta===0?"Similar observed performance":"A different response pattern";
 const description=(delta===null?"There were not enough correct timed responses in both conditions for a timing comparison.":`Correct responses were ${Math.abs(delta)} ms ${delta>0?"slower":delta<0?"faster":"apart"} in ${t.higher.toLowerCase()} than ${t.lower.toLowerCase()}.`)+` Accuracy ${accuracyDelta===0?"stayed the same":accuracyDelta>0?"rose by "+accuracyDelta+" percentage points":"fell by "+Math.abs(accuracyDelta)+" percentage points"}.`;
 return {title,description,correct,total:record.trials.length,delta,accuracyDelta,s};
}
function profileNext(p,hint=""){
 const preferred={memory:"nback",attention:"stroop",speed:"reaction",flexibility:"switch",focus:"typing",search:"search"}[hint];
 return preferred&&!p.latest[preferred]?preferred:Object.keys(CHALLENGES).find(id=>!p.latest[id])||preferred||"stroop";
}
function profileGroups(){return [...new Set(sessions.map(r=>r.participant_id||"").filter(Boolean))].sort()}
function profileModel(){
 if(profileGroup&&!profileGroups().includes(profileGroup))profileGroup="";
 return profileProgress(profileScope(sessions,profileGroup));
}
function profileCard(id,r){
 const meta=CHALLENGES[id],f=r?profileFinding(r):null;
 return '<article class="profile-domain" style="--domain:'+meta.accent+'">'+taskVisual(id)+'<div class="profile-domain-copy"><div class="profile-domain-top"><span>'+esc(meta.topic)+'</span><span class="profile-state">'+(r?'✓ Explored':'Not explored')+'</span></div><h3>'+esc(meta.title)+'</h3><p>'+esc(meta.question)+'</p>'+(r?'<div class="domain-stat"><strong>'+f.correct+'/'+f.total+'</strong><span>correct responses<br>latest session</span></div><button class="link-button" data-result="'+esc(r.id)+'">Open science results →</button>':'<div class="domain-stat pending"><strong>—</strong><span>Complete this challenge<br>to see your results</span></div><button class="link-button" data-start="'+id+'">Start challenge →</button>')+'</div></article>';
}
function profileSummaryText(p,name=""){
 const lines=["CognitiveLens | Personal report",name?"Prepared for "+name:"Personal discovery profile",p.unique+" of 6 different challenges explored; "+p.total+" completed sessions.","Rewards: "+(p.rewards.filter(r=>r.earned).map(r=>r.name).join(", ")||"None yet"),""];
 for(const [id,r] of Object.entries(p.latest)){
  const f=profileFinding(r),t=TASKS[id];
  lines.push(CHALLENGES[id].title+" ("+t.name+")",f.correct+"/"+f.total+" correct; effort "+r.effort+"/10",f.title+". "+f.description,CHALLENGES[id].meaning,"");
 }
 lines.push("Results describe the recorded sessions, not intelligence, personality, clinical status, or a validated learning type. Scores are not comparable across tasks. Device, practice, and testing conditions can affect performance.");
 return lines.join("\n");
}
function profileReportHTML(p,name=""){
 const rows=Object.entries(p.latest).map(([id,r])=>{
  const f=profileFinding(r),t=TASKS[id],s=f.s;
  return '<section><h2>'+esc(CHALLENGES[id].title)+' <small>'+esc(t.name)+'</small></h2><p>'+esc(f.title)+'. '+esc(f.description)+'</p><table><thead><tr><th>Condition</th><th>Correct response median</th><th>Accuracy</th></tr></thead><tbody>'+["lower","higher"].map(c=>'<tr><td>'+esc(t[c])+'</td><td>'+(s[c].median?Math.round(s[c].median)+' ms':'Unavailable')+'</td><td>'+pct(s[c].accuracy)+'</td></tr>').join("")+'</tbody></table><p>'+f.correct+'/'+f.total+' correct · Self-rated effort '+r.effort+'/10</p><p>'+esc(CHALLENGES[id].meaning)+'</p></section>';
 }).join("");
 return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CognitiveLens personal report</title><style>body{margin:0 auto;max-width:760px;padding:36px 22px;color:#25243d;background:#f6f4ef;font:15px/1.6 system-ui,sans-serif}header{padding:24px;background:#25243d;color:#fff;border-radius:14px}h1{font:36px Georgia;margin:8px 0}section{padding:20px;border:1px solid #dedbd2;border-radius:10px;margin:16px 0;background:#fffefa}h2{font-size:21px;margin:0}small{font-size:12px;color:#777}table{border-collapse:collapse;width:100%;font-size:13px}td,th{padding:9px;border-bottom:1px solid #dedbd2;text-align:left}footer{color:#625d68;font-size:12px}@media print{body{padding:0}section{break-inside:avoid}header{color:#25243d;background:#fff;border:1px solid #ddd}}</style><header><p>COGNITIVELENS / PERSONAL REPORT</p><h1>'+esc(name?name+"’s cognitive profile":"Your cognitive profile")+'</h1><p>'+p.unique+' / 6 challenges explored · '+p.total+' completed sessions</p><p>Unlocked: '+esc(p.rewards.filter(r=>r.earned).map(r=>r.name).join(", ")||"None yet")+'</p></header>'+rows+'<footer>Results describe the recorded sessions, not personality, intelligence, clinical status, or a validated learning style. Accuracy is task-specific; do not compare it across tasks. Device, practice and testing conditions can affect outcomes. Print this page to save as PDF.</footer></html>';
}
function profileCoachAnswer(p,q){
 if(q==="reward")return "Every completed challenge contributes to your profile. Rewards reflect exploration and repetition, not intelligence or performance.";
 if(q==="next"){const id=profileNext(p,profileHint);return "Try "+CHALLENGES[id].title+" next. "+CHALLENGES[id].question+" "+(p.latest[id]?"Repeating a task can help you explore day-to-day variation.":"This adds a new area to your profile.");}
 if(q==="learning")return p.latest.nback?"Your Memory Loop result describes working-memory updating in this task, not a learning type. Try testing yourself after studying and checking what you remember later.":"Try Memory Loop to explore working-memory demands. It cannot identify a visual or auditory learning type.";
 if(q==="meaning"){const r=p.ordered[0];return r?profileFinding(r).description+" This is a within-session observation. It cannot establish a fixed trait.":"Complete one challenge to get a real, descriptive result."}
 return "Choose one of the questions to explore your own results.";
}
function renderProfile(){
 const p=profileModel(),next=profileNext(p,profileHint),groups=profileGroups(),latest=p.ordered[0];
 const header='<div class="profile-hero"><div><div class="eyebrow">Your discoveries, all in one place</div><h2>'+esc(profileName?profileName+"’s mind in motion":"Your mind in motion.")+'</h2><p>Explore your attention, memory and how you respond when a challenge changes. Every completed task adds a new piece to your profile.</p><div class="hero-actions"><button class="button primary" data-start="'+next+'">'+(p.unique?"Continue exploring":"Take your first challenge")+' →</button><button class="button text-button" data-go="experiments">All challenges</button></div></div><div class="mindprint" aria-label="'+p.unique+' of six challenges explored"><div class="mind-orbit"></div><div class="mind-center"><strong>'+p.unique+'<small>/6</small></strong><span>areas explored</span></div>'+Object.keys(CHALLENGES).map((id,i)=>'<i class="mind-node '+(p.latest[id]?'unlocked':'')+'" style="--angle:'+i*60+'deg;--node:'+CHALLENGES[id].accent+'"></i>').join("")+'</div></div>';
 const group=groups.length?'<label class="data-field profile-scope">Whose local results? <select id="profile-group"><option value="">Guest / unassigned sessions</option>'+groups.map(g=>'<option value="'+esc(g)+'"'+(g===profileGroup?' selected':'')+'>'+esc(g)+'</option>').join("")+'</select></label>':'';
 const discovery=latest?'<div class="profile-discovery"><div><span class="eyebrow">Your latest discovery · '+esc(CHALLENGES[latest.experiment].title)+'</span><h3>'+esc(profileFinding(latest).title)+'</h3><p>'+esc(profileFinding(latest).description)+'</p><button class="link-button" data-result="'+esc(latest.id)+'">See the scientific breakdown →</button></div><div class="discovery-count"><strong>'+profileFinding(latest).correct+'/'+profileFinding(latest).total+'</strong><span>correct responses</span></div></div>':'<div class="profile-discovery"><div><span class="eyebrow">Your next discovery</span><h3>Start with '+esc(CHALLENGES[next].title)+'</h3><p>'+esc(CHALLENGES[next].meaning)+'</p><button class="link-button" data-start="'+next+'">Try it now →</button></div><div class="discovery-count"><strong>0/6</strong><span>areas explored</span></div></div>';
 $("#view-profile").innerHTML=header+'<div class="profile-progressline"><span><strong>'+p.unique+' of 6</strong> challenges explored</span><div class="progress"><div style="width:'+p.unique/6*100+'%"></div></div><span>'+p.total+' sessions</span></div>'+group+discovery+'<div class="section-head"><div><h2>Your cognitive profile</h2><p>Each card describes a distinct task; these are not ability rankings.</p></div></div><div class="profile-grid">'+Object.keys(CHALLENGES).map(id=>profileCard(id,p.latest[id])).join("")+'</div><div class="section-head"><div><h2>Your collection</h2><p>Unlock rewards as you explore, not by getting a high score.</p></div><span class="tag">'+p.rewards.filter(r=>r.earned).length+' / '+p.rewards.length+' unlocked</span></div><div class="reward-grid">'+p.rewards.map(r=>'<article class="reward '+(r.earned?'earned':'locked')+'"><div class="reward-icon">'+r.symbol+'</div><strong>'+esc(r.name)+'</strong><p>'+esc(r.desc)+'</p><span>'+ (r.earned?'Unlocked':'Locked')+'</span></article>').join("")+'</div><div class="section-head"><div><h2>Make it yours</h2><p>Optional preferences personalize this page only; they are not used to score you.</p></div></div><div class="content-grid"><div class="card profile-preferences"><h3>Personalize your experience</h3><label for="profile-name">Display name (optional)</label><input id="profile-name" maxlength="35" value="'+esc(profileName)+'" placeholder="Your nickname"><label for="profile-hint">What are you curious about?</label><select id="profile-hint"><option value="">Everything</option>'+[["memory","Learning and memory"],["attention","Attention"],["speed","Reaction time"],["flexibility","Flexibility"],["focus","Distraction and focus"],["search","Visual search"]].map(([v,k])=>'<option value="'+v+'"'+(v===profileHint?' selected':'')+'>'+k+'</option>').join("")+'</select><button class="button secondary" id="profile-apply">Update my profile</button><p>These choices stay in this page until you close it.</p></div><div class="card profile-coach"><h3>Ask Lens</h3><p>Explore explanations grounded in your saved results. This is a guided assistant, not a generative AI model.</p><div class="coach-questions">'+[["meaning","What does my latest result mean?"],["next","What should I try next?"],["learning","What can I learn about learning?"],["reward","How do rewards work?"]].map(([id,q])=>'<button class="button secondary" data-profile-question="'+id+'">'+q+'</button>').join("")+'</div><div class="coach-answer" aria-live="polite">'+esc(profileCoachAnswer(p,profileQuestion))+'</div></div></div><div class="section-head"><div><h2>Keep your discoveries</h2><p>Download a private report, or share only your completion rewards.</p></div></div><div class="card report-actions"><div><button class="button primary" id="profile-download" '+(!p.total?'disabled':'')+'>Download report</button><button class="button secondary" id="profile-share" '+(!p.total?'disabled':'')+'>Download share card</button></div><label for="profile-email">Email your results (optional)</label><div class="report-email"><input type="email" id="profile-email" placeholder="you@example.com" autocomplete="email"><button class="button secondary" id="profile-email-send" hidden '+(p.total?'':'disabled')+'>Send report</button><button class="button secondary" id="profile-email-draft" '+(!p.total?'disabled':'')+'>Open email draft</button></div><label id="profile-email-consent-wrap" class="check" hidden><input type="checkbox" id="profile-email-consent"> I consent to sending this profile summary and report to the entered address.</label><p id="profile-email-note">The email draft opens in your mail app. Attach your downloaded report manually. Your address is not saved.</p></div>';
  if(location.protocol!=="file:")fetch("/api/health").then(r=>r.ok?r.json():null).then(h=>{if(h?.email_reports){const send=$("#profile-email-send"),consent=$("#profile-email-consent-wrap"),note=$("#profile-email-note");if(send&&consent&&note){send.hidden=false;consent.hidden=false;note.textContent="Send your summary with an attached HTML report after confirming consent, or open a draft. Your email address is not saved."}}}).catch(()=>{});
}
function saveShareCard(p){
 const c=document.createElement("canvas");c.width=1080;c.height=1080;const ctx=c.getContext("2d");
 ctx.fillStyle="#25243d";ctx.fillRect(0,0,1080,1080);ctx.fillStyle="#d6e4a1";ctx.font="bold 32px system-ui";ctx.fillText("COGNITIVELENS",72,100);
 ctx.fillStyle="#fffefa";ctx.font="64px Georgia";ctx.fillText("My mind in motion.",72,216);
 const cx=540,cy=535;ctx.strokeStyle="#6b6489";ctx.lineWidth=3;ctx.beginPath();ctx.arc(cx,cy,218,0,Math.PI*2);ctx.stroke();
 Object.entries(CHALLENGES).forEach(([id,m],i)=>{const a=i*Math.PI/3-Math.PI/2;ctx.beginPath();ctx.arc(cx+218*Math.cos(a),cy+218*Math.sin(a),37,0,Math.PI*2);ctx.fillStyle=p.latest[id]?m.accent:"#3e3b58";ctx.fill()});
 ctx.textAlign="center";ctx.fillStyle="#fffefa";ctx.font="bold 105px system-ui";ctx.fillText(p.unique+"/6",cx,cy+10);ctx.font="28px system-ui";ctx.fillText("challenges explored",cx,cy+65);ctx.font="34px system-ui";ctx.fillStyle="#d6e4a1";ctx.fillText(p.rewards.filter(r=>r.earned).map(r=>r.name).join(" · "),cx,885,935);
 ctx.font="22px system-ui";ctx.fillStyle="#bcb7ce";ctx.fillText("A curiosity milestone, not a cognitive score.",cx,975);
 c.toBlob(blob=>{if(!blob)return;const u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download="cognitivelens-share-card.png";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)},"image/png");
}
document.addEventListener("click",async e=>{
 const b=e.target.closest("button");if(!b)return;
 if(b.dataset.profileQuestion){profileQuestion=b.dataset.profileQuestion;const answer=$(".coach-answer");if(answer)answer.textContent=profileCoachAnswer(profileModel(),profileQuestion);return}
 if(!["profile-apply","profile-download","profile-share","profile-email-draft","profile-email-send"].includes(b.id))return;
 const p=profileModel();
 if(b.id==="profile-apply"){profileName=$("#profile-name").value.trim().slice(0,35);profileHint=$("#profile-hint").value;renderProfile();notify("Profile updated.");return}
 if(!p.total)return;
 if(b.id==="profile-download")return download(profileReportHTML(p,profileName),"text/html","cognitivelens-personal-report.html");
 if(b.id==="profile-share")return saveShareCard(p);
 const field=$("#profile-email"),email=field.value.trim();
 if(!email||!field.checkValidity()){field.reportValidity();return}
 if(b.id==="profile-email-send"){
  if(!$("#profile-email-consent")?.checked){notify("Confirm email consent first.");return}
  b.disabled=true;
  try{await api("/api/reports/email",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,participant_group:profileGroup,consent:true})});notify("Report accepted by the mail server.");field.value="";$("#profile-email-consent").checked=false}
  catch(err){notify(err.message||"Delivery could not be confirmed. Download your report instead.")}
  finally{b.disabled=false}
  return
 }
 location.href="mailto:"+encodeURIComponent(email)+"?subject="+encodeURIComponent("Your CognitiveLens report")+"&body="+encodeURIComponent(profileSummaryText(p,profileName));
});
document.addEventListener("change",e=>{if(e.target.id==="profile-group"){profileGroup=e.target.value;profileQuestion="";renderProfile()}});
