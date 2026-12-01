/* ==========================================================
   Saku-in — Analytics & Reports
   ========================================================== */
const Analytics = (() => {
  let period = "month";
  let custom = { from: "", to: "" };
  const LABELS = {
    week: "This Week",
    month: "This Month",
    "3m": "Last 3 Months",
    year: "This Year",
    custom: "Custom Date",
  };

  function range() {
    const t = Utils.today();
    switch (period) {
      case "week":
        return [Utils.startOfWeek(t), Utils.addDays(Utils.startOfWeek(t), 6)];
      case "3m":
        return [Utils.shiftMonth(t, -2), Utils.endOfMonth(t)];
      case "year":
        return [Utils.startOfYear(t), new Date(t.getFullYear(), 11, 31)];
      case "custom":
        return [Utils.parseDate(custom.from), Utils.parseDate(custom.to)];
      default:
        return [Utils.startOfMonth(t), Utils.endOfMonth(t)];
    }
  }

  /** The chart end never runs past today, so future days do not flatten the chart. */
  const chartEnd = (start, end) => {
    const t = Utils.today();
    return t >= start && t < end ? t : end;
  };

  function periodLabel(start, end) {
    return `${Utils.fmtDate(start)} - ${Utils.fmtDate(end)}`;
  }

  function kpi(label, value, icon, color, change, goodWhenUp, isPct = false) {
    const v = Math.round(change * 10) / 10;
    const up = v > 0;
    const cls = !v ? "neutral" : up === goodWhenUp ? "good" : "bad";
    return `
      <article class="stat-card glass">
        <div class="stat-top"><span class="stat-icon" style="--c:${color}"><i data-lucide="${icon}"></i></span>
          <span class="trend ${cls}"><i data-lucide="${!v ? "minus" : up ? "trending-up" : "trending-down"}"></i>${isPct ? `${Math.abs(v).toFixed(1).replace(".", ",")} pt` : Utils.pct(Math.abs(v), Math.abs(v) < 10 ? 1 : 0)}</span></div>
        <p class="stat-label">${label}</p>
        <h3 class="stat-value">${value}</h3>
        <p class="stat-sub">vs periode sebelumnya</p>
      </article>`;
  }

  function render() {
    const data = Store.getData();
    const list = data.transactions;
    const [start, end] = range();
    const len = Utils.daysBetween(start, end) + 1;
    const prevEnd = Utils.addDays(start, -1);
    const prevStart = Utils.addDays(prevEnd, -(len - 1));
    const cur = Finance.totals(Finance.between(list, start, end));
    const prev = Finance.totals(Finance.between(list, prevStart, prevEnd));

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
      totalGoalTarget > 0 ? (totalGoalSaved / totalGoalTarget) * 100 : 0;

    document.getElementById("periodLabel").textContent =
      `${LABELS[period]} · ${periodLabel(start, end)}`;
    document.getElementById("kpiCards").innerHTML = [
      kpi(
        "Total Income",
        Utils.money(cur.income),
        "arrow-down-left",
        "#10b981",
        Finance.change(cur.income, prev.income),
        true,
      ),
      kpi(
        "Total Expense",
        Utils.money(cur.expense),
        "arrow-up-right",
        "#ef4444",
        Finance.change(cur.expense, prev.expense),
        false,
      ),
      kpi(
        "Net Cash Flow",
        Utils.money(cur.net, { sign: true }),
        "activity",
        "#3b82f6",
        Finance.change(cur.net, prev.net),
        true,
      ),
      kpi(
        "Savings (Goals)",
        Utils.money(totalGoalSaved),
        "piggy-bank",
        "#8b5cf6",
        goalRate,
        true,
        false,
      ),
    ].join("");

    renderIncomeExpense(list, start, chartEnd(start, end));
    renderCategory(list, start, end, cur.expense);
    renderTrends(list, start, end);
    renderInsights(data, start, end);
    UI.icons();
  }

  function renderIncomeExpense(list, start, end) {
    const s = Finance.series(list, start, end);
    UI.chart("anIncomeExpense", {
      type: "bar",
      data: {
        labels: s.labels,
        datasets: [
          {
            label: "Income",
            data: s.income,
            backgroundColor: "#10b981",
            borderRadius: 6,
            maxBarThickness: 22,
          },
          {
            label: "Expense",
            data: s.expense,
            backgroundColor: "#ef4444",
            borderRadius: 6,
            maxBarThickness: 22,
          },
        ],
      },
      options: UI.axisOptions({ legend: true }),
    });
  }

  function renderCategory(list, start, end, totalExpense) {
    const cats = Finance.byCategory(
      Finance.between(list, start, end),
      "expense",
    );
    const box = document.getElementById("catChartBox");
    const table = document.getElementById("catTable");
    if (!cats.length) {
      box.hidden = true;
      table.innerHTML = UI.empty(
        "pie-chart",
        "Tidak ada pengeluaran",
        "Belum ada pengeluaran pada periode ini.",
      );
      return;
    }
    box.hidden = false;
    box.style.height = `${Math.max(cats.length * 44, 160)}px`;
    UI.chart("anCategory", {
      type: "bar",
      data: {
        labels: cats.map((c) => c[0]),
        datasets: [
          {
            label: "Expense",
            data: cats.map((c) => c[1]),
            backgroundColor: cats.map(
              (c) => Utils.catMeta("expense", c[0]).color,
            ),
            borderRadius: 8,
            maxBarThickness: 24,
          },
        ],
      },
      options: UI.axisOptions({ indexAxis: "y" }),
    });
    table.innerHTML = `
      <table class="mini-table">
        <thead><tr><th>Category</th><th class="ta-c">Trx</th><th class="ta-r">Amount</th><th class="ta-r">%</th></tr></thead>
        <tbody>${cats
          .map(
            ([c, v, n]) => `
          <tr><td><span class="cat-cell">${UI.catIcon("expense", c, "sm")}${c}</span></td><td class="ta-c">${n}</td>
          <td class="ta-r">${Utils.money(v)}</td><td class="ta-r"><span class="pct-pill">${Math.round((v / totalExpense) * 100)}%</span></td></tr>`,
          )
          .join("")}
        </tbody>
      </table>`;
  }

  function renderTrends(list, start, end) {
    const months = Math.max(
      (end.getFullYear() - start.getFullYear()) * 12 +
        end.getMonth() -
        start.getMonth() +
        1,
      6,
    );
    const tEnd = Utils.endOfMonth(Utils.minDate(end, Utils.today()));
    const tStart = Utils.shiftMonth(tEnd, -(months - 1));
    const s = Finance.series(list, tStart, tEnd, "month");
    const avg = s.expense.reduce((a, b) => a + b, 0) / (s.expense.length || 1);

    UI.chart("anMonthly", {
      type: "line",
      data: {
        labels: s.labels,
        datasets: [
          {
            label: "Spending",
            data: s.expense,
            borderColor: "#f97316",
            backgroundColor: UI.gradient("#f97316"),
            fill: true,
            tension: 0.4,
            borderWidth: 2.5,
            pointRadius: 3,
            pointBackgroundColor: "#f97316",
          },
          {
            label: "Rata-rata",
            data: s.expense.map(() => avg),
            borderColor: "#94a3b8",
            borderDash: [6, 6],
            borderWidth: 1.5,
            pointRadius: 0,
            fill: false,
          },
        ],
      },
      options: UI.axisOptions({ legend: true }),
    });

    const goals = Store.getData().goals || [];
    UI.chart("anSavings", {
      type: "bar",
      data: {
        labels: goals.length ? goals.map((g) => g.name) : ["Belum ada Goal"],
        datasets: [
          {
            label: "Terkumpul",
            data: goals.length ? goals.map((g) => Number(g.current) || 0) : [0],
            backgroundColor: "#10b981",
            borderRadius: 6,
            maxBarThickness: 28,
          },
          {
            label: "Target",
            data: goals.length ? goals.map((g) => Number(g.target) || 0) : [0],
            backgroundColor: "rgb(255, 1, 158)",
            borderRadius: 6,
            maxBarThickness: 28,
          },
        ],
      },
      options: UI.axisOptions({ legend: true }),
    });
  }

  function renderInsights(data, start, end) {
    const items = Finance.insights(
      data.transactions,
      start,
      end,
      data.settings,
      data.budgets,
    );
    document.getElementById("insights").innerHTML = items.length
      ? items
          .map(
            (i) =>
              `<li class="insight ${i.tone}"><span class="insight-icon"><i data-lucide="${i.icon}"></i></span><p>${Utils.esc(i.text)}</p></li>`,
          )
          .join("")
      : UI.empty(
          "lightbulb",
          "Belum ada insight",
          "Tambahkan transaksi untuk mendapatkan insight otomatis.",
        );
  }

  /* ---------------- reports ---------------- */
  function exportCSV() {
    const data = Store.getData();
    const user = Layout.user;
    const [start, end] = range();
    const r = Finance.report(data.transactions, start, end);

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
        ? ((totalGoalSaved / totalGoalTarget) * 100).toFixed(1)
        : "0.0";

    const rows = [
      ["Saku-in Financial Report"],
      ["User", user.name, user.email],
      ["Periode", `${Utils.isoDate(start)} s/d ${Utils.isoDate(end)}`],
      ["Dibuat", new Date().toLocaleString("id-ID")],
      [],
      ["Ringkasan"],
      ["Total Income", r.totals.income],
      ["Total Expense", r.totals.expense],
      ["Savings (Goals)", totalGoalSaved],
      ["Goals Progress (%)", goalRate],
      [],
      ["Expense Breakdown"],
      ["Category", "Transactions", "Amount", "Percentage (%)"],
      ...r.expenseBreakdown.map(([c, v, n]) => [
        c,
        n,
        v,
        r.totals.expense ? ((v / r.totals.expense) * 100).toFixed(1) : 0,
      ]),
      [],
      ["Transactions"],
      [
        "Date",
        "Description",
        "Category",
        "Payment Method",
        "Type",
        "Amount",
        "Notes",
      ],
      ...r.rows.map((t) => [
        t.date,
        t.description,
        t.category,
        t.paymentMethod,
        t.type,
        t.type === "income" ? t.amount : -t.amount,
        t.notes || "",
      ]),
    ];
    Utils.download(
      `saku-in-report_${Utils.isoDate(start)}_${Utils.isoDate(end)}.csv`,
      Utils.toCSV(rows),
      "text/csv;charset=utf-8",
    );
    UI.toast("Report exported to CSV.");
  }

  function printReport() {
    const data = Store.getData();
    const user = Layout.user;
    const [start, end] = range();
    const r = Finance.report(data.transactions, start, end);
    const t = r.totals;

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
      totalGoalTarget > 0 ? (totalGoalSaved / totalGoalTarget) * 100 : 0;

    const el = document.getElementById("printReport");
    el.innerHTML = `
      <header class="pr-head">
        <div class="pr-brand"><span class="pr-logo">${Utils.LOGO_SVG}</span><div><h1>Saku-in</h1><p>Atur Uangmu, Atur Masa Depanmu.</p></div></div>
        <div class="pr-meta"><h2>Financial Report</h2><p>Dibuat ${new Date().toLocaleString("id-ID")}</p></div>
      </header>
      <section class="pr-info">
        <div><span>User</span><strong>${Utils.esc(user.name)}</strong><small>${Utils.esc(user.email)}</small></div>
        <div><span>Periode</span><strong>${LABELS[period]}</strong><small>${periodLabel(start, end)}</small></div>
      </section>
      <section class="pr-summary">
        <div><span>Total Income</span><strong class="pos">${Utils.money(t.income)}</strong></div>
        <div><span>Total Expense</span><strong class="neg">${Utils.money(t.expense)}</strong></div>
        <div><span>Savings (Goals)</span><strong>${Utils.money(totalGoalSaved)}</strong></div>
        <div><span>Goals Progress</span><strong>${Utils.pct(goalRate, 1)}</strong></div>
      </section>
      <h3>Expense Breakdown</h3>
      <table><thead><tr><th>Category</th><th>Transaksi</th><th class="r">Amount</th><th class="r">%</th></tr></thead>
        <tbody>${r.expenseBreakdown.map(([c, v, n]) => `<tr><td>${c}</td><td>${n}</td><td class="r">${Utils.money(v)}</td><td class="r">${t.expense ? Math.round((v / t.expense) * 100) : 0}%</td></tr>`).join("") || '<tr><td colspan="4">Tidak ada pengeluaran.</td></tr>'}</tbody></table>
      <h3>Transaction Summary (${r.rows.length} transaksi)</h3>
      <table><thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Payment</th><th class="r">Amount</th></tr></thead>
        <tbody>${r.rows.map((x) => `<tr><td>${Utils.fmtDate(x.date)}</td><td>${Utils.esc(x.description)}</td><td>${x.category}</td><td>${x.paymentMethod}</td><td class="r ${x.type === "income" ? "pos" : "neg"}">${x.type === "income" ? "+" : "-"}${Utils.money(x.amount)}</td></tr>`).join("") || '<tr><td colspan="5">Tidak ada transaksi.</td></tr>'}</tbody></table>
      <footer class="pr-foot">Laporan ini dibuat otomatis oleh Saku-in.</footer>`;
    setTimeout(() => window.print(), 100);
  }

  /* ---------------- init ---------------- */
  function init() {
    const tabs = document.getElementById("periodTabs");
    const customBox = document.getElementById("customRange");
    const from = document.getElementById("cFrom");
    const to = document.getElementById("cTo");
    const t = Utils.today();
    from.value = Utils.isoDate(Utils.shiftMonth(t, -1));
    to.value = Utils.isoDate(t);

    tabs.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-period]");
      if (!b) return;
      tabs
        .querySelectorAll("button")
        .forEach((x) => x.classList.toggle("active", x === b));
      customBox.hidden = b.dataset.period !== "custom";
      if (b.dataset.period === "custom") {
        from.focus();
        return;
      }
      period = b.dataset.period;
      render();
    });

    document.getElementById("applyCustom").addEventListener("click", () => {
      if (!from.value || !to.value)
        return UI.toast("Pilih tanggal mulai dan akhir.", "warning");
      if (from.value > to.value)
        return UI.toast("Tanggal mulai harus sebelum tanggal akhir.", "error");
      custom = { from: from.value, to: to.value };
      period = "custom";
      render();
    });

    document.getElementById("exportCsv").addEventListener("click", exportCSV);
    document.getElementById("printBtn").addEventListener("click", printReport);

    render();
    window.addEventListener("sakuin:data", render);
    window.addEventListener("sakuin:theme", render);
  }

  return { init };
})();
