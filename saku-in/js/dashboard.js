/* ==========================================================
   Saku-in — Dashboard
   ========================================================== */
const Dashboard = (() => {
  let range = "30d";
  let data = null;

  function trendChip(change, goodWhenUp) {
    const v = Math.round(change * 10) / 10;
    if (!v)
      return '<span class="trend neutral"><i data-lucide="minus"></i>0%</span>';
    const up = v > 0;
    const good = up === goodWhenUp;
    return `<span class="trend ${good ? "good" : "bad"}"><i data-lucide="${up ? "trending-up" : "trending-down"}"></i>${Utils.pct(Math.abs(v), Math.abs(v) < 10 ? 1 : 0)}</span>`;
  }

  function renderStats() {
    const s = Finance.summary(data.transactions);
    const goals = data.goals || [];
    const totalGoalSaved = goals.reduce(
      (sum, g) => sum + (Number(g.current) || 0),
      0,
    );
    const totalGoalTarget = goals.reduce(
      (sum, g) => sum + (Number(g.target) || 0),
      0,
    );
    const goalRate =
      totalGoalTarget > 0
        ? Math.round((totalGoalSaved / totalGoalTarget) * 100)
        : 0;
    const availableBalance = s.balance - totalGoalSaved;

    const cards = [
      {
        label: "Total Balance",
        icon: "wallet",
        value: availableBalance,
        change: s.balanceChange,
        up: true,
        sub: "Saldo siap pakai",
        hero: true,
      },
      {
        label: "Total Income",
        icon: "arrow-down-left",
        color: "#10b981",
        value: s.income,
        change: s.incomeChange,
        up: true,
        sub: "vs bulan lalu",
      },
      {
        label: "Total Expense",
        icon: "arrow-up-right",
        color: "#ef4444",
        value: s.expense,
        change: s.expenseChange,
        up: false,
        sub: "vs bulan lalu",
      },
      {
        label: "Savings",
        icon: "piggy-bank",
        color: "#3b82f6",
        value: totalGoalSaved,
        change: goalRate,
        up: true,
        sub: `${goals.length} savings · ${goalRate}% tercapai`,
      },
    ];
    document.getElementById("statCards").innerHTML = cards
      .map(
        (c, i) => `
      <article class="stat-card ${c.hero ? "hero" : "glass"}" style="--i:${i}">
        <div class="stat-top">
          <span class="stat-icon" ${c.color ? `style="--c:${c.color}"` : ""}><i data-lucide="${c.icon}"></i></span>
          ${trendChip(c.change, c.up)}
        </div>
        <p class="stat-label">${c.label}</p>
        <h3 class="stat-value">${Utils.money(c.value)}</h3>
        <p class="stat-sub">${c.sub}</p>
      </article>`,
      )
      .join("");
  }

  function renderCashflow() {
    const end = Utils.today();
    const cfg = {
      "7d": { start: Utils.addDays(end, -6), gran: "day", type: "bar" },
      "30d": { start: Utils.addDays(end, -29), gran: "day", type: "line" },
      "3m": { start: Utils.addDays(end, -90), gran: "week", type: "line" },
      "1y": {
        start: new Date(end.getFullYear(), end.getMonth() - 11, 1),
        gran: "month",
        type: "bar",
      },
    }[range];
    const s = Finance.series(data.transactions, cfg.start, end, cfg.gran);
    const tot = Finance.totals(
      Finance.between(data.transactions, cfg.start, end),
    );
    document.getElementById("cashflowTotals").innerHTML = `
      <span class="legend-chip"><i class="dot" style="--c:#10b981"></i>Income <strong>${Utils.money(tot.income)}</strong></span>
      <span class="legend-chip"><i class="dot" style="--c:#ef4444"></i>Expense <strong>${Utils.money(tot.expense)}</strong></span>
      <span class="legend-chip"><i class="dot" style="--c:#3b82f6"></i>Net <strong class="${tot.net >= 0 ? "text-success" : "text-danger"}">${Utils.money(tot.net, { sign: true })}</strong></span>`;

    const line = cfg.type === "line";
    const ds = (label, values, color) => ({
      label,
      data: values,
      borderColor: color,
      backgroundColor: line ? UI.gradient(color) : color,
      fill: line,
      tension: 0.4,
      borderWidth: line ? 2.5 : 0,
      pointRadius: 0,
      pointHoverRadius: 5,
      pointBackgroundColor: color,
      borderRadius: 6,
      maxBarThickness: 18,
    });
    UI.chart("cashflowChart", {
      type: cfg.type,
      data: {
        labels: s.labels,
        datasets: [
          ds("Income", s.income, "#10b981"),
          ds("Expense", s.expense, "#ef4444"),
        ],
      },
      options: UI.axisOptions(),
    });
  }

  function renderDonut() {
    const now = Utils.today();
    const list = Finance.between(
      data.transactions,
      Utils.startOfMonth(now),
      Utils.endOfMonth(now),
    );
    const cats = Finance.byCategory(list, "expense");
    const total = cats.reduce((a, c) => a + c[1], 0);
    document.getElementById("breakdownPeriod").textContent =
      now.toLocaleDateString("id-ID", { month: "long", year: "numeric" });
    const box = document.getElementById("donutBox");
    const legend = document.getElementById("donutLegend");
    if (!cats.length) {
      box.hidden = true;
      legend.innerHTML = UI.empty(
        "pie-chart",
        "Belum ada pengeluaran",
        "Pengeluaran bulan ini akan tampil di sini.",
      );
      return;
    }
    box.hidden = false;
    document.getElementById("donutCenter").innerHTML =
      `<span>Total</span><strong>${Utils.compact(total)}</strong>`;
    UI.chart("expenseDonut", {
      type: "doughnut",
      data: {
        labels: cats.map((c) => c[0]),
        datasets: [
          {
            data: cats.map((c) => c[1]),
            backgroundColor: cats.map(
              (c) => Utils.catMeta("expense", c[0]).color,
            ),
            borderWidth: 0,
            hoverOffset: 6,
            borderRadius: 6,
            spacing: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "72%",
        plugins: { legend: { display: false }, tooltip: UI.tooltip() },
      },
    });
    legend.innerHTML = cats
      .map(
        ([c, v]) => `
      <li><i class="dot" style="--c:${Utils.catMeta("expense", c).color}"></i><span class="lg-name">${c}</span>
      <span class="lg-val">${Utils.money(v)}</span><span class="lg-pct">${Math.round((v / total) * 100)}%</span></li>`,
      )
      .join("");
  }

  function txRow(t) {
    return `
      <li class="tx-item">
        ${UI.catIcon(t.type, t.category)}
        <div class="tx-main"><strong>${Utils.esc(t.description)}</strong><small>${Utils.esc(t.category)} · ${Utils.fmtDate(t.date)}</small></div>
        <div class="tx-side"><strong class="${t.type === "income" ? "text-success" : "text-danger"}">${t.type === "income" ? "+" : "-"}${Utils.money(t.amount)}</strong>
        <span class="badge ${t.type}">${t.type === "income" ? "Income" : "Expense"}</span></div>
      </li>`;
  }

  function renderRecent() {
    const list = Finance.sorted(data.transactions).slice(0, 5);
    document.getElementById("recentTx").innerHTML = list.length
      ? `<ul class="tx-list">${list.map(txRow).join("")}</ul>`
      : UI.empty(
          "receipt",
          "Belum ada transaksi",
          "Tambahkan transaksi pertamamu.",
          '<button class="btn btn-primary btn-sm" data-action="add-tx"><i data-lucide="plus"></i>Add Transaction</button>',
        );
  }

  function renderBudgets() {
    const list = data.budgets
      .map((b) => Finance.budgetUsage(b, data.transactions))
      .filter((b) => b.state === "active")
      .sort((a, b) => b.pct - a.pct)
      .slice(0, 4);
    document.getElementById("budgetProgress").innerHTML = list.length
      ? list
          .map(
            (b) => `
        <div class="mini-budget">
          <div class="mb-head">${UI.catIcon("expense", b.category, "sm")}<strong>${b.category}</strong><span class="mb-pct ${b.status}">${Math.round(b.pct)}%</span></div>
          <div class="progress"><span class="progress-bar ${b.status}" style="width:${Utils.clamp(b.pct, 0, 100)}%"></span></div>
          <small class="muted">${Utils.money(b.used)} / ${Utils.money(b.limit)}</small>
        </div>`,
          )
          .join("")
      : UI.empty(
          "wallet",
          "Belum ada budget",
          "Buat budget bulanan agar pengeluaran terkontrol.",
          '<a class="btn btn-ghost btn-sm" href="budget-goals.html"><i data-lucide="plus"></i>Add Budget</a>',
        );
  }

  function renderGoals() {
    const list = data.goals.map(Finance.goalProgress);
    document.getElementById("goalsList").innerHTML = list.length
      ? list
          .map(
            (g) => `
        <div class="mini-goal">
          <div class="ring" style="--p:${Utils.clamp(g.pct, 0, 100)};--c:${g.done ? "#10b981" : "#3b82f6"}"><span>${Math.floor(g.pct)}%</span></div>
          <div class="mg-info">
            <strong><i data-lucide="${Utils.esc(g.icon || "piggy-bank")}"></i>${Utils.esc(g.name)}</strong>
            <small>${Utils.money(g.current)} / ${Utils.money(g.target)}</small>
            <small class="muted">${g.done ? "Tercapai" : g.daysLeft >= 0 ? `${g.daysLeft} hari lagi` : "Lewat deadline"}</small>
          </div>
        </div>`,
          )
          .join("")
      : UI.empty(
          "piggy-bank",
          "Belum ada tabungan",
          "Buat kantong tabunganmu.",
          '<a class="btn btn-ghost btn-sm" href="budget-goals.html#goals"><i data-lucide="plus"></i>Create Saving</a>',
        );
  }

  function render() {
    data = Store.getData();
    renderStats();
    renderCashflow();
    renderDonut();
    renderRecent();
    renderBudgets();
    renderGoals();
    UI.icons();
  }

  function greet() {
    const u = Layout.user;
    const h = new Date().getHours();
    const part =
      h < 11
        ? "Selamat pagi"
        : h < 15
          ? "Selamat siang"
          : h < 19
            ? "Selamat sore"
            : "Selamat malam";
    document.getElementById("greeting").textContent =
      `Selamat datang kembali, ${u.name}!`;
    document.getElementById("greetingPart").textContent = part;
  }

  function init() {
    greet();
    document.getElementById("cashflowFilter").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-range]");
      if (!b) return;
      range = b.dataset.range;
      e.currentTarget
        .querySelectorAll("button")
        .forEach((x) => x.classList.toggle("active", x === b));
      renderCashflow();
    });
    render();
    window.addEventListener("sakuin:data", render);
    window.addEventListener("sakuin:theme", render);
    window.addEventListener("sakuin:user", greet);
  }

  return { init };
})();
