/* ==========================================================
   Saku-in — Transactions page (search, filter, sort, CRUD)
   ========================================================== */
const Transactions = (() => {
  const PAGE_SIZE = 10;
  const state = { search: '', category: 'all', type: 'all', date: 'all', from: '', to: '', sort: 'newest', page: 1 };
  let el = {};

  function dateRange() {
    const t = Utils.today();
    switch (state.date) {
      case 'today': return [t, t];
      case '7d': return [Utils.addDays(t, -6), t];
      case 'month': return [Utils.startOfMonth(t), Utils.endOfMonth(t)];
      case 'lastmonth': { const p = Utils.shiftMonth(t, -1); return [p, Utils.endOfMonth(p)]; }
      case 'year': return [Utils.startOfYear(t), new Date(t.getFullYear(), 11, 31)];
      case 'custom': {
        if (!state.from && !state.to) return null;
        return [state.from ? Utils.parseDate(state.from) : new Date(1970, 0, 1), state.to ? Utils.parseDate(state.to) : new Date(2999, 0, 1)];
      }
      default: return null;
    }
  }

  function filtered() {
    let list = Store.getData().transactions;
    const q = state.search.trim().toLowerCase();
    if (q) {
      list = list.filter((t) => [t.description, t.category, t.paymentMethod, t.notes, String(t.amount)].join(' ').toLowerCase().includes(q));
    }
    if (state.type !== 'all') list = list.filter((t) => t.type === state.type);
    if (state.category !== 'all') {
      const [type, cat] = state.category.split(':');
      list = list.filter((t) => t.type === type && t.category === cat);
    }
    const r = dateRange();
    if (r) list = Finance.between(list, r[0], r[1]);

    const sorters = {
      newest: (a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0),
      oldest: (a, b) => a.date.localeCompare(b.date) || (a.createdAt || 0) - (b.createdAt || 0),
      high: (a, b) => b.amount - a.amount,
      low: (a, b) => a.amount - b.amount,
      az: (a, b) => a.description.localeCompare(b.description, 'id')
    };
    return [...list].sort(sorters[state.sort] || sorters.newest);
  }

  function row(t) {
    const inc = t.type === 'income';
    return `
      <tr>
        <td class="td-date">${Utils.fmtDate(t.date)}</td>
        <td class="td-desc">
          <div class="desc-cell">${UI.catIcon(t.type, t.category)}
            <div><strong>${Utils.esc(t.description)}</strong>
              ${t.notes ? `<small class="muted">${Utils.esc(t.notes)}</small>` : ''}
              <small class="mobile-meta">${Utils.esc(t.category)} · ${Utils.fmtDate(t.date)}<br>${Utils.esc(t.paymentMethod)}</small>
            </div>
          </div>
        </td>
        <td class="td-cat"><span class="chip" style="--c:${Utils.catMeta(t.type, t.category).color}">${Utils.esc(t.category)}</span></td>
        <td class="td-pm"><span class="pm"><i data-lucide="${Utils.PAYMENT_ICONS[t.paymentMethod] || 'wallet'}"></i>${Utils.esc(t.paymentMethod)}</span></td>
        <td class="td-amount ta-r"><strong class="${inc ? 'text-success' : 'text-danger'}">${inc ? '+' : '-'}${Utils.money(t.amount)}</strong></td>
        <td class="td-type"><span class="badge ${t.type}">${inc ? 'Income' : 'Expense'}</span></td>
        <td class="td-action ta-c">
          <div class="row-actions">
            <button class="icon-btn sm" data-edit="${t.id}" aria-label="Edit" title="Edit"><i data-lucide="pencil"></i></button>
            <button class="icon-btn sm danger" data-del="${t.id}" aria-label="Delete" title="Delete"><i data-lucide="trash-2"></i></button>
          </div>
        </td>
      </tr>`;
  }

  function render() {
    const list = filtered();
    const pages = Math.max(Math.ceil(list.length / PAGE_SIZE), 1);
    state.page = Utils.clamp(state.page, 1, pages);
    const pageItems = list.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
    const tot = Finance.totals(list);

    el.summary.innerHTML = `
      <div class="sum-pill"><span>Transaksi</span><strong>${list.length}</strong></div>
      <div class="sum-pill"><span>Income</span><strong class="text-success">${Utils.money(tot.income)}</strong></div>
      <div class="sum-pill"><span>Expense</span><strong class="text-danger">${Utils.money(tot.expense)}</strong></div>
      <div class="sum-pill"><span>Net</span><strong class="${tot.net >= 0 ? 'text-success' : 'text-danger'}">${Utils.money(tot.net, { sign: true })}</strong></div>`;

    const hasFilter = state.search || state.category !== 'all' || state.type !== 'all' || state.date !== 'all';
    el.reset.hidden = !hasFilter;

    if (!list.length) {
      el.tableWrap.innerHTML = hasFilter
        ? UI.empty('search-x', 'Tidak ada transaksi yang cocok', 'Coba ubah kata kunci atau filter.', '<button class="btn btn-ghost btn-sm" data-reset><i data-lucide="rotate-ccw"></i>Reset Filter</button>')
        : UI.empty('receipt', 'Belum ada transaksi', 'Mulai catat pemasukan dan pengeluaranmu.', '<button class="btn btn-primary btn-sm" data-action="add-tx"><i data-lucide="plus"></i>Add Transaction</button>');
      el.pager.innerHTML = '';
    } else {
      el.tableWrap.innerHTML = `
        <table class="tx-table">
          <thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Payment Method</th><th class="ta-r">Amount</th><th>Type</th><th class="ta-c">Action</th></tr></thead>
          <tbody>${pageItems.map(row).join('')}</tbody>
        </table>`;
      renderPager(list.length, pages);
    }
    UI.icons();
  }

  function renderPager(total, pages) {
    const from = (state.page - 1) * PAGE_SIZE + 1;
    const to = Math.min(state.page * PAGE_SIZE, total);
    let btns = '';
    for (let p = 1; p <= pages; p++) {
      if (p === 1 || p === pages || Math.abs(p - state.page) <= 1) btns += `<button class="page-btn ${p === state.page ? 'active' : ''}" data-page="${p}">${p}</button>`;
      else if (Math.abs(p - state.page) === 2) btns += '<span class="page-gap">…</span>';
    }
    el.pager.innerHTML = `
      <span class="muted">Menampilkan ${from}-${to} dari ${total}</span>
      <div class="pages">
        <button class="page-btn" data-page="${state.page - 1}" ${state.page === 1 ? 'disabled' : ''} aria-label="Sebelumnya"><i data-lucide="chevron-left"></i></button>
        ${btns}
        <button class="page-btn" data-page="${state.page + 1}" ${state.page === pages ? 'disabled' : ''} aria-label="Berikutnya"><i data-lucide="chevron-right"></i></button>
      </div>`;
  }

  function fillCategoryFilter() {
    const group = (type, label) => `<optgroup label="${label}">${Utils.CATEGORIES[type].map((c) => `<option value="${type}:${c}">${c}</option>`).join('')}</optgroup>`;
    el.category.innerHTML = `<option value="all">All Categories</option>${group('expense', 'Expense')}${group('income', 'Income')}`;
  }

  function resetFilters() {
    Object.assign(state, { search: '', category: 'all', type: 'all', date: 'all', from: '', to: '', page: 1 });
    el.search.value = '';
    el.category.value = 'all';
    el.type.value = 'all';
    el.date.value = 'all';
    el.from.value = '';
    el.to.value = '';
    el.custom.hidden = true;
    render();
  }

  function init() {
    el = {
      search: document.getElementById('fSearch'),
      category: document.getElementById('fCategory'),
      type: document.getElementById('fType'),
      date: document.getElementById('fDate'),
      from: document.getElementById('fFrom'),
      to: document.getElementById('fTo'),
      custom: document.getElementById('fCustom'),
      sort: document.getElementById('fSort'),
      reset: document.getElementById('fReset'),
      summary: document.getElementById('txSummary'),
      tableWrap: document.getElementById('txTable'),
      pager: document.getElementById('txPager')
    };
    fillCategoryFilter();

    el.search.addEventListener('input', Utils.debounce(() => { state.search = el.search.value; state.page = 1; render(); }, 200));
    el.category.addEventListener('change', () => { state.category = el.category.value; state.page = 1; render(); });
    el.type.addEventListener('change', () => { state.type = el.type.value; state.page = 1; render(); });
    el.sort.addEventListener('change', () => { state.sort = el.sort.value; render(); });
    el.date.addEventListener('change', () => {
      state.date = el.date.value;
      el.custom.hidden = state.date !== 'custom';
      state.page = 1;
      render();
    });
    [el.from, el.to].forEach((i) => i.addEventListener('change', () => { state.from = el.from.value; state.to = el.to.value; state.page = 1; render(); }));
    el.reset.addEventListener('click', resetFilters);

    document.querySelector('.content').addEventListener('click', (e) => {
      const ed = e.target.closest('[data-edit]');
      const del = e.target.closest('[data-del]');
      const pg = e.target.closest('[data-page]');
      if (ed) TxForm.edit(ed.dataset.edit);
      else if (del) TxForm.remove(del.dataset.del);
      else if (pg && !pg.disabled) { state.page = Number(pg.dataset.page); render(); el.tableWrap.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      else if (e.target.closest('[data-reset]')) resetFilters();
    });

    render();
    window.addEventListener('sakuin:data', render);
  }

  return { init };
})();
