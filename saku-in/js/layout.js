/* ==========================================================
   Saku-in — App shell: sidebar, topbar, notifications,
   theme toggle, logout and global "Add Transaction" action
   ========================================================== */
const Layout = (() => {
  const NAV_MAIN = [
    {
      id: "dashboard",
      label: "Dashboard",
      icon: "layout-dashboard",
      href: "dashboard.html",
    },
    {
      id: "transactions",
      label: "Transactions",
      icon: "arrow-left-right",
      href: "transactions.html",
    },
    {
      id: "analytics",
      label: "Analytics & Reports",
      icon: "pie-chart",
      href: "analytics.html",
    },
    {
      id: "budget",
      label: "Budget & Savings",
      icon: "target",
      href: "budget-goals.html",
    },
  ];
  const NAV_ACCOUNT = [
    { id: "profile", label: "Profile", icon: "user", href: "profile.html" },
    {
      id: "settings",
      label: "Settings",
      icon: "settings",
      href: "settings.html",
    },
  ];
  const TITLES = {
    dashboard: "Dashboard",
    transactions: "Transactions",
    analytics: "Analytics & Reports",
    budget: "Budget & Savings",
    profile: "Profile",
    settings: "Settings",
  };

  let page = "";
  let user = null;
  let tabletExpanded = false;

  const navItem = (n) => `
    <a href="${n.href}" class="nav-item ${n.id === page ? "active" : ""}" ${n.id === page ? 'aria-current="page"' : ""} data-tip="${n.label}">
      <i data-lucide="${n.icon}"></i><span class="nav-text">${n.label}</span>
    </a>`;

  function renderSidebar() {
    const sb = document.getElementById("sidebar");
    sb.innerHTML = `
      <div class="sidebar-head">
        <a href="dashboard.html" class="brand" aria-label="Saku-in Dashboard">
          <span class="brand-logo">${Utils.LOGO_SVG}</span>
          <span class="brand-text">Saku-in</span>
        </a>
        <button class="sidebar-toggle" id="sidebarCollapse" aria-label="Perkecil sidebar" data-tip="Perbesar sidebar"><i data-lucide="panel-left-close"></i></button>
        <button class="icon-btn sidebar-close" id="sidebarClose" aria-label="Tutup menu"><i data-lucide="x"></i></button>
      </div>
      <nav class="sidebar-nav" aria-label="Navigasi utama">
        <span class="nav-label">Menu</span>
        ${NAV_MAIN.map(navItem).join("")}
        <div class="nav-divider"></div>
        <span class="nav-label">Account</span>
        ${NAV_ACCOUNT.map(navItem).join("")}
      </nav>
      <div class="sidebar-foot">
        <a href="profile.html" class="sidebar-user" id="sidebarUser" data-tip="Profile"></a>
        <button class="btn-logout" id="logoutBtn" data-tip="Logout"><i data-lucide="log-out"></i><span class="nav-text">Logout</span></button>
      </div>`;
  }

  function renderTopbar() {
    const tb = document.getElementById("topbar");
    tb.innerHTML = `
      <div class="topbar-left">
        <button class="icon-btn hamburger" id="hamburger" aria-label="Buka menu"><i data-lucide="menu"></i></button>
        <div class="topbar-title">
          <span class="crumb">Saku-in <i data-lucide="chevron-right"></i> ${TITLES[page] || ""}</span>
          <span class="today">${Utils.fmtDateLong(new Date())}</span>
        </div>
      </div>
      <div class="topbar-right">
        <button class="btn btn-primary btn-sm topbar-add" data-action="add-tx"><i data-lucide="plus"></i><span>Add Transaction</span></button>
        <button class="icon-btn" id="themeToggle" aria-label="Ganti tema"></button>
        <div class="notif-wrap">
          <button class="icon-btn" id="notifBtn" aria-label="Notifikasi" aria-expanded="false"><i data-lucide="bell"></i><span class="notif-badge" id="notifBadge" hidden>0</span></button>
          <div class="notif-panel" id="notifPanel" hidden>
            <div class="notif-head">
              <div><h4>Notifications</h4><span id="notifCount"></span></div>
              <button class="link-btn" id="notifReadAll">Mark all as read</button>
            </div>
            <div class="notif-list" id="notifList"></div>
            <div class="notif-foot"><button class="link-btn" id="notifClear"><i data-lucide="trash-2"></i>Clear all</button><a class="link-btn" href="settings.html#notifications"><i data-lucide="sliders-horizontal"></i>Preferences</a></div>
          </div>
        </div>
        <a href="profile.html" class="topbar-user" id="topbarUser" aria-label="Profile"></a>
      </div>`;
  }

  function refreshUser() {
    user = Store.currentUser() || user;
    if (!user) return;
    document.getElementById("sidebarUser").innerHTML = `${UI.avatar(user, "sm")}
      <span class="sidebar-user-info"><strong>${Utils.esc(user.name)}</strong><small>${Utils.esc(user.email)}</small></span>`;
    document.getElementById("topbarUser").innerHTML = UI.avatar(user, "sm");
  }

  function refreshThemeIcon() {
    const dark = document.documentElement.getAttribute("data-theme") === "dark";
    const btn = document.getElementById("themeToggle");
    btn.innerHTML = `<i data-lucide="${dark ? "sun" : "moon"}"></i>`;
    btn.setAttribute("aria-label", dark ? "Mode terang" : "Mode gelap");
    UI.icons();
  }

  /* ---------------- notifications ---------------- */
  const NOTIF_COLORS = {
    info: "var(--accent)",
    success: "var(--success)",
    warning: "var(--warning)",
    danger: "var(--danger)",
  };

  function renderNotifications() {
    const list = Store.getData().notifications;
    const unread = list.filter((n) => !n.read).length;
    const badge = document.getElementById("notifBadge");
    badge.hidden = !unread;
    badge.textContent = unread > 9 ? "9+" : unread;
    document.getElementById("notifCount").textContent = unread
      ? `${unread} belum dibaca`
      : "Semua sudah dibaca";
    document.getElementById("notifList").innerHTML = list.length
      ? list
          .map(
            (n) => `
        <button class="notif-item ${n.read ? "" : "unread"}" data-id="${n.id}">
          <span class="notif-icon" style="--c:${NOTIF_COLORS[n.type] || NOTIF_COLORS.info}"><i data-lucide="${Utils.esc(n.icon || "bell")}"></i></span>
          <span class="notif-body"><span class="notif-msg">${Utils.esc(n.message)}</span><span class="notif-time">${Utils.relTime(n.time)}</span></span>
          ${n.read ? "" : '<span class="notif-dot" aria-label="Belum dibaca"></span>'}
        </button>`,
          )
          .join("")
      : UI.empty(
          "bell-off",
          "Belum ada notifikasi",
          "Notifikasi budget, goal, dan laporan akan muncul di sini.",
        );
    UI.icons();
  }

  function bindNotifications() {
    const btn = document.getElementById("notifBtn");
    const panel = document.getElementById("notifPanel");
    const toggle = (open) => {
      panel.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
      if (open) renderNotifications();
    };
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggle(panel.hidden);
    });
    document.addEventListener("click", (e) => {
      if (!panel.hidden && !e.target.closest(".notif-wrap")) toggle(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !panel.hidden) toggle(false);
    });

    document.getElementById("notifList").addEventListener("click", (e) => {
      const item = e.target.closest(".notif-item");
      if (!item) return;
      Store.update(
        (d) => {
          const n = d.notifications.find((x) => x.id === item.dataset.id);
          if (n) n.read = !n.read;
        },
        { silent: true },
      );
      renderNotifications();
    });
    document.getElementById("notifReadAll").addEventListener("click", () => {
      Store.update(
        (d) =>
          d.notifications.forEach((n) => {
            n.read = true;
          }),
        { silent: true },
      );
      renderNotifications();
    });
    document.getElementById("notifClear").addEventListener("click", () => {
      Store.update(
        (d) => {
          d.notifications = [];
        },
        { silent: true },
      );
      renderNotifications();
      UI.toast("Notifications cleared.", "info");
    });
  }

  /* ---------------- sidebar modes ---------------- */
  function applySidebarMode() {
    const w = window.innerWidth;
    const body = document.body;
    if (w < 768) {
      body.classList.remove("sb-mini");
    } else if (w < 1200) {
      body.classList.toggle("sb-mini", !tabletExpanded);
      closeDrawer();
    } else {
      body.classList.toggle(
        "sb-mini",
        !!Store.getData().settings.sidebarCollapsed,
      );
      closeDrawer();
    }
    const toggle = document.querySelector("#sidebarCollapse");
    if (toggle) {
      const mini = body.classList.contains("sb-mini");
      toggle.innerHTML = `<i data-lucide="${mini ? "panel-left-open" : "panel-left-close"}"></i>`;
      toggle.setAttribute(
        "aria-label",
        mini ? "Perbesar sidebar" : "Perkecil sidebar",
      );
      toggle.setAttribute("aria-expanded", String(!mini));
      UI.icons();
    }
  }

  function openDrawer() {
    document.getElementById("sidebar").classList.add("open");
    document.getElementById("sidebarOverlay").classList.add("show");
    document.body.classList.add("drawer-open");
  }

  function closeDrawer() {
    const sb = document.getElementById("sidebar");
    if (!sb) return;
    sb.classList.remove("open");
    document.getElementById("sidebarOverlay").classList.remove("show");
    document.body.classList.remove("drawer-open");
  }

  function bindSidebar() {
    document.getElementById("hamburger").addEventListener("click", openDrawer);
    document
      .getElementById("sidebarClose")
      .addEventListener("click", closeDrawer);
    document
      .getElementById("sidebarOverlay")
      .addEventListener("click", closeDrawer);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeDrawer();
    });
    document.getElementById("sidebarCollapse").addEventListener("click", () => {
      if (window.innerWidth < 1200) {
        tabletExpanded = !tabletExpanded;
      } else {
        Store.update(
          (d) => {
            d.settings.sidebarCollapsed = !d.settings.sidebarCollapsed;
          },
          { silent: true },
        );
      }
      applySidebarMode();
    });
    window.addEventListener("resize", Utils.debounce(applySidebarMode, 120));
  }

  /* ---------------- logout ---------------- */
  async function confirmLogout() {
    const ok = await UI.confirm({
      title: "Logout from Saku-in?",
      message:
        "Sesi login akan diakhiri. Data akun dan transaksimu tetap tersimpan.",
      confirmText: "Logout",
      cancelText: "Cancel",
      danger: true,
      icon: "log-out",
    });
    if (ok) Auth.logout();
  }

  /* ---------------- init ---------------- */
  function init(pageId) {
    page = pageId;
    user = Auth.requireAuth();
    if (!user) return null;

    const data = Store.getData();
    Utils.currency = data.settings.currency;
    if (UI.currentThemePref() !== data.settings.theme)
      UI.applyTheme(data.settings.theme);

    renderSidebar();
    renderTopbar();
    refreshUser();
    refreshThemeIcon();
    applySidebarMode();
    bindSidebar();
    bindNotifications();

    Finance.syncNotifications();
    renderNotifications();

    document
      .getElementById("logoutBtn")
      .addEventListener("click", confirmLogout);
    document.getElementById("themeToggle").addEventListener("click", () => {
      const next =
        document.documentElement.getAttribute("data-theme") === "dark"
          ? "light"
          : "dark";
      Store.update(
        (d) => {
          d.settings.theme = next;
        },
        { silent: true },
      );
      UI.applyTheme(next);
    });

    // Global action: any [data-action="add-tx"] opens the transaction modal
    document.addEventListener("click", (e) => {
      const t = e.target.closest('[data-action="add-tx"]');
      if (t) {
        e.preventDefault();
        TxForm.open(null, { type: t.dataset.type });
      }
    });

    window.addEventListener("sakuin:data", () => {
      Utils.currency = Store.getData().settings.currency;
      Finance.syncNotifications();
      renderNotifications();
    });
    window.addEventListener("sakuin:user", refreshUser);
    window.addEventListener("sakuin:theme", refreshThemeIcon);

    // Cross-tab sync: logout or data changes in another tab
    window.addEventListener("storage", (e) => {
      if (e.key === Store.KEYS.session && !Store.getSession())
        location.replace("../login.html");
      else if (e.key && e.key.startsWith(Store.KEYS.dataPrefix))
        window.dispatchEvent(new CustomEvent("sakuin:data"));
      else if (e.key === Store.KEYS.users)
        window.dispatchEvent(new CustomEvent("sakuin:user"));
      else if (e.key === Store.KEYS.theme) UI.applyTheme(UI.currentThemePref());
    });

    UI.icons();
    UI.showFlash();
    document.body.classList.add("ready");
    return user;
  }

  return {
    init,
    renderNotifications,
    refreshUser,
    confirmLogout,
    get user() {
      return Store.currentUser() || user;
    },
  };
})();
