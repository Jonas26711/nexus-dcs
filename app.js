
/* =========================================
   NEXUS DCS
   Application Core v0.1.0
========================================= */

document.addEventListener("DOMContentLoaded", () => {

  // ELEMENTS
  const sidebar = document.getElementById("sidebar");
  const mobileMenu = document.getElementById("mobileMenu");
  const breadcrumbCurrent = document.getElementById("breadcrumbCurrent");
  const pageTitle = document.getElementById("pageTitle");
  const pageSubtitle = document.getElementById("pageSubtitle");
  const currentDate = document.getElementById("currentDate");
  const toast = document.getElementById("toast");

  // PAGE CONFIGURATION
  const pages = {
    main: {
      title: "Main",
      subtitle: "Your central operations workspace."
    },
    preflight: {
      title: "Before Flight",
      subtitle: "Prepare the mission and publish its information sheet."
    },
    inflight: {
      title: "In Flight",
      subtitle: "Live mission coordination."
    },
    postflight: {
      title: "After Flight",
      subtitle: "Debrief and mission review."
    },
    missions: {
      title: "Mission Control",
      subtitle: "Manage and organize your DCS missions."
    },
    planner: {
      title: "Mission Planner",
      subtitle: "Build flight plans and coordinate mission routes."
    },
    briefings: {
      title: "Briefing Generator",
      subtitle: "Create structured mission briefings."
    },
    radio: {
      title: "Radio Manager",
      subtitle: "Manage mission-specific frequencies and communication channels."
    },
    files: {
      title: "File Cloud",
      subtitle: "Store and reuse mission files and operation documents."
    },
    flightmap: {
      title: "Flight Map",
      subtitle: "Live flight tracking and shared situational awareness."
    },
    pilots: {
      title: "Pilot Management",
      subtitle: "Manage your squadron and registered pilots."
    },
    operations: {
      title: "Operations Bot",
      subtitle: "Connect Discord with your NEXUS workspace."
    },
    settings: {
      title: "Settings",
      subtitle: "Configure your NEXUS DCS environment."
    },
    discord: {
      title: "Discord Control",
      subtitle: "Publish mission information and manage Discord operations."
    }
  };

  // DATE
  function updateDate() {
    if (!currentDate) return;

    const now = new Date();

    currentDate.textContent = new Intl.DateTimeFormat("en-GB", {
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: "numeric"
    }).format(now);
  }

  updateDate();

  // TOAST NOTIFICATIONS
  let toastTimeout;

  function showToast(message) {
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(toastTimeout);

    toastTimeout = setTimeout(() => {
      toast.classList.remove("show");
    }, 2800);
  }

  // PAGE CONTENT / NAVIGATION
  const pageContent = document.querySelector(".page-content");
  const overviewMarkup = pageContent ? pageContent.innerHTML : "";
  let currentView = "main";

  function navigateTo(view) {
    const page = pages[view];

    if (!page) return;

    document.querySelectorAll(".nav-item").forEach(button => {
      button.classList.toggle("active", button.dataset.view === view);
    });

    if (breadcrumbCurrent) {
      breadcrumbCurrent.textContent =
        view === "main" ? "Main" : page.title;
    }

    if (pageTitle) pageTitle.textContent = page.title;
    if (pageSubtitle) pageSubtitle.textContent = page.subtitle;

    sidebar?.classList.remove("open");

    if (["main", "preflight", "inflight", "postflight"].includes(view)) {
      if (window.NexusOperationsDashboard && typeof window.NexusOperationsDashboard.mount === "function") {
        window.NexusOperationsDashboard.mount(view);
      } else if (pageContent) {
        pageContent.innerHTML = '<section class="page-heading"><div><div class="eyebrow">OPERATIONS</div><h1>NEXUS DCS</h1><p>The operations dashboard could not be loaded.</p></div></section>';
        showToast("Operations dashboard could not be loaded. Check operations-dashboard.js.");
      }
    } else if (view === "missions") {
      if (window.NexusMissionControl &&
          typeof window.NexusMissionControl.mount === "function") {
        window.NexusMissionControl.mount();
      } else if (pageContent) {
        pageContent.innerHTML = `
          <section class="page-heading">
            <div>
              <div class="eyebrow">MISSION DATABASE</div>
              <h1>Mission Control</h1>
              <p>The mission importer could not be loaded.</p>
            </div>
          </section>
        `;
        showToast("Mission importer could not be loaded. Check the script files.");
      }
    } else if (view === "planner") {
      if (window.NexusMissionPlanner && typeof window.NexusMissionPlanner.mount === "function") {
        window.NexusMissionPlanner.mount();
      } else if (pageContent) {
        pageContent.innerHTML = '<section class="page-heading"><div><div class="eyebrow">MISSION DESIGN</div><h1>Mission Planner</h1><p>The planner could not be loaded.</p></div></section>';
        showToast("Mission Planner could not be loaded. Check the script files.");
      }
    } else if (view === "radio") {
      if (window.NexusRadioManager && typeof window.NexusRadioManager.mount === "function") {
        window.NexusRadioManager.mount();
      } else { showToast("Radio Manager could not be loaded."); }
    } else if (view === "files") {
      if (window.NexusFileCloud && typeof window.NexusFileCloud.mount === "function") {
        window.NexusFileCloud.mount();
      } else { showToast("File Cloud could not be loaded."); }
    } else if (view === "discord") {
      if (window.NexusDiscordControl && typeof window.NexusDiscordControl.mount === "function") {
        window.NexusDiscordControl.mount();
      } else { showToast("Discord Control could not be loaded."); }
    } else {
      if (currentView !== "overview") {
        if (pageContent) pageContent.innerHTML = overviewMarkup;
      }

      if (view !== "overview") {
        showToast(`${page.title} — Module not implemented yet`);
      }
    }

    currentView = view;

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  // SIDEBAR NAVIGATION
  document.querySelectorAll("[data-view]").forEach(button => {
    button.addEventListener("click", () => {
      navigateTo(button.dataset.view);
    });
  });

  // QUICK ACCESS / MODULE CARDS
  document.querySelectorAll("[data-open-view]").forEach(button => {
    button.addEventListener("click", () => {
      navigateTo(button.dataset.openView);
    });
  });

  // MOBILE MENU
  if (mobileMenu && sidebar) {
    mobileMenu.addEventListener("click", () => {
      sidebar.classList.toggle("open");
    });
  }

  // CLOSE SIDEBAR WHEN CLICKING OUTSIDE
  document.addEventListener("click", event => {
    if (
      window.innerWidth <= 760 &&
      sidebar &&
      mobileMenu &&
      !sidebar.contains(event.target) &&
      !mobileMenu.contains(event.target)
    ) {
      sidebar.classList.remove("open");
    }
  });

  // INITIAL STATE
  navigateTo("main");

  console.log("NEXUS DCS v0.1.0 initialized.");

});
