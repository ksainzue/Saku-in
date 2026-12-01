/* ==========================================================
   Saku-in — Authentication (client-side simulation)
   Register → Login → (session) → Logout
   ========================================================== */
const Auth = (() => {
  const root = () => window.SAKUIN_ROOT || "./";

  /* ---------------- core ---------------- */
  async function register({ name, email, password, demoData = true }) {
    if (Store.findUserByEmail(email)) throw new Error("EMAIL_TAKEN");
    return Store.createUser({ name, email, password }, { demoData });
  }

  async function login(email, password, remember) {
    const user = Store.findUserByEmail(email);
    if (!user || !(await Store.verifyPassword(password, user))) return null;
    Store.setSession(
      {
        userId: user.id,
        email: user.email,
        loginAt: Date.now(),
        remember: !!remember,
      },
      remember,
    );
    try {
      if (remember) localStorage.setItem(Store.KEYS.lastEmail, user.email);
      else localStorage.removeItem(Store.KEYS.lastEmail);
    } catch (e) {
      /* ignore */
    }
    UI.applyTheme(Store.getData(user.id).settings.theme);
    return user;
  }

  function logout() {
    Store.clearSession();
    Store.setFlash("Kamu telah logout. Sampai jumpa lagi!", "info");
    location.replace(root() + "login.html");
  }

  /** Returns the logged-in user or redirects to Login. */
  function requireAuth() {
    const s = Store.getSession();
    const user = s ? Store.getUser(s.userId) : null;
    if (!user) {
      Store.clearSession();
      location.replace(root() + "login.html");
      return null;
    }
    return user;
  }

  /* ---------------- page helpers ---------------- */
  function showAlert(form, message, type = "error") {
    const a = form.querySelector(".form-alert");
    if (!a) return;
    a.className = `form-alert ${type}`;
    a.innerHTML = `<i data-lucide="${type === "error" ? "alert-circle" : "check-circle-2"}"></i><span>${Utils.esc(message)}</span>`;
    a.hidden = false;
    UI.icons();
  }

  function passwordStrength(pw) {
    let score = 0;
    if (pw.length >= 8) score++;
    if (pw.length >= 12) score++;
    if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
    if (/\d/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;
    const levels = [
      { label: "Sangat lemah", cls: "s1" },
      { label: "Lemah", cls: "s1" },
      { label: "Cukup", cls: "s2" },
      { label: "Baik", cls: "s3" },
      { label: "Kuat", cls: "s4" },
      { label: "Sangat kuat", cls: "s4" },
    ];
    return { score, ...levels[score] };
  }

  function common() {
    UI.bindPasswordToggles();
    UI.icons();
    UI.showFlash();
    document.querySelectorAll("[data-logo]").forEach((el) => {
      el.innerHTML = Utils.LOGO_SVG;
    });
    const tbtn = document.getElementById("authTheme");
    if (tbtn) {
      const paint = () => {
        const dark =
          document.documentElement.getAttribute("data-theme") === "dark";
        tbtn.innerHTML = `<i data-lucide="${dark ? "sun" : "moon"}"></i>`;
        UI.icons();
      };
      tbtn.addEventListener("click", () => {
        UI.applyTheme(
          document.documentElement.getAttribute("data-theme") === "dark"
            ? "light"
            : "dark",
        );
      });
      window.addEventListener("sakuin:theme", paint);
      paint();
    }
  }

  /* ---------------- Register page ---------------- */
  function initRegister() {
    common();
    Store.ensureDemoAccount();
    const form = document.getElementById("registerForm");
    UI.bindClearOnInput(form);
    const pw = form.password;
    const meter = document.getElementById("pwMeter");
    pw.addEventListener("input", () => {
      const s = passwordStrength(pw.value);
      meter.hidden = !pw.value;
      meter.className = `pw-meter ${s.cls}`;
      meter.querySelector(".pw-label").textContent = s.label;
    });

    document.getElementById("openTerms").addEventListener("click", (e) => {
      e.preventDefault();
      const m = UI.modal({
        title: "Terms & Conditions",
        subtitle: "Saku-in Demo Application",
        body: `<div class="prose">
          <p><strong>1. Aplikasi demo.</strong> Saku-in adalah aplikasi demonstrasi. Semua data disimpan di <em>localStorage</em> browser milikmu dan tidak dikirim ke server mana pun.</p>
          <p><strong>2. Jangan gunakan data nyata.</strong> Jangan memasukkan data keuangan, nomor rekening, atau password asli yang kamu gunakan di layanan lain.</p>
          <p><strong>3. Keamanan.</strong> Autentikasi berbasis localStorage hanyalah simulasi dan bukan sistem keamanan untuk production.</p>
          <p><strong>4. Data.</strong> Menghapus data browser akan menghapus akun dan seluruh transaksi di aplikasi ini.</p>
        </div>`,
        footer:
          '<button type="button" class="btn btn-primary" data-agree>I Agree</button>',
      });
      m.q("[data-agree]").addEventListener("click", () => {
        form.terms.checked = true;
        form.terms.closest(".field").classList.remove("invalid");
        m.close();
      });
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      UI.clearErrors(form);
      const name = form.name.value.trim();
      const email = form.email.value.trim();
      const password = form.password.value;
      const confirm = form.confirm.value;
      let ok = true;
      const fail = (input, msg) => {
        UI.setError(input, msg);
        ok = false;
      };

      if (!name) fail(form.name, "Full name wajib diisi.");
      else if (name.length < 3) fail(form.name, "Nama minimal 3 karakter.");
      if (!email) fail(form.email, "Email wajib diisi.");
      else if (!Utils.isEmail(email))
        fail(form.email, "Format email tidak valid.");
      else if (Store.findUserByEmail(email))
        fail(form.email, "Email sudah digunakan oleh akun lain.");
      if (!password) fail(form.password, "Password wajib diisi.");
      else if (password.length < 8)
        fail(form.password, "Password minimal 8 karakter.");
      if (!confirm) fail(form.confirm, "Konfirmasi password wajib diisi.");
      else if (password && confirm !== password)
        fail(form.confirm, "Password dan Confirm Password tidak sama.");
      if (!form.terms.checked)
        fail(form.terms, "Kamu harus menyetujui Terms & Conditions.");
      if (!ok) {
        form.querySelector(".field.invalid input")?.focus();
        return;
      }

      const btn = form.querySelector("button[type=submit]");
      UI.setLoading(btn, true, "Creating account...");
      try {
        await register({ name, email, password, demoData: form.demo.checked });
        UI.setLoading(btn, false);
        form.reset();
        if (meter) meter.hidden = true;
        showAlert(form, "Akun berhasil dibuat!", "success");
        UI.toast("Account created successfully.", "success");
      } catch (err) {
        UI.setLoading(btn, false);
        if (err.message === "EMAIL_TAKEN")
          UI.setError(form.email, "Email sudah digunakan oleh akun lain.");
        else showAlert(form, "Terjadi kesalahan. Coba lagi.");
      }
    });
  }

  /* ---------------- Login page ---------------- */
  async function initLogin() {
    common();
    const form = document.getElementById("loginForm");
    UI.bindClearOnInput(form);
    await Store.ensureDemoAccount();

    const prefill = Store.read(Store.KEYS.prefill, "", sessionStorage);
    let last = "";
    try {
      last = localStorage.getItem(Store.KEYS.lastEmail) || "";
    } catch (e) {
      /* ignore */
    }
    if (prefill) {
      form.email.value = prefill;
      Store.remove(Store.KEYS.prefill, sessionStorage);
      form.password.focus();
    } else if (last) {
      form.email.value = last;
      form.remember.checked = true;
    }

    document.getElementById("useDemo").addEventListener("click", () => {
      form.email.value = Store.DEMO.email;
      form.password.value = Store.DEMO.password;
      UI.clearErrors(form);
      form.querySelector("button[type=submit]").focus();
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      UI.clearErrors(form);
      const email = form.email.value.trim();
      const password = form.password.value;
      let ok = true;
      if (!email) {
        UI.setError(form.email, "Email wajib diisi.");
        ok = false;
      } else if (!Utils.isEmail(email)) {
        UI.setError(form.email, "Format email tidak valid.");
        ok = false;
      }
      if (!password) {
        UI.setError(form.password, "Password wajib diisi.");
        ok = false;
      }
      if (!ok) return;

      const btn = form.querySelector("button[type=submit]");
      UI.setLoading(btn, true, "Logging in...");
      const user = await login(email, password, form.remember.checked);
      if (!user) {
        UI.setLoading(btn, false);
        showAlert(form, "Email atau password salah.");
        form.password.value = "";
        form.password.focus();
        return;
      }
      Store.setFlash(
        `Login berhasil. Halo, ${user.name.split(" ")[0]}!`,
        "success",
      );
      location.replace(root() + "pages/dashboard.html");
    });
  }

  /* ---------------- Forgot password page ---------------- */
  function initForgot() {
    common();
    Store.ensureDemoAccount();
    const form = document.getElementById("forgotForm");
    const success = document.getElementById("forgotSuccess");
    const resetForm = document.getElementById("resetForm");
    UI.bindClearOnInput(form);
    UI.bindClearOnInput(resetForm);
    let target = null;

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      UI.clearErrors(form);
      const email = form.email.value.trim();
      if (!email) return UI.setError(form.email, "Email wajib diisi.");
      if (!Utils.isEmail(email))
        return UI.setError(form.email, "Format email tidak valid.");
      const btn = form.querySelector("button[type=submit]");
      UI.setLoading(btn, true, "Sending...");
      await new Promise((r) => setTimeout(r, 700)); // simulate network
      UI.setLoading(btn, false);
      target = Store.findUserByEmail(email);
      if (!target)
        return UI.setError(form.email, "Email tidak terdaftar di Saku-in.");
      form.hidden = true;
      success.hidden = false;
      success.querySelector("[data-email]").textContent = target.email;
      UI.toast("Password reset instructions have been sent.");
    });

    document.getElementById("showReset").addEventListener("click", () => {
      resetForm.hidden = false;
      document.getElementById("showReset").hidden = true;
      resetForm.password.focus();
    });

    resetForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      UI.clearErrors(resetForm);
      const p = resetForm.password.value;
      const c = resetForm.confirm.value;
      if (p.length < 8)
        return UI.setError(resetForm.password, "Password minimal 8 karakter.");
      if (p !== c)
        return UI.setError(
          resetForm.confirm,
          "Password dan Confirm Password tidak sama.",
        );
      await Store.setPassword(target.id, p);
      Store.write(Store.KEYS.prefill, target.email, sessionStorage);
      Store.setFlash("Password berhasil diubah. Silakan login.", "success");
      location.replace(root() + "login.html");
    });
  }

  return {
    register,
    login,
    logout,
    requireAuth,
    passwordStrength,
    initRegister,
    initLogin,
    initForgot,
  };
})();
window.Auth = Auth;
