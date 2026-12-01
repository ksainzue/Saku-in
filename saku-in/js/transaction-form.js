/* ==========================================================
   [COMBO_BOX: HELPER] Input teks bebas + tombol panah & dropdown menu
   Dipakai oleh TxForm dan Budget agar kategori bisa diketik maupun dipilih dari list.
   ========================================================== */
function attachCategoryCombo(
  container,
  inputEl,
  toggleBtn,
  getItems,
  onSelectItem,
) {
  const menuEl = document.createElement("div");
  menuEl.className = "combo-menu";
  menuEl.setAttribute("role", "listbox");
  menuEl.hidden = true;
  container.appendChild(menuEl);

  let activeIndex = -1;

  function getFiltered() {
    const q = inputEl.value.trim().toLowerCase();
    const items = getItems() || [];
    if (!q) return items;
    const starts = items.filter((x) => String(x).toLowerCase().startsWith(q));
    const includes = items.filter(
      (x) =>
        !String(x).toLowerCase().startsWith(q) &&
        String(x).toLowerCase().includes(q),
    );
    return [...starts, ...includes];
  }

  function renderMenu() {
    const items = getFiltered();
    activeIndex = -1;
    if (!items.length) {
      const typed = inputEl.value.trim();
      menuEl.innerHTML = typed
        ? `<div class="combo-empty">Kategori baru: <strong>${Utils.esc(typed)}</strong></div>`
        : `<div class="combo-empty">Tidak ada kategori tersimpan</div>`;
      return;
    }
    const current = inputEl.value.trim().toLowerCase();
    menuEl.innerHTML = items
      .map((item, idx) => {
        const selected = String(item).toLowerCase() === current;
        return `<button type="button" class="combo-item ${selected ? "is-selected" : ""}" data-idx="${idx}" data-val="${Utils.esc(item)}">${Utils.esc(item)}</button>`;
      })
      .join("");
  }

  function openMenu() {
    renderMenu();
    menuEl.hidden = false;
    toggleBtn?.classList.add("is-open");
  }

  function closeMenu() {
    menuEl.hidden = true;
    toggleBtn?.classList.remove("is-open");
    activeIndex = -1;
  }

  function chooseValue(val) {
    inputEl.value = val;
    inputEl.dispatchEvent(new Event("input", { bubbles: true }));
    inputEl.dispatchEvent(new Event("change", { bubbles: true }));
    if (typeof onSelectItem === "function") onSelectItem(val);
    closeMenu();
  }

  inputEl.addEventListener("focus", openMenu);
  inputEl.addEventListener("input", openMenu);

  toggleBtn?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (menuEl.hidden) {
      inputEl.focus();
      openMenu();
    } else {
      closeMenu();
    }
  });

  menuEl.addEventListener("mousedown", (e) => {
    const btn = e.target.closest(".combo-item");
    if (!btn) return;
    e.preventDefault();
    chooseValue(btn.dataset.val);
  });

  inputEl.addEventListener("keydown", (e) => {
    const opts = [...menuEl.querySelectorAll(".combo-item")];
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (menuEl.hidden) {
        openMenu();
        return;
      }
      activeIndex = Math.min(activeIndex + 1, opts.length - 1);
      opts.forEach((o, i) =>
        o.classList.toggle("is-active", i === activeIndex),
      );
      opts[activeIndex]?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!opts.length) return;
      activeIndex = Math.max(activeIndex - 1, 0);
      opts.forEach((o, i) =>
        o.classList.toggle("is-active", i === activeIndex),
      );
      opts[activeIndex]?.scrollIntoView({ block: "nearest" });
    } else if (
      e.key === "Enter" &&
      !menuEl.hidden &&
      activeIndex >= 0 &&
      opts[activeIndex]
    ) {
      e.preventDefault();
      chooseValue(opts[activeIndex].dataset.val);
    } else if (e.key === "Escape") {
      closeMenu();
    }
  });

  document.addEventListener("click", (e) => {
    if (!container.contains(e.target)) closeMenu();
  });

  return { openMenu, closeMenu, renderMenu };
}

