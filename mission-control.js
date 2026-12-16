
/* =========================================
   NEXUS DCS
   Mission Control Importer v0.2.0
========================================= */

(() => {
  const state = {
    missions: [],
    activeMission: null
  };

  const $ = (selector) => document.querySelector(selector);

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  /* LUA PARSER */

  function tokenize(source) {
    const tokens = [];
    let i = 0;

    while (i < source.length) {
      const char = source[i];

      if (/\s/.test(char)) {
        i++;
        continue;
      }

      if (source.startsWith("--", i)) {
        const end = source.indexOf("\n", i);
        i = end === -1 ? source.length : end + 1;
        continue;
      }

      if (char === '"' || char === "'") {
        const quote = char;
        i++;

        let value = "";

        while (i < source.length && source[i] !== quote) {
          if (source[i] === "\\" && i + 1 < source.length) {
            i++;

            const escaped = {
              n: "\n",
              r: "\r",
              t: "\t"
            };

            value += escaped[source[i]] ?? source[i];
            i++;
          } else {
            value += source[i++];
          }
        }

        i++;

        tokens.push({
          type: "string",
          value
        });

        continue;
      }

      const number = source.slice(i).match(
        /^-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/
      );

      if (number) {
        tokens.push({
          type: "number",
          value: Number(number[0])
        });

        i += number[0].length;
        continue;
      }

      const identifier = source.slice(i).match(
        /^[A-Za-z_][A-Za-z0-9_]*/
      );

      if (identifier) {
        tokens.push({
          type: "identifier",
          value: identifier[0]
        });

        i += identifier[0].length;
        continue;
      }

      if ("{}[]=,;.".includes(char)) {
        tokens.push({
          type: char,
          value: char
        });

        i++;
        continue;
      }

      i++;
    }

    return tokens;
  }

  function parseLua(source) {
    const tokens = tokenize(source);
    let position = tokens.findIndex(token => token.type === "{");

    if (position === -1) {
      throw new Error("No mission data table found.");
    }

    function peek() {
      return tokens[position];
    }

    function take() {
      return tokens[position++];
    }

    function expect(type) {
      const token = take();

      if (!token || token.type !== type) {
        throw new Error("Invalid mission table structure.");
      }

      return token;
    }

    function parseValue() {
      const token = peek();

      if (!token) return null;

      if (token.type === "{") {
        return parseTable();
      }

      if (token.type === "string" ||
          token.type === "number") {
        take();
        return token.value;
      }

      if (token.type === "identifier") {
        take();

        if (token.value === "true") return true;
        if (token.value === "false") return false;
        if (token.value === "nil") return null;

        return token.value;
      }

      throw new Error("Unsupported value in mission data.");
    }

    function parseTable() {
      expect("{");

      const result = {};
      let arrayIndex = 1;

      while (peek() && peek().type !== "}") {
        let key;
        let value;

        if (peek().type === "[") {
          take();

          const keyToken = take();

          if (!keyToken) {
            throw new Error("Invalid table key.");
          }

          key = keyToken.value;

          expect("]");
          expect("=");

          value = parseValue();
        }

        else if (
          peek().type === "identifier" &&
          tokens[position + 1]?.type === "="
        ) {
          key = take().value;
          take();

          value = parseValue();
        }

        else {
          key = arrayIndex++;
          value = parseValue();
        }

        result[key] = value;

        if (
          peek()?.type === "," ||
          peek()?.type === ";"
        ) {
          take();
        }

        else if (peek()?.type !== "}") {
          throw new Error("Expected comma in mission table.");
        }
      }

      expect("}");

      return result;
    }

    return parseTable();
  }

  /* MISSION ANALYSIS */

  function getValues(object) {
    if (!object || typeof object !== "object") {
      return [];
    }

    return Object.values(object).filter(
      value => value && typeof value === "object"
    );
  }

  function findGroups(object, result = [], depth = 0, coalition = "Unknown", category = "") {
    if (!object || typeof object !== "object" || depth > 18) return result;
    for (const [key, value] of Object.entries(object)) {
      if (!value || typeof value !== "object") continue;
      const nextCoalition = /^(blue|red|neutrals)$/i.test(key) ? key : coalition;
      const nextCategory = /^(plane|helicopter|vehicle|ship|static)$/i.test(key) ? key : category;
      if (value.units && typeof value.units === "object" && (value.name || value.groupId)) {
        result.push({ ...value, category: nextCategory || key, coalition: nextCoalition });
      } else {
        findGroups(value, result, depth + 1, nextCoalition, nextCategory);
      }
    }
    return result;
  }
  function analyseMission(data, filename) {
    const mission = data.mission || data;

    const groups = findGroups(
      mission.coalition || {}
    );

    const units = groups.flatMap(group =>
      getValues(group.units)
    );

    const aircraftGroups = groups.filter(group =>
      /plane|helicopter/i.test(group.category)
    );

    const aircraft = aircraftGroups.flatMap(group =>
      getValues(group.units)
    );

    const date = mission.date || {};
    const weather = mission.weather || {};

    const seconds = Number(mission.start_time);

    let startTime = "Not available";

    if (Number.isFinite(seconds)) {
      const hours = Math.floor(seconds / 3600);
      const minutes = Math.floor((seconds % 3600) / 60);

      startTime =
        String(hours).padStart(2, "0") + ":" +
        String(minutes).padStart(2, "0");
    }

    return {
      id: Date.now() + Math.random(),
      name: filename.replace(/\.miz$/i, "").replace(/[_-]/g, " "),
      filename,

      theatre: mission.theatre || "Unknown",

      date: date.Year
        ? `${date.Year}-${String(date.Month).padStart(2, "0")}-${String(date.Day).padStart(2, "0")}`
        : "Not specified",

      startTime,

      groupCount: groups.length,
      unitCount: units.length,
      aircraftCount: aircraft.length,

      aircraftTypes: [
        ...new Set(
          aircraft.map(unit => unit.type).filter(Boolean)
        )
      ],

      groups: groups.map(group => {
        const groupUnits = getValues(group.units).map(unit => ({
          name: unit.name || "Unit",
          type: unit.type || "Unknown",
          skill: unit.skill || "",
          x: Number.isFinite(Number(unit.x)) ? Number(unit.x) : null,
          y: Number.isFinite(Number(unit.y)) ? Number(unit.y) : null,
          payloadConfigured: !!unit.payload,
          payloadStations: unit.payload?.pylons && typeof unit.payload.pylons === "object" ? Object.keys(unit.payload.pylons).length : 0
        }));
        const positions = groupUnits.filter(unit => Number.isFinite(unit.x) && Number.isFinite(unit.y));
        return {
          name: group.name || "Unnamed group",
          category: group.category,
          coalition: group.coalition || "Unknown",
          isBase: /base|airfield|airport|airbase|aerodrome/i.test(group.name || ""),
          units: groupUnits,
          x: positions.length ? positions.reduce((sum, unit) => sum + unit.x, 0) / positions.length : null,
          y: positions.length ? positions.reduce((sum, unit) => sum + unit.y, 0) / positions.length : null
        };
      }),

      weather: {
        temperature: weather.season?.temperature,
        clouds: weather.clouds?.base,
        wind: weather.wind?.atGround?.speed,
        visibility: weather.visibility?.distance
      },

      briefing:
        mission.descriptionText ||
        mission.description ||
        "",

      importedAt: new Date().toISOString()
    };
  }

  /* STORAGE */

  function saveMissions() {
    try {
      localStorage.setItem(
        "nexus-dcs-missions",
        JSON.stringify(state.missions)
      );
    } catch (error) {
      console.warn("Could not save missions.", error);
    }
  }

  function loadMissions() {
    try {
      state.missions = JSON.parse(
        localStorage.getItem("nexus-dcs-missions") || "[]"
      );
    } catch {
      state.missions = [];
    }

    state.activeMission = state.missions[0]?.id || null;
  }

  /* IMPORT */

  async function importMission(file) {
    const status = $("#mc-upload-status");

    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".miz")) {
      status.textContent = "Please select a .miz file.";
      status.className = "mc-upload-status error";
      return;
    }

    if (file.size > 100 * 1024 * 1024) {
      status.textContent = "File exceeds the 100 MB limit.";
      status.className = "mc-upload-status error";
      return;
    }

    try {
      status.textContent = "Reading mission archive...";
      status.className = "mc-upload-status";

      if (!window.JSZip) {
        throw new Error("JSZip could not be loaded.");
      }

      const archive = await JSZip.loadAsync(file);

      const missionFile =
        archive.file(/^mission$/i)[0];

      if (!missionFile) {
        throw new Error("No mission file found inside the archive.");
      }

      const source = await missionFile.async("string");

      status.textContent = "Analysing mission data...";

      const parsed = parseLua(source);
      const mission = analyseMission(parsed, file.name);

      state.missions = state.missions.filter(
        item => item.filename !== file.name
      );

      state.missions.unshift(mission);
      state.activeMission = mission.id;

      saveMissions();
      render();

      status.textContent = "Mission imported successfully.";
      status.className = "mc-upload-status success";

    } catch (error) {
      console.error(error);

      status.textContent =
        error.message || "Mission import failed.";

      status.className = "mc-upload-status error";
    }
  }

  /* DISPLAY */

  function render() {
    const list = $("#mission-list");
    const detail = $("#mission-detail");

    if (!list || !detail) return;

    $("#mc-total-count").textContent =
      String(state.missions.length).padStart(2, "0");

    $("#mc-list-count").textContent =
      String(state.missions.length).padStart(2, "0");

    const navCount = document.querySelector(
      '[data-view="missions"] .nav-count'
    );

    if (navCount) {
      navCount.textContent =
        String(state.missions.length).padStart(2, "0");
    }

    if (!state.missions.length) {
      list.innerHTML = `
        <div class="mc-empty">
          <div class="mc-empty-icon">⌖</div>
          <strong>No missions imported</strong>
          <p>Upload a DCS .miz file to get started.</p>
        </div>
      `;

      detail.innerHTML = `
        <div class="mc-detail-empty">
          <div class="mc-empty-icon">▤</div>
          <strong>Select an imported mission</strong>
          <p>Mission information will appear here.</p>
        </div>
      `;

      return;
    }

    list.innerHTML = state.missions.map(mission => `
      <button class="mc-mission-row ${
        mission.id === state.activeMission ? "selected" : ""
      }" data-id="${mission.id}">
        <span class="mc-row-icon">⌖</span>
        <span class="mc-row-main">
          <strong>${escapeHTML(mission.name)}</strong>
          <small>${escapeHTML(mission.theatre)}</small>
        </span>
        <span class="mc-row-meta">${mission.groupCount} groups</span>
      </button>
    `).join("");

    list.querySelectorAll("[data-id]").forEach(button => {
      button.addEventListener("click", () => {
        state.activeMission = Number(button.dataset.id);
        render();
      });
    });

    renderDetail(detail);
  }

  function renderDetail(host) {
    const mission = state.missions.find(
      item => item.id === state.activeMission
    );

    if (!mission) return;

    const aircraft = mission.aircraftTypes.length
      ? mission.aircraftTypes.map(type =>
          `<span class="mc-chip">${escapeHTML(type)}</span>`
        ).join("")
      : `<span class="mc-muted">No aircraft identified</span>`;

    const groups = mission.groups.length
      ? mission.groups.map(group => `
          <div class="mc-group-row">
            <div>
              <strong>${escapeHTML(group.name)}</strong>
              <small>${escapeHTML(group.category)}</small>
            </div>
            <span>${group.units.length} units</span>
          </div>
        `).join("")
      : `<span class="mc-muted">No groups found.</span>`;

    host.innerHTML = `
      <div class="mc-detail-header">
        <div>
          <div class="mc-eyebrow">IMPORTED MISSION</div>
          <h2>${escapeHTML(mission.name)}</h2>
          <p>${escapeHTML(mission.filename)}</p>
        </div>
        <button class="mc-delete" id="deleteMission">Remove</button>
      </div>

      <div class="mc-metric-grid">
        <div><small>THEATRE</small><strong>${escapeHTML(mission.theatre)}</strong></div>
        <div><small>MISSION DATE</small><strong>${escapeHTML(mission.date)}</strong></div>
        <div><small>START TIME</small><strong>${escapeHTML(mission.startTime)}</strong></div>
        <div><small>GROUPS</small><strong>${mission.groupCount}</strong></div>
        <div><small>UNITS</small><strong>${mission.unitCount}</strong></div>
        <div><small>AIRCRAFT</small><strong>${mission.aircraftCount}</strong></div>
      </div>

      <section class="mc-detail-section">
        <div class="mc-section-title">AIRCRAFT TYPES</div>
        <div class="mc-chips">${aircraft}</div>
      </section>

      <section class="mc-detail-section">
        <div class="mc-section-title">FORCE STRUCTURE</div>
        <div class="mc-group-list">${groups}</div>
      </section>

      <section class="mc-detail-section">
        <div class="mc-section-title">WEATHER</div>
        <div class="mc-weather">
          ${weatherRow("Temperature", mission.weather.temperature, "°C")}
          ${weatherRow("Cloud base", mission.weather.clouds, "m")}
          ${weatherRow("Surface wind", mission.weather.wind, "m/s")}
          ${weatherRow("Visibility", mission.weather.visibility, "m")}
        </div>
      </section>

      <section class="mc-detail-section">
        <div class="mc-section-title">MISSION BRIEFING</div>
        <div class="mc-briefing">
          ${
            mission.briefing
              ? escapeHTML(mission.briefing).replace(/\n/g, "<br>")
              : "No briefing text found."
          }
        </div>
      </section>

      <div class="mc-import-note">
        Stored locally in this browser.
      </div>
    `;

    $("#deleteMission").addEventListener("click", () => {
      if (!window.confirm("Remove this mission from the library?")) return;
      state.missions = state.missions.filter(
        item => item.id !== mission.id
      );

      state.activeMission =
        state.missions[0]?.id || null;

      saveMissions();
      render();
    });
  }

  function weatherRow(label, value, unit) {
    if (value == null) return "";

    return `
      <div>
        <small>${label}</small>
        <strong>${escapeHTML(value)} ${unit}</strong>
      </div>
    `;
  }

  /* MOUNT */

  function mount() {
    const page = document.querySelector(".page-content");

    page.innerHTML = `
      <section class="page-heading mc-page-heading">
        <div>
          <div class="eyebrow">MISSION DATABASE</div>
          <h1>Mission Control</h1>
          <p>Import and inspect DCS mission files.</p>
        </div>

        <div class="mc-total">
          <strong id="mc-total-count">00</strong>
          <span>IMPORTED MISSIONS</span>
        </div>
      </section>

      <section class="mc-upload-panel">
        <div class="mc-upload-copy">
          <div class="mc-eyebrow">LOCAL MISSION IMPORTER</div>
          <h2>Import a DCS mission</h2>
          <p>Select a .miz file. NEXUS will analyse it in your browser.</p>
        </div>

        <label class="mc-upload-button" for="mc-file-input">
          ＋ Choose .miz file
        </label>

        <input id="mc-file-input" type="file" accept=".miz" hidden>

        <div id="mc-upload-status" class="mc-upload-status">
          Files are analysed locally. They are not sent to a server.
        </div>
      </section>

      <div class="mc-workspace">
        <section class="mc-list-panel">
          <div class="mc-panel-heading">
            <div>
              <div class="mc-eyebrow">LIBRARY</div>
              <h2>Imported missions</h2>
            </div>
            <span id="mc-list-count">00</span>
          </div>

          <div id="mission-list"></div>
        </section>

        <section class="mc-detail-panel" id="mission-detail"></section>
      </div>

      <div class="mc-footer-note">
        NEXUS DCS · MISSION IMPORTER · LOCAL BROWSER STORAGE
      </div>
    `;

    $("#mc-file-input").addEventListener("change", event => {
      importMission(event.target.files[0]);
    });

    loadMissions();
    render();
  }

  async function importFile(file) {
    if (!file || !file.name.toLowerCase().endsWith(".miz")) throw new Error("Please select a .miz file.");
    if (file.size > 100 * 1024 * 1024) throw new Error("File exceeds the 100 MB limit.");
    if (!window.JSZip) throw new Error("JSZip could not be loaded.");
    const archive = await JSZip.loadAsync(file);
    const missionFile = archive.file(/^mission$/i)[0];
    if (!missionFile) throw new Error("No mission file found inside the archive.");
    const parsed = parseLua(await missionFile.async("string"));
    const mission = analyseMission(parsed, file.name);
    const frequencyEntry = archive.file("NEXUS/frequencies.json");
    const sheetEntry = archive.file("NEXUS/mission-sheet.json");
    mission.nexusFrequencies = frequencyEntry ? JSON.parse(await frequencyEntry.async("string")) : [];
    mission.nexusSheet = sheetEntry ? JSON.parse(await sheetEntry.async("string")) : null;
    if (mission.nexusSheet?.mapImagePath && window.NexusFileCloud) {
      const mapEntry = archive.file(mission.nexusSheet.mapImagePath);
      if (mapEntry) {
        const mapBlob = await mapEntry.async("blob");
        const ext = (mission.nexusSheet.mapImagePath.match(/\.[a-z0-9]+$/i) || [".png"])[0];
        const mapFile = new File([mapBlob], "Map_" + file.name.replace(/\.miz$/i, "") + ext, {type: mapBlob.type || "image/png"});
        const savedMap = await window.NexusFileCloud.addFile(mapFile);
        mission.nexusSheet.mapImageFileId = savedMap.id;
      }
    }
    loadMissions();
    state.missions = state.missions.filter(item => item.filename !== file.name);
    state.missions.unshift(mission);
    state.activeMission = mission.id;
    saveMissions();
    return mission;
  }

  window.NexusMissionControl = { mount, importFile };

})();
