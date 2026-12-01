/* ==========================================================
   [BUDGET_JS: OVERVIEW] Saku-in — Budgets (usage is computed live from transactions)
   Mengelola tampilan daftar/ringkasan budget, modal tambah/edit budget (termasuk
   input kategori bebas + dropdown menu), validasi bentrok periode & hapus budget.
   ========================================================== */
const Budget = (() => {
  /* [BUDGET_JS: CONSTANTS] Label status pemakaian budget */
  const STATUS_LABEL = {
    normal: "On Track",
    warning: "Warning",
    danger: "Danger",
  };

  /* [BUDGET_JS: CARD] Template HTML untuk satu kartu budget */
  function card(b) {
    const p = Utils.clamp(b.pct, 0, 100);
    const periodText = b.recurring
      ? `Bulanan · ${b.period.start.toLocaleDateString("id-ID", { month: "long", year: "numeric" })}`
      : `${Utils.fmtDate(b.period.start)} - ${Utils.fmtDate(b.period.end)}`;
    return `
      <article class="budget-card glass status-${b.status}">
        <div class="bc-head">
          ${UI.catIcon("expense", b.category)}
          <div class="bc-title"><h4>${b.category}</h4><small>${periodText}${b.state !== "active" ? ` · ${b.state === "ended" ? "Selesai" : "Belum mulai"}` : ""}</small></div>
          <span class="status-badge ${b.status}">${STATUS_LABEL[b.status]}</span>
        </div>
        <div class="bc-amounts">
          <div><span>Budget</span><strong>${Utils.money(b.limit)}</strong></div>
          <div><span>Used</span><strong class="text-danger">${Utils.money(b.used)}</strong></div>
          <div><span>Remaining</span><strong class="${b.remaining >= 0 ? "text-success" : "text-danger"}">${Utils.money(b.remaining)}</strong></div>
        </div>
        <div class="progress lg"><span class="progress-bar ${b.status}" style="width:${p}%"></span></div>
        <div class="bc-foot">
          <span>Progress <strong>${Utils.pct(b.pct, b.pct % 1 ? 1 : 0)}</strong></span>
          <div class="row-actions">
            <button class="icon-btn sm" data-bedit="${b.id}" aria-label="Edit budget" title="Edit"><i data-lucide="pencil"></i></button>
            <button class="icon-btn sm danger" data-bdel="${b.id}" aria-label="Delete budget" title="Delete"><i data-lucide="trash-2"></i></button>
          </div>
        </div>
      </article>`;
  }

  /* [BUDGET_JS: RENDER] Render ringkasan budget (#budgetSummary) dan daftar kartu (#budgetList) */
  function render() {
    const d = Store.getData();
    const list = d.budgets
      .map((b) => Finance.budgetUsage(b, d.transactions))
      .sort(
        (a, b) =>
          (a.state === "active" ? 0 : 1) - (b.state === "active" ? 0 : 1) ||
          b.pct - a.pct,
      );
    const active = list.filter((b) => b.state === "active");
    const total = active.reduce((a, b) => a + b.limit, 0);
    const used = active.reduce((a, b) => a + b.used, 0);
    const pct = total ? (used / total) * 100 : 0;
    const status = pct > 90 ? "danger" : pct >= 70 ? "warning" : "normal";

    document.getElementById("budgetSummary").innerHTML = `
      <div class="bs-item"><span>Total Budget</span><strong>${Utils.money(total)}</strong></div>
      <div class="bs-item"><span>Total Used</span><strong class="text-danger">${Utils.money(used)}</strong></div>
      <div class="bs-item"><span>Remaining</span><strong class="${total - used >= 0 ? "text-success" : "text-danger"}">${Utils.money(total - used)}</strong></div>
      <div class="bs-item bs-progress"><span>Terpakai ${Math.round(pct)}%</span><div class="progress"><span class="progress-bar ${status}" style="width:${Utils.clamp(pct, 0, 100)}%"></span></div></div>`;

    document.getElementById("budgetList").innerHTML = list.length
      ? list.map(card).join("")
      : `<div class="span-all">${UI.empty("wallet", "Belum ada budget", "Buat budget bulanan untuk setiap kategori pengeluaran.", '<button class="btn btn-primary btn-sm" data-add-budget><i data-lucide="plus"></i>Add Budget</button>')}</div>`;
    UI.icons();
  }

  /* [BUDGET_JS: MODAL_FORM] Modal Add/Edit Budget dengan input kategori bebas + dropdown menu & validasi */
  function openForm(budget = null) {
    const isEdit = !!budget;
    const t = Utils.today();
    const ms = Utils.isoDate(Utils.startOfMonth(t));
    const me = Utils.isoDate(Utils.endOfMonth(t));
    const recurring = budget ? !!budget.recurring : true;
    const prefix = Utils.currency === "IDR" ? "Rp" : Utils.currency;

    const existingData = Store.getData();
    const suggestedCats = Array.from(
      new Set([
        ...((Utils.CATEGORIES && Utils.CATEGORIES.expense) || []),
        ...(existingData.budgets || []).map((b) => b.category).filter(Boolean),
        ...(existingData.transactions || [])
          .filter((tx) => tx.type === "expense")
          .map((tx) => tx.category)
          .filter(Boolean),
      ]),
    );
    const defaultCatVal = budget ? budget.category : "Food";

    const m = UI.modal({
      title: isEdit ? "Edit Budget" : "Add Budget",
      subtitle: "Tetapkan batas pengeluaran per kategori.",
      icon: '<i data-lucide="wallet"></i>',
      body: `
        <form id="budgetForm" novalidate>
          <div class="field"><label for="bCat">Category</label>
            <div class="combo-box" id="bCatCombo">
              <div class="input-wrap has-suffix">
                <input id="bCat" type="text" name="category" placeholder="Ketik atau pilih kategori baru" autocomplete="off" value="${Utils.esc(defaultCatVal || "")}">
                <button type="button" class="icon-btn sm suffix-btn combo-toggle" aria-label="Buka daftar kategori">
                  <i data-lucide="chevron-down"></i>
                </button>
              </div>
            </div>
          </div>
          <div class="field"><label for="bLimit">Monthly Limit</label>
            <div class="input-wrap has-prefix"><span class="prefix">${prefix}</span><input id="bLimit" name="limit" class="amount-input" placeholder="0" value="${Utils.moneyInputValue(budget && budget.limit)}"></div></div>
          <label class="check"><input type="checkbox" name="recurring" ${recurring ? "checked" : ""}><span>Ulangi setiap bulan (otomatis reset tiap awal bulan)</span></label>
          <div class="form-row mt">
            <div class="field"><label for="bStart">Start Date</label><input id="bStart" type="date" name="startDate" value="${budget ? budget.startDate : ms}"></div>
            <div class="field"><label for="bEnd">End Date</label><input id="bEnd" type="date" name="endDate" value="${budget ? budget.endDate : me}"></div>
          </div>
        </form>`,
      footer: `<button type="button" class="btn btn-ghost" data-close>Cancel</button>
        <button type="submit" form="budgetForm" class="btn btn-primary"><i data-lucide="check"></i>${isEdit ? "Save Changes" : "Create Budget"}</button>`,
    });
    const f = m.q("#budgetForm");
    const comboWrap = f.querySelector("#bCatCombo");
    const comboToggle = comboWrap.querySelector(".combo-toggle");
    Utils.bindMoneyInput(f.limit);
    UI.bindClearOnInput(f);

    const combo = attachCategoryCombo(
      comboWrap,
      f.category,
      comboToggle,
      () => suggestedCats,
    );

    const syncDates = () => {
      f.startDate.disabled = f.recurring.checked;
      f.endDate.disabled = f.recurring.checked;
      if (f.recurring.checked) {
        f.startDate.value = ms;
        f.endDate.value = me;
      }
    };
    f.recurring.addEventListener("change", syncDates);
    syncDates();

    /* [BUDGET_JS: SUBMIT_FORM] Validasi kategori, limit & tanggal lalu simpan ke Store */
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      combo.closeMenu();
      UI.clearErrors(f);
      const category = f.category.value.trim();
      const limit = Utils.parseMoney(f.limit.value);
      const rec = f.recurring.checked;
      const startDate = rec ? ms : f.startDate.value;
      const endDate = rec ? me : f.endDate.value;
      let ok = true;
      if (!category) {
        UI.setError(f.category, "Category wajib diisi.");
        ok = false;
      }
      if (!limit) {
        UI.setError(f.limit, "Monthly limit harus lebih dari 0.");
        ok = false;
      }
      if (!startDate) {
        UI.setError(f.startDate, "Start date wajib diisi.");
        ok = false;
      }
      if (!endDate) {
        UI.setError(f.endDate, "End date wajib diisi.");
        ok = false;
      }
      if (startDate && endDate && startDate > endDate) {
        UI.setError(f.endDate, "End date harus setelah start date.");
        ok = false;
      }
      if (!ok) return;

      const d = Store.getData();
      const nb = { category, limit, startDate, endDate, recurring: rec };
      const np = Finance.budgetPeriod(nb);
      const clash = d.budgets.some((b) => {
        if (
          b.id === (budget && budget.id) ||
          String(b.category).toLowerCase() !== nb.category.toLowerCase()
        )
          return false;
        const p = Finance.budgetPeriod(b);
        return rec || b.recurring
          ? true
          : p.start <= np.end && np.start <= p.end;
      });
      if (clash) {
        UI.setError(
          f.category,
          `Budget ${nb.category} sudah ada pada periode tersebut.`,
        );
        return;
      }

      Store.update((data) => {
        if (isEdit) {
          const i = data.budgets.findIndex((b) => b.id === budget.id);
          if (i >= 0) data.budgets[i] = { ...data.budgets[i], ...nb };
        } else {
          data.budgets.push({
            id: Store.uid("bdg"),
            ...nb,
            createdAt: Date.now(),
          });
        }
      });
      m.close();
      UI.toast(
        isEdit
          ? "Budget updated successfully."
          : "Budget created successfully.",
      );
    });
  }

  /* [BUDGET_JS: REMOVE] Konfirmasi & hapus budget berdasarkan ID */
  async function remove(id) {
    const b = Store.getData().budgets.find((x) => x.id === id);
    if (!b) return;
    const ok = await UI.confirm({
      title: "Delete budget?",
      message: `Budget ${b.category} (${Utils.money(b.limit)}) akan dihapus. Transaksi tidak ikut terhapus.`,
      confirmText: "Delete",
      danger: true,
      icon: "trash-2",
    });
    if (!ok) return;
    Store.update((d) => {
      d.budgets = d.budgets.filter((x) => x.id !== id);
    });
    UI.toast("Budget deleted successfully.");
  }

  /* [BUDGET_JS: INIT] Pasang event listener tombol Add/Edit/Delete & sinkronisasi data */
  function init() {
    document
      .getElementById("addBudget")
      .addEventListener("click", () => openForm());
    document.getElementById("budgetSection").addEventListener("click", (e) => {
      const ed = e.target.closest("[data-bedit]");
      const del = e.target.closest("[data-bdel]");
      if (ed)
        openForm(
          Store.getData().budgets.find((b) => b.id === ed.dataset.bedit),
        );
      else if (del) remove(del.dataset.bdel);
      else if (e.target.closest("[data-add-budget]")) openForm();
    });
    render();
    window.addEventListener("sakuin:data", render);
  }

  return { init, render };
})();
