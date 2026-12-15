/* NEXUS DCS — MISSION PLANNER v0.3.0 */
(() => {
  const KEY="nexusDcsPlans", $=(s,r=document)=>r.querySelector(s);
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const read=()=>{try{const x=JSON.parse(localStorage.getItem(KEY)||"[]");return Array.isArray(x)?x:[]}catch{return[]}};
  const write=x=>localStorage.setItem(KEY,JSON.stringify(x));
  const uid=()=>window.crypto?.randomUUID?.()||String(Date.now())+Math.random().toString(16).slice(2);
  const aircraft=["F/A-18C Hornet","F-16C Viper","F-15E Strike Eagle","A-10C II","AV-8B Harrier","F-14B Tomcat","AH-64D Apache","Ka-50 Black Shark","UH-1H Huey","Mi-24P Hind","Other / TBD"];

  function mount(){
    const root=$(".page-content");if(!root)return;
    let activeId=null,teams=[];
    const today=new Date().toISOString().slice(0,10);
    root.innerHTML=[
      '<section class="page-heading"><div><div class="eyebrow">MISSION DESIGN</div><h1>Mission Planner</h1><p>Build an operation overview and prepare a shareable mission sheet.</p></div><div class="date-block"><span class="date-label">WORKSPACE</span><strong>MISSION BRIEFING</strong></div></section>',
      '<div class="mp-v3-layout"><main><form id="mpForm" class="mp-v3-panel"><div class="mp-v3-head"><div><small>01 / OPERATION</small><h2>Mission details</h2></div><span>BASIC DATA</span></div>',
      '<div class="mp-v3-field full"><label>MISSION NAME</label><input name="name" required maxlength="90" placeholder="Operation Iron Shield"></div><div class="mp-v3-grid">',
      '<div class="mp-v3-field"><label>THEATRE</label><select name="theatre"><option>Caucasus</option><option>Persian Gulf</option><option>Syria</option><option>Nevada</option><option>Marianas</option><option>Sinai</option><option>South Atlantic</option><option>Kola</option><option>Afghanistan</option><option>Other / TBD</option></select></div>',
      '<div class="mp-v3-field"><label>MISSION TYPE</label><select name="type"><option>CAP</option><option>CAS</option><option>SEAD</option><option>Strike</option><option>Intercept</option><option>Escort</option><option>Recon</option><option>Training</option><option>Multirole</option></select></div>',
      '<div class="mp-v3-field"><label>DATE</label><input name="date" type="date" value="'+today+'" required></div><div class="mp-v3-field"><label>START TIME</label><input name="time" type="time" value="20:00" required></div>',
      '<div class="mp-v3-field"><label>COALITION</label><select name="coalition"><option>Blue</option><option>Red</option><option>Mixed / Co-op</option></select></div><div class="mp-v3-field"><label>MISSION LEAD</label><input name="missionLead" placeholder="e.g. Magic 1"></div></div>',
      '<hr><div class="mp-v3-head"><div><small>02 / SITUATION</small><h2>Mission overview</h2></div><span>OPERATIONAL PICTURE</span></div>',
      '<div class="mp-v3-field"><label>AREA OF OPERATIONS / MAP SECTOR</label><input name="area" placeholder="e.g. Eastern coast · sector north of Batumi"></div>',
      '<div class="mp-v3-field"><label>SITUATION & BACKGROUND</label><textarea name="situation" rows="3" placeholder="Current situation and relevant intelligence..."></textarea></div>',
      '<div class="mp-v3-field"><label>PRIMARY OBJECTIVE</label><textarea name="objectives" rows="3" placeholder="What must the flight accomplish?"></textarea></div>',
      '<div class="mp-v3-field"><label>EXECUTION / BRIEFING</label><textarea name="briefing" rows="5" placeholder="Operation plan, coordination, phases and expected actions..."></textarea></div>',
      '<div class="mp-v3-grid"><div class="mp-v3-field"><label>THREATS & RESTRICTIONS</label><textarea name="threats" rows="3"></textarea></div><div class="mp-v3-field"><label>SUPPORT & LOGISTICS</label><textarea name="support" rows="3" placeholder="AWACS, tanker, rescue, ground support..."></textarea></div></div>',
      '<hr><div class="mp-v3-head"><div><small>03 / FORCE PACKAGE</small><h2>Teams, aircraft & modules</h2></div><button type="button" class="mp-v3-secondary" id="mpAddTeam">＋ Add flight / team</button></div><p class="mp-v3-help">Define aircraft, role, required DCS module, human pilot slots and AI aircraft for each team.</p><div id="mpTeams"></div>',
      '<hr><div class="mp-v3-head"><div><small>04 / COORDINATION</small><h2>Mission notes</h2></div></div><div class="mp-v3-grid"><div class="mp-v3-field"><label>FREQUENCIES / COMMS</label><textarea name="comms" rows="3"></textarea></div><div class="mp-v3-field"><label>ADDITIONAL NOTES</label><textarea name="notes" rows="3"></textarea></div></div>',
      '<div class="mp-v3-actions"><span>● Saved in this browser</span><button type="submit" class="primary-button">Save mission →</button></div></form></main>',
      '<aside class="mp-v3-side"><section class="mp-v3-panel"><div class="mp-v3-head"><div><small>WORKSPACE</small><h2>Mission library</h2></div><span id="mpCount">00</span></div><div id="mpList"></div></section>',
      '<section class="mp-v3-panel mp-v3-publish"><small>DISCORD OUTPUT</small><h2>Mission information sheet</h2><p>Prepare a formatted briefing for Discord. Bot publishing and interactive pilot sign-ups will follow with the shared backend.</p><button type="button" class="mp-v3-secondary wide" id="mpPreview">Preview mission sheet</button><button type="button" class="mp-v3-secondary wide" id="mpCopy">Copy Discord message</button><button type="button" class="mp-v3-secondary wide" id="mpJson">Export mission data (.json)</button><div class="mp-v3-offline">● DISCORD BOT NOT CONNECTED</div></section></aside></div>',
      '<section class="mp-v3-panel mp-v3-preview" id="mpPreviewBox" hidden><div class="mp-v3-head"><div><small>GENERATED OUTPUT</small><h2>Discord mission sheet preview</h2></div><button type="button" id="mpClose" class="mp-v3-secondary">Close</button></div><pre id="mpSheet"></pre></section>'
    ].join("");

    const form=$("#mpForm",root),teamHost=$("#mpTeams",root),list=$("#mpList",root);
    function addTeam(d={}){teams.push({id:uid(),team:d.team||"Alpha Flight",callsign:d.callsign||"MAGIC",aircraft:d.aircraft||aircraft[0],role:d.role||"Multirole",slots:Number(d.slots??2),ai:Number(d.ai??0),module:d.module||"F/A-18C module",notes:d.notes||""});renderTeams();}
    function input(k,label,v,type="text"){return '<div class="mp-v3-field"><label>'+label+'</label><input data-field="'+k+'" type="'+type+'" '+(type==="number"?'min="0" max="16"':'')+' value="'+esc(v)+'"></div>';}
    function renderTeams(){
      teamHost.innerHTML=teams.map((t,i)=>'<article class="mp-v3-team" data-team="'+esc(t.id)+'"><div class="mp-v3-team-head"><strong>FLIGHT / TEAM '+String(i+1).padStart(2,"0")+'</strong><button type="button" data-remove-team="'+esc(t.id)+'" class="mp-v3-remove">×</button></div><div class="mp-v3-grid">'+input("team","TEAM NAME",t.team)+input("callsign","CALLSIGN",t.callsign)+'<div class="mp-v3-field"><label>AIRCRAFT</label><select data-field="aircraft">'+aircraft.map(a=>'<option '+(a===t.aircraft?'selected':'')+'>'+esc(a)+'</option>').join("")+'</select></div>'+input("role","ROLE / TASK",t.role)+input("slots","HUMAN PILOT SLOTS",t.slots,"number")+input("ai","AI AIRCRAFT",t.ai,"number")+input("module","REQUIRED DCS MODULE",t.module)+input("notes","TEAM NOTES",t.notes)+'</div><div class="mp-v3-summary">'+t.slots+' pilot slots · '+t.ai+' AI aircraft · '+esc(t.aircraft)+'</div></article>').join("")||'<div class="mp-v3-empty">No flights added yet. Add a flight or team to define the force package.</div>';
    }
    function updateTeam(e){const card=e.target.closest("[data-team]"),key=e.target.dataset.field;if(!card||!key)return;const t=teams.find(x=>x.id===card.dataset.team);if(!t)return;t[key]=["slots","ai"].includes(key)?Math.max(0,Math.min(16,Number(e.target.value)||0)):e.target.value;const s=card.querySelector(".mp-v3-summary");if(s)s.textContent=t.slots+" pilot slots · "+t.ai+" AI aircraft · "+t.aircraft;}
    teamHost.addEventListener("input",updateTeam);teamHost.addEventListener("change",updateTeam);
    teamHost.addEventListener("click",e=>{const b=e.target.closest("[data-remove-team]");if(!b)return;teams=teams.filter(t=>t.id!==b.dataset.removeTeam);renderTeams();});
    function collect(){return {...Object.fromEntries(new FormData(form).entries()),teams:teams.map(t=>({...t})),id:activeId||uid(),updatedAt:new Date().toISOString()};}
    function notify(s){const t=$("#toast");if(!t)return;t.textContent=s;t.classList.add("show");clearTimeout(window.nexusPlannerToastTimer);window.nexusPlannerToastTimer=setTimeout(()=>t.classList.remove("show"),2500);}
    function renderList(){const all=read();$("#mpCount",root).textContent=String(all.length).padStart(2,"0");list.innerHTML=all.length?all.slice().reverse().map(p=>'<article class="mp-v3-plan"><button type="button" data-open="'+esc(p.id)+'"><small>'+esc(p.type)+' · '+esc(p.theatre)+'</small><strong>'+esc(p.name)+'</strong><span>'+esc(p.date)+' · '+(p.teams||[]).length+' teams</span></button><button type="button" class="mp-v3-icon" data-export="'+esc(p.id)+'">↓</button><button type="button" class="mp-v3-icon danger" data-delete="'+esc(p.id)+'">×</button></article>').join(""):'<div class="mp-v3-empty">No saved missions yet.</div>';}
    function load(id){const p=read().find(x=>x.id===id);if(!p)return;activeId=p.id;Object.entries(p).forEach(([k,v])=>{const f=form.elements.namedItem(k);if(f&&typeof v==="string")f.value=v;});teams=Array.isArray(p.teams)?p.teams.map(t=>({...t,id:t.id||uid()})):[];renderTeams();form.scrollIntoView({behavior:"smooth",block:"start"});}
    function discordText(p){
      const o=["✈️ **NEXUS DCS — MISSION BRIEFING**","", "**"+(p.name||"Untitled operation")+"**",(p.type||"Mission")+" | "+(p.theatre||"TBD")+" | "+(p.coalition||"TBD"),"**Date:** "+(p.date||"TBD")+" · **Start:** "+(p.time||"TBD"),"**Mission lead:** "+(p.missionLead||"TBD"),"**Area of operations:** "+(p.area||"TBD"),"","**SITUATION**",p.situation||"No details provided.","","**OBJECTIVE**",p.objectives||"No objective provided.","","**EXECUTION / BRIEFING**",p.briefing||"Briefing to follow.","","**FLIGHT PACKAGE / TEAMS**"];
      (p.teams||[]).forEach(t=>{o.push("• **"+t.team+" — "+t.callsign+"**","  Aircraft: "+t.aircraft+" | Role: "+t.role,"  Human pilot slots: "+t.slots+" | AI aircraft: "+t.ai,"  Required module: "+t.module);if(t.notes)o.push("  Notes: "+t.notes);});
      o.push("","**THREATS & RESTRICTIONS**",p.threats||"None specified.","","**SUPPORT & LOGISTICS**",p.support||"None specified.","","**COMMS**",p.comms||"To be announced.","","**ADDITIONAL NOTES**",p.notes||"None.","","Pilot sign-up will be available through the NEXUS DCS Discord bot once connected.");return o.join("\n");
    }
    function download(name,data,type){const u=URL.createObjectURL(new Blob([data],{type})),a=document.createElement("a");a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);}
    function preview(){$("#mpSheet",root).textContent=discordText(collect());$("#mpPreviewBox",root).hidden=false;$("#mpPreviewBox",root).scrollIntoView({behavior:"smooth"});}
    form.addEventListener("submit",e=>{e.preventDefault();const p=collect();if(!p.name.trim())return;const all=read(),i=all.findIndex(x=>x.id===p.id);if(i>=0)all[i]=p;else all.push(p);write(all);activeId=p.id;renderList();notify("Mission saved");});
    list.addEventListener("click",e=>{const op=e.target.closest("[data-open]"),del=e.target.closest("[data-delete]"),ex=e.target.closest("[data-export]");if(op)load(op.dataset.open);if(del){const id=del.dataset.delete,p=read().find(x=>x.id===id);if(!p||!confirm('Delete "'+p.name+'" from the mission library?'))return;write(read().filter(x=>x.id!==id));if(activeId===id){form.reset();teams=[];activeId=null;renderTeams();}renderList();notify("Mission deleted");}if(ex){const p=read().find(x=>x.id===ex.dataset.export);if(p)download("nexus-mission.json",JSON.stringify(p,null,2),"application/json");}});
    $("#mpAddTeam",root).addEventListener("click",()=>addTeam());
    $("#mpPreview",root).addEventListener("click",preview);
    $("#mpClose",root).addEventListener("click",()=>$("#mpPreviewBox",root).hidden=true);
    $("#mpCopy",root).addEventListener("click",async()=>{try{await navigator.clipboard.writeText(discordText(collect()));notify("Discord message copied");}catch{preview();notify("Clipboard unavailable — copy from preview");}});
    $("#mpJson",root).addEventListener("click",()=>download("nexus-mission.json",JSON.stringify(collect(),null,2),"application/json"));
    addTeam();renderList();
  }
  window.NexusMissionPlanner={mount};
})();