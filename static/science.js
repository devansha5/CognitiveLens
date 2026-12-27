"use strict";
const SCIENCE_TOPICS={
 attention:{title:"Selective attention",text:"When the written word and ink color compete, the brain must prioritize the requested information. The Stroop task measures the resulting response difference.",labels:["Written word","Ink color","Choose ink"],task:"stroop"},
 memory:{title:"Working memory",text:"Working memory temporarily maintains and updates information. The N-back task asks whether new information matches something seen earlier.",labels:["Earlier item","New item","Compare"],task:"nback"},
 flexibility:{title:"Cognitive flexibility",text:"Switching rules can add processing demands. A switch-cost comparison looks at response timing and accuracy when the rule repeats or changes.",labels:["Old rule","New rule","Respond"],task:"switch"}
};
function scienceTopicMarkup(id){
 const t=SCIENCE_TOPICS[id];
 return '<div class="science-scene" aria-label="Conceptual illustration, not a brain scan"><div class="science-3d"><div class="science-layer first"><span>'+esc(t.labels[0])+'</span><b>01</b></div><div class="science-layer second"><span>'+esc(t.labels[1])+'</span><b>02</b></div><div class="science-layer third"><span>'+esc(t.labels[2])+'</span><b>03</b></div><div class="science-base"></div></div></div><div class="science-topic-copy"><span class="eyebrow">A conceptual model</span><h3>'+esc(t.title)+'</h3><p>'+esc(t.text)+'</p><button class="button primary" data-start="'+t.task+'">Test it yourself →</button><p class="science-note">The animation explains the task concept; it does not depict measured neural activity.</p></div>';
}
function scienceExplorer(){
 return '<div class="science-explorer"><div class="section-head"><div><h2>Inside the challenge</h2><p>Explore how a cognitive process maps to a measurable behavior.</p></div></div><div class="science-tabs" role="group" aria-label="Explore cognitive concepts">'+Object.keys(SCIENCE_TOPICS).map((id,i)=>'<button class="button secondary '+(i===0?'selected':'')+'" data-science-topic="'+id+'">'+SCIENCE_TOPICS[id].title+'</button>').join("")+'</div><div id="science-topic" class="science-topic">'+scienceTopicMarkup("attention")+'</div><label class="science-angle">Rotate the model <input type="range" id="science-angle" min="-55" max="55" value="-25" aria-label="Rotate conceptual 3D model"></label></div>';
}
document.addEventListener("click",e=>{const b=e.target.closest("button[data-science-topic]");if(!b)return;const id=b.dataset.scienceTopic;if(!SCIENCE_TOPICS[id])return;$("#science-topic").innerHTML=scienceTopicMarkup(id);$$("[data-science-topic]").forEach(x=>x.classList.toggle("selected",x===b));$("#science-angle").value=-25});
document.addEventListener("input",e=>{if(e.target.id==="science-angle")$(".science-3d")?.style.setProperty("--turn",Number(e.target.value)+"deg")});
