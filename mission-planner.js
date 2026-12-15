/* =========================================
   NEXUS DCS — MISSION PLANNER v0.2.0
   Local mission planning workspace
========================================= */

(() => {
  const STORAGE_KEY = "nexusDcsPlans";

  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));

  const readPlans = () => {
    try {
      const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  };

  const writePlans = plans => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(plans));
  };

  function mount() {
    const root = document.querySelector(".page-content");
    if (!root) return;

    let waypoints = [{ name: "WP 1", altitude: "20000", speed: "350" }];
    let activePlanId = null;

    const today = new Date().toISOString().slice(0, 10);

    root.innerHTML = `
      <section class="page-heading">
        <div>
          <div class="eyebrow">MISSION DESIGN <span class="eyebrow-line"></span></div>
          <h1>Mission Planner</h1>
          <p>Design, organize and save your DCS flight operations.</p>
        </div>
        <div class="date-block">
          <span class="date-label">PLANNER STATUS</span>
          <strong>LOCAL WORKSPACE</strong>
        </div>
      </section>

      <div class="mp-layout">
        <section class="mp-main">
          <div class="mp-panel">
            <div class="mp-panel-heading">
              <div>
                <div class="eyebrow">01 / OPERATION</div>
                <h2>Mission details</h2>
              </div>
              <span class="mp-step">BASIC DATA</span>
            </div>

            <form id="mpForm">
              <div class="mp-field full">
                <label for="mpName">MISSION NAME</label>
                <input id="mpName" name="name" required maxlength="80" placeholder="e.g. Operation Iron Shield">
              </div>

              <div class="mp-field-grid">
                <div class="mp-field">
                  <label for="mpTheatre">THEATRE</label>
                  <select id="mpTheatre" name="theatre">
                    <option value="Caucasus">Caucasus</option>
                    <option value="Persian Gulf">Persian Gulf</option>
                    <option value="Syria">Syria</option>
                    <option value="Nevada">Nevada</option>
                    <option value="Marianas">Marianas</option>
                    <option value="Sinai">Sinai</option>
                    <option value="South Atlantic">South Atlantic</option>
                    <option value="Kola">Kola</option>
                    <option value="Afghanistan">Afghanistan</option>
                    <option value="Other / TBD">Other / TBD</option>
                  </select>
                </div>
                <div class="mp-field">
                  <label for="mpType">MISSION TYPE</label>
                  <select id="mpType" name="type">
                    <option value="CAP">CAP — Combat Air Patrol</option>
                    <option value="CAS">CAS — Close Air Support</option>
                    <option value="SEAD">SEAD — Suppression of Air Defences</option>
                    <option value="Strike">Strike</option>
                    <option value="Intercept">Intercept</option>
                    <option value="Escort">Escort</option>
                    <option value="Recon">Reconnaissance</option>
                    <option value="Training">Training</option>
                    <option value="Multirole">Multirole</option>
                  </select>
                </div>
                <div class="mp-field">
                  <label for="mpDate">MISSION DATE</label>
                  <input id="mpDate" name="date" type="date" value="${today}" required>
                </div>
                <div class="mp-field">
                  <label for="mpTime">START TIME</label>
                  <input id="mpTime" name="time" type="time" value="12:00" required>
                </div>
                <div class="mp-field">
                  <label for="mpCoalition">COALITION</label>
                  <select id="mpCoalition" name="coalition">
                    <option value="Blue">Blue</option>
                    <option value="Red">Red</option>
                    <option value="Mixed">Mixed / Co-op</option>
                  </select>
                </div>
                <div class="mp-field">
                  <label for="mpAircraft">PRIMARY AIRCRAFT</label>
                  <select id="mpAircraft" name="aircraft">
                    <option value="F/A-18C Hornet">F/A-18C Hornet</option>
                    <option value="F-16C Viper">F-16C Viper</option>
                    <option value="F-15E Strike Eagle">F-15E Strike Eagle</option>
                    <option value="A-10C II">A-10C II</option>
                    <option value="AH-64D Apache">AH-64D Apache</option>
                    <option value="Ka-50 Black Shark">Ka-50 Black Shark</option>
                    <option value="Other / Mixed">Other / Mixed</option>
                  </select>
                </div>
              </div>

              <div class="mp-divider"></div>

              <div class="mp-panel-heading">
                <div>
                  <div class="eyebrow">02 / FLIGHT</div>
                  <h2>Flight package</h2>
                </div>
                <span class="mp-step">PILOTS & ROUTE</span>
              </div>

              <div class="mp-field-grid">
                <div class="mp-field">
                  <label for="mpCallsign">FLIGHT CALLSIGN</label>
                  <input id="mpCallsign" name="callsign" placeholder="e.g. MAGIC">
                </div>
                <div class="mp-field">
                  <label for="mpPilots">PILOTS / FLIGHT SIZE</label>
                  <input id="mpPilots" name="pilots" placeholder="e.g. Magic 1-1, Magic 1-2">
                </div>
                <div class="mp-field full">
                  <label for="mpBase">DEPARTURE / HOME BASE</label>
                  <input id="mpBase" name="base" placeholder="e.g. Kobuleti">
                </div>
              </div>

              <div class="mp-route-heading">
                <div>
                  <h3>Route waypoints</h3>
                  <p>Add the planned route in flight order.</p>
                </div>
                <button type="button" class="mp-small-button" id="mpAddWaypoint">＋ Add waypoint</button>
              </div>
              <div id="mpWaypoints" class="mp-waypoints"></div>

              <div class="mp-divider"></div>

              <div class="mp-panel-heading">
                <div>
                  <div class="eyebrow">03 / TASKING</div>
                  <h2>Mission objectives</h2>
                </div>
              </div>

              <div class="mp-field full">
                <label for="mpObjectives">PRIMARY OBJECTIVE</label>
                <textarea id="mpObjectives" name="objectives" rows="3" placeholder="Describe the main mission objective..."></textarea>
              </div>
              <div class="mp-field full">
                <label for="mpNotes">NOTES & SPECIAL INSTRUCTIONS</label>
                <textarea id="mpNotes" name="notes" rows="3" placeholder="Threats, restrictions, coordination notes..."></textarea>
              </div>

              <div class="mp-form-actions">
                <span class="mp-local-note"><span class="status-dot muted"></span> Saved in this browser</span>
                <button type="submit" class="primary-button">Save mission plan <span>→</span></button>
              </div>
            </form>
          </div>
        </section>

        <aside class="mp-sidebar">
          <div class="mp-panel mp-library-panel">
            <div class="mp-panel-heading">
              <div>
                <div class="eyebrow">WORKSPACE</div>
                <h2>Saved plans</h2>
              </div>
              <span class="mp-count" id="mpPlanCount">00</span>
            </div>
            <div id="mpPlanList" class="mp-plan-list"></div>
          </div>

          <div class="mp-tip-panel">
            <span class="mp-tip-icon">ⓘ</span>
            <strong>Planning workspace</strong>
            <p>This planner organizes mission information. It does not create or modify a playable .miz file yet.</p>
          </div>
        </aside>
      </div>
    `;

    const form = root.querySelector("#mpForm");
    const waypointContainer = root.querySelector("#mpWaypoints");
    const planList = root.querySelector("#mpPlanList");

    function renderWaypoints() {
      waypointContainer.innerHTML = waypoints.map((point, index) => `
        <div class="mp-waypoint-row" data-index="${index}">
          <span class="mp-waypoint-number">${String(index + 1).padStart(2, "0")}</span>
          <div class="mp-field">
            <label>WAYPOINT NAME</label>
            <input data-waypoint="name" value="${escapeHtml(point.name)}" placeholder="Waypoint name">
          </div>
          <div class="mp-field">
            <label>ALTITUDE (FT)</label>
            <input data-waypoint="altitude" type="number" min="0" value="${escapeHtml(point.altitude)}" placeholder="20000">
          </div>
          <div class="mp-field">
            <label>SPEED (KTS)</label>
            <input data-waypoint="speed" type="number" min="0" value="${escapeHtml(point.speed)}" placeholder="350">
          </div>
          <button type="button" class="mp-remove-waypoint" data-remove-waypoint="${index}" aria-label="Remove waypoint" ${waypoints.length === 1 ? "disabled" : ""}>×</button>
        </div>
      `).join("");
    }

    function renderPlans() {
      const plans = readPlans();
      root.querySelector("#mpPlanCount").textContent = String(plans.length).padStart(2, "0");

      if (!plans.length) {
        planList.innerHTML = `
          <div class="mp-empty">
            <span>⌁</span>
            <strong>No saved plans</strong>
            <p>Your mission plans will appear here.</p>
          </div>`;
        return;
      }

      planList.innerHTML = plans.slice().reverse().map(plan => `
        <article class="mp-plan-item">
          <button type="button" class="mp-plan-open" data-open-plan="${escapeHtml(plan.id)}">
            <span class="mp-plan-type">${escapeHtml(plan.type)} · ${escapeHtml(plan.theatre)}</span>
            <strong>${escapeHtml(plan.name)}</strong>
            <small>${escapeHtml(plan.date || "Date TBD")} · ${escapeHtml(plan.aircraft)}</small>
          </button>
          <button type="button" class="mp-plan-export" data-export-plan="${escapeHtml(plan.id)}" aria-label="Export plan">↓</button>
          <button type="button" class="mp-plan-delete" data-delete-plan="${escapeHtml(plan.id)}" aria-label="Delete plan">×</button>
        </article>
      `).join("");
    }

    function collectForm() {
      const data = Object.fromEntries(new FormData(form).entries());
      return {
        ...data,
        waypoints: waypoints.map(point => ({ ...point })),
        id: activePlanId || (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())),
        updatedAt: new Date().toISOString()
      };
    }

    function loadPlan(id) {
      const plan = readPlans().find(item => item.id === id);
      if (!plan) return;

      activePlanId = plan.id;
      Object.entries(plan).forEach(([key, value]) => {
        const field = form.elements.namedItem(key);
        if (field && typeof value === "string") field.value = value;
      });
      waypoints = Array.isArray(plan.waypoints) && plan.waypoints.length
        ? plan.waypoints.map(point => ({
            name: point.name || "",
            altitude: point.altitude || "",
            speed: point.speed || ""
          }))
        : [{ name: "WP 1", altitude: "20000", speed: "350" }];
      renderWaypoints();
      form.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    root.querySelector("#mpAddWaypoint").addEventListener("click", () => {
      waypoints.push({
        name: "WP " + (waypoints.length + 1),
        altitude: "20000",
        speed: "350"
      });
      renderWaypoints();
    });

    waypointContainer.addEventListener("input", event => {
      const field = event.target.dataset.waypoint;
      if (!field) return;
      const row = event.target.closest("[data-index]");
      if (!row) return;
      waypoints[Number(row.dataset.index)][field] = event.target.value;
    });

    waypointContainer.addEventListener("click", event => {
      const button = event.target.closest("[data-remove-waypoint]");
      if (!button || waypoints.length <= 1) return;
      waypoints.splice(Number(button.dataset.removeWaypoint), 1);
      renderWaypoints();
    });

    form.addEventListener("submit", event => {
      event.preventDefault();
      const plan = collectForm();
      if (!plan.name.trim()) return;

      const plans = readPlans();
      const existing = plans.findIndex(item => item.id === plan.id);
      if (existing >= 0) plans[existing] = plan;
      else plans.push(plan);

      writePlans(plans);
      activePlanId = plan.id;
      renderPlans();
      showNotice("Mission plan saved");
    });

    planList.addEventListener("click", event => {
      const openButton = event.target.closest("[data-open-plan]");
      const exportButton = event.target.closest("[data-export-plan]");
      const deleteButton = event.target.closest("[data-delete-plan]");

      if (openButton) loadPlan(openButton.dataset.openPlan);

      if (exportButton) {
        const plan = readPlans().find(item => item.id === exportButton.dataset.exportPlan);
        if (plan) {
          const blob = new Blob([JSON.stringify(plan, null, 2)], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = (plan.name || "nexus-mission-plan").toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".json";
          document.body.appendChild(link);
          link.click();
          link.remove();
          URL.revokeObjectURL(url);
          showNotice("Mission plan exported");
        }
      }

      if (deleteButton) {
        const id = deleteButton.dataset.deletePlan;
        writePlans(readPlans().filter(plan => plan.id !== id));
        if (activePlanId === id) activePlanId = null;
        renderPlans();
        showNotice("Mission plan deleted");
      }
    });

    function showNotice(message) {
      const toast = document.getElementById("toast");
      if (!toast) return;
      toast.textContent = message;
      toast.classList.add("show");
      clearTimeout(window.nexusPlannerToastTimer);
      window.nexusPlannerToastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
    }

    renderWaypoints();
    renderPlans();
  }

  window.NexusMissionPlanner = { mount };
})();
