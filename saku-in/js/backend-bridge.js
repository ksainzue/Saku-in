/**
 * Saku-in PHP Backend Bridge
 * Menghubungkan frontend Saku-in ke backend PHP + MySQL (api/auth.php dan api/api.php)
 */
(function () {
  "use strict";

  var path = window.location.pathname;
  var sakuinIdx = path.indexOf("/saku-in");
  var API_BASE;
  if (sakuinIdx !== -1) {
    API_BASE = path.substring(0, sakuinIdx) + "/api";
  } else {
    var isSubPage = path.indexOf("/pages/") !== -1;
    API_BASE = (isSubPage ? "../../" : "../") + "api";
  }

  var isSyncingFromServer = false;

  function getLocalSession() {
    try {
      return JSON.parse(
        sessionStorage.getItem("sakuin_session") ||
          localStorage.getItem("sakuin_session") ||
          "null",
      );
    } catch (e) {
      return null;
    }
  }

  function getAuthHeaders() {
    var headers = {
      "Content-Type": "application/json",
      "X-Requested-With": "XMLHttpRequest",
    };
    var sess = getLocalSession();
    if (sess) {
      if (sess.email) headers["X-User-Email"] = sess.email;
      if (sess.userId) headers["X-User-Id"] = sess.userId;
    }
    return headers;
  }

  function requestJSON(url, options) {
    options = options || {};
    options.credentials = "include";
    options.headers = Object.assign(getAuthHeaders(), options.headers || {});
    return fetch(url, options).then(function (res) {
      return res.json().then(function (json) {
        if (!res.ok || json.ok === false) {
          var err = new Error(json.message || "Terjadi kesalahan pada server.");
          err.status = res.status;
          err.payload = json;
          throw err;
        }
        return json;
      });
    });
  }

  /**
   * Simpan state dari MySQL ke localStorage agar UI Saku-in langsung me-render data terbaru.
   */
  function hydrateLocalStore(payload) {
    if (!payload || !payload.user) return;
    isSyncingFromServer = true;
    try {
      var user = payload.user;
      var session = payload.session || {
        userId: user.id,
        email: user.email,
        loginAt: new Date().toISOString(),
        remember: true,
      };

      // Simpan session
      if (session.remember) {
        localStorage.setItem("sakuin_session", JSON.stringify(session));
      } else {
        sessionStorage.setItem("sakuin_session", JSON.stringify(session));
      }

      // Update daftar user lokal untuk UI
      var users = [];
      try {
        users = JSON.parse(localStorage.getItem("sakuin_users") || "[]");
      } catch (e) {}
      var idx = users.findIndex(function (u) {
        return u.id === user.id || u.email === user.email;
      });
      if (idx >= 0) {
        users[idx] = Object.assign({}, users[idx], user);
      } else {
        users.push(user);
      }
      localStorage.setItem("sakuin_users", JSON.stringify(users));
      window.dispatchEvent(new CustomEvent("sakuin:user", { detail: user }));

      // Simpan data transaksi, budget, goal, notifikasi, settings ke key user
      if (payload.data) {
        localStorage.setItem(
          "sakuin_data_" + user.id,
          JSON.stringify(payload.data),
        );
        window.dispatchEvent(
          new CustomEvent("sakuin:data", { detail: payload.data }),
        );
      }
    } finally {
      isSyncingFromServer = false;
    }
  }

  // 1a. Intercept Store.saveData() agar setiap transaksi/budget/goal/settings otomatis disimpan ke MySQL
  if (window.Store && typeof window.Store.saveData === "function") {
    var originalSaveData = window.Store.saveData.bind(window.Store);
    window.Store.saveData = function (data, opts) {
      var result = originalSaveData(data, opts);
      if (!isSyncingFromServer) {
        var currentData =
          data || (window.Store.getData ? window.Store.getData() : null);
        if (currentData) {
          requestJSON(API_BASE + "/api.php?resource=state", {
            method: "POST",
            body: JSON.stringify({ data: currentData }),
          })
            .then(function () {
              console.log(
                "[Saku-in MySQL Sync] Data berhasil disimpan ke MySQL.",
              );
            })
            .catch(function (err) {
              console.warn("[Saku-in MySQL Sync Gagal]", err.message);
            });
        }
      }
      return result;
    };
  }

  // 1b. Intercept Store.updateUser() agar perubahan profil & avatar otomatis disimpan ke MySQL
  if (window.Store && typeof window.Store.updateUser === "function") {
    var originalUpdateUser = window.Store.updateUser.bind(window.Store);
    window.Store.updateUser = function (userId, patch) {
      var result = originalUpdateUser(userId, patch);
      if (!isSyncingFromServer && patch) {
        requestJSON(API_BASE + "/auth.php?action=update_profile", {
          method: "POST",
          body: JSON.stringify(patch),
        })
          .then(function (res) {
            if (res.user) {
              hydrateLocalStore({ user: res.user });
            }
            console.log(
              "[Saku-in MySQL Sync] Profil berhasil disimpan ke MySQL.",
            );
          })
          .catch(function (err) {
            console.warn("[Saku-in MySQL Sync Profil Gagal]", err.message);
          });
      }
      return result;
    };
  }

  // 2. Intercept Auth.logout() agar sesi PHP juga dihapus saat logout
  if (window.Auth && typeof window.Auth.logout === "function") {
    var originalLogout = window.Auth.logout.bind(window.Auth);
    window.Auth.logout = function () {
      requestJSON(API_BASE + "/auth.php?action=logout", {
        method: "POST",
        body: "{}",
      })
        .catch(function () {})
        .finally(function () {
          originalLogout();
        });
    };
  }

  // 3. Sinkronisasi Awal: Jika frontend sudah punya session atau data lokal, sambungkan ke MySQL
  function initSync() {
    var sess = getLocalSession();
    if (!sess) return;

    requestJSON(API_BASE + "/auth.php?action=me", { method: "GET" })
      .then(function (res) {
        if (res.authenticated && res.user) {
          var serverTx =
            res.data && res.data.transactions
              ? res.data.transactions.length
              : 0;
          var localData =
            window.Store && window.Store.getData
              ? window.Store.getData()
              : null;
          var localTx =
            localData && localData.transactions
              ? localData.transactions.length
              : 0;

          if (serverTx === 0 && localTx > 0) {
            requestJSON(API_BASE + "/api.php?resource=state", {
              method: "POST",
              body: JSON.stringify({ data: localData }),
            }).then(function () {
              console.log(
                "[Saku-in MySQL Sync] Data lokal awal berhasil di-upload ke MySQL.",
              );
            });
          } else {
            hydrateLocalStore(res);
          }
        } else {
          if (sess.email === "demo@sakuin.id") {
            requestJSON(API_BASE + "/auth.php?action=demo", {
              method: "POST",
              body: "{}",
            }).then(function (demoRes) {
              var localData =
                window.Store && window.Store.getData
                  ? window.Store.getData()
                  : null;
              if (
                localData &&
                localData.transactions &&
                localData.transactions.length > 0
              ) {
                requestJSON(API_BASE + "/api.php?resource=state", {
                  method: "POST",
                  body: JSON.stringify({ data: localData }),
                }).then(function () {
                  console.log(
                    "[Saku-in MySQL Sync] Data lokal demo berhasil disinkronkan ke MySQL.",
                  );
                });
              } else {
                hydrateLocalStore(demoRes);
              }
            });
          }
        }
      })
      .catch(function (err) {
        console.warn("[Saku-in Bridge]", err.message);
      });
  }

  initSync();

  // 4. Override Form Login, Register, Demo, dan Forgot Password agar langsung memanggil PHP API
  document.addEventListener("DOMContentLoaded", function () {
    // ---------------- LOGIN ----------------
    var loginForm = document.getElementById("loginForm");
    if (loginForm) {
      loginForm.addEventListener(
        "submit",
        function (e) {
          e.preventDefault();
          e.stopImmediatePropagation();

          var alertBox = loginForm.querySelector(".form-alert");
          if (alertBox) alertBox.hidden = true;

          var email = ((loginForm.email && loginForm.email.value) || "").trim();
          var password = (loginForm.password && loginForm.password.value) || "";
          var remember = !!(loginForm.remember && loginForm.remember.checked);

          requestJSON(API_BASE + "/auth.php?action=login", {
            method: "POST",
            body: JSON.stringify({
              email: email,
              password: password,
              remember: remember,
            }),
          })
            .then(function (res) {
              hydrateLocalStore(res);
              window.location.replace("pages/dashboard.html");
            })
            .catch(function (err) {
              if (alertBox) {
                alertBox.className = "form-alert error";
                alertBox.textContent = err.message;
                alertBox.hidden = false;
              }
            });
        },
        true,
      );
    }

    // ---------------- DEMO ----------------
    var useDemoBtn = document.getElementById("useDemo");
    if (useDemoBtn) {
      useDemoBtn.addEventListener(
        "click",
        function (e) {
          e.preventDefault();
          e.stopImmediatePropagation();

          var demoAlert =
            document.querySelector("#loginForm .form-alert") || null;

          requestJSON(API_BASE + "/auth.php?action=demo", {
            method: "POST",
            body: "{}",
          })
            .then(function (res) {
              hydrateLocalStore(res);
              window.location.replace("pages/dashboard.html");
            })
            .catch(function (err) {
              if (demoAlert) {
                demoAlert.className = "form-alert error";
                demoAlert.textContent = err.message || "Terjadi kesalahan.";
                demoAlert.hidden = false;
              }
            });
        },
        true,
      );
    }

    // ---------------- REGISTER ----------------
    var registerForm = document.getElementById("registerForm");
    if (registerForm) {
      registerForm.addEventListener(
        "submit",
        function (e) {
          e.preventDefault();
          e.stopImmediatePropagation();

          var alertBox = registerForm.querySelector(".form-alert");
          if (alertBox) alertBox.hidden = true;

          var payload = {
            name: ((registerForm.name && registerForm.name.value) || "").trim(),
            email: (
              (registerForm.email && registerForm.email.value) ||
              ""
            ).trim(),
            password:
              (registerForm.password && registerForm.password.value) || "",
            confirm: (registerForm.confirm && registerForm.confirm.value) || "",
            terms: !!(registerForm.terms && registerForm.terms.checked),
          };

          requestJSON(API_BASE + "/auth.php?action=register", {
            method: "POST",
            body: JSON.stringify(payload),
          })
            .then(function (res) {
              if (alertBox) {
                alertBox.className = "form-alert success";
                alertBox.textContent =
                  res.message ||
                  "Data berhasil disimpan, silakan kembali ke halaman login.";
                alertBox.hidden = false;
              }
              registerForm.reset();
              setTimeout(function () {
                window.location.replace("login.html");
              }, 1800);
            })
            .catch(function (err) {
              if (alertBox) {
                alertBox.className = "form-alert error";
                var msg = err.message || "Terjadi kesalahan.";
                if (msg.toLowerCase().indexOf("email sudah terdaftar") !== -1) {
                  alertBox.innerHTML =
                    'Email sudah terdaftar, silakan kembali ke <a href="login.html">halaman login</a>.';
                } else {
                  alertBox.textContent = msg;
                }
                alertBox.hidden = false;
              }
            });
        },
        true,
      );
    }

    // ---------------- FORGOT PASSWORD ----------------
    var forgotForm = document.getElementById("forgotForm");
    var forgotSuccess = document.getElementById("forgotSuccess");
    var resetForm = document.getElementById("resetForm");
    var resetState = { email: "", token: "" };

    if (forgotForm) {
      forgotForm.addEventListener(
        "submit",
        function (e) {
          e.preventDefault();
          e.stopImmediatePropagation();

          var email = (
            (forgotForm.email && forgotForm.email.value) ||
            ""
          ).trim();
          var errEl = forgotForm.querySelector(".field-error");
          if (errEl) errEl.textContent = "";

          requestJSON(API_BASE + "/auth.php?action=forgot_password", {
            method: "POST",
            body: JSON.stringify({ email: email }),
          })
            .then(function (res) {
              resetState.email = res.email;
              resetState.token = res.resetToken || "";
              forgotForm.hidden = true;
              if (forgotSuccess) {
                forgotSuccess.hidden = false;
                var emailTarget = forgotSuccess.querySelector("[data-email]");
                if (emailTarget) emailTarget.textContent = res.email;
              }
            })
            .catch(function (err) {
              if (errEl) errEl.textContent = err.message;
            });
        },
        true,
      );
    }

    // ---------------- RESET PASSWORD ----------------
    if (resetForm) {
      resetForm.addEventListener(
        "submit",
        function (e) {
          e.preventDefault();
          e.stopImmediatePropagation();

          var password = (resetForm.password && resetForm.password.value) || "";
          var confirm = (resetForm.confirm && resetForm.confirm.value) || "";

          requestJSON(API_BASE + "/auth.php?action=reset_password", {
            method: "POST",
            body: JSON.stringify({
              email: resetState.email,
              token: resetState.token,
              password: password,
              confirm: confirm,
            }),
          })
            .then(function () {
              window.location.replace("login.html");
            })
            .catch(function (err) {
              var errEls = resetForm.querySelectorAll(".field-error");
              if (errEls.length) errEls[0].textContent = err.message;
            });
        },
        true,
      );
    }
  });
})();
