import {StrictMode, useEffect, useMemo, useState} from "react";
import {createRoot} from "react-dom/client";
import "./styles.css";

type Observation={subject:string;measure:string;condition:string;day:number|null;year:number|null;value:number;unit:"s"|"ms"};
type Metadata={id:string;title:string;study:string;source_url:string;documentation_url?:string;license:string;row_count:number;participant_count:number;observation_count:number;unit:"s"|"ms";note:string;sha256:string;granularity:string};
type Study={metadata:Metadata;observations:Observation[]};
type Research={studies:Study[];summary:Record<string,unknown>};
const average=(rows:Observation[])=>rows.length?rows.reduce((total,r)=>total+r.value,0)/rows.length:null;
const fmt=(x:number|null,unit:string)=>x===null?"—":x.toFixed(2)+" "+unit;

function downloadRows(study:Study,rows:Observation[]){
  const escape=(v:unknown)=>'"'+String(v??"").replaceAll('"','""')+'"';
  const csv=[["study_id","subject_id","measure","condition","day","year","value","unit"],
    ...rows.map(r=>[study.metadata.id,r.subject,r.measure,r.condition,r.day,r.year,r.value,r.unit])].map(r=>r.map(escape).join(",")).join("\n");
  const url=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));const link=document.createElement("a");
  link.href=url;link.download=study.metadata.id+"-selected.csv";link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function ResearchExplorer(){
  const [data,setData]=useState<Research|null>(null),[error,setError]=useState(""),[studyId,setStudyId]=useState("lakens-stroop"),[subject,setSubject]=useState("all"),[year,setYear]=useState("all"),[page,setPage]=useState(0);
  useEffect(()=>{const controller=new AbortController();
    fetch("/api/research",{signal:controller.signal}).then(r=>{if(!r.ok)throw new Error("Unable to load research records");return r.json() as Promise<Research>}).then(setData).catch((err:unknown)=>{if(!controller.signal.aborted)setError(err instanceof Error?err.message:"Unable to load data")});
    return ()=>controller.abort();
  },[]);
  const study=data?.studies.find(s=>s.metadata.id===studyId)??null;
  const rows=useMemo(()=>study?.observations.filter(r=>(subject==="all"||subject===r.subject)&&(year==="all"||String(r.year)===year))??[],[study,subject,year]);
  const subjects=useMemo(()=>Array.from(new Set(study?.observations.map(r=>r.subject)??[])).sort((a,b)=>Number(a)-Number(b)),[study]);
  const isStroop=studyId==="lakens-stroop";
  const groups=useMemo(()=>isStroop?["congruent","incongruent"].map(condition=>({label:condition,value:average(rows.filter(r=>r.condition===condition))})):Array.from({length:10},(_,day)=>({label:"Day "+day,value:average(rows.filter(r=>r.day===day))})),[rows,isStroop]);
  const max=Math.max(1,...groups.map(x=>x.value??0))*1.08;
  const pages=Math.max(1,Math.ceil(rows.length/20));
  const measureCount=data?.studies.reduce((n,s)=>n+s.metadata.observation_count,0)??0;
  return <main>
    <header className="top"><a href="/">CognitiveLens</a><span>Research / Data provenance</span><a href="/" className="return">Back to challenges →</a></header>
    <section className="hero"><div><p className="eyebrow">The evidence behind the experience</p><h1>Explore the data.<br/>Follow the science.</h1><p>Inspect actual public study observations, compare within the original protocol, and export the data. No private visitor records are included here.</p></div><div className="hero-total"><strong>{data?measureCount:"—"}</strong><span>normalized measurements<br/>{data?.studies.length??0} distinct studies</span></div></section>
    {error?<section className="panel" role="alert"><h2>Data unavailable</h2><p>{error}. Start the FastAPI backend and reload the page.</p><button onClick={()=>location.reload()}>Try again</button></section>:!study?<p role="status" className="panel">Loading verified research data…</p>:<>
      <div className="switcher" role="group" aria-label="Research study">{data?.studies.map(s=><button key={s.metadata.id} className={studyId===s.metadata.id?"active":""} onClick={()=>{setStudyId(s.metadata.id);setSubject("all");setYear("all");setPage(0)}}><strong>{s.metadata.title}</strong><small>{s.metadata.row_count} source rows · {s.metadata.participant_count} participants</small></button>)}</div>
      <section className="panel source"><div><p className="eyebrow">{study.metadata.granularity}</p><h2>{study.metadata.study}</h2><p>{study.metadata.note}</p></div><a href={study.metadata.documentation_url??study.metadata.source_url} target="_blank" rel="noreferrer">Research documentation ↗</a></section>
      <section className="filters"><label>Participant<select value={subject} onChange={e=>{setSubject(e.target.value);setPage(0)}}><option value="all">All participants</option>{subjects.map(id=><option key={id} value={id}>Participant {id}</option>)}</select></label>{isStroop&&<label>Year<select value={year} onChange={e=>{setYear(e.target.value);setPage(0)}}><option value="all">All years</option><option value="2013">2013</option><option value="2014">2014</option></select></label>}<button onClick={()=>downloadRows(study,rows)} disabled={!rows.length}>Export filtered CSV ↓</button></section>
      <div className="metrics"><article><small>Selected observations</small><strong>{rows.length}</strong></article><article><small>Selected participants</small><strong>{new Set(rows.map(r=>r.subject)).size}</strong></article><article><small>{isStroop?"Mean congruent time":"Day 2 baseline"}</small><strong>{fmt(groups[isStroop?0:2]?.value??null,study.metadata.unit)}</strong></article><article><small>{isStroop?"Mean incongruent time":"Day 9 average"}</small><strong>{fmt(groups[isStroop?1:9]?.value??null,study.metadata.unit)}</strong></article></div>
      <section className="panel chart-panel"><h2>{isStroop?"Compare both color-naming blocks":"Reaction time across study days"}</h2><p>Arithmetic means across selected observations. Different measures and units are never pooled.</p><div className={"chart "+(isStroop?"two":"ten")} aria-label="Bar chart of selected mean values">{groups.map((g,i)=><div className="column" key={g.label}><div className="slot"><div className={"bar "+(isStroop?i===1?"accent":"":i===2?"baseline":i<2?"adaptation":"")} style={{height:(g.value??0)/max*100+"%"}} title={g.label+": "+fmt(g.value,study.metadata.unit)}><span>{g.value===null?"—":g.value.toFixed(isStroop?1:0)}</span></div></div><small>{g.label}</small></div>)}</div><p className="foot">Unit: {study.metadata.unit}. {isStroop?"Block completion time is not an individual trial response time.":"Days 0–1 adaptation/training; day 2 baseline. This single group does not establish a personal sleep recommendation."}</p></section>
      <section className="panel records"><div className="table-head"><div><h2>Source observations</h2><p>Filter and inspect every normalized record.</p></div><span>{rows.length} observations</span></div><div className="overflow"><table><thead><tr><th>Participant</th><th>{isStroop?"Condition":"Study day"}</th><th>{isStroop?"Year":"Measure"}</th><th>Value ({study.metadata.unit})</th></tr></thead><tbody>{rows.slice(page*20,(page+1)*20).map((r,i)=><tr key={r.subject+"-"+r.condition+"-"+r.day+"-"+i}><td>{r.subject}</td><td>{isStroop?r.condition:r.day}</td><td>{isStroop?r.year:"Daily mean RT"}</td><td>{r.value.toFixed(isStroop?3:2)}</td></tr>)}</tbody></table></div><div className="page"><button disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous</button><span>{page+1} / {pages}</span><button disabled={page+1>=pages} onClick={()=>setPage(p=>p+1)}>Next</button></div></section>
      <section className="panel provenance"><h2>Data provenance</h2><dl><dt>Original source</dt><dd><a href={study.metadata.source_url} target="_blank" rel="noreferrer">Source CSV / repository ↗</a></dd><dt>Licensing</dt><dd>{study.metadata.license}</dd><dt>Verified CSV checksum (SHA-256)</dt><dd><code>{study.metadata.sha256}</code></dd><dt>Ingestion</dt><dd>Validated schema, row counts, participant keys and measurement units. Each study is imported independently.</dd></dl></section>
    </>}
    <footer>Research prototype · Exploratory behavioral measurements, not cognitive diagnoses.</footer>
  </main>;
}
createRoot(document.getElementById("root")!).render(<StrictMode><ResearchExplorer/></StrictMode>);
