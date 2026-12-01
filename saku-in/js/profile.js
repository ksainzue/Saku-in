/* ==========================================================
   Saku-in — Profile (personal info, avatar, preferences)
   ========================================================== */
const Profile = (() => {
  let editing = false;

  function renderCard() {
    const u = Layout.user;
    const d = Store.getData();
    const since = new Date(u.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    document.getElementById('profileCard').innerHTML = `
      <div class="pc-cover"></div>
      <div class="pc-avatar">
        ${UI.avatar(u, 'xl')}
        <button class="avatar-edit" id="avatarBtn" aria-label="Ubah avatar" title="Ubah avatar"><i data-lucide="camera"></i></button>
      </div>
      <h3>${Utils.esc(u.name)}</h3>
      <p class="muted">${Utils.esc(u.email)}</p>
      <ul class="pc-info">
        <li><i data-lucide="mail"></i><span>Email</span><strong>${Utils.esc(u.email)}</strong></li>
        <li><i data-lucide="phone"></i><span>Phone</span><strong>${Utils.esc(u.phone || '-')}</strong></li>
        <li><i data-lucide="calendar-check"></i><span>Member Since</span><strong>${since}</strong></li>
      </ul>
      <div class="pc-stats">
        <div><strong>${d.transactions.length}</strong><span>Transaksi</span></div>
        <div><strong>${d.budgets.length}</strong><span>Budget</span></div>
        <div><strong>${d.goals.length}</strong><span>Goals</span></div>
      </div>
      ${u.avatar ? '<button class="link-btn danger" id="removeAvatar"><i data-lucide="image-off"></i>Hapus foto profil</button>' : ''}`;
    document.getElementById('avatarBtn').addEventListener('click', () => document.getElementById('avatarInput').click());
    const rm = document.getElementById('removeAvatar');
    if (rm) rm.addEventListener('click', () => { Store.updateUser(u.id, { avatar: '' }); renderCard(); UI.toast('Avatar removed.', 'info'); });
    UI.icons();
  }

  function fillPersonal() {
    const u = Layout.user;
    const f = document.getElementById('personalForm');
    f.name.value = u.name;
    f.email.value = u.email;
    f.phone.value = u.phone || '';
    f.dob.value = u.dob || '';
  }

  function setEditing(on) {
    editing = on;
    const f = document.getElementById('personalForm');
    f.querySelectorAll('input').forEach((i) => { i.disabled = !on; });
    document.getElementById('editProfile').hidden = on;
    document.getElementById('saveProfile').hidden = !on;
    document.getElementById('cancelEdit').hidden = !on;
    f.classList.toggle('is-editing', on);
    if (on) f.name.focus();
    else { UI.clearErrors(f); fillPersonal(); }
  }

  function fillPrefs() {
    const s = Store.getData().settings;
    const f = document.getElementById('prefsForm');
    f.currency.innerHTML = UI.options(Object.keys(Utils.CURRENCIES), s.currency, Utils.CURRENCIES);
    f.defaultPaymentMethod.innerHTML = UI.options(Utils.PAYMENT_METHODS, s.defaultPaymentMethod);
    f.monthlyIncomeTarget.value = Utils.moneyInputValue(s.monthlyIncomeTarget);
    f.monthlySavingsTarget.value = Utils.moneyInputValue(s.monthlySavingsTarget);
  }

  function handleAvatar(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) return UI.toast('File harus berupa gambar.', 'error');
    if (file.size > 5 * 1024 * 1024) return UI.toast('Ukuran gambar maksimal 5MB.', 'error');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        // crop to a 256px square to keep localStorage small
        const size = 256;
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const s = Math.min(img.width, img.height);
        c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
        Store.updateUser(Layout.user.id, { avatar: c.toDataURL('image/jpeg', 0.85) });
        renderCard();
        UI.toast('Avatar updated successfully.');
      };
      img.onerror = () => UI.toast('Gambar tidak dapat dibaca.', 'error');
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function init() {
    renderCard();
    fillPersonal();
    fillPrefs();
    setEditing(false);

    const pf = document.getElementById('personalForm');
    UI.bindClearOnInput(pf);
    document.getElementById('editProfile').addEventListener('click', () => setEditing(true));
    document.getElementById('cancelEdit').addEventListener('click', () => setEditing(false));
    document.getElementById('avatarInput').addEventListener('change', (e) => { handleAvatar(e.target.files[0]); e.target.value = ''; });

    pf.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!editing) return;
      UI.clearErrors(pf);
      const u = Layout.user;
      const name = pf.name.value.trim();
      const email = pf.email.value.trim().toLowerCase();
      const phone = pf.phone.value.trim();
      const dob = pf.dob.value;
      let ok = true;
      if (name.length < 3) { UI.setError(pf.name, 'Nama minimal 3 karakter.'); ok = false; }
      if (!Utils.isEmail(email)) { UI.setError(pf.email, 'Format email tidak valid.'); ok = false; }
      else {
        const other = Store.findUserByEmail(email);
        if (other && other.id !== u.id) { UI.setError(pf.email, 'Email sudah digunakan oleh akun lain.'); ok = false; }
      }
      if (phone && !/^\+?[\d\s-]{8,18}$/.test(phone)) { UI.setError(pf.phone, 'Nomor telepon tidak valid.'); ok = false; }
      if (dob && dob > Utils.isoDate(Utils.today())) { UI.setError(pf.dob, 'Tanggal lahir tidak valid.'); ok = false; }
      if (!ok) return;

      Store.updateUser(u.id, { name, email, phone, dob });
      const s = Store.getSession();
      Store.setSession({ ...s, email }, s.remember);
      setEditing(false);
      renderCard();
      UI.toast('Profile updated successfully.');
    });

    const prefs = document.getElementById('prefsForm');
    Utils.bindMoneyInput(prefs.monthlyIncomeTarget);
    Utils.bindMoneyInput(prefs.monthlySavingsTarget);
    prefs.addEventListener('submit', (e) => {
      e.preventDefault();
      Store.update((d) => {
        d.settings.currency = prefs.currency.value;
        d.settings.defaultPaymentMethod = prefs.defaultPaymentMethod.value;
        d.settings.monthlyIncomeTarget = Utils.parseMoney(prefs.monthlyIncomeTarget.value);
        d.settings.monthlySavingsTarget = Utils.parseMoney(prefs.monthlySavingsTarget.value);
      });
      Utils.currency = prefs.currency.value;
      renderCard();
      UI.toast('Profile updated successfully.');
    });

    window.addEventListener('sakuin:user', renderCard);
    window.addEventListener('sakuin:data', () => { renderCard(); });
  }

  return { init };
})();
