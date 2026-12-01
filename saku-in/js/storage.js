/* ==========================================================
   Saku-in — Storage layer (localStorage as a simulated DB)

   Keys
     sakuin_users            → [{ id, name, email, passwordHash, salt, ... }]
     sakuin_session          → { userId, email, loginAt, remember }
     sakuin_data_<userId>    → { transactions, budgets, goals, notifications, settings }
     sakuin_theme            → 'light' | 'dark' | 'system' (read by boot.js)
   ========================================================== */
const Store = (() => {
  const KEYS = {
    users: "sakuin_users",
    session: "sakuin_session",
    theme: "sakuin_theme",
    lastEmail: "sakuin_last_email",
    flash: "sakuin_flash",
    prefill: "sakuin_prefill_email",
    dataPrefix: "sakuin_data_",
  };

  const DEFAULT_SETTINGS = {
    theme: "system",
    currency: "IDR",
    defaultCategory: "Food",
    defaultPaymentMethod: "E-Wallet",
    monthlyIncomeTarget: 9000000,
    monthlySavingsTarget: 8000000,
    notif: { budget: true, goal: true, monthly: true, transaction: true },
    email: { newsletter: false, updates: true, security: true },
    sidebarCollapsed: false,
  };

  const clone = (o) => JSON.parse(JSON.stringify(o));

  function read(key, fallback, area = localStorage) {
    try {
      const v = area.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function write(key, value, area = localStorage) {
    try {
      area.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.error("[Saku-in] Storage write failed", e);
      if (window.UI)
        UI.toast("Penyimpanan browser penuh atau diblokir.", "error");
      return false;
    }
  }

  const remove = (key, area = localStorage) => {
    try {
      area.removeItem(key);
    } catch (e) {
      /* ignore */
    }
  };

  const uid = (prefix = "id") =>
    `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

  /* ---------------- password hashing (simulation) ---------------- */
  function randomSalt() {
    const bytes = new Uint8Array(16);
    (window.crypto || {}).getRandomValues
      ? crypto.getRandomValues(bytes)
      : bytes.forEach((_, i) => {
          bytes[i] = Math.random() * 256;
        });
    return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  function cyrb53(str, seed = 0) {
    let h1 = 0xdeadbeef ^ seed,
      h2 = 0x41c6ce57 ^ seed;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 =
      Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
      Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 =
      Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
      Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (
      (h2 >>> 0).toString(16).padStart(8, "0") +
      (h1 >>> 0).toString(16).padStart(8, "0")
    );
  }

  const canSha256 = () =>
    !!(window.crypto && crypto.subtle && window.TextEncoder);

  async function hashPassword(
    password,
    salt,
    algo = canSha256() ? "sha256" : "cyrb",
  ) {
    const input = `${salt}:${password}`;
    if (algo === "sha256" && canSha256()) {
      const buf = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(input),
      );
      return (
        "sha256$" +
        [...new Uint8Array(buf)]
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("")
      );
    }
    return "cyrb$" + cyrb53(input, 7) + cyrb53(input, 13);
  }

  async function verifyPassword(password, user) {
    if (!user || !user.passwordHash) return false;
    const algo = user.passwordHash.split("$")[0];
    return (
      (await hashPassword(password, user.salt, algo)) === user.passwordHash
    );
  }

  /* ---------------- users ---------------- */
  const getUsers = () => read(KEYS.users, []);
  const saveUsers = (list) => write(KEYS.users, list);
  const normEmail = (e) =>
    String(e || "")
      .trim()
      .toLowerCase();
  const findUserByEmail = (email) =>
    getUsers().find((u) => u.email === normEmail(email)) || null;
  const getUser = (id) => getUsers().find((u) => u.id === id) || null;

  function updateUser(id, patch) {
    const users = getUsers();
    const i = users.findIndex((u) => u.id === id);
    if (i < 0) return null;
    users[i] = { ...users[i], ...patch };
    saveUsers(users);
    window.dispatchEvent(new CustomEvent("sakuin:user"));
    return users[i];
  }

  async function setPassword(id, password) {
    const salt = randomSalt();
    const passwordHash = await hashPassword(password, salt);
    return updateUser(id, { salt, passwordHash });
  }

  /* ---------------- session ---------------- */
  function getSession() {
    return (
      read(KEYS.session, null, sessionStorage) ||
      read(KEYS.session, null, localStorage)
    );
  }

  function setSession(session, remember) {
    clearSession();
    write(KEYS.session, session, remember ? localStorage : sessionStorage);
  }

  function clearSession() {
    remove(KEYS.session, localStorage);
    remove(KEYS.session, sessionStorage);
  }

  function currentUser() {
    const s = getSession();
    return s ? getUser(s.userId) : null;
  }

  /* ---------------- per-user data ---------------- */
  const emptyData = () => ({
    transactions: [],
    budgets: [],
    goals: [],
    notifications: [],
    settings: clone(DEFAULT_SETTINGS),
  });

  function normalize(d) {
    const base = emptyData();
    d = d && typeof d === "object" ? d : {};
    const s = d.settings || {};
    return {
      transactions: Array.isArray(d.transactions) ? d.transactions : [],
      budgets: Array.isArray(d.budgets) ? d.budgets : [],
      goals: Array.isArray(d.goals) ? d.goals : [],
      notifications: Array.isArray(d.notifications) ? d.notifications : [],
      settings: {
        ...base.settings,
        ...s,
        notif: { ...base.settings.notif, ...(s.notif || {}) },
        email: { ...base.settings.email, ...(s.email || {}) },
      },
    };
  }

  const activeUserId = () => (getSession() || {}).userId;

  function getData(userId = activeUserId()) {
    return normalize(read(KEYS.dataPrefix + userId, null));
  }

  function saveData(data, { silent = false, userId = activeUserId() } = {}) {
    if (!userId) return false;
    const ok = write(KEYS.dataPrefix + userId, normalize(data));
    if (ok && !silent) window.dispatchEvent(new CustomEvent("sakuin:data"));
    return ok;
  }

  /** Read → mutate → save in one step. */
  function update(mutator, opts) {
    const d = Store.getData();
    const result = mutator(d);
    Store.saveData(d, opts);
    return result === undefined ? d : result;
  }

  /* ---------------- accounts ---------------- */
  async function createUser({ name, email, password, phone = "", dob = "" }) {
    const salt = randomSalt();
    const passwordHash = await hashPassword(password, salt);
    const user = {
      id: uid("usr"),
      name: String(name).trim(),
      email: normEmail(email),
      passwordHash,
      salt,
      phone,
      dob,
      avatar: "",
      createdAt: Date.now(),
    };
    const users = getUsers();
    users.push(user);
    saveUsers(users);
    write(KEYS.dataPrefix + user.id, emptyData());
    return user;
  }

  /* ---------------- flash messages (survive a redirect) ---------------- */
  const setFlash = (message, type = "success") =>
    write(KEYS.flash, { message, type }, sessionStorage);
  const takeFlash = () => {
    const f = read(KEYS.flash, null, sessionStorage);
    remove(KEYS.flash, sessionStorage);
    return f;
  };

  return {
    KEYS,
    DEFAULT_SETTINGS,
    ensureDemoAccount: () => null,
    read,
    write,
    remove,
    uid,
    hashPassword,
    verifyPassword,
    setPassword,
    getUsers,
    findUserByEmail,
    getUser,
    updateUser,
    createUser,
    getSession,
    setSession,
    clearSession,
    currentUser,
    getData,
    saveData,
    update,
    emptyData,
    normalize,
    setFlash,
    takeFlash,
  };
})();
window.Store = Store;
