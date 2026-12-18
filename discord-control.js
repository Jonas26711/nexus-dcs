/* NEXUS DCS — DISCORD CONTROL
   Frontend control panel. Bot credentials remain on the backend.
*/
(() => {
  const CHANNELS = {
    frequencies: { label: "Frequency List", id: "1583204101880160347" },
    missionInfo: { label: "Mission Information Sheet", id: "1583203742239555746" },
    registration: { label: "Pilot Registration", id: "1583201352828588132" },
    status: { label: "Operation Status", id: "1583201933571915888" }
  };
  const $ = (s, r = document) => r.querySelector(s);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[c]);
  const getConfig = () => {
    try { return JSON.parse(sessionStorage.getItem("nexusDiscordConfig") || "{}"); }
    catch { return {}; }
  };
  const setConfig = value => sessionStorage.setItem("nexusDiscordConfig", JSON.stringify(value));
  const toast = message => {
    const node = $("#toast");
    if (!node) return;
    node.textContent = message;
    node.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => node.classList.remove("show"), 3200);
  };
  const apiUrl = path => {
    const config = getConfig();
    const base = String(config.apiBase || "").trim().replace(/\/$/, "");
    if (!base) throw new Error("Add your backend address in Connection Settings first.");
    return base + path;
  };
  async function request(path, payload, method = "POST") {
    const config = getConfig();
    const headers = {};
    if (method !== "GET") headers["Content-Type"] = "application/json";
    if (config.adminKey) headers["X-NEXUS-Admin-Key"] = config.adminKey;
    const options = { method, headers };
    if (method !== "GET") options.body = JSON.stringify(payload || {});
    const response = await fetch(apiUrl(path), options);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || data.message || "Backend request failed (" + response.status + ").");
    return data;
  }
  function mount() {
    const root = $(".page-content");
    if (!root) return;
    const config = getConfig();
    root.innerHTML = `
      <section class="page-heading"><div><div class="eyebrow">INTEGRATIONS / DISCORD</div><h1>Discord Control</h1><p>Manage the connection between your NEXUS workspace and the Discord server.</p></div><div class="date-block"><span class="date-label">INTEGRATION</span><strong>BOT CONTROL</strong></div></section>
      <section class="dc-connection-panel">
        <div><span class="dc-kicker">BACKEND CONNECTION</span><h2>Connect NEXUS API</h2><p>The Discord bot runs on your gaming PC. The website sends requests to its backend; the bot token never enters this page.</p></div>
        <div class="dc-connection-fields">
          <label>BACKEND ADDRESS<input id="dcApiBase" type="url" placeholder="http://127.0.0.1:3000" value="${esc(config.apiBase || "")}"></label>
          <label>ADMIN API KEY <input id="dcAdminKey" type="password" autocomplete="off" placeholder="Backend admin key" value="${esc(config.adminKey || "")}"></label>
          <button class="dc-primary" id="dcSaveConnection">Save connection for this session</button>
          <span class="dc-note">Session-only settings. Use a secure private connection when accessing the API from another device.</span>
        </div>
      </section>
      <section class="dc-section">
        <div class="dc-section-heading"><div><span class="dc-kicker">CHANNEL ROUTING</span><h2>Discord channels</h2><p>These channel IDs are configured for NEXUS DCS.</p></div><span class="dc-configured">4 CHANNELS CONFIGURED</span></div>
        <div class="dc-channel-grid">
          ${Object.values(CHANNELS).map(channel => `<article class="dc-channel-card"><span class="dc-channel-dot"></span><div><strong>${esc(channel.label)}</strong><small>Channel ID</small></div><code>${esc(channel.id)}</code></article>`).join("")}
        </div>
      </section>
      <section class="dc-section">
        <div class="dc-section-heading"><div><span class="dc-kicker">PUBLISHING</span><h2>Mission information</h2><p>Publish the current mission sheet and radio plan to the configured Discord channels.</p></div></div>
        <div class="dc-publish-card">
          <div class="dc-publish-copy"><strong>Send Info Sheet</strong><p>Posts the full mission information in <b>#mission-information</b> and the radio plan in <b>#frequency-list</b>. The operation status will be set to <b>REGISTRATION</b>.</p></div>
          <button class="dc-primary" id="dcPublishInfo">Send Info Sheet <span>→</span></button>
        </div>
        <div class="dc-publish-card secondary">
          <div class="dc-publish-copy"><strong>Operation status</strong><p>Set the current state of the operation. The existing status message in Discord will be updated instead of creating a new one.</p></div>
          <div class="dc-status-controls">
            <select id="dcOperationStatus" aria-label="Operation status">
              <option value="PLANNED">PLANNED</option>
              <option value="REGISTRATION" selected>REGISTRATION</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="COMPLETE">COMPLETE</option>
            </select>
            <button class="dc-secondary" id="dcRefreshStatus">Apply status</button>
          </div>
        </div>
        <div class="dc-result" id="dcResult" role="status">Backend not checked yet.</div>
      </section>
      <section class="dc-section">
        <div class="dc-section-heading"><div><span class="dc-kicker">REGISTRATION MANAGEMENT</span><h2>Pilot roster</h2><p>Review Discord sign-ups, monitor team balance and manage registrations.</p></div><span class="dc-configured" id="dcRegConnectionState">ADMIN VIEW</span></div>
        <div class="dc-roster-panel">
          <div class="dc-roster-toolbar"><label>MISSION<select id="dcRegistrationMission"><option value="">Loading saved missions…</option></select></label><button class="dc-secondary" id="dcRegRefresh">↻ Refresh roster</button></div>
          <div class="dc-roster-stats" id="dcRegStats"><article><span>TOTAL REGISTERED</span><strong>—</strong></article><article><span>BLUEFOR</span><strong>—</strong></article><article><span>REDFOR</span><strong>—</strong></article><article><span>PILOT / COPILOT</span><strong>—</strong></article></div>
          <div class="dc-roster-filters"><input id="dcRegSearch" type="search" placeholder="Search username or Discord ID"><select id="dcRegTeam"><option value="ALL">All teams</option><option value="BLUEFOR">BLUEFOR</option><option value="REDFOR">REDFOR</option></select><select id="dcRegSeat"><option value="ALL">All positions</option><option value="PILOT">Pilot</option><option value="COPILOT">Copilot</option></select><button class="dc-secondary" id="dcRegExport">Export CSV</button></div>
          <div class="dc-roster-table-wrap" id="dcRegTable"><div class="dc-roster-empty">Connect the backend and refresh to load registrations.</div></div>
          <div class="dc-roster-foot" id="dcRegFoot">Registration data is stored by your NEXUS backend.</div>
        </div>
      </section>
      <section class="dc-section">
        <div class="dc-section-heading"><div><span class="dc-kicker">PLAYER WORKFLOW</span><h2>Registration process</h2><p>Players register in Discord; you supervise the roster here.</p></div></div>
        <div class="dc-workflow-grid"><article><span>01</span><strong>Publish mission</strong><p>Send the mission sheet and frequency plan to their channels.</p></article><article><span>02</span><strong>Players register</strong><p>Each Discord member chooses BLUEFOR or REDFOR and a crew position.</p></article><article><span>03</span><strong>Manage roster</strong><p>Review team balance, remove incorrect sign-ups and export the roster.</p></article></div>
      </section>`;
    let registrationRows = [];
    const missionSelect = $("#dcRegistrationMission", root);
    let savedSheets = [];
    try { savedSheets = JSON.parse(localStorage.getItem("nexusDcsMissionSheets") || "[]"); } catch {}
    const activeFilename = localStorage.getItem("nexusDcsActiveMission") || "";
    missionSelect.innerHTML = savedSheets.slice().reverse().map((sheet, index) => {
      const filename = String(sheet.filename || "");
      const title = String(sheet.title || sheet.missionName || filename || "Mission");
      const selected = filename === activeFilename || (!activeFilename && index === 0);
      return '<option value="' + esc(filename) + '" data-title="' + esc(title) + '" ' + (selected ? "selected" : "") + '>' + esc(title) + '</option>';
    }).join("") || '<option value="">No saved mission sheets</option>';
    const selectedMission = () => {
      const option = missionSelect.selectedOptions[0];
      return { identity: missionSelect.value, title: option?.dataset?.title || option?.textContent || "NEXUS DCS Operation" };
    };
    const rosterHost = $("#dcRegTable", root);
    function renderRoster() {
      const team = $("#dcRegTeam", root).value;
      const seat = $("#dcRegSeat", root).value;
      const search = $("#dcRegSearch", root).value.trim().toLowerCase();
      const blue = registrationRows.filter(row => row.team === "BLUEFOR").length;
      const red = registrationRows.filter(row => row.team === "REDFOR").length;
      const pilots = registrationRows.filter(row => row.seat === "PILOT").length;
      const copilots = registrationRows.filter(row => row.seat === "COPILOT").length;
      $("#dcRegStats", root).innerHTML = [["TOTAL REGISTERED",registrationRows.length],["BLUEFOR",blue],["REDFOR",red],["PILOT / COPILOT",pilots+" / "+copilots]].map(item => '<article><span>'+item[0]+'</span><strong>'+item[1]+'</strong></article>').join("");
      const filtered = registrationRows.filter(row => (team === "ALL" || row.team === team) && (seat === "ALL" || row.seat === seat) && (!search || String(row.username || "").toLowerCase().includes(search) || String(row.user_id || "").includes(search)));
      if (!filtered.length) {
        rosterHost.innerHTML = '<div class="dc-roster-empty">' + (registrationRows.length ? "No registrations match the selected filters." : "No players have registered for this mission yet.") + '</div>';
      } else {
        rosterHost.innerHTML = '<table class="dc-roster-table"><thead><tr><th>PLAYER</th><th>TEAM</th><th>POSITION</th><th>REGISTERED</th><th></th></tr></thead><tbody>' + filtered.map(row => {
          const stamp = row.created_at ? new Date(String(row.created_at).replace(" ","T") + "Z").toLocaleString() : "—";
          return '<tr><td><strong>' + esc(row.username) + '</strong><small>' + esc(row.user_id) + '</small></td><td><span class="dc-team-pill ' + (row.team === "BLUEFOR" ? "blue" : "red") + '">' + esc(row.team) + '</span></td><td>' + esc(row.seat) + '</td><td>' + esc(stamp) + '</td><td><button class="dc-remove-signup" data-remove-user="' + esc(row.user_id) + '">Remove</button></td></tr>';
        }).join("") + '</tbody></table>';
      }
      $("#dcRegFoot", root).textContent = filtered.length + " of " + registrationRows.length + " registrations shown · Refresh to retrieve the latest Discord sign-ups.";
    }
    async function loadRoster() {
      const mission = selectedMission();
      if (!mission.identity) { registrationRows = []; renderRoster(); $("#dcRegFoot", root).textContent = "Save a mission information sheet in Before Flight to manage its registrations."; return; }
      rosterHost.innerHTML = '<div class="dc-roster-empty">Loading registrations…</div>';
      try {
        const query = "?mission=" + encodeURIComponent(mission.identity) + "&title=" + encodeURIComponent(mission.title);
        const data = await request("/api/discord/registrations" + query, null, "GET");
        registrationRows = Array.isArray(data.registrations) ? data.registrations : [];
        renderRoster();
        $("#dcRegConnectionState", root).textContent = "BACKEND CONNECTED";
      } catch (error) { rosterHost.innerHTML = '<div class="dc-roster-empty">' + esc(error.message) + '</div>'; $("#dcRegConnectionState", root).textContent = "CONNECTION REQUIRED"; }
    }
    $("#dcRegRefresh", root).addEventListener("click", loadRoster);
    missionSelect.addEventListener("change", loadRoster);
    ["dcRegSearch","dcRegTeam","dcRegSeat"].forEach(id => $("#"+id,root).addEventListener(id === "dcRegSearch" ? "input" : "change", renderRoster));
    $("#dcRegExport", root).addEventListener("click", () => {
      const rows = [["Username","Discord ID","Team","Position","Registered at"], ...registrationRows.map(row => [row.username,row.user_id,row.team,row.seat,row.created_at])];
      const csv = rows.map(row => row.map(value => '"' + String(value ?? "").replace(/"/g, '""') + '"').join(",")).join("\r\n");
      const blob = new Blob([csv], {type:"text/csv;charset=utf-8"});
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = "nexus-roster.csv"; a.click(); URL.revokeObjectURL(url);
    });
    rosterHost.addEventListener("click", async event => {
      const button = event.target.closest("[data-remove-user]");
      if (!button) return;
      const mission = selectedMission();
      if (!mission.identity || !confirm("Remove this player's registration?")) return;
      button.disabled = true;
      try {
        const data = await request("/api/discord/registrations/" + encodeURIComponent(button.dataset.removeUser), {mission:mission.identity,missionTitle:mission.title}, "DELETE");
        toast(data.message || "Registration removed.");
        await loadRoster();
      } catch (error) { button.disabled = false; toast(error.message); }
    });
    $("#dcSaveConnection", root).addEventListener("click", () => {
      setConfig({ apiBase: $("#dcApiBase", root).value.trim(), adminKey: $("#dcAdminKey", root).value });
      toast("Connection settings saved for this browser session.");
      loadRoster();
    });
    $("#dcPublishInfo", root).addEventListener("click", async () => {
      const result = $("#dcResult", root);
      result.textContent = "Preparing mission sheet…";
      try {
        const payload = window.NexusOperationsDashboard?.getPublishPayload?.();
        if (!payload) throw new Error("No saved mission information sheet found. Open Before Flight, save the sheet, then return here.");
        const data = await request("/api/discord/publish-info-sheet", payload);
        result.textContent = data.message || "Mission information sent to Discord.";
        toast("Info Sheet published.");
        if (missionSelect && payload.mission.filename) missionSelect.value = payload.mission.filename;
        await loadRoster();
      } catch (error) {
        result.textContent = error.message;
        toast(error.message);
      }
    });
    $("#dcRefreshStatus", root).addEventListener("click", async () => {
      const result = $("#dcResult", root);
      result.textContent = "Updating Discord status…";
      try {
        const status = $("#dcOperationStatus", root).value;
        const missionPayload = window.NexusOperationsDashboard?.getPublishPayload?.();
        const data = await request("/api/discord/operation-status", {
          status,
          missionTitle: missionPayload?.mission?.title || "NEXUS DCS Operation"
        });
        result.textContent = data.message || "Operation status updated.";
        toast("Operation status set to " + status + ".");
      } catch (error) {
        result.textContent = error.message;
        toast(error.message);
      }
    });
    if (getConfig().apiBase && getConfig().adminKey) loadRoster();
  }
  window.NexusDiscordControl = { mount, channels: CHANNELS };
})();
