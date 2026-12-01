/* ==========================================================
   Saku-in — Finance engine
   Every page reads its numbers from here, so Dashboard,
   Transactions, Analytics, Budget & Goals and Notifications
   are always computed from the same transaction data.
   ========================================================== */
const Finance = (() => {
  const U = Utils;

  const sorted = (list) =>
    [...list].sort(
      (a, b) =>
        b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0),
    );

  function between(list, start, end) {
    const s = U.isoDate(start);
    const e = U.isoDate(end);
    return list.filter((t) => t.date >= s && t.date <= e);
  }

  function totals(list) {
    let income = 0;
    let expense = 0;
    list.forEach((t) => {
      if (t.type === "income") income += t.amount;
      else expense += t.amount;
    });
    const net = income - expense;
    return {
      income,
      expense,
      net,
      savingsRate: income > 0 ? (net / income) * 100 : 0,
      count: list.length,
    };
  }

  /** Grouped totals by category, biggest first → [[category, amount, count], ...] */
  function byCategory(list, type = "expense") {
    const map = {};
    list
      .filter((t) => t.type === type)
      .forEach((t) => {
        map[t.category] = map[t.category] || [t.category, 0, 0];
        map[t.category][1] += t.amount;
        map[t.category][2] += 1;
      });
    return Object.values(map).sort((a, b) => b[1] - a[1]);
  }

  function change(cur, prev) {
    if (!prev) return cur ? 100 : 0;
    return ((cur - prev) / Math.abs(prev)) * 100;
  }

  /** Month-to-date vs the same days of the previous month. */
  function monthCompare(list, ref = U.today()) {
    const curStart = U.startOfMonth(ref);
    const prevStart = U.shiftMonth(ref, -1);
    const prevEnd = new Date(
      prevStart.getFullYear(),
      prevStart.getMonth(),
      Math.min(ref.getDate(), U.endOfMonth(prevStart).getDate()),
    );
    return {
      cur: between(list, curStart, ref),
      prev: between(list, prevStart, prevEnd),
      prevFull: between(list, prevStart, U.endOfMonth(prevStart)),
    };
  }

  /** Numbers used by the Dashboard summary cards. */
  function summary(list) {
    const ref = U.today();
    const { cur, prev } = monthCompare(list, ref);
    const c = totals(cur);
    const p = totals(prev);
    const balance = totals(
      list.filter((t) => t.date <= U.isoDate(U.endOfMonth(ref))),
    ).net;
    const balanceAtMonthStart = totals(
      list.filter((t) => t.date < U.isoDate(U.startOfMonth(ref))),
    ).net;
    return {
      balance,
      balanceChange: change(balance, balanceAtMonthStart),
      income: c.income,
      incomeChange: change(c.income, p.income),
      expense: c.expense,
      expenseChange: change(c.expense, p.expense),
      savings: c.net,
      savingsChange: change(c.net, p.net),
      savingsRate: c.savingsRate,
    };
  }

  function autoGranularity(start, end) {
    const days = U.daysBetween(start, end) + 1;
    if (days <= 31) return "day";
    if (days <= 120) return "week";
    return "month";
  }

  /** Income / expense series bucketed by day, week or month. */
  function series(list, start, end, gran = autoGranularity(start, end)) {
    const buckets = [];
    const short = (d) => U.fmtDate(d, { day: "numeric", month: "short" });
    if (gran === "day") {
      const days = U.daysBetween(start, end) + 1;
      for (let d = new Date(start); d <= end; d = U.addDays(d, 1)) {
        const label =
          days <= 7
            ? U.fmtDate(d, { weekday: "short", day: "numeric" })
            : short(d);
        buckets.push({ label, s: U.isoDate(d), e: U.isoDate(d) });
      }
    } else if (gran === "week") {
      for (let d = new Date(start); d <= end; d = U.addDays(d, 7)) {
        const e = U.minDate(U.addDays(d, 6), end);
        buckets.push({ label: short(d), s: U.isoDate(d), e: U.isoDate(e) });
      }
    } else {
      for (let m = U.startOfMonth(start); m <= end; m = U.shiftMonth(m, 1)) {
        const s = U.maxDate(m, start);
        const e = U.minDate(U.endOfMonth(m), end);
        buckets.push({
          label: U.fmtMonth(m),
          s: U.isoDate(s),
          e: U.isoDate(e),
        });
      }
    }
    const income = buckets.map(() => 0);
    const expense = buckets.map(() => 0);
    const s0 = buckets.length ? buckets[0].s : "";
    const e0 = buckets.length ? buckets[buckets.length - 1].e : "";
    list.forEach((t) => {
      if (t.date < s0 || t.date > e0) return;
      const i = buckets.findIndex((b) => t.date >= b.s && t.date <= b.e);
      if (i < 0) return;
      if (t.type === "income") income[i] += t.amount;
      else expense[i] += t.amount;
    });
    return {
      labels: buckets.map((b) => b.label),
      income,
      expense,
      net: income.map((v, i) => v - expense[i]),
      gran,
    };
  }

  /* ---------------- budgets ---------------- */
  function budgetPeriod(b, ref = U.today()) {
    if (b.recurring)
      return { start: U.startOfMonth(ref), end: U.endOfMonth(ref) };
    return { start: U.parseDate(b.startDate), end: U.parseDate(b.endDate) };
  }

  function budgetUsage(b, list) {
    const period = budgetPeriod(b);
    const used = between(list, period.start, period.end)
      .filter((t) => t.type === "expense" && t.category === b.category)
      .reduce((a, t) => a + t.amount, 0);
    const pct = b.limit > 0 ? (used / b.limit) * 100 : 0;
    const status = pct > 90 ? "danger" : pct >= 70 ? "warning" : "normal";
    const t = U.today();
    const state =
      period.end < t ? "ended" : period.start > t ? "upcoming" : "active";
    return {
      ...b,
      used,
      remaining: b.limit - used,
      pct,
      status,
      period,
      state,
    };
  }

  /* ---------------- goals / savings ---------------- */
  function goalProgress(g) {
    const hasTarget = Number(g.target) > 0;
    const pct = hasTarget ? (g.current / g.target) * 100 : 0;
    const remaining = hasTarget ? Math.max(g.target - g.current, 0) : 0;
    const daysLeft = g.deadline
      ? U.daysBetween(U.today(), U.parseDate(g.deadline))
      : null;
    const monthsLeft = daysLeft !== null ? Math.max(daysLeft / 30.4, 0) : null;
    const monthlyNeeded =
      hasTarget && remaining > 0 && monthsLeft
        ? remaining / Math.max(monthsLeft, 1)
        : 0;
    return {
      ...g,
      hasTarget,
      pct,
      remaining,
      daysLeft,
      monthlyNeeded,
      done: hasTarget && pct >= 100,
    };
  }

  /* ---------------- insights ---------------- */
  function insights(list, start, end, settings, budgets = []) {
    const out = [];
    const period = between(list, start, end);
    const t = totals(period);
    const cats = byCategory(period);
    const name = (c) => c;

    // 1. Category month-over-month (biggest movement)
    const { cur, prev } = monthCompare(list);
    const curCats = Object.fromEntries(byCategory(cur).map(([c, v]) => [c, v]));
    const prevCats = Object.fromEntries(
      byCategory(prev).map(([c, v]) => [c, v]),
    );
    let best = null;
    Object.keys(curCats).forEach((c) => {
      if (!prevCats[c]) return;
      const ch = change(curCats[c], prevCats[c]);
      if (!best || Math.abs(ch) > Math.abs(best.ch)) best = { c, ch };
    });
    if (best && Math.abs(best.ch) >= 1) {
      const up = best.ch > 0;
      out.push({
        icon: up ? "trending-up" : "trending-down",
        tone: up ? "negative" : "positive",
        text: `Pengeluaran ${name(best.c)} bulan ini ${up ? "meningkat" : "menurun"} ${Math.abs(Math.round(best.ch))}% dibandingkan bulan sebelumnya.`,
      });
    }

    // 2. Biggest category in the selected period
    if (cats.length && t.expense > 0) {
      const [c, v] = cats[0];
      out.push({
        icon: "crown",
        tone: "neutral",
        text: `${name(c)} menjadi kategori pengeluaran terbesar (${U.money(v)}, ${Math.round((v / t.expense) * 100)}% dari total pengeluaran).`,
      });
    }

    // 3. Savings target progress (this month)
    const monthT = totals(cur);
    const target = Number(settings && settings.monthlySavingsTarget) || 0;
    if (target > 0) {
      const p = Math.max(Math.round((monthT.net / target) * 100), 0);
      out.push({
        icon: "piggy-bank",
        tone: p >= 100 ? "positive" : p >= 50 ? "neutral" : "warning",
        text:
          p >= 100
            ? `Hebat! Kamu telah mencapai ${p}% dari target tabungan bulan ini (${U.money(target)}).`
            : `Kamu telah mencapai ${p}% dari target tabungan bulan ini.`,
      });
    }

    // 4. Savings rate for the selected period
    if (t.income > 0 || t.expense > 0) {
      if (t.net < 0) {
        out.push({
          icon: "alert-triangle",
          tone: "negative",
          text: `Pengeluaran melebihi pemasukan sebesar ${U.money(-t.net)} pada periode ini. Tinjau kembali pengeluaran non-esensial.`,
        });
      } else {
        const r = Math.round(t.savingsRate);
        out.push({
          icon: r >= 20 ? "badge-check" : "lightbulb",
          tone: r >= 20 ? "positive" : "warning",
          text:
            r >= 20
              ? `Savings rate kamu ${r}%, di atas rekomendasi 20%. Pertahankan!`
              : `Savings rate kamu ${r}%. Coba sisihkan minimal 20% dari pemasukan.`,
        });
      }
    }

    // 5. Budgets close to / over their limit
    budgets
      .map((b) => budgetUsage(b, list))
      .filter((b) => b.state === "active" && b.pct >= 90)
      .slice(0, 2)
      .forEach((b) => {
        out.push({
          icon: "siren",
          tone: "negative",
          text:
            b.pct >= 100
              ? `Budget ${name(b.category)} sudah terlampaui ${U.money(-b.remaining)} (${Math.round(b.pct)}%).`
              : `Budget ${name(b.category)} hampir habis, sudah terpakai ${Math.round(b.pct)}%.`,
        });
      });

    // 6. Average daily spending
    const days = Math.max(
      U.daysBetween(start, U.minDate(end, U.today())) + 1,
      1,
    );
    if (t.expense > 0) {
      out.push({
        icon: "calendar-days",
        tone: "neutral",
        text: `Rata-rata pengeluaran harianmu ${U.money(t.expense / days)} selama periode ini.`,
      });
    }

    // 7. Largest single expense
    const biggest = period
      .filter((x) => x.type === "expense")
      .sort((a, b) => b.amount - a.amount)[0];
    if (biggest) {
      out.push({
        icon: "receipt",
        tone: "neutral",
        text: `Transaksi pengeluaran terbesar: "${biggest.description}" sebesar ${U.money(biggest.amount)} (${U.fmtDate(biggest.date)}).`,
      });
    }

    return out;
  }

  /* ---------------- notifications ---------------- */
  function pushNotification(data, n) {
    data.notifications.unshift({
      id: Store.uid("ntf"),
      time: Date.now(),
      read: false,
      ...n,
    });
    if (data.notifications.length > 40) data.notifications.length = 40;
  }

  /** Generates rule-based notifications (budget, goals, monthly). Saves silently. */
  function syncNotifications() {
    if (!Store.getSession()) return false;
    const d = Store.getData();
    const s = d.settings.notif;
    let changed = false;
    const find = (key) => d.notifications.find((n) => n.key === key);
    const push = (n) => {
      pushNotification(d, n);
      changed = true;
    };

    if (s.budget) {
      d.budgets.forEach((b) => {
        const u = budgetUsage(b, d.transactions);
        if (u.state !== "active") return;
        const lvl =
          u.pct >= 100 ? 100 : u.pct >= 90 ? 90 : u.pct >= 70 ? 70 : 0;
        if (!lvl) return;
        const key = `budget:${b.id}:${U.isoDate(u.period.start)}:${lvl}`;
        if (find(key)) return;
        push({
          key,
          type: lvl >= 90 ? "danger" : "warning",
          icon: lvl >= 100 ? "siren" : "alert-triangle",
          message:
            lvl >= 100
              ? `Budget ${b.category} sudah melebihi batas (${Math.round(u.pct)}%).`
              : `Budget ${b.category} sudah mencapai ${Math.round(u.pct)}%.`,
        });
      });
    }

    if (s.goal) {
      d.goals.forEach((g) => {
        const p = goalProgress(g);
        if (!p.hasTarget) return;
        const ms = [100, 75, 50, 25].find((x) => p.pct >= x);
        if (ms && !find(`goal:${g.id}:${ms}`)) {
          push({
            key: `goal:${g.id}:${ms}`,
            type: ms === 100 ? "success" : "info",
            icon: ms === 100 ? "trophy" : "target",
            message:
              ms === 100
                ? `Selamat! Tabungan ${g.name} telah mencapai target.`
                : `Tabungan ${g.name} mencapai ${Math.floor(p.pct)}%.`,
          });
        }
        if (
          !p.done &&
          p.daysLeft !== null &&
          p.daysLeft >= 0 &&
          p.daysLeft <= 30 &&
          !find(`goal:${g.id}:deadline`)
        ) {
          push({
            key: `goal:${g.id}:deadline`,
            type: "warning",
            icon: "alarm-clock",
            message: `Deadline tabungan ${g.name} tinggal ${p.daysLeft} hari lagi.`,
          });
        }
      });
    }

    if (s.monthly) {
      const { cur, prev } = monthCompare(d.transactions);
      const c = totals(cur).expense;
      const p = totals(prev).expense;
      if (p > 0 && c > 0) {
        const ch = Math.round(change(c, p));
        const key = `monthly:${U.isoDate(U.startOfMonth(U.today())).slice(0, 7)}`;
        const message =
          ch === 0
            ? "Pengeluaran bulan ini sama dengan bulan lalu."
            : `Pengeluaran bulan ini ${Math.abs(ch)}% lebih ${ch > 0 ? "tinggi" : "rendah"} dibanding bulan lalu.`;
        const existing = find(key);
        if (!existing) {
          push({
            key,
            type: ch > 0 ? "warning" : "success",
            icon: "bar-chart-3",
            message,
          });
        } else if (existing.message !== message) {
          existing.message = message;
          existing.type = ch > 0 ? "warning" : "success";
          changed = true;
        }
      }
    }

    if (changed) Store.saveData(d, { silent: true });
    return changed;
  }

  /** All transactions in a period, used by reports / CSV. */
  function report(list, start, end) {
    const rows = sorted(between(list, start, end));
    return {
      rows,
      totals: totals(rows),
      expenseBreakdown: byCategory(rows, "expense"),
      incomeBreakdown: byCategory(rows, "income"),
    };
  }

  return {
    sorted,
    between,
    totals,
    byCategory,
    change,
    monthCompare,
    summary,
    series,
    autoGranularity,
    budgetPeriod,
    budgetUsage,
    goalProgress,
    insights,
    pushNotification,
    syncNotifications,
    report,
  };
})();
