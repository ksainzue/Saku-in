/**
 * [BRIDGE: OVERVIEW] Saku-in PHP Backend Bridge
 * Menghubungkan frontend Saku-in ke backend PHP + MySQL (api/auth.php dan api/api.php)
 * sambil menjaga sinkronisasi dengan penyimpanan lokal browser.
 */
(function () {
  "use strict";

  // [BRIDGE: API_BASE] Menentukan base URL folder /api sesuai lokasi halaman saat ini
  var path = window.location.pathname;
  var sakuinIdx = path.indexOf("/saku-in");
  var API_BASE;
  if (sakuinIdx !== -1) {
    API_BASE = path.substring(0, sakuinIdx) + "/api";
  } else {
    var isSubPage = path.indexOf("/pages/") !== -1;
    API_BASE = (isSubPage ? "../../" : "../") + "api";
  }

  // Flag pencegah loop saat data lokal sedang di-hydrate dari respons server
  var isSyncingFromServer = false;

  // [BRIDGE: SESSION_READ] Membaca data sesi lokal dari sessionStorage atau localStorage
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

  // [BRIDGE: AUTH_HEADERS] Menyusun header JSON dan identitas sesi untuk request ke PHP API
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

  // [BRIDGE: REQUEST_JSON] Wrapper fetch() dengan cookie/credential & validasi status JSON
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

  // [BRIDGE: HYDRATE] Menyimpan data user, sesi, dan state dari server ke storage lokal + trigger event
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

      if (session.remember) {
        localStorage.setItem("sakuin_session", JSON.stringify(session));
      } else {
        sessionStorage.setItem("sakuin_session", JSON.stringify(session));
      }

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

  // [BRIDGE: SYNC_SAVE_DATA] Intercept Store.saveData() agar settings & state ikut tersinkron ke MySQL
  if (window.Store && typeof window.Store.saveData === "function") {
    var originalSaveData = window.Store.saveData.bind(window.Store);
    window.Store.saveData = function (data, opts) {
      var result = originalSaveData(data, opts);
      if (!isSyncingFromServer) {
        var currentData =
          data || (window.Store.getData ? window.Store.getData() : null);
        if (currentData) {
          if (currentData.settings) {
            requestJSON(API_BASE + "/api.php?resource=settings", {
              method: "POST",
              body: JSON.stringify(currentData.settings),
            })
              .then(function () {
                console.log(
                  "[Saku-in MySQL Sync] Settings berhasil disimpan ke MySQL.",
                );
              })
              .catch(function (err) {
                console.warn(
                  "[Saku-in MySQL Sync Settings Gagal]",
                  err.message,
                );
              });
          }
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

  // [BRIDGE: SYNC_UPDATE_USER] Intercept Store.updateUser() agar perubahan profil dikirim ke auth.php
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

  // [BRIDGE: LOGOUT] Intercept Auth.logout() agar sesi di backend PHP ikut diakhiri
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

  // [BRIDGE: INIT_SYNC] Sinkronisasi awal saat halaman dibuka jika sesi lokal tersedia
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
            });
          } else {
            hydrateLocalStore(res);
          }
        }
      })
      .catch(function (err) {
        console.warn("[Saku-in Bridge]", err.message);
      });
  }

  initSync();

  // [BRIDGE: FORMS] Override submit/aksi form autentikasi agar terhubung ke api/auth.php
  document.addEventListener("DOMContentLoaded", function () {
    // [BRIDGE: LOGIN_FORM] Tangani submit #loginForm ke action=login & arahkan ke dashboard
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
                alertBox.textContent = err.message;
                alertBox.hidden = false;
              }
            });
        },
        true,
      );
    }

    // [BRIDGE: DEMO_BTN] Tangani tombol #useDemo ke action=demo & arahkan ke dashboard
    var useDemoBtn = document.getElementById("useDemo");
    if (useDemoBtn) {
      useDemoBtn.addEventListener(
        "click",
        function (e) {
          e.preventDefault();
          e.stopImmediatePropagation();

          requestJSON(API_BASE + "/auth.php?action=demo", {
            method: "POST",
            body: "{}",
          })
            .then(function (res) {
              hydrateLocalStore(res);
              window.location.replace("pages/dashboard.html");
            })
            .catch(function (err) {
              alert(err.message);
            });
        },
        true,
      );
    }

    // [BRIDGE: REGISTER_FORM] Tangani submit #registerForm ke action=register tanpa auto-login/redirect
    var registerForm = document.getElementById("registerForm");
    if (registerForm) {
      registerForm.addEventListener(
        "submit",
        function (e) {
          e.preventDefault();
          e.stopImmediatePropagation();

          var alertBox = registerForm.querySelector(".form-alert");
          if (alertBox) alertBox.hidden = true;

          var submitBtn = registerForm.querySelector("button[type=submit]");
          if (
            window.UI &&
            typeof window.UI.setLoading === "function" &&
            submitBtn
          ) {
            window.UI.setLoading(submitBtn, true, "Creating account...");
          }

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
            demo: !!(registerForm.demo && registerForm.demo.checked),
          };

          requestJSON(API_BASE + "/auth.php?action=register", {
            method: "POST",
            body: JSON.stringify(payload),
          })
            .then(function () {
              if (
                window.UI &&
                typeof window.UI.setLoading === "function" &&
                submitBtn
              ) {
                window.UI.setLoading(submitBtn, false);
              }
              registerForm.reset();
              var pwMeter = document.getElementById("pwMeter");
              if (pwMeter) pwMeter.hidden = true;
              if (alertBox) {
                alertBox.className = "form-alert success";
                alertBox.innerHTML =
                  'Data berhasil disimpan, silakan kembali ke <a href="login.html">halaman login</a>.';
                alertBox.hidden = false;
              }
              if (window.UI && typeof window.UI.toast === "function") {
                window.UI.toast(
                  "Data berhasil disimpan, silakan kembali ke halaman login.",
                  "success",
                );
              }
            })
            .catch(function (err) {
              if (
                window.UI &&
                typeof window.UI.setLoading === "function" &&
                submitBtn
              ) {
                window.UI.setLoading(submitBtn, false);
              }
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

    // [BRIDGE: FORGOT_RESET_FORM] Tangani lupa password & reset password via auth.php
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