/* ==========================================================
   [TX_FORM_JS: OVERVIEW] Saku-in — Shared Add / Edit / Delete Transaction modal
   Modal transaksi bersama di seluruh halaman: input tipe (Income/Expense), nominal,
   kategori bebas + dropdown menu (otomatis ikut tipe), tanggal, deskripsi,
   metode pembayaran, catatan, simpan/edit & hapus transaksi.
   ========================================================== */
const TxForm = (() => {
  /* [TX_FORM_JS: CAT_SUGGESTIONS] Kumpulkan daftar saran kategori per tipe (bawaan + data existing) */
  function categorySuggestions(type) {
    const d = Store.getData();
    const baseCats = (Utils.CATEGORIES && Utils.CATEGORIES[type]) || [];
    const usedCats = (d.transactions || [])
      .filter((item) => item.type === type && item.category)
      .map((item) => item.category);
    const budgetCats =
      type === "expense"
        ? (d.budgets || []).map((b) => b.category).filter(Boolean)
        : [];
    return Array.from(new Set([...baseCats, ...usedCats, ...budgetCats]));
  }

  /* [TX_FORM_JS: OPEN_MODAL] Bangun & tampilkan modal Add/Edit Transaction */
  function open(tx = null, { type } = {}) {
    const settings = Store.getData().settings;
    const isEdit = !!tx;
    const t = tx ? tx.type : type === "income" ? "income" : "expense";
    const cat = tx
      ? tx.category
      : t === "expense"
        ? settings.defaultCategory
        : "Salary";
    const prefix = Utils.currency === "IDR" ? "Rp" : Utils.currency;

    const m = UI.modal({
      title: isEdit ? "Edit Transaction" : "Add Transaction",
      subtitle: isEdit
        ? "Perbarui detail transaksi."
        : "Catat pemasukan atau pengeluaran baru.",
      icon: `<i data-lucide="${isEdit ? "pencil" : "plus"}"></i>`,
      body: `
        <form id="txForm" novalidate>
          <div class="field">
            <label>Transaction Type</label>
            <div class="segmented" role="radiogroup">
              <label class="seg seg-income"><input type="radio" name="type" value="income" ${t === "income" ? "checked" : ""}><i data-lucide="arrow-down-left"></i>Income</label>
              <label class="seg seg-expense"><input type="radio" name="type" value="expense" ${t === "expense" ? "checked" : ""}><i data-lucide="arrow-up-right"></i>Expense</label>
            </div>
          </div>
          <div class="field">
            <label for="txAmount">Amount</label>
            <div class="input-wrap has-prefix"><span class="prefix">${prefix}</span>
              <input id="txAmount" name="amount" class="amount-input" placeholder="0" autocomplete="off" value="${Utils.moneyInputValue(tx && tx.amount)}">
            </div>
          </div>
          <div class="form-row">
            <div class="field">
              <label for="txCategory">Category</label>
              <div class="combo-box" id="txCatCombo">
                <div class="input-wrap has-suffix">
                  <input id="txCategory" type="text" name="category" placeholder="Ketik atau pilih kategori" autocomplete="off" value="${Utils.esc(cat || "")}">
                  <button type="button" class="icon-btn sm suffix-btn combo-toggle" aria-label="Buka daftar kategori">
                    <i data-lucide="chevron-down"></i>
                  </button>
                </div>
              </div>
            </div>
            <div class="field">
              <label for="txDate">Date</label>
              <input id="txDate" type="date" name="date" value="${tx ? tx.date : Utils.isoDate(new Date())}">
            </div>
          </div>
          <div class="field">
            <label for="txDesc">Description</label>
            <input id="txDesc" name="description" maxlength="60" placeholder="Contoh: Makan siang, Gaji bulanan" value="${Utils.esc(tx ? tx.description : "")}">
          </div>
          <div class="field">
            <label for="txPay">Payment Method</label>
            <select id="txPay" name="paymentMethod">${UI.options(Utils.PAYMENT_METHODS, tx ? tx.paymentMethod : settings.defaultPaymentMethod)}</select>
          </div>
          <div class="field">
            <label for="txNotes">Notes <span class="muted">(opsional)</span></label>
            <textarea id="txNotes" name="notes" rows="2" maxlength="200" placeholder="Catatan tambahan...">${Utils.esc(tx ? tx.notes : "")}</textarea>
          </div>
        </form>`,
      footer: `<button type="button" class="btn btn-ghost" data-close>Cancel</button>
        <button type="submit" form="txForm" class="btn btn-primary"><i data-lucide="check"></i>${isEdit ? "Save Changes" : "Add Transaction"}</button>`,
    });

    const form = m.q("#txForm");
    const comboWrap = form.querySelector("#txCatCombo");
    const comboToggle = comboWrap.querySelector(".combo-toggle");
    Utils.bindMoneyInput(form.amount);
    UI.bindClearOnInput(form);
    setTimeout(() => form.amount.focus(), 90);

    const combo = attachCategoryCombo(
      comboWrap,
      form.category,
      comboToggle,
      () => categorySuggestions(form.type.value),
    );

    /* [TX_FORM_JS: TYPE_CHANGE] Perbarui saran dropdown & nilai default kategori saat tipe transaksi diubah */
    form.querySelectorAll("input[name=type]").forEach((r) =>
      r.addEventListener("change", () => {
        const nt = form.type.value;
        form.category.value =
          nt === "expense" ? settings.defaultCategory || "" : "Salary";
        combo.renderMenu();
      }),
    );

    /* [TX_FORM_JS: SUBMIT_FORM] Validasi field, simpan transaksi baru/edit & kirim notifikasi bila aktif */
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      combo.closeMenu();
      UI.clearErrors(form);
      const amount = Utils.parseMoney(form.amount.value);
      const category = form.category.value.trim();
      const description = form.description.value.trim();
      const date = form.date.value;
      let ok = true;
      if (!amount || amount <= 0) {
        UI.setError(form.amount, "Amount harus lebih dari 0.");
        ok = false;
      }
      if (!category) {
        UI.setError(form.category, "Category wajib diisi.");
        ok = false;
      }
      if (!description) {
        UI.setError(form.description, "Description wajib diisi.");
        ok = false;
      }
      if (!date) {
        UI.setError(form.date, "Tanggal wajib diisi.");
        ok = false;
      }
      if (!ok) return;

      const payload = {
        type: form.type.value,
        amount,
        category,
        description,
        date,
        paymentMethod: form.paymentMethod.value,
        notes: form.notes.value.trim(),
      };

      Store.update((d) => {
        if (isEdit) {
          const i = d.transactions.findIndex((x) => x.id === tx.id);
          if (i >= 0)
            d.transactions[i] = {
              ...d.transactions[i],
              ...payload,
              updatedAt: Date.now(),
            };
        } else {
          d.transactions.push({
            id: Store.uid("tx"),
            ...payload,
            createdAt: Date.now(),
          });
          if (d.settings.notif.transaction) {
            Finance.pushNotification(d, {
              key: `tx:${Date.now()}`,
              type: payload.type === "income" ? "success" : "info",
              icon:
                payload.type === "income"
                  ? "arrow-down-left"
                  : "arrow-up-right",
              message: `${payload.type === "income" ? "Pemasukan" : "Pengeluaran"} baru: ${payload.description} ${Utils.money(payload.amount)}.`,
            });
          }
        }
      });
      m.close();
      UI.toast(
        isEdit
          ? "Transaction updated successfully."
          : "Transaction added successfully.",
      );
    });
    return m;
  }

  /* [TX_FORM_JS: REMOVE] Konfirmasi & hapus transaksi berdasarkan ID */
  async function remove(id) {
    const tx = Store.getData().transactions.find((t) => t.id === id);
    if (!tx) return;
    const ok = await UI.confirm({
      title: "Delete transaction?",
      message: `"${tx.description}" (${Utils.money(tx.amount)}) akan dihapus permanen dari catatanmu.`,
      confirmText: "Delete",
      danger: true,
      icon: "trash-2",
    });
    if (!ok) return;
    Store.update((d) => {
      d.transactions = d.transactions.filter((t) => t.id !== id);
    });
    UI.toast("Transaction deleted successfully.");
  }

  /* [TX_FORM_JS: EDIT] Cari transaksi berdasarkan ID lalu buka modal edit */
  function edit(id) {
    const tx = Store.getData().transactions.find((t) => t.id === id);
    if (tx) open(tx);
  }

  return { open, edit, remove };
})();
