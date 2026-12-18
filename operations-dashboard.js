/* NEXUS DCS — OPERATIONS DASHBOARD / PHASE 1 */
(() => {
  const SHEETS = "nexusDcsMissionSheets";
  const RADIOS = "nexusDcsFrequencies";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[c]);
  const read = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)); }
    catch { return fallback; }
  };
  const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  let mission = null;
  let mapUrl = null;
  let mapIsCustom = false;
  let activeSheet = null;

  function notify(message) {
    const toast = $("#toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(notify.timer);
    notify.timer = setTimeout(() => toast.classList.remove("show"), 2600);
  }

  function go(view) {
    const button = document.querySelector('[data-view="' + view + '"]');
    if (button) button.click();
  }

  function mount(view) {
    const root = $(".page-content");
    if (!root) return;
    if (view === "main") renderMain(root);
    else if (view === "preflight") renderPreflight(root);
    else if (view === "inflight") renderInFlight(root);
    else if (view === "postflight") renderStage(root, "AFTER FLIGHT", "Debrief & review", "This area is reserved for post-flight reports, mission results, pilot feedback and debrief notes.");
  }

  function heading(kicker, title, subtitle, meta) {
    return '<section class="page-heading"><div><div class="eyebrow">' + kicker + '</div><h1>' + title + '</h1><p>' + subtitle + '</p></div><div class="date-block"><span class="date-label">OPERATIONS WORKFLOW</span><strong>' + (meta || "NEXUS DCS") + '</strong></div></section>';
  }

  function renderMain(root) {
    const missions = read("nexus-dcs-missions", []);
    const latest = missions[0];
    root.innerHTML = heading("0 / MAIN", "Operations dashboard", "Your central workspace for preparing, running and reviewing DCS missions.", "0 → 1 → 2 → 3") +
      '<section class="od-main-hero"><div><span class="od-kicker">CURRENT OPERATION</span><h2>' + (latest ? esc(latest.name) : "No mission selected") + '</h2><p>' + (latest ? esc(latest.theatre) + " · " + esc(latest.filename) : "Start by importing a finished .miz mission in Before Flight.") + '</p><button class="primary-button" data-od-go="preflight">Open Before Flight →</button></div><div class="od-hero-mark">N<span>EXUS</span></div></section>' +
      '<section class="od-stage-grid">' +
      stageCard("0","MAIN","Workspace overview","Active mission and quick access","main","active") +
      stageCard("1","BEFORE FLIGHT","Prepare the operation","Mission file, briefing, teams, map and radio plan","preflight","") +
      stageCard("2","IN FLIGHT","Coordinate the mission","Mission status, pilot roster and event log","inflight","") +
      stageCard("3","AFTER FLIGHT","Review the operation","Debrief and mission report — later phase","postflight","later") +
      '</section><section class="od-note"><strong>Phase 1 focus</strong><span>Before Flight is being built first. The Discord bot is intentionally not connected yet; information sheets can be previewed, saved and exported locally.</span></section>';
    root.querySelectorAll("[data-od-go]").forEach(b => b.addEventListener("click", () => go(b.dataset.odGo)));
  }

  function stageCard(number, label, title, desc, target, status) {
    return '<button class="od-stage-card ' + status + '" data-od-go="' + target + '"><span class="od-stage-number">' + number + '</span><span class="od-kicker">' + label + '</span><strong>' + title + '</strong><small>' + desc + '</small><span class="od-stage-arrow">↗</span></button>';
  }


  const INFLIGHT_KEY = "nexusDcsInflight";

  function renderInFlight(root) {
    const missions = read("nexus-dcs-missions", []);
    const selectedName = read("nexusDcsActiveMission", missions[0]?.filename || "");
    const selected = missions.find(m => m.filename === selectedName) || missions[0] || null;
    if (!selected) {
      root.innerHTML = heading("2 / IN FLIGHT", "Live operations", "A map-first overview of the pilots taking part in your operation.", "NO MISSION") +
        '<section class="od-inflight-empty"><div class="od-placeholder-number">02</div><h2>No mission loaded</h2><p>Import a finished .miz file in Before Flight first. You can then prepare the pilot roster and theatre map here.</p><button class="primary-button" id="odInflightGoPreflight">Open Before Flight →</button></section>';
      $("#odInflightGoPreflight", root)?.addEventListener("click", () => go("preflight"));
      return;
    }

    write("nexusDcsActiveMission", selected.filename);
    const all = read(INFLIGHT_KEY, {});
    const state = all[selected.filename] || {status:"PLANNED",startedAt:null,endedAt:null,participants:[],events:[]};
    const defaults = [];
    (selected.groups || []).forEach(g => {
      const units = g.units || [];
      const slots = read("nexusDcsCrewSlots", {})[selected.filename]?.[encodeURIComponent(g.name + "|" + g.coalition)] || {};
      const count = Math.max(units.filter(u => /client|player/i.test(String(u.skill || ""))).length, Number(slots.pilot || 0));
      for (let i=0;i<count;i++) defaults.push({
        id: encodeURIComponent(g.name + "|" + g.coalition) + "-" + i,
        group:g.name, side:String(g.coalition || "blue").toLowerCase(), platform:units[0]?.type || g.category || "Unspecified",
        callsign:g.name + (count > 1 ? " " + (i+1) : ""), pilot:"",
        status:"Standby", flightMinutes:0, deaths:0, aircraftDestroyed:0, vehiclesDestroyed:0,
        mapX:18 + ((defaults.length * 17) % 66), mapY:24 + ((defaults.length * 23) % 54)
      });
    });
    if (!Array.isArray(state.participants) || !state.participants.length) state.participants = defaults;
    state.participants = state.participants.map((p,i) => ({
      flightMinutes:0,deaths:0,aircraftDestroyed:0,vehiclesDestroyed:0,
      mapX:18 + ((i*17)%66),mapY:24 + ((i*23)%54),status:"Standby",side:"blue",...p
    }));
    const participants = state.participants;
    const missionOptions = missions.map(m => '<option value="' + esc(m.filename) + '" ' + (m.filename === selected.filename ? "selected" : "") + '>' + esc(m.name) + ' · ' + esc(m.theatre) + '</option>').join("");
    const duration = state.startedAt ? Math.max(0, Math.floor(((state.endedAt || Date.now()) - state.startedAt) / 60000)) : 0;
    const airborne = participants.filter(p => p.status === "Airborne").length;
    const markerHtml = participants.map((p,i) => '<button class="od-live-map-marker ' + (String(p.side).toLowerCase()==="red"?"red":"blue") + '" style="left:' + Math.max(2,Math.min(98,Number(p.mapX)||50)) + '%;top:' + Math.max(3,Math.min(97,Number(p.mapY)||50)) + '%" data-focus-pilot="' + i + '" title="' + esc(p.pilot || p.callsign || "Pilot") + '"><span>' + (i+1) + '</span></button>').join("");
    const rows = participants.map((p,i) => '<article class="od-flight-pilot" data-flight-row="' + i + '">' +
      '<div class="od-flight-pilot-title"><span class="od-team-dot ' + (String(p.side).toLowerCase()==="red"?"red":"blue") + '"></span><div><strong>' + esc(p.pilot || p.callsign || "Unassigned pilot") + '</strong><small>' + esc(p.platform || "Aircraft not selected") + ' · ' + esc(p.callsign || "No callsign") + '</small></div></div>' +
      '<label>PILOT NAME<input data-flight-field="pilot" value="' + esc(p.pilot || "") + '" placeholder="Pilot name"></label>' +
      '<label>AIRCRAFT<input data-flight-field="platform" value="' + esc(p.platform || "") + '" placeholder="Aircraft"></label>' +
      '<label>TEAM<select data-flight-field="side"><option value="blue" ' + (String(p.side).toLowerCase()==="blue"?"selected":"") + '>Blue</option><option value="red" ' + (String(p.side).toLowerCase()==="red"?"selected":"") + '>Red</option></select></label>' +
      '<label>STATUS<select data-flight-field="status">' + ["Standby","Ready","Airborne","Landed","Disconnected"].map(v=>'<option '+(p.status===v?"selected":"")+'>'+v+'</option>').join("") + '</select></label>' +
      '<div class="od-flight-stat-fields"><label>FLIGHT TIME · MIN<input type="number" min="0" data-flight-field="flightMinutes" value="' + Number(p.flightMinutes||0) + '"></label><label>DEATHS<input type="number" min="0" data-flight-field="deaths" value="' + Number(p.deaths||0) + '"></label><label>AIRCRAFT DESTROYED<input type="number" min="0" data-flight-field="aircraftDestroyed" value="' + Number(p.aircraftDestroyed||0) + '"></label><label>VEHICLES DESTROYED<input type="number" min="0" data-flight-field="vehiclesDestroyed" value="' + Number(p.vehiclesDestroyed||0) + '"></label></div>' +
      '<div class="od-flight-position"><span>MAP POSITION · MANUAL PREVIEW</span><label>X <input type="number" min="0" max="100" data-flight-field="mapX" value="' + Number(p.mapX||50) + '"></label><label>Y <input type="number" min="0" max="100" data-flight-field="mapY" value="' + Number(p.mapY||50) + '"></label><button class="od-remove-pilot" data-remove-flight="' + i + '" title="Remove pilot">×</button></div>' +
      '</article>').join("");

    const mapDefault = theatreMapUrl(selected.theatre);
    root.innerHTML = heading("2 / IN FLIGHT", "Live operations", "Track the roster and review pilot statistics across the active theatre.", selected.theatre + " · " + selected.name) +
      '<section class="od-live-overview"><div><span class="od-kicker">ACTIVE OPERATION</span><h2>' + esc(selected.name) + '</h2><p>' + esc(selected.theatre) + ' · ' + esc(selected.filename) + '</p><label class="od-live-mission-select">SELECT MISSION<select id="odInflightMission">' + missionOptions + '</select></label></div><div class="od-live-status ' + String(state.status||"PLANNED").toLowerCase() + '"><span class="od-live-dot"></span><strong>' + esc(state.status||"PLANNED") + '</strong></div></section>' +
      '<section class="od-live-stats"><article><span>REGISTERED PILOTS</span><b>' + participants.length + '</b></article><article><span>AIRBORNE</span><b>' + airborne + '</b></article><article><span>FLIGHT TIME · TOTAL</span><b>' + participants.reduce((n,p)=>n+Number(p.flightMinutes||0),0) + ' min</b></article><article><span>SESSION ELAPSED</span><b>' + duration + ' min</b></article></section>' +
      '<section class="od-panel od-live-map-panel"><div class="od-panel-heading"><div><span class="od-kicker">01 / THEATRE OVERVIEW</span><h2>' + esc(selected.theatre) + '</h2><p class="od-panel-subtitle">Pilot markers are manual preview positions until the DCS telemetry connection is implemented.</p></div><span class="od-tag">PREVIEW</span></div>' +
      '<div class="od-live-map-wrap"><img id="odLiveMapImage" ' + (mapDefault ? 'src="' + mapDefault + '"' : 'class="map-unavailable"') + ' alt="' + esc(selected.theatre) + ' theatre map"><div class="od-live-map-noimage" id="odLiveMapPlaceholder" ' + (mapDefault ? 'hidden' : '') + '>Upload a theatre map image to display the operation.</div><div class="od-live-map-overlay">' + markerHtml + '</div></div>' +
      '<div class="od-map-upload-row"><label class="ms-upload" for="odLiveMapFile">＋ Upload theatre map</label><input id="odLiveMapFile" type="file" accept="image/png,image/jpeg,image/webp" hidden><span>PNG, JPG or WebP · max 12 MB · saved in this browser</span><button class="ms-secondary" id="odResetMap">Reset to default map</button></div>' +
      '<div class="od-live-map-legend"><span><i class="od-team-dot blue"></i> Blue team</span><span><i class="od-team-dot red"></i> Red team</span><span>Marker positions are illustrative until live DCS data is connected.</span></div></section>' +
      '<section class="od-panel od-live-roster"><div class="od-panel-heading"><div><span class="od-kicker">02 / PILOT ROSTER</span><h2>Participants & statistics</h2><p class="od-panel-subtitle">Pilot name, aircraft, team and session statistics. Values can currently be edited manually.</p></div><button class="ms-secondary" id="odAddFlightPilot">＋ Add pilot</button></div>' +
      (rows || '<p class="od-empty">No pilots registered yet. Add a pilot or connect the future Discord bot.</p>') +
      '<div class="od-panel-footer"><span>Local browser preview · not yet synced with Discord or DCS.</span><button class="primary-button" id="odSaveFlight">Save operation</button></div></section>' +
      '<section class="od-panel od-live-session-panel"><div class="od-panel-heading"><div><span class="od-kicker">03 / SESSION CONTROL</span><h2>Operation status</h2><p class="od-panel-subtitle">Session controls are local until a shared backend is connected.</p></div></div><div class="od-session-actions"><button class="primary-button" id="odStartSession">' + (state.status==="LIVE"?"Resume session":"Start session") + '</button><button class="ms-secondary" id="odPauseSession">Pause</button><button class="ms-secondary" id="odCompleteSession">Complete</button></div><div class="od-session-meta"><span>Started</span><b>' + esc(state.startedAt?new Date(state.startedAt).toLocaleString():"Not started") + '</b></div><div class="od-session-meta"><span>Completed</span><b>' + esc(state.endedAt?new Date(state.endedAt).toLocaleString():"—") + '</b></div></section>';

    getSavedMap(selected.theatre).then(file=>{if(file){if(mapUrl?.startsWith("blob:"))URL.revokeObjectURL(mapUrl);mapUrl=URL.createObjectURL(file);const img=$("#odLiveMapImage",root);if(img){img.src=mapUrl;img.classList.remove("map-unavailable");}const placeholder=$("#odLiveMapPlaceholder",root);if(placeholder)placeholder.hidden=true;}});
    $("#odInflightMission",root)?.addEventListener("change",e=>{write("nexusDcsActiveMission",e.target.value);renderInFlight(root);});
    function save() { const latest=read(INFLIGHT_KEY,{}); latest[selected.filename]=state; write(INFLIGHT_KEY,latest); }
    function collect() {
      root.querySelectorAll("[data-flight-row]").forEach((row,i)=>{
        const p=participants[i]; if(!p)return;
        row.querySelectorAll("[data-flight-field]").forEach(field=>{
          const key=field.dataset.flightField;
          p[key]=["flightMinutes","deaths","aircraftDestroyed","vehiclesDestroyed","mapX","mapY"].includes(key)?Math.max(0,Number(field.value)||0):field.value;
        });
      });
      state.participants=participants;
    }
    root.querySelectorAll("[data-flight-field]").forEach(field=>field.addEventListener("change",()=>{collect();save();if(["side","pilot","platform","mapX","mapY"].includes(field.dataset.flightField))renderInFlight(root);}));
    root.querySelectorAll("[data-remove-flight]").forEach(btn=>btn.addEventListener("click",()=>{collect();participants.splice(Number(btn.dataset.removeFlight),1);save();renderInFlight(root);}));
    $("#odSaveFlight",root)?.addEventListener("click",()=>{collect();save();notify("Operation saved in this browser.");});
    $("#odAddFlightPilot",root)?.addEventListener("click",()=>{collect();participants.push({id:"manual-"+Date.now(),pilot:"",callsign:"New pilot",platform:"",side:"blue",status:"Standby",flightMinutes:0,deaths:0,aircraftDestroyed:0,vehiclesDestroyed:0,mapX:50,mapY:50});save();renderInFlight(root);});
    $("#odStartSession",root)?.addEventListener("click",()=>{collect();if(!state.startedAt)state.startedAt=Date.now();state.endedAt=null;state.status="LIVE";save();renderInFlight(root);});
    $("#odPauseSession",root)?.addEventListener("click",()=>{collect();state.status="PAUSED";save();renderInFlight(root);});
    $("#odCompleteSession",root)?.addEventListener("click",()=>{collect();state.status="COMPLETED";state.endedAt=Date.now();save();renderInFlight(root);});
    $("#odLiveMapFile",root)?.addEventListener("change",async e=>{
      const file=e.target.files?.[0];if(!file)return;
      if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>12*1024*1024){notify("Choose a PNG, JPG or WebP map smaller than 12 MB.");return;}
      try { await saveTheatreMap(selected.theatre,file); const img=$("#odLiveMapImage",root); if(img){if(mapUrl?.startsWith("blob:"))URL.revokeObjectURL(mapUrl);mapUrl=URL.createObjectURL(file);img.src=mapUrl;} notify("Theatre map saved for this browser."); }
      catch(error){notify("Could not save map: "+error.message);} e.target.value="";
    });
    $("#odResetMap",root)?.addEventListener("click",async()=>{try{const db=await openMapDatabase();await new Promise((resolve,reject)=>{const tx=db.transaction("maps","readwrite");tx.objectStore("maps").delete(selected.theatre);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});const img=$("#odLiveMapImage",root);if(img&&mapDefault)img.src=mapDefault;notify("Default theatre map restored.");}catch(error){notify("Could not reset map: "+error.message);}});
    root.querySelectorAll("[data-focus-pilot]").forEach(marker=>marker.addEventListener("click",()=>{const row=root.querySelector('[data-flight-row="'+marker.dataset.focusPilot+'"]');row?.scrollIntoView({behavior:"smooth",block:"center"});row?.classList.add("focused");setTimeout(()=>row?.classList.remove("focused"),1200);}));
  }

  function renderStage(root, kicker, title, description) {
    root.innerHTML = heading(kicker, title, description, "LATER PHASE") +
      '<section class="od-placeholder"><span class="od-placeholder-number">' + (kicker === "IN FLIGHT" ? "02" : "03") + '</span><h2>' + title + '</h2><p>' + description + '</p><span class="od-status">NOT IMPLEMENTED YET</span></section>';
  }

  function categoryOf(group) {
    if (group.isBase) return "Bases";
    const c = String(group.category || "").toLowerCase();
    if (c.includes("helicopter")) return "Helicopters";
    if (c.includes("plane")) return "Aircraft";
    if (c.includes("ship")) return "Ships";
    if (c.includes("static") && group.isBase) return "Bases";
    if (c.includes("static")) return "Static objects";
    if (c.includes("vehicle")) return "Ground units";
    return "Other";
  }

  function groupsFor(side) {
    return (mission?.groups || []).filter(g => String(g.coalition || "").toLowerCase() === side);
  }

  function groupStats(g) {
    const units = g.units || [];
    const human = units.filter(u => /client|player/i.test(String(u.skill || ""))).length;
    return { human, ai: Math.max(0, units.length - human), total: units.length };
  }

  function sideTable(side) {
    const groups = groupsFor(side);
    const categories = ["Aircraft","Helicopters","Ships","Ground units","Bases","Static objects","Other"];
    let html = '<div class="od-team-head ' + side + '">' + (side === "blue" ? "BLUE FORCE" : "RED FORCE") + '<span>' + groups.length + ' GROUPS</span></div>';
    if (!groups.length) return html + '<p class="od-empty">No ' + side + ' groups detected in this mission.</p>';
    categories.forEach(cat => {
      const rows = groups.filter(g => categoryOf(g) === cat);
      if (!rows.length) return;
      html += '<div class="od-category"><h4>' + cat + '</h4>';
      rows.forEach(g => {
        const s = groupStats(g);
        const key = encodeURIComponent(g.name + "|" + g.coalition);
        const slots = read("nexusDcsCrewSlots", {});
        const custom = slots[mission.filename]?.[key] || {};
        html += '<article class="od-force-row"><div class="od-force-name"><strong>' + esc(g.name) + '</strong><small>' + esc(g.units.map(u => u.type).filter((v,i,a) => a.indexOf(v) === i).join(", ") || g.category) + '</small></div><div class="od-force-count"><b>' + s.total + '</b><small>UNITS</small></div><div class="od-force-count"><b>' + s.ai + '</b><small>AI</small></div><label class="od-slot-field">PILOT SLOTS<input type="number" min="0" max="40" data-crew="' + key + '" data-crew-key="pilot" value="' + (custom.pilot ?? s.human) + '"></label>' +
        (categoryOf(g) === "Helicopters" ? '<label class="od-slot-field">COPILOT SLOTS<input type="number" min="0" max="40" data-crew="' + key + '" data-crew-key="copilot" value="' + (custom.copilot ?? 0) + '"></label>' : '') +
        '<span class="od-ai-tag">' + (s.human ? "PLAYER SLOT(S) IN .MIZ" : "AI / NO PLAYER SLOT") + '</span></article>';
      });
      html += '</div>';
    });
    return html;
  }

  const THEATRE_MAPS = [
    {match:["caucasus"],center:"42.2,43.5",zoom:6},
    {match:["syria"],center:"34.8,37.5",zoom:6},
    {match:["persian","gulf"],center:"26.5,54.2",zoom:6},
    {match:["nevada","nttr"],center:"37.5,-116.5",zoom:7},
    {match:["marianas"],center:"15.2,145.7",zoom:7},
    {match:["normandy"],center:"49.2,0.2",zoom:7},
    {match:["channel"],center:"50.5,0.0",zoom:7},
    {match:["sinai"],center:"29.5,33.5",zoom:6},
    {match:["afghanistan"],center:"33.5,66.5",zoom:5},
    {match:["iraq"],center:"33.0,44.0",zoom:6},
    {match:["southatlantic","south atlantic"],center:"-51.0,-59.0",zoom:5},
    {match:["kola"],center:"68.5,30.0",zoom:5}
  ];

  function theatreMapUrl(theatre) {
    const name = String(theatre || "").toLowerCase().replace(/[^a-z ]/g,"");
    const config = THEATRE_MAPS.find(x => x.match.some(m => name.includes(m)));
    if (!config) return "";
    return "https://staticmap.datahjaelp.net/staticmap.php?center=" + encodeURIComponent(config.center) + "&zoom=" + config.zoom + "&size=1000x520&maptype=mapnik";
  }

  function mapSection() {
    const saved = read(SHEETS, []).find(x => x.filename === mission.filename) || {};
    const area = saved.mapArea || {shape:"circle",x:42,y:34,w:18,h:20};
    const url = theatreMapUrl(mission.theatre);
    const image = url ? '<div class="od-map-canvas" id="odMapCanvas"><img id="odMapImage" src="' + url + '" alt="' + esc(mission.theatre) + ' geographic map"><div class="od-map-marker ' + esc(area.shape) + '" id="odMapMarker" style="left:' + area.x + '%;top:' + area.y + '%;width:' + area.w + '%;height:' + area.h + '%"></div></div>' : '<div class="od-map-empty"><strong>No automatic map match</strong><span>The theatre name "' + esc(mission.theatre) + '" is not in the map catalogue yet.</span></div>';
    return '<section class="od-panel"><div class="od-panel-heading"><div><span class="od-kicker">03 / THEATRE MAP</span><h2>' + esc(mission.theatre) + '</h2><p class="od-panel-subtitle">Map is selected automatically from the .miz theatre.</p></div><span class="od-tag">AUTO MAP</span></div>' + image +
      '<div class="od-map-controls"><label>AREA MARKER<select id="odMapShape"><option value="circle" ' + (area.shape === "circle" ? "selected" : "") + '>Circle</option><option value="rect" ' + (area.shape === "rect" ? "selected" : "") + '>Rectangle</option></select></label>' +
      ['x','y','w','h'].map((k,i) => '<label>' + ["LEFT %","TOP %","WIDTH %","HEIGHT %"][i] + '<input id="odMap' + k.toUpperCase() + '" type="number" min="0" max="100" value="' + area[k] + '"></label>').join("") +
      '</div><div class="od-map-upload-row"><label class="ms-upload" for="odMapFile">＋ Upload your own map image</label><input id="odMapFile" type="file" accept="image/png,image/jpeg,image/webp" hidden><span>Optional: your image is saved locally for this theatre and used automatically next time.</span></div><p class="od-help">Theatre image is selected automatically. Default map: © OpenStreetMap contributors. An uploaded image replaces the default for this theatre in this browser.</p></section>';
  }

  const BRIEFING_TYPES = [
    ["training","Training exercise"],["formation","Formation / navigation"],["patrol","Patrol"],["recon","Reconnaissance"],["escort","Escort"],
    ["transport","Transport / logistics"],["rescue","Search & rescue"],["naval","Naval familiarisation"],["custom","Custom mission"]
  ];

  function briefingSection(saved) {
    const b = saved.briefingParts || {};
    const type = b.type || "training";
    const options = BRIEFING_TYPES.map(x => '<option value="' + x[0] + '" ' + (type === x[0] ? "selected" : "") + '>' + x[1] + '</option>').join("");
    return '<section class="od-panel od-briefing-panel"><div class="od-panel-heading"><div><span class="od-kicker">01 / MISSION BRIEFING</span><h2>Briefing generator</h2><p class="od-panel-subtitle">Choose the mission type. NEXUS creates three drafts from the mission data.</p></div><span class="od-tag">3 PROPOSALS</span></div>' +
      '<div class="od-form-grid od-briefing-meta"><label>MISSION TITLE<input id="odTitle" maxlength="100" value="' + esc(saved.title || mission.name) + '"></label><label>MISSION DATE<input id="odDate" type="date" value="' + esc(saved.scheduledDate || "") + '"></label><label>MISSION START<input id="odTime" type="time" value="' + esc(saved.scheduledTime || mission.startTime || "") + '"></label><label>OPERATION AREA<input id="odArea" value="' + esc(saved.area || "") + '" placeholder="Area / location"></label></div>' +
      '<div class="od-generator-controls"><label>MISSION TYPE<select id="odType">' + options + '</select></label><label>MISSION LEAD<input id="odLead" value="' + esc(b.lead || "") + '" placeholder="Callsign (optional)"></label><button class="primary-button" id="odGenerateBriefing">Generate 3 proposals →</button></div>' +
      '<div id="odBriefingChoices" class="od-briefing-choices" data-options="' + esc(JSON.stringify(saved.briefingOptions || [])) + '">' + (saved.briefingOptions?.length ? renderBriefingChoices(saved.briefingOptions,saved.selectedProposal || 0) : '<div class="od-generator-empty">Select a mission type and generate three briefing proposals. You can choose one and edit it afterwards.</div>') + '</div>' +
      '<label class="od-wide-field od-final-briefing-label">SELECTED BRIEFING · EDITABLE<textarea class="od-generated-briefing" id="odBriefingText" rows="8">' + esc(saved.briefingText || "") + '</textarea></label></section>';
  }

  function createBriefingOptions() {
    const type = $("#odType").value;
    const typeName = BRIEFING_TYPES.find(x => x[0] === type)?.[1] || "Mission";
    const title = $("#odTitle").value.trim() || mission.name;
    const area = $("#odArea").value.trim() || mission.theatre;
    const lead = $("#odLead").value.trim();
    const date = $("#odDate").value;
    const time = $("#odTime").value || mission.startTime || "TBD";
    const forceSummary = ["blue","red"].map(side => {
      const n = groupsFor(side).length;
      return (side === "blue" ? "Blue" : "Red") + ": " + n + " groups";
    }).join(" · ");
    const intro = "Mission: " + title + "\nType: " + typeName + "\nTheatre: " + mission.theatre + "\nArea: " + area + "\n" + (date ? "Date: " + date + "\n" : "") + "Start: " + time + (lead ? "\nMission lead: " + lead : "");
    const templates = [
      {name:"A · Concise",style:"Short operational overview",text:intro + "\n\nOVERVIEW\nThis " + typeName.toLowerCase() + " mission is prepared for the listed mission elements. Review the mission file, assigned roles and radio plan before departure.\n\nCOORDINATION\n" + forceSummary + ". Confirm crew assignments, communication settings and mission timing with the mission lead."},
      {name:"B · Structured",style:"Formal squadron briefing",text:intro + "\n\nSITUATION\nThe operation takes place in the " + mission.theatre + " theatre. The mission package contains the units and groups listed in the uploaded mission file.\n\nMISSION INTENT\nConduct the planned " + typeName.toLowerCase() + " activity in the designated area. All participants should understand their assigned role and the overall schedule.\n\nORGANISATION & COORDINATION\n" + forceSummary + ". Check the information sheet for crew slots, frequencies and TACAN entries. Report uncertainties to the mission lead before start."},
      {name:"C · Detailed",style:"Expanded pilot information",text:intro + "\n\nMISSION OVERVIEW\nThis briefing covers a " + typeName.toLowerCase() + " activity in the " + mission.theatre + " theatre. The uploaded .miz file is the source of the mission structure and participating units.\n\nPARTICIPANTS\n" + forceSummary + ". Check the team overview for aircraft, helicopters, ships, ground units and available pilot positions.\n\nPRE-FLIGHT CHECK\nReview the mission schedule, crew assignments, radio plan and mission area shown in this information sheet. Coordinate any changes with the mission lead.\n\nEND STATE\nAll participants understand the mission type, their assigned role, the coordination plan and the agreed end of the session."}
    ];
    return templates;
  }

  function renderBriefingChoices(options, selected) {
    return options.map((o,i) => '<article class="od-briefing-choice ' + (i === selected ? "selected" : "") + '"><div class="od-choice-top"><div><b>' + esc(o.name) + '</b><small>' + esc(o.style) + '</small></div><span>' + (i === selected ? "SELECTED" : "OPTION " + (i+1)) + '</span></div><p>' + esc(o.text.slice(0,230)) + (o.text.length > 230 ? "…" : "") + '</p><button class="' + (i === selected ? "primary-button" : "ms-secondary") + '" data-brief-choice="' + i + '">' + (i === selected ? "Selected ✓" : "Choose this briefing") + '</button></article>').join("");
  }

  function radioSection() {
    const groups = mission?.groups || [];
    const all = read(RADIOS, {});
    const data = all[mission.filename] || [];
    const byKey = {};
    data.forEach(r => byKey[r.groupKey] = r);
    const sample = '<div class="od-radio-example"><strong>EXAMPLE</strong><span>BLUE FLIGHT 1</span><b>251.000 MHz · AM</b><span>TACAN 12X</span><small>Connected with: BLUE PACKAGE</small></div>';
    const rows = groups.map(g => {
      const key = encodeURIComponent(g.name + "|" + g.coalition);
      const r = byKey[key] || {};
      return '<article class="od-radio-row"><div class="od-radio-unit"><strong>' + esc(g.name) + '</strong><small>' + esc(g.coalition) + ' · ' + esc(categoryOf(g)) + '</small></div><label>CALLSIGN<input data-radio="' + key + '" data-radio-key="callsign" value="' + esc(r.callsign || g.name) + '"></label><label>FREQUENCY<input data-radio="' + key + '" data-radio-key="frequency" placeholder="251.000" value="' + esc(r.frequency || "") + '"></label><label>UNIT<select data-radio="' + key + '" data-radio-key="unit"><option ' + (r.unit !== "kHz" ? "selected" : "") + '>MHz</option><option ' + (r.unit === "kHz" ? "selected" : "") + '>kHz</option></select></label><label>MODE<select data-radio="' + key + '" data-radio-key="mode"><option ' + (r.mode !== "FM" ? "selected" : "") + '>AM</option><option ' + (r.mode === "FM" ? "selected" : "") + '>FM</option></select></label><label>TACAN<input data-radio="' + key + '" data-radio-key="tacan" placeholder="12X" value="' + esc(r.tacan || "") + '"></label><label>CONNECTED WITH<input data-radio="' + key + '" data-radio-key="connectedTo" placeholder="Flight / service" value="' + esc(r.connectedTo || "") + '"></label></article>';
    }).join("");
    return '<section class="od-panel"><div class="od-panel-heading"><div><span class="od-kicker">04 / RADIO MANAGER</span><h2>Frequencies & TACAN</h2></div><span class="od-tag">PER GROUP</span></div>' + sample + (rows || '<p class="od-empty">No groups were found in this mission.</p>') + '<div class="od-panel-footer"><span>Settings are mission-specific and are embedded into the .miz as NEXUS metadata.</span><button class="primary-button" id="odSaveRadio">Save radio plan</button></div></section>';
  }

  function renderPreflight(root) {
    const saved = read(SHEETS, []).find(x => x.filename === mission?.filename) || {};
    const missions = read("nexus-dcs-missions", []);
    root.innerHTML = heading("1 / BEFORE FLIGHT", "Pre-flight preparation", "Turn a finished DCS mission file into a complete operation information sheet.", "IMPORT → CONFIGURE → REVIEW") +
      '<section class="od-import-panel"><div><span class="od-kicker">MISSION SOURCE</span><h2>Load a finished mission</h2><p>Choose a .miz file or open one from File Cloud.</p></div><div class="od-import-actions"><label class="ms-upload" for="odMissionFile">＋ Choose .miz</label><button class="ms-secondary" id="odOpenVault">Open File Cloud</button><input id="odMissionFile" type="file" accept=".miz" hidden></div><div id="odMissionStatus" class="od-import-status">' + (mission ? "Loaded: " + esc(mission.filename) : "No mission loaded yet.") + '</div></section>' +
      (mission ? '<div class="od-mission-summary"><strong>' + esc(mission.name) + '</strong><span>' + esc(mission.theatre) + ' · ' + mission.groupCount + ' groups · ' + mission.unitCount + ' units</span></div>' : '<section class="od-panel od-no-mission"><h2>Start with a mission file</h2><p>Import a .miz mission to populate the team tables, aircraft, helicopters, ships, ground units and radio settings automatically.</p></section>') +
      (mission ? '<div class="od-preflight-layout"><main class="od-preflight-main">' + briefingSection(saved) +
        '<section class="od-panel"><div class="od-panel-heading"><div><span class="od-kicker">02 / FORCE STRUCTURE</span><h2>Blue & red teams</h2></div><span class="od-tag">FROM .MIZ</span></div><div class="od-team-grid"><div>' + sideTable("blue") + '</div><div>' + sideTable("red") + '</div></div><p class="od-help">AI counts are estimated from DCS unit skill settings. Pilot slots are taken from Client/Player units; copilot slots can be adjusted manually. Multiplayer sign-up will be connected to Discord in a later phase.</p></section>' +
        mapSection() + radioSection() +
        '<section class="od-panel"><div class="od-panel-heading"><div><span class="od-kicker">05 / INFORMATION SHEET</span><h2>Preview & save</h2></div><span class="od-tag">READY FOR DISCORD</span></div><div class="od-preview-actions"><button class="ms-secondary" id="odPreview">Preview information sheet</button><button class="ms-secondary" id="odCopy">Copy text</button><button class="ms-secondary" id="odExport">Export JSON</button><button class="primary-button" id="odSaveAll">Save information sheet →</button></div><div id="odVisualSheet" class="od-visual-sheet" hidden></div><pre id="odPreviewText" class="od-preview-text" hidden></pre><div class="od-save-status" id="odSaveStatus">Discord bot publishing and interactive pilot registration are not connected yet.</div></section>' +
        '</main><aside class="od-preflight-side"><section class="od-panel"><span class="od-kicker">QUICK INFO</span><h2>Mission data</h2><div class="od-quick-stat"><span>THEATRE</span><b>' + esc(mission.theatre) + '</b></div><div class="od-quick-stat"><span>MISSION START</span><b>' + esc(mission.startTime) + '</b></div><div class="od-quick-stat"><span>GROUPS</span><b>' + mission.groupCount + '</b></div><div class="od-quick-stat"><span>UNITS</span><b>' + mission.unitCount + '</b></div></section><section class="od-panel"><span class="od-kicker">SAVED SHEETS</span><h2>Information library</h2><div id="odSavedSheets"></div></section></aside></div>' : '');
    if (!mission) {
      $("#odMissionFile", root).addEventListener("change", e => {
        const file = e.target.files?.[0];
        if (file) loadMission(file);
        e.target.value = "";
      });
      $("#odOpenVault", root).addEventListener("click", () => go("files"));
      return;
    }
    bindPreflight(root);
    loadMapImage(root, saved.mapImageFileId);
    renderSavedSheets(root);
  }

  async function loadMission(file, fileId) {
    const status = $("#odMissionStatus");
    if (status) status.textContent = "Reading and analysing .miz file…";
    try {
      if (!window.NexusMissionControl?.importFile) throw new Error("Mission importer is unavailable.");
      if (window.NexusFileCloud) {
        const files = await window.NexusFileCloud.listFiles();
        const existing = files.find(f => f.name === file.name);
        if (fileId) fileId = fileId;
        else if (existing) { fileId = existing.id; await window.NexusFileCloud.updateFile(existing.id, file); }
        else { const rec = await window.NexusFileCloud.addFile(file); fileId = rec.id; }
      }
      mission = await window.NexusMissionControl.importFile(file);
      write("nexusDcsActiveMission", mission.filename);
      mission.sourceFileId = fileId || null;
      const all = read("nexus-dcs-missions", []);
      const at = all.findIndex(m => m.filename === mission.filename);
      if (at >= 0) all[at] = mission; else all.unshift(mission);
      write("nexus-dcs-missions", all);
      if (mission.nexusSheet) {
        const sheets = read(SHEETS, []);
        const si = sheets.findIndex(x => x.filename === mission.filename);
        const restored = {...(si >= 0 ? sheets[si] : {}), ...mission.nexusSheet, filename: mission.filename};
        if (si >= 0) sheets[si] = restored; else sheets.push(restored);
        write(SHEETS, sheets);
      }
      if (mission.nexusFrequencies?.length) {
        const radioPlans = read(RADIOS, {});
        if (!radioPlans[mission.filename]?.length) {
          radioPlans[mission.filename] = mission.nexusFrequencies;
          write(RADIOS, radioPlans);
        }
      }
      renderPreflight($(".page-content"));
      notify("Mission imported and analysed.");
    } catch (e) {
      if (status) status.textContent = e.message || "Could not import mission.";
      else notify(e.message || "Could not import mission.");
    }
  }

  function crewData() {
    const all = read("nexusDcsCrewSlots", {});
    all[mission.filename] = all[mission.filename] || {};
    document.querySelectorAll("[data-crew]").forEach(input => {
      const key = input.dataset.crew;
      all[mission.filename][key] = all[mission.filename][key] || {};
      all[mission.filename][key][input.dataset.crewKey] = Math.max(0, Number(input.value || 0));
    });
    write("nexusDcsCrewSlots", all);
    return all[mission.filename];
  }

  function collectRadio() {
    const grouped = {};
    document.querySelectorAll("[data-radio]").forEach(input => {
      const key = input.dataset.radio;
      grouped[key] = grouped[key] || {groupKey:key,groupName:decodeURIComponent(key).split("|")[0]};
      grouped[key][input.dataset.radioKey] = input.value.trim();
    });
    return Object.values(grouped);
  }

  function collectSheet() {
    const old = read(SHEETS, []).find(x => x.filename === mission.filename) || {};
    const crew = crewData();
    const area = {
      shape: $("#odMapShape")?.value || "circle",
      x: Number($("#odMapX")?.value || 42),
      y: Number($("#odMapY")?.value || 34),
      w: Number($("#odMapW")?.value || 18),
      h: Number($("#odMapH")?.value || 20)
    };
    return {
      id: old.id || String(Date.now()),
      filename: mission.filename,
      missionName: mission.name,
      title: $("#odTitle")?.value.trim() || mission.name,
      theatre: mission.theatre,
      scheduledDate: $("#odDate")?.value || "",
      scheduledTime: $("#odTime")?.value || mission.startTime,
      area: $("#odArea")?.value.trim() || "",
      briefingParts: {
        type: $("#odType")?.value || "training",
        lead: $("#odLead")?.value.trim() || ""
      },
      briefingText: $("#odBriefingText")?.value || "",
      briefingOptions: createBriefingOptionsSafe(),
      selectedProposal: Number($("#odBriefingChoices .od-briefing-choice.selected button")?.dataset.briefChoice || 0),
      crewSlots: crew,
      frequencies: collectRadio(),
      mapImageFileId: null,
      mapSource: mapIsCustom ? "User-provided map image" : "OpenStreetMap",
      mapTheatre: mission.theatre,
      mapArea: area,
      updatedAt: new Date().toISOString()
    };
  }

  function createBriefingOptionsSafe() {
    const host = $("#odBriefingChoices");
    try { return JSON.parse(host?.dataset.options || "[]"); }
    catch { return []; }
  }

  function buildBriefing() {
    const options = createBriefingOptionsSafe();
    const selected = Number($("#odBriefingChoices .od-briefing-choice.selected button")?.dataset.briefChoice || 0);
    return options[selected]?.text || $("#odBriefingText")?.value || "";
  }

  function buildInfoText(p) {
    const lines = ["NEXUS DCS — MISSION INFORMATION","",p.title,p.theatre + " · " + (p.scheduledDate || mission.date),"MISSION TIME: " + (p.scheduledTime || mission.startTime),"", "MISSION BRIEFING",p.briefingText || "Briefing not written yet."];
    ["blue","red"].forEach(side => {
      lines.push("",side.toUpperCase() + " FORCE");
      const gs = groupsFor(side);
      ["Aircraft","Helicopters","Ships","Ground units","Bases","Static objects","Other"].forEach(cat => {
        const rows = gs.filter(g => categoryOf(g) === cat);
        if (!rows.length) return;
        lines.push(cat.toUpperCase());
        rows.forEach(g => {
          const s = groupStats(g);
          const key = encodeURIComponent(g.name + "|" + g.coalition);
          const slots = p.crewSlots[key] || {};
          lines.push("• " + g.name + " — " + g.units.length + " units · AI: " + s.ai + " · Pilot slots: " + (slots.pilot ?? s.human) + (cat === "Helicopters" ? " · Copilot slots: " + (slots.copilot ?? 0) : ""));
        });
      });
    });
    if (p.frequencies.length) {
      lines.push("","RADIO PLAN");
      p.frequencies.forEach(r => lines.push("• " + (r.callsign || r.groupName) + ": " + (r.frequency || "—") + " " + (r.unit || "MHz") + " " + (r.mode || "") + (r.tacan ? " · TACAN " + r.tacan : "") + (r.connectedTo ? " · " + r.connectedTo : "")));
    }
    lines.push("","Theatre map: " + (p.mapTheatre || mission.theatre) + " geographic reference · operation area marked with " + p.mapArea.shape + ".");
    return lines.join("\n");
  }


  function renderVisualSheet(p) {
    const host = $("#odVisualSheet");
    if (!host) return;
    const teams = ["blue","red"].map(side => {
      const blocks = ["Aircraft","Helicopters","Ships","Ground units","Bases","Static objects","Other"].map(cat => {
        const rows = groupsFor(side).filter(g => categoryOf(g) === cat);
        if (!rows.length) return "";
        return '<div class="od-sheet-category"><b>' + cat + '</b>' + rows.map(g => {
          const s = groupStats(g), key = encodeURIComponent(g.name + "|" + g.coalition), slots = p.crewSlots[key] || {};
          return '<div class="od-sheet-force"><span>' + esc(g.name) + '<small>' + esc(g.units.map(u=>u.type).filter((v,i,a)=>a.indexOf(v)===i).join(", ")) + '</small></span><span>AI ' + s.ai + ' · Pilot ' + (slots.pilot ?? s.human) + (cat === "Helicopters" ? ' · Copilot ' + (slots.copilot ?? 0) : '') + '</span></div>';
        }).join("") + '</div>';
      }).join("");
      return '<section class="od-sheet-team ' + side + '"><h3>' + side.toUpperCase() + ' FORCE</h3>' + (blocks || '<p>No groups listed.</p>') + '</section>';
    }).join("");
    const mapMarkup = mapUrl ? '<div class="od-sheet-map"><img src="' + mapUrl + '" alt="' + esc(p.mapTheatre || mission.theatre) + ' geographic map"><span class="od-sheet-map-marker ' + esc(p.mapArea.shape) + '" style="left:' + p.mapArea.x + '%;top:' + p.mapArea.y + '%;width:' + p.mapArea.w + '%;height:' + p.mapArea.h + '%"></span></div>' : '<div class="od-sheet-no-map">No automatic map available for this theatre.</div>';
    const radios = p.frequencies.length ? '<table class="od-sheet-radio"><thead><tr><th>CALLSIGN / GROUP</th><th>FREQUENCY</th><th>MODE</th><th>TACAN</th><th>CONNECTED WITH</th></tr></thead><tbody>' + p.frequencies.map(r=>'<tr><td>' + esc(r.callsign || r.groupName) + '</td><td>' + esc(r.frequency || "—") + ' ' + esc(r.unit || "MHz") + '</td><td>' + esc(r.mode || "—") + '</td><td>' + esc(r.tacan || "—") + '</td><td>' + esc(r.connectedTo || "—") + '</td></tr>').join("") + '</tbody></table>' : '<p class="od-sheet-no-map">No radio plan configured.</p>';
    host.innerHTML = '<div class="od-sheet-top"><span>NEXUS DCS · OPERATIONS</span><h2>' + esc(p.title) + '</h2><p>' + esc(p.theatre) + ' · ' + esc(p.scheduledDate || mission.date) + ' · ' + esc(p.scheduledTime || mission.startTime) + '</p><h3>MISSION BRIEFING</h3><p class="od-sheet-briefing">' + esc(p.briefingText || "Briefing not written yet.") + '</p></div><div class="od-sheet-teams">' + teams + '</div><h3 class="od-sheet-section-title">THEATRE / OPERATION AREA</h3>' + mapMarkup + '<h3 class="od-sheet-section-title">RADIO PLAN</h3>' + radios;
    host.hidden = false;
  }

  async function saveAll() {
    const p = collectSheet();
    if (!p.briefingText.trim()) p.briefingText = buildBriefing();
    p.fullText = buildInfoText(p);
    const all = read(SHEETS, []);
    const i = all.findIndex(x => x.filename === mission.filename);
    if (i >= 0) all[i] = p; else all.push(p);
    write(SHEETS, all);
    const radios = read(RADIOS, {});
    radios[mission.filename] = p.frequencies;
    write(RADIOS, radios);
    let embedded = false;
    try {
      embedded = await window.NexusFileCloud?.updateMissionMetadata(mission.filename, p.frequencies, p);
    } catch (e) { console.warn("Could not embed NEXUS metadata.", e); }
    $("#odSaveStatus").textContent = embedded ? "Saved in this browser and embedded into the .miz in File Cloud." : "Saved in this browser. Add or keep the .miz in File Cloud to embed metadata.";
    renderSavedSheets($(".page-content"));
    notify("Information sheet saved.");
  }

  function bindBriefingChoiceButtons(host, options) {
    if (!host) return;
    host.querySelectorAll("[data-brief-choice]").forEach(button => button.addEventListener("click", () => {
      const index = Number(button.dataset.briefChoice);
      host.innerHTML = renderBriefingChoices(options, index);
      host.dataset.options = JSON.stringify(options);
      $("#odBriefingText").value = options[index].text;
      bindBriefingChoiceButtons(host, options);
    }));
  }

  function bindPreflight(root) {
    $("#odMissionFile", root).addEventListener("change", e => {
      const file = e.target.files?.[0];
      if (file) loadMission(file);
      e.target.value = "";
    });
    $("#odOpenVault", root).addEventListener("click", () => go("files"));
    $("#odGenerateBriefing", root).addEventListener("click", () => {
      const options = createBriefingOptions();
      const host = $("#odBriefingChoices");
      host.dataset.options = JSON.stringify(options);
      host.innerHTML = renderBriefingChoices(options, 0);
      $("#odBriefingText").value = options[0].text;
      bindBriefingChoiceButtons(host, options);
      notify("Three briefing proposals generated.");
    });
    const savedOptions = createBriefingOptionsSafe();
    if (savedOptions.length) bindBriefingChoiceButtons($("#odBriefingChoices", root), savedOptions);
    $("#odSaveRadio", root).addEventListener("click", async () => {
      const radios = read(RADIOS, {});
      radios[mission.filename] = collectRadio();
      write(RADIOS, radios);
      const saved = read(SHEETS, []).find(x => x.filename === mission.filename) || {};
      try {
        const ok = await window.NexusFileCloud?.updateMissionMetadata(mission.filename, radios[mission.filename], saved);
        notify(ok ? "Radio plan saved into the .miz file." : "Radio plan saved in this browser.");
      } catch (e) { notify("Saved locally; embedding failed: " + e.message); }
    });
    $("#odSaveAll", root).addEventListener("click", saveAll);
    $("#odPreview", root).addEventListener("click", () => {
      const p = collectSheet();
      if (!p.briefingText.trim()) p.briefingText = buildBriefing();
      const preview = $("#odPreviewText");
      preview.textContent = buildInfoText(p);
      preview.hidden = false;
      renderVisualSheet(p);
      preview.scrollIntoView({behavior:"smooth",block:"nearest"});
    });
    $("#odCopy", root).addEventListener("click", async () => {
      const p = collectSheet();
      if (!p.briefingText.trim()) p.briefingText = buildBriefing();
      try { await navigator.clipboard.writeText(buildInfoText(p)); notify("Information sheet copied."); }
      catch { $("#odPreviewText").textContent = buildInfoText(p); $("#odPreviewText").hidden = false; notify("Clipboard unavailable — use the preview text."); }
    });
    $("#odExport", root).addEventListener("click", () => {
      const p = collectSheet();
      if (!p.briefingText.trim()) p.briefingText = buildBriefing();
      const blob = new Blob([JSON.stringify(p,null,2)],{type:"application/json"});
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href=url; a.download="nexus-information-sheet.json"; a.click(); URL.revokeObjectURL(url);
    });
    ["odMapShape","odMapX","odMapY","odMapW","odMapH"].forEach(id => {
      const el = $("#" + id, root);
      el?.addEventListener("input", updateMapMarker);
    });
    root.querySelectorAll("[data-crew]").forEach(input => input.addEventListener("change", crewData));
    root.querySelectorAll("[data-radio]").forEach(input => input.addEventListener("change", () => {
      const radios = read(RADIOS, {});
      radios[mission.filename] = collectRadio();
      write(RADIOS, radios);
    }));
  }

  function updateMapMarker() {
    const marker = $("#odMapMarker");
    if (!marker) return;
    marker.className = "od-map-marker " + ($("#odMapShape")?.value || "circle");
    marker.style.left = ($("#odMapX")?.value || 0) + "%";
    marker.style.top = ($("#odMapY")?.value || 0) + "%";
    marker.style.width = ($("#odMapW")?.value || 10) + "%";
    marker.style.height = ($("#odMapH")?.value || 10) + "%";
  }

  function openMapDatabase() {
    return new Promise((resolve,reject) => {
      const request = indexedDB.open("nexusDcsMapImages",1);
      request.onupgradeneeded = () => request.result.createObjectStore("maps");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function getSavedMap(theatre) {
    try {
      const db = await openMapDatabase();
      return await new Promise((resolve,reject) => {
        const request = db.transaction("maps","readonly").objectStore("maps").get(theatre);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(request.error);
      });
    } catch { return null; }
  }

  async function saveTheatreMap(theatre,file) {
    const db = await openMapDatabase();
    await new Promise((resolve,reject) => {
      const tx = db.transaction("maps","readwrite");
      tx.objectStore("maps").put(file,theatre);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  }

  async function loadMapImage(root) {
    const img = $("#odMapImage", root);
    mapUrl = theatreMapUrl(mission?.theatre);
    mapIsCustom = false;
    const custom = await getSavedMap(mission?.theatre || "");
    if (custom) { mapUrl = URL.createObjectURL(custom); mapIsCustom = true; }
    if (img && mapUrl) img.src = mapUrl;
    const input = $("#odMapFile",root);
    input?.addEventListener("change", async e => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (!["image/png","image/jpeg","image/webp"].includes(file.type)) { notify("Please choose a PNG, JPG or WebP image."); return; }
      if (file.size > 12 * 1024 * 1024) { notify("Map images must be smaller than 12 MB."); return; }
      try {
        await saveTheatreMap(mission.theatre,file);
        if (mapUrl && mapUrl.startsWith("blob:")) URL.revokeObjectURL(mapUrl);
        mapUrl = URL.createObjectURL(file);
        mapIsCustom = true;
        const target = $("#odMapImage",root);
        if (target) target.src = mapUrl;
        notify("Map image saved for " + mission.theatre + ".");
      } catch (error) { notify("Could not save map image: " + error.message); }
      e.target.value = "";
    });
  }

  function renderSavedSheets(root) {
    const host = $("#odSavedSheets", root);
    if (!host) return;
    const rows = read(SHEETS, []).filter(x => x.filename !== mission.filename);
    host.innerHTML = rows.length ? rows.slice(-5).reverse().map(x => '<div class="od-saved-row"><strong>' + esc(x.title || x.missionName || x.filename) + '</strong><small>' + esc(x.theatre || "") + ' · ' + esc(x.filename) + '</small></div>').join("") : '<p class="od-empty">No other saved information sheets.</p>';
  }

  window.addEventListener("nexus:file-selected", e => {
    if (e.detail?.file && document.querySelector('[data-view="preflight"]')?.classList.contains("active")) {
      loadMission(e.detail.file, e.detail.fileId);
    }
  });

  function getPublishPayload() {
    const sheets = read(SHEETS, []);
    const activeFilename = read("nexusDcsActiveMission", mission?.filename || "");
    const saved = sheets.find(item => item.filename === activeFilename) || sheets[sheets.length - 1] || null;
    if (!saved) return null;
    return {
      mission: {
        filename: saved.filename,
        title: saved.title || saved.missionName || "NEXUS DCS Operation",
        theatre: saved.theatre || "",
        scheduledDate: saved.scheduledDate || "",
        scheduledTime: saved.scheduledTime || ""
      },
      sheet: saved,
      frequencies: Array.isArray(saved.frequencies) ? saved.frequencies : [],
      operationStatus: "REGISTRATION"
    };
  }

  window.NexusOperationsDashboard = { mount, getPublishPayload };
})();