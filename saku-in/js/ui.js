/* ==========================================================
   Saku-in — UI kit: icons, toast, modal, confirm, theme,
   form helpers and Chart.js helpers
   ========================================================== */
const UI = (() => {
  /* ---------- icons ---------- */
  function icons() {
    if (window.lucide && typeof lucide.createIcons === 'function') {
      lucide.createIcons({ attrs: { 'stroke-width': 2 } });
    }
  }

  /* ---------- toast ---------- */
  const TOAST_ICONS = { success: 'check-circle-2', error: 'x-circle', warning: 'alert-triangle', info: 'info' };

  function toast(message, type = 'success') {
    let root = document.getElementById('toast-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'toast-root';
      document.body.appendChild(root);
    }
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.innerHTML = `<span class="toast-icon"><i data-lucide="${TOAST_ICONS[type] || 'info'}"></i></span>
      <span class="toast-msg">${Utils.esc(message)}</span>
      <button class="toast-close" aria-label="Tutup"><i data-lucide="x"></i></button>`;
    root.appendChild(el);
    icons();
    requestAnimationFrame(() => el.classList.add('show'));
    let gone = false;
    const close = () => {
      if (gone) return;
      gone = true;
      el.classList.remove('show');
      setTimeout(() => el.remove(), 300);
    };
    el.querySelector('.toast-close').addEventListener('click', close);
    setTimeout(close, 3500);
  }

  function showFlash() {
    const f = Store.takeFlash();
    if (f) setTimeout(() => toast(f.message, f.type), 150);
  }

  /* ---------- modal ---------- */
  function modal({ title, subtitle = '', body = '', footer = '', size = 'md', icon = '', onClose } = {}) {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal modal-${size}" role="dialog" aria-modal="true" aria-label="${Utils.esc(title)}">
        <div class="modal-header">
          ${icon ? `<span class="modal-icon">${icon}</span>` : ''}
          <div class="modal-titles"><h3>${Utils.esc(title)}</h3>${subtitle ? `<p>${Utils.esc(subtitle)}</p>` : ''}</div>
          <button type="button" class="icon-btn modal-close" aria-label="Tutup"><i data-lucide="x"></i></button>
        </div>
        <div class="modal-body">${body}</div>
        ${footer ? `<div class="modal-footer">${footer}</div>` : ''}
      </div>`;
    document.body.appendChild(overlay);
    document.body.classList.add('modal-open');
    icons();
    requestAnimationFrame(() => overlay.classList.add('show'));

    let closed = false;
    const onKey = (e) => { if (e.key === 'Escape' && overlay === [...document.querySelectorAll('.modal-overlay')].pop()) close(); };
    function close() {
      if (closed) return;
      closed = true;
      overlay.classList.remove('show');
      document.removeEventListener('keydown', onKey);
      setTimeout(() => {
        overlay.remove();
        if (!document.querySelector('.modal-overlay')) document.body.classList.remove('modal-open');
      }, 250);
      if (onClose) onClose();
    }
    overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
    overlay.querySelector('.modal-close').addEventListener('click', close);
    overlay.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
    document.addEventListener('keydown', onKey);
    setTimeout(() => {
      const first = overlay.querySelector('[autofocus], .modal-body input:not([type=hidden]):not([type=radio]):not([type=checkbox]):not([disabled]), .modal-body select, .modal-body textarea');
      if (first && window.innerWidth > 640) first.focus();
    }, 80);

    return { el: overlay, close, q: (s) => overlay.querySelector(s), qa: (s) => overlay.querySelectorAll(s) };
  }

  /** Promise-based confirmation dialog. */
  function confirm({ title = 'Are you sure?', message = '', confirmText = 'Confirm', cancelText = 'Cancel', danger = false, icon = danger ? 'alert-triangle' : 'help-circle' } = {}) {
    return new Promise((resolve) => {
      let answered = false;
      const m = modal({
        title,
        size: 'sm',
        body: `<div class="confirm-body">
            <span class="confirm-icon ${danger ? 'danger' : ''}"><i data-lucide="${icon}"></i></span>
            <h3>${Utils.esc(title)}</h3>
            ${message ? `<p>${Utils.esc(message)}</p>` : ''}
          </div>`,
        footer: `<button type="button" class="btn btn-ghost" data-act="cancel">${Utils.esc(cancelText)}</button>
          <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-act="ok">${Utils.esc(confirmText)}</button>`,
        onClose: () => { if (!answered) resolve(false); }
      });
      m.el.classList.add('modal-confirm');
      m.q('[data-act="cancel"]').addEventListener('click', () => m.close());
      m.q('[data-act="ok"]').addEventListener('click', () => { answered = true; resolve(true); m.close(); });
      setTimeout(() => m.q('[data-act="ok"]').focus(), 80);
    });
  }

  /* ---------- form helpers ---------- */
  function setError(input, message) {
    const field = input.closest('.field') || input.parentElement;
    field.classList.add('invalid');
    let err = field.querySelector('.field-error');
    if (!err) {
      err = document.createElement('small');
      err.className = 'field-error';
      field.appendChild(err);
    }
    err.textContent = message;
  }

  function clearErrors(root) {
    root.querySelectorAll('.field.invalid').forEach((f) => f.classList.remove('invalid'));
    root.querySelectorAll('.form-alert').forEach((a) => { a.hidden = true; });
  }

  function bindClearOnInput(root) {
    root.querySelectorAll('input, select, textarea').forEach((el) => {
      el.addEventListener('input', () => { const f = el.closest('.field'); if (f) f.classList.remove('invalid'); });
    });
  }

  function bindPasswordToggles(root = document) {
    root.querySelectorAll('.toggle-pass').forEach((btn) => {
      btn.addEventListener('click', () => {
        const input = btn.parentElement.querySelector('input');
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        btn.setAttribute('aria-label', show ? 'Sembunyikan password' : 'Tampilkan password');
        btn.innerHTML = `<i data-lucide="${show ? 'eye-off' : 'eye'}"></i>`;
        icons();
      });
    });
  }

  function setLoading(btn, loading, text = 'Memproses...') {
    if (!btn) return;
    if (loading) {
      btn.dataset.html = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = `<span class="spinner"></span>${Utils.esc(text)}`;
    } else {
      btn.disabled = false;
      if (btn.dataset.html) btn.innerHTML = btn.dataset.html;
      icons();
    }
  }

  const options = (list, selected, labels = {}) =>
    list.map((v) => `<option value="${Utils.esc(v)}" ${v === selected ? 'selected' : ''}>${Utils.esc(labels[v] || v)}</option>`).join('');

  /* ---------- reusable fragments ---------- */
  function catIcon(type, category, size = '') {
    const meta = Utils.catMeta(type, category);
    return `<span class="cat-icon ${size}" style="--c:${meta.color}"><i data-lucide="${meta.icon}"></i></span>`;
  }

  function avatar(user, cls = '') {
    if (user && user.avatar) return `<span class="avatar ${cls}"><img src="${user.avatar}" alt="${Utils.esc(user.name)}"></span>`;
    return `<span class="avatar ${cls}">${Utils.esc(Utils.initials(user && user.name))}</span>`;
  }

  function empty(icon, title, text = '', action = '') {
    return `<div class="empty-state"><span class="empty-icon"><i data-lucide="${icon}"></i></span>
      <h4>${Utils.esc(title)}</h4>${text ? `<p>${Utils.esc(text)}</p>` : ''}${action}</div>`;
  }

  /* ---------- theme ---------- */
  const mql = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function resolveTheme(pref) {
    return pref === 'dark' || (pref === 'system' && mql && mql.matches) ? 'dark' : 'light';
  }

  function applyTheme(pref) {
    pref = ['light', 'dark', 'system'].includes(pref) ? pref : 'system';
    try { localStorage.setItem(Store.KEYS.theme, pref); } catch (e) { /* ignore */ }
    const next = resolveTheme(pref);
    const changed = document.documentElement.getAttribute('data-theme') !== next;
    document.documentElement.setAttribute('data-theme', next);
    if (changed) window.dispatchEvent(new CustomEvent('sakuin:theme'));
  }

  const currentThemePref = () => { try { return localStorage.getItem(Store.KEYS.theme) || 'system'; } catch (e) { return 'system'; } };

  if (mql && mql.addEventListener) {
    mql.addEventListener('change', () => { if (currentThemePref() === 'system') applyTheme('system'); });
  }

  /* ---------- charts ---------- */
  const charts = {};

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function chartTheme() {
    return {
      text: cssVar('--chart-text') || '#64748b',
      grid: cssVar('--chart-grid') || 'rgba(0,0,0,.06)',
      tooltipBg: cssVar('--tooltip-bg') || '#0f1f4b',
      success: '#10b981',
      danger: '#ef4444',
      accent: '#3b82f6',
      warning: '#f59e0b'
    };
  }

  function chart(canvasId, config) {
    const el = document.getElementById(canvasId);
    if (!el) return null;
    if (charts[canvasId]) { charts[canvasId].destroy(); delete charts[canvasId]; }
    if (!window.Chart) {
      el.parentElement.innerHTML = '<p class="chart-fallback">Grafik membutuhkan koneksi internet untuk memuat Chart.js.</p>';
      return null;
    }
    const t = chartTheme();
    Chart.defaults.font.family = "'Plus Jakarta Sans', system-ui, sans-serif";
    Chart.defaults.color = t.text;
    charts[canvasId] = new Chart(el, config);
    return charts[canvasId];
  }

  function tooltip() {
    const t = chartTheme();
    return {
      backgroundColor: t.tooltipBg,
      titleColor: '#fff',
      bodyColor: '#e2e8f0',
      padding: 12,
      cornerRadius: 12,
      boxPadding: 6,
      usePointStyle: true,
      titleFont: { weight: '700' },
      callbacks: {
        label: (ctx) => {
          const v = ctx.parsed && typeof ctx.parsed === 'object' ? (ctx.chart.options.indexAxis === 'y' ? ctx.parsed.x : ctx.parsed.y) : ctx.parsed;
          return ` ${ctx.dataset.label || ctx.label}: ${Utils.money(v)}`;
        }
      }
    };
  }

  function axisOptions({ legend = false, indexAxis = 'x', stacked = false } = {}) {
    const t = chartTheme();
    const valueAxis = { beginAtZero: true, grid: { color: t.grid }, border: { display: false }, ticks: { color: t.text, maxTicksLimit: 6, callback: (v) => Utils.compact(v) }, stacked };
    const catAxis = { grid: { display: false }, border: { display: false }, ticks: { color: t.text, maxRotation: 0, autoSkip: true, autoSkipPadding: 12 }, stacked };
    return {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis,
      interaction: { mode: 'index', intersect: false },
      animation: { duration: 700, easing: 'easeOutQuart' },
      plugins: {
        legend: { display: legend, position: 'bottom', labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 18, color: t.text } },
        tooltip: tooltip()
      },
      scales: indexAxis === 'y' ? { x: valueAxis, y: catAxis } : { x: catAxis, y: valueAxis }
    };
  }

  /** Vertical gradient fill for line datasets. */
  function gradient(hex, top = 0.32) {
    return (ctx) => {
      const { chart: c } = ctx;
      const area = c.chartArea;
      if (!area) return Utils.hexToRgba(hex, 0.1);
      const g = c.ctx.createLinearGradient(0, area.top, 0, area.bottom);
      g.addColorStop(0, Utils.hexToRgba(hex, top));
      g.addColorStop(1, Utils.hexToRgba(hex, 0));
      return g;
    };
  }

  return {
    icons, toast, showFlash, modal, confirm,
    setError, clearErrors, bindClearOnInput, bindPasswordToggles, setLoading, options,
    catIcon, avatar, empty,
    applyTheme, resolveTheme, currentThemePref,
    chart, chartTheme, axisOptions, tooltip, gradient
  };
})();
