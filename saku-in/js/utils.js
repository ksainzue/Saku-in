/* ==========================================================
   Saku-in — Utilities: constants, formatting, dates, helpers
   ========================================================== */
const Utils = (() => {
  const CATEGORIES = {
    expense: ['Food', 'Transportation', 'Shopping', 'Bills', 'Entertainment', 'Health', 'Education', 'Other'],
    income: ['Salary', 'Business', 'Freelance', 'Investment', 'Gift', 'Other']
  };

  const PAYMENT_METHODS = ['Cash', 'Bank Transfer', 'E-Wallet', 'Debit Card', 'Credit Card'];

  const CATEGORY_META = {
    expense: {
      Food: { icon: 'utensils', color: '#f97316' },
      Transportation: { icon: 'car', color: '#3b82f6' },
      Shopping: { icon: 'shopping-bag', color: '#ec4899' },
      Bills: { icon: 'receipt', color: '#8b5cf6' },
      Entertainment: { icon: 'clapperboard', color: '#eab308' },
      Health: { icon: 'heart-pulse', color: '#14b8a6' },
      Education: { icon: 'graduation-cap', color: '#06b6d4' },
      Other: { icon: 'layers', color: '#94a3b8' }
    },
    income: {
      Salary: { icon: 'briefcase', color: '#10b981' },
      Business: { icon: 'store', color: '#22c55e' },
      Freelance: { icon: 'laptop', color: '#0ea5e9' },
      Investment: { icon: 'trending-up', color: '#6366f1' },
      Gift: { icon: 'gift', color: '#f43f5e' },
      Other: { icon: 'coins', color: '#64748b' }
    }
  };

  const PAYMENT_ICONS = {
    Cash: 'banknote',
    'Bank Transfer': 'landmark',
    'E-Wallet': 'smartphone',
    'Debit Card': 'credit-card',
    'Credit Card': 'credit-card'
  };

  const GOAL_ICONS = ['target', 'shield', 'laptop', 'plane', 'home', 'car', 'graduation-cap', 'heart', 'gift', 'smartphone'];

  const CURRENCIES = {
    IDR: 'Rupiah Indonesia (IDR)',
    USD: 'US Dollar (USD)',
    SGD: 'Singapore Dollar (SGD)',
    MYR: 'Malaysian Ringgit (MYR)'
  };

  const LOGO_SVG = `<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs><linearGradient id="sakuinLogoG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b82f6"/><stop offset="1" stop-color="#1e3a8a"/></linearGradient></defs><rect width="48" height="48" rx="14" fill="url(#sakuinLogoG)"/><path d="M12 17h24a2 2 0 0 1 2 2v4c0 7.7-6.3 14-14 14S10 30.7 10 23v-4a2 2 0 0 1 2-2z" fill="#fff" fill-opacity=".96"/><path d="M17 23c2 2.8 4.4 4.2 7 4.2s5-1.4 7-4.2" stroke="#1e3a8a" stroke-width="2.6" fill="none" stroke-linecap="round"/><circle cx="24" cy="11.5" r="4" fill="#34d399"/></svg>`;

  let currency = 'IDR';

  /* ---------- formatting ---------- */
  const groupDigits = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  function money(n, { sign = false } = {}) {
    n = Number(n) || 0;
    const neg = n < 0;
    const abs = Math.abs(Math.round(n));
    let s;
    if (currency === 'IDR') {
      s = 'Rp' + groupDigits(abs);
    } else {
      s = new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(abs);
    }
    return (neg ? '-' : sign && n > 0 ? '+' : '') + s;
  }

  function compact(n) {
    n = Number(n) || 0;
    const a = Math.abs(n);
    const sg = n < 0 ? '-' : '';
    const t = (x) => (Math.round(x * 10) / 10).toString().replace('.', ',');
    if (currency === 'IDR') {
      if (a >= 1e9) return `${sg}Rp${t(a / 1e9)}M`;
      if (a >= 1e6) return `${sg}Rp${t(a / 1e6)}jt`;
      if (a >= 1e3) return `${sg}Rp${t(a / 1e3)}rb`;
      return `${sg}Rp${a}`;
    }
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 }).format(n);
  }

  const pct = (n, digits = 0) => `${(Number(n) || 0).toFixed(digits).replace('.', ',')}%`;

  const parseMoney = (v) => Number(String(v ?? '').replace(/\D/g, '')) || 0;
  const moneyInputValue = (n) => (n ? groupDigits(Math.round(n)) : '');

  /** Live thousand-separator formatting for amount inputs */
  function bindMoneyInput(input) {
    if (!input) return;
    const fmt = () => {
      const digits = input.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 15);
      input.value = digits ? groupDigits(digits) : '';
    };
    input.setAttribute('inputmode', 'numeric');
    input.addEventListener('input', fmt);
    fmt();
  }

  /* ---------- dates ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseDate = (s) => {
    const [y, m, d] = String(s).split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  };
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const addDays = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
  const shiftMonth = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1);
  const startOfMonth = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
  const endOfMonth = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const startOfWeek = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const startOfYear = (d) => new Date(d.getFullYear(), 0, 1);
  const daysBetween = (a, b) => Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()) - new Date(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);
  const minDate = (a, b) => (a < b ? a : b);
  const maxDate = (a, b) => (a > b ? a : b);

  const toDate = (s) => (s instanceof Date ? s : typeof s === 'number' ? new Date(s) : parseDate(s));
  const fmtDate = (s, opts = { day: 'numeric', month: 'short', year: 'numeric' }) => toDate(s).toLocaleDateString('id-ID', opts);
  const fmtDateLong = (s) => fmtDate(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const fmtMonth = (d) => toDate(d).toLocaleDateString('id-ID', { month: 'short', year: '2-digit' });

  function relTime(ts) {
    const diff = (Date.now() - ts) / 1000;
    if (diff < 60) return 'Baru saja';
    if (diff < 3600) return `${Math.floor(diff / 60)} menit lalu`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} jam lalu`;
    if (diff < 604800) return `${Math.floor(diff / 86400)} hari lalu`;
    return fmtDate(new Date(ts));
  }

  /* ---------- misc helpers ---------- */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s).trim());
  const initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
  const clamp = (n, a, b) => Math.min(Math.max(n, a), b);

  function catMeta(type, category) {
    const group = CATEGORY_META[type] || CATEGORY_META.expense;
    return group[category] || group.Other || { icon: 'circle', color: '#94a3b8' };
  }

  function hexToRgba(hex, alpha = 1) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
  }

  function debounce(fn, ms = 250) {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
  }

  function download(filename, content, mime = 'text/plain') {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const csvCell = (v) => {
    const s = String(v ?? '');
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const toCSV = (rows) => '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\n');

  return {
    CATEGORIES, PAYMENT_METHODS, CATEGORY_META, PAYMENT_ICONS, GOAL_ICONS, CURRENCIES, LOGO_SVG,
    get currency() { return currency; },
    set currency(c) { currency = CURRENCIES[c] ? c : 'IDR'; },
    money, compact, pct, parseMoney, moneyInputValue, bindMoneyInput, groupDigits,
    isoDate, parseDate, today, addDays, shiftMonth, startOfMonth, endOfMonth, startOfWeek, startOfYear,
    daysBetween, minDate, maxDate, fmtDate, fmtDateLong, fmtMonth, relTime,
    esc, isEmail, initials, clamp, catMeta, hexToRgba, debounce, download, toCSV
  };
})();
