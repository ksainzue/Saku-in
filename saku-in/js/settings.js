/* ==========================================================
   Saku-in — Settings
   ========================================================== */
const Settings = (() => {
  const saved = (msg = "Settings saved.") => UI.toast(msg);

  function fill() {
    const s = Store.getData().settings;
    const activeTheme = s.theme === "system" ? "dark" : s.theme;
    document.getElementById("setCurrency").innerHTML = UI.options(
      Object.keys(Utils.CURRENCIES),
      s.currency,
      Utils.CURRENCIES,
    );
    document.getElementById("setCategory").innerHTML = UI.options(
      Utils.CATEGORIES.expense,
      s.defaultCategory,
    );
    document.getElementById("setPayment").innerHTML = UI.options(
      Utils.PAYMENT_METHODS,
      s.defaultPaymentMethod,
    );
    document.querySelectorAll("input[name=theme]").forEach((r) => {
      r.checked = r.value === activeTheme;
    });
    document.querySelectorAll("[data-notif]").forEach((t) => {
      t.checked = !!s.notif[t.dataset.notif];
    });
  }

  function changePassword() {
    const m = UI.modal({
      title: "Change Password",
      subtitle: "Gunakan minimal 8 karakter.",
      icon: '<i data-lucide="lock"></i>',
      size: "sm",
      body: `
        <form id="pwForm" novalidate>
          ${[
            "current|Current Password",
            "password|New Password",
            "confirm|Confirm New Password",
          ]
            .map((x) => {
              const [n, l] = x.split("|");
              return `<div class="field"><label for="pw_${n}">${l}</label>
              <div class="input-wrap has-suffix"><input id="pw_${n}" type="password" name="${n}" autocomplete="${n === "current" ? "current-password" : "new-password"}">
              <button type="button" class="icon-btn sm suffix-btn toggle-pass" aria-label="Tampilkan password"><i data-lucide="eye"></i></button></div></div>`;
            })
            .join("")}
        </form>`,
      footer: `<button type="button" class="btn btn-ghost" data-close>Cancel</button>
        <button type="submit" form="pwForm" class="btn btn-primary"><i data-lucide="check"></i>Update Password</button>`,
    });
    const f = m.q("#pwForm");
    UI.bindPasswordToggles(m.el);
    UI.bindClearOnInput(f);
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      UI.clearErrors(f);
      const u = Layout.user;
      let ok = true;
      if (!f.current.value) {
        UI.setError(f.current, "Password saat ini wajib diisi.");
        ok = false;
      }
      if (f.password.value.length < 8) {
        UI.setError(f.password, "Password baru minimal 8 karakter.");
        ok = false;
      }
      if (f.password.value !== f.confirm.value) {
        UI.setError(f.confirm, "Konfirmasi password tidak sama.");
        ok = false;
      }
      if (!ok) return;
      if (f.current.value === f.password.value) {
        return UI.setError(
          f.password,
          "Password baru harus berbeda dari password lama.",
        );
      }

      const btn = m.q('button[type="submit"]');
      UI.setLoading(btn, true, "Updating...");
      try {
        const res = await fetch("../../api/auth.php?action=change_password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            current: f.current.value,
            password: f.password.value,
            confirm: f.confirm.value,
          }),
        });
        const text = await res.text();
        let json;
        try {
          json = JSON.parse(text);
        } catch (parseErr) {
          console.error("Response server bukan JSON:", text);
          UI.setLoading(btn, false);
          return UI.setError(f.current, "Error server: " + text.slice(0, 80));
        }

        if (!res.ok || !json.ok) {
          UI.setLoading(btn, false);
          if (json.errors && json.errors.current) {
            return UI.setError(f.current, json.errors.current);
          }
          if (json.errors && json.errors.password) {
            return UI.setError(f.password, json.errors.password);
          }
          if (json.errors && json.errors.confirm) {
            return UI.setError(f.confirm, json.errors.confirm);
          }
          return UI.setError(
            f.current,
            json.message || "Gagal mengubah password.",
          );
        }

        await Store.setPassword(u.id, f.password.value);
        m.close();
        saved("Password changed successfully.");
      } catch (err) {
        console.error(err);
        UI.setLoading(btn, false);
        UI.setError(f.current, "Gagal terhubung ke server.");
      }
    });
  }

  function exportData() {
    const u = Layout.user;
    const payload = {
      app: "Saku-in",
      version: 1,
      exportedAt: new Date().toISOString(),
      profile: { name: u.name, email: u.email, phone: u.phone, dob: u.dob },
      data: Store.getData(),
    };
    Utils.download(
      `saku-in-backup_${Utils.isoDate(new Date())}.json`,
      JSON.stringify(payload, null, 2),
      "application/json",
    );
    saved("Data exported successfully.");
  }

  function importData(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      let json;
      try {
        json = JSON.parse(reader.result);
      } catch (e) {
        return UI.toast("File JSON tidak valid.", "error");
      }
      const d = json && (json.data || json);
      const valid =
        d &&
        Array.isArray(d.transactions) &&
        d.transactions.every(
          (t) =>
            t &&
            typeof t.amount === "number" &&
            ["income", "expense"].includes(t.type) &&
            /^\d{4}-\d{2}-\d{2}$/.test(t.date),
        );
      if (!valid)
        return UI.toast("Format backup Saku-in tidak dikenali.", "error");
      const ok = await UI.confirm({
        title: "Import data?",
        message: `${d.transactions.length} transaksi, ${(d.budgets || []).length} budget, dan ${(d.goals || []).length} savings akan menggantikan data saat ini.`,
        confirmText: "Import",
        icon: "upload",
      });
      if (!ok) return;
      const current = Store.getData();
      const next = Store.normalize({
        ...d,
        settings: { ...current.settings, ...(d.settings || {}) },
      });
      next.transactions = next.transactions.map((t) => ({
        id: t.id || Store.uid("tx"),
        category: "Other",
        description: "-",
        paymentMethod: "Cash",
        notes: "",
        createdAt: Date.now(),
        ...t,
      }));
      Store.saveData(next);
      Utils.currency = next.settings.currency;
      const nextTheme =
        next.settings.theme === "system" ? "dark" : next.settings.theme;
      UI.applyTheme(nextTheme);
      fill();
      saved("Data imported successfully.");
    };
    reader.readAsText(file);
  }

  async function clearAll() {
    const ok = await UI.confirm({
      title: "Are you sure?",
      message: "Semua transaksi, budget, dan savings akan dihapus.",
      confirmText: "Delete Everything",
      cancelText: "Cancel",
      danger: true,
      icon: "trash-2",
    });
    if (!ok) return;
    Store.update((d) => {
      d.transactions = [];
      d.budgets = [];
      d.goals = [];
      d.notifications = [];
    });
    saved("All data has been cleared.");
  }

  function bindNav() {
    const links = document.querySelectorAll(".settings-nav a");
    links.forEach((a) =>
      a.addEventListener("click", (e) => {
        e.preventDefault();
        document
          .querySelector(a.getAttribute("href"))
          .scrollIntoView({ behavior: "smooth", block: "start" });
      }),
    );
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((en) => {
            if (en.isIntersecting)
              links.forEach((a) =>
                a.classList.toggle(
                  "active",
                  a.getAttribute("href") === `#${en.target.id}`,
                ),
              );
          });
        },
        { rootMargin: "-30% 0px -60% 0px" },
      );
      document
        .querySelectorAll(".settings-section")
        .forEach((s) => io.observe(s));
    }
    if (location.hash)
      setTimeout(() => {
        const t = document.querySelector(location.hash);
        if (t) t.scrollIntoView({ behavior: "smooth" });
      }, 200);
  }

  function init() {
    fill();
    bindNav();

    document
      .getElementById("changePassBtn")
      ?.addEventListener("click", changePassword);
    document.getElementById("setCurrency")?.addEventListener("change", (e) => {
      Store.update((d) => {
        d.settings.currency = e.target.value;
      });
      Utils.currency = e.target.value;
      saved(`Currency changed to ${e.target.value}.`);
    });
    document.getElementById("setCategory")?.addEventListener("change", (e) => {
      Store.update((d) => {
        d.settings.defaultCategory = e.target.value;
      });
      saved();
    });
    document.getElementById("setPayment")?.addEventListener("change", (e) => {
      Store.update((d) => {
        d.settings.defaultPaymentMethod = e.target.value;
      });
      saved();
    });

    document.querySelectorAll("input[name=theme]").forEach((r) =>
      r.addEventListener("change", () => {
        Store.update(
          (d) => {
            d.settings.theme = r.value;
          },
          { silent: true },
        );
        UI.applyTheme(r.value);
        saved(
          `Theme set to ${r.value === "dark" ? "Dark Mode" : "Light Mode"}.`,
        );
      }),
    );
    window.addEventListener("sakuin:theme", () => {
      const pref = UI.currentThemePref();
      const normalizedPref = pref === "system" ? "dark" : pref;
      document.querySelectorAll("input[name=theme]").forEach((r) => {
        r.checked = r.value === normalizedPref;
      });
    });

    document.querySelectorAll("[data-notif]").forEach((t) =>
      t.addEventListener("change", () => {
        Store.update((d) => {
          d.settings.notif[t.dataset.notif] = t.checked;
        });
        saved(
          `${t.closest(".setting-row").querySelector("strong").textContent} ${t.checked ? "enabled" : "disabled"}.`,
        );
      }),
    );

    document
      .getElementById("exportData")
      ?.addEventListener("click", exportData);
    document
      .getElementById("importData")
      ?.addEventListener("click", () =>
        document.getElementById("importFile")?.click(),
      );
    document.getElementById("importFile")?.addEventListener("change", (e) => {
      importData(e.target.files[0]);
      e.target.value = "";
    });
    document.getElementById("clearData")?.addEventListener("click", clearAll);
  }

  return { init };
})();
