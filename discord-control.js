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
  async function request(path, payload) {
    const config = getConfig();
    const headers = { "Content-Type": "application/json" };
    if (config.adminKey) headers["X-NEXUS-Admin-Key"] = config.adminKey;
    const response = await fetch(apiUrl(path), {
      method: "POST", headers, body: JSON.stringify(payload || {})
    });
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
        <div class="dc-section-heading"><div><span class="dc-kicker">PLAYER WORKFLOW</span><h2>Pilot registration</h2><p>Players will register in Discord. The bot will manage team and seat selections.</p></div></div>
        <div class="dc-workflow-grid">
          <article><span>01</span><strong>Mission published</strong><p>Information sheet and frequencies are posted.</p></article>
          <article><span>02</span><strong>Registration opens</strong><p>Operation status changes to REGISTRATION.</p></article>
          <article><span>03</span><strong>Pilots sign up</strong><p>Players choose BLUEFOR or REDFOR and an available pilot seat in Discord.</p></article>
        </div>
      </section>`;
    $("#dcSaveConnection", root).addEventListener("click", () => {
      setConfig({ apiBase: $("#dcApiBase", root).value.trim(), adminKey: $("#dcAdminKey", root).value });
      toast("Connection settings saved for this browser session.");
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
  }
  window.NexusDiscordControl = { mount, channels: CHANNELS };
})();
