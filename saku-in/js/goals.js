/* ==========================================================
   Saku-in — Savings (with or without target)
   ========================================================== */
const Goals = (() => {
  const prefix = () => (Utils.currency === "IDR" ? "Rp" : Utils.currency);

  function card(g) {
    const hasTarget = Number(g.target) > 0;
    const p = hasTarget ? Utils.clamp(g.pct, 0, 100) : 0;
    const color = !hasTarget
      ? "#8b5cf6"
      : g.done
        ? "#10b981"
        : g.daysLeft !== null && g.daysLeft < 0
          ? "#ef4444"
          : "#3b82f6";

    const deadlineText = !hasTarget
      ? "Tabungan bebas (tanpa target)"
      : g.done
        ? "Target tercapai"
        : g.daysLeft === null
          ? "Tanpa deadline"
          : g.daysLeft < 0
            ? `Lewat ${Math.abs(g.daysLeft)} hari`
            : g.daysLeft === 0
              ? "Deadline hari ini"
              : `${g.daysLeft} hari lagi`;

    return `
      <article class="goal-card glass ${g.done ? "done" : ""}">
        <div class="gc-head">
          <span class="goal-icon" style="--c:${color}"><i data-lucide="${Utils.esc(g.icon || "piggy-bank")}"></i></span>
          <div class="gc-title"><h4>${Utils.esc(g.name)}</h4><small><i data-lucide="${hasTarget ? "calendar" : "infinity"}"></i>${hasTarget && g.deadline ? `${Utils.fmtDate(g.deadline)} · ` : ""}${deadlineText}</small></div>
          ${
            hasTarget
              ? `<div class="ring lg" style="--p:${p};--c:${color}"><span>${Math.floor(g.pct)}%</span></div>`
              : `<span class="badge income">Fleksibel</span>`
          }
        </div>
        <div class="gc-amounts">
          <div><span>Terkumpul</span><strong>${Utils.money(g.current)}</strong></div>
          <div><span>Target</span><strong>${hasTarget ? Utils.money(g.target) : "Tidak dibatasi"}</strong></div>
        </div>
        ${
          hasTarget
            ? `<div class="progress lg"><span class="progress-bar" style="width:${p}%;background:${color}"></span></div>
               <p class="gc-note">${g.done ? "Kerja bagus! Target sudah terpenuhi." : `Sisa ${Utils.money(g.remaining)}${g.monthlyNeeded ? `, butuh ±${Utils.money(g.monthlyNeeded)}/bulan` : ""}`}</p>`
            : `<p class="gc-note">Tabungan fleksibel — bebas menabung kapan saja tanpa target nominal.</p>`
        }
        <div class="gc-actions">
          <button class="btn btn-primary btn-sm" data-gadd="${g.id}" ${g.done ? "disabled" : ""}><i data-lucide="plus"></i>Add Money</button>
          <button class="icon-btn sm" data-gedit="${g.id}" aria-label="Edit saving" title="Edit"><i data-lucide="pencil"></i></button>
          <button class="icon-btn sm danger" data-gdel="${g.id}" aria-label="Delete saving" title="Delete"><i data-lucide="trash-2"></i></button>
        </div>
      </article>`;
  }

  function render() {
    const goals = Store.getData().goals.map(Finance.goalProgress);
    const targeted = goals.filter((g) => Number(g.target) > 0);
    const target = targeted.reduce((a, g) => a + g.target, 0);
    const saved = goals.reduce((a, g) => a + g.current, 0);
    const targetedSaved = targeted.reduce((a, g) => a + g.current, 0);

    document.getElementById("goalSummary").innerHTML = `
      <div class="bs-item"><span>Total Savings</span><strong>${goals.length}</strong></div>
      <div class="bs-item"><span>Total Terkumpul</span><strong class="text-success">${Utils.money(saved)}</strong></div>
      <div class="bs-item"><span>Total Target</span><strong>${target > 0 ? Utils.money(target) : "Tanpa Target"}</strong></div>
      <div class="bs-item bs-progress"><span>Progres Target ${target ? Math.round((targetedSaved / target) * 100) : 0}%</span><div class="progress"><span class="progress-bar" style="width:${target ? Utils.clamp((targetedSaved / target) * 100, 0, 100) : 0}%"></span></div></div>`;
    document.getElementById("goalList").innerHTML = goals.length
      ? goals.map(card).join("")
      : `<div class="span-all">${UI.empty("piggy-bank", "Belum ada tabungan", "Buat kantong tabungan bebas atau dengan target nominal tertentu.", '<button class="btn btn-primary btn-sm" data-add-goal><i data-lucide="plus"></i>Create Saving</button>')}</div>`;
    UI.icons();
  }

  function openForm(goal = null) {
    const isEdit = !!goal;
    const defaultHasTarget = goal ? Number(goal.target) > 0 : true;
    const icon = goal ? goal.icon : "piggy-bank";
    const m = UI.modal({
      title: isEdit ? "Edit Saving" : "Create Saving",
      subtitle: "Pilih tabungan bebas atau gunakan target & deadline.",
      icon: '<i data-lucide="piggy-bank"></i>',
      body: `
        <form id="goalForm" novalidate>
          <div class="field"><label for="gName">Saving Name</label><input id="gName" name="name" maxlength="40" placeholder="Contoh: Dana Darurat / Tabungan Utama" value="${Utils.esc(goal ? goal.name : "")}"></div>
          
         <label class="setting-row inline" style="padding: 8px 0; margin-bottom: 10px; border-bottom: 1px solid var(--border); cursor: pointer;">
            <div class="sr-info">
              <div><strong>Gunakan Target &amp; Deadline</strong><small>Aktifkan jika tabungan ini punya nominal tujuan.</small></div>
            </div>
            <span class="switch"><input type="checkbox" id="gUseTarget" ${defaultHasTarget ? "checked" : ""}><span class="slider"></span></span>
          </label>

          <div class="form-row">
            <div class="field" id="gTargetWrap" ${defaultHasTarget ? "" : "hidden"}><label for="gTarget">Target Amount</label><div class="input-wrap has-prefix"><span class="prefix">${prefix()}</span><input id="gTarget" name="target" placeholder="0" value="${Utils.moneyInputValue(goal && goal.target)}"></div></div>
            <div class="field"><label for="gCurrent">Saldo Awal / Current</label><div class="input-wrap has-prefix"><span class="prefix">${prefix()}</span><input id="gCurrent" name="current" placeholder="0" value="${Utils.moneyInputValue(goal && goal.current)}"></div></div>
          </div>
          <div class="field" id="gDeadlineWrap" ${defaultHasTarget ? "" : "hidden"}><label for="gDeadline">Deadline</label><input id="gDeadline" type="date" name="deadline" value="${goal && goal.deadline ? goal.deadline : Utils.isoDate(Utils.endOfMonth(Utils.shiftMonth(Utils.today(), 6)))}"></div>
          <div class="field"><label>Icon</label>
            <div class="icon-picker">${Utils.GOAL_ICONS.map((ic) => `<label><input type="radio" name="icon" value="${ic}" ${ic === icon ? "checked" : ""}><span><i data-lucide="${ic}"></i></span></label>`).join("")}</div>
          </div>
        </form>`,
      footer: `<button type="button" class="btn btn-ghost" data-close>Cancel</button>
        <button type="submit" form="goalForm" class="btn btn-primary"><i data-lucide="check"></i>${isEdit ? "Save Changes" : "Create Saving"}</button>`,
    });

    const f = m.q("#goalForm");
    const useTargetChk = m.q("#gUseTarget");
    const targetWrap = m.q("#gTargetWrap");
    const deadlineWrap = m.q("#gDeadlineWrap");

    useTargetChk.addEventListener("change", () => {
      const on = useTargetChk.checked;
      targetWrap.hidden = !on;
      deadlineWrap.hidden = !on;
      UI.clearErrors(f);
    });

    Utils.bindMoneyInput(f.target);
    Utils.bindMoneyInput(f.current);
    UI.bindClearOnInput(f);

    f.addEventListener("submit", (e) => {
      e.preventDefault();
      UI.clearErrors(f);
      const name = f.name.value.trim();
      const useTarget = useTargetChk.checked;
      const target = useTarget ? Utils.parseMoney(f.target.value) : 0;
      const current = Utils.parseMoney(f.current.value);
      const deadline = useTarget ? f.deadline.value : "";

      let ok = true;
      if (!name) {
        UI.setError(f.name, "Saving name wajib diisi.");
        ok = false;
      }
      if (useTarget) {
        if (!target) {
          UI.setError(f.target, "Target harus lebih dari 0.");
          ok = false;
        }
        if (current > target && target) {
          UI.setError(f.current, "Current tidak boleh melebihi target.");
          ok = false;
        }
        if (!deadline) {
          UI.setError(f.deadline, "Deadline wajib diisi.");
          ok = false;
        } else if (!isEdit && deadline < Utils.isoDate(Utils.today())) {
          UI.setError(f.deadline, "Deadline tidak boleh di masa lalu.");
          ok = false;
        }
      }
      if (!ok) return;

      const payload = {
        name,
        target,
        current,
        deadline,
        icon: f.icon.value || "piggy-bank",
      };
      Store.update((d) => {
        if (isEdit) {
          const i = d.goals.findIndex((g) => g.id === goal.id);
          if (i >= 0) d.goals[i] = { ...d.goals[i], ...payload };
        } else {
          d.goals.push({
            id: Store.uid("goal"),
            ...payload,
            createdAt: Date.now(),
          });
        }
      });
      m.close();
      UI.toast(
        isEdit
          ? "Saving updated successfully."
          : "Saving created successfully.",
      );
    });
  }

  function addMoney(goal) {
    const g = Finance.goalProgress(goal);
    const hasTarget = Number(goal.target) > 0;
    const m = UI.modal({
      title: "Add Money",
      subtitle: `Tambah tabungan ke "${goal.name}".`,
      icon: '<i data-lucide="piggy-bank"></i>',
      size: "sm",
      body: `
        <form id="moneyForm" novalidate>
          <div class="goal-preview">
            ${
              hasTarget
                ? `<div class="ring lg" id="mpRing" style="--p:${Utils.clamp(g.pct, 0, 100)};--c:#3b82f6"><span>${Math.floor(g.pct)}%</span></div>
                   <div><small class="muted">Saat ini</small><strong>${Utils.money(goal.current)}</strong><small class="muted">dari ${Utils.money(goal.target)}</small></div>`
                : `<span class="goal-icon" style="--c:#8b5cf6"><i data-lucide="${Utils.esc(goal.icon || "piggy-bank")}"></i></span>
                   <div><small class="muted">Saldo Tabungan Saat Ini</small><strong>${Utils.money(goal.current)}</strong><small class="muted">Tabungan Bebas</small></div>`
            }
          </div>
          <div class="field"><label for="mAmount">Amount</label><div class="input-wrap has-prefix"><span class="prefix">${prefix()}</span><input id="mAmount" name="amount" placeholder="0"></div></div>
          <div class="quick-chips">
            ${[100000, 250000, 500000, 1000000].map((v) => `<button type="button" class="chip-btn" data-q="${v}">+${Utils.compact(v)}</button>`).join("")}
            ${hasTarget && g.remaining > 0 ? `<button type="button" class="chip-btn" data-q="${g.remaining}">Sisa ${Utils.compact(g.remaining)}</button>` : ""}
          </div>
          <p class="muted small" id="mpAfter">Setelah ditambah: ${Utils.money(goal.current)}</p>
        </form>`,
      footer: `<button type="button" class="btn btn-ghost" data-close>Cancel</button>
        <button type="submit" form="moneyForm" class="btn btn-primary"><i data-lucide="plus"></i>Add Money</button>`,
    });
    const f = m.q("#moneyForm");
    Utils.bindMoneyInput(f.amount);
    const preview = () => {
      const v = Utils.parseMoney(f.amount.value);
      const nc = goal.current + v;
      if (hasTarget) {
        const p = goal.target ? (nc / goal.target) * 100 : 0;
        const ring = m.q("#mpRing");
        if (ring) {
          ring.style.setProperty("--p", Utils.clamp(p, 0, 100));
          ring.querySelector("span").textContent = `${Math.floor(p)}%`;
        }
        m.q("#mpAfter").textContent =
          `Setelah ditambah: ${Utils.money(nc)} (${Math.floor(p)}%)`;
      } else {
        m.q("#mpAfter").textContent = `Setelah ditambah: ${Utils.money(nc)}`;
      }
    };
    f.amount.addEventListener("input", () => {
      f.amount.closest(".field").classList.remove("invalid");
      preview();
    });
    m.qa("[data-q]").forEach((b) =>
      b.addEventListener("click", () => {
        f.amount.value = Utils.moneyInputValue(Number(b.dataset.q));
        preview();
      }),
    );

    f.addEventListener("submit", (e) => {
      e.preventDefault();
      const v = Utils.parseMoney(f.amount.value);
      if (!v) return UI.setError(f.amount, "Masukkan nominal lebih dari 0.");
      let reached = false;
      Store.update((d) => {
        const x = d.goals.find((y) => y.id === goal.id);
        if (!x) return;
        x.current += v;
        x.history = [
          ...(x.history || []),
          { amount: v, date: Utils.isoDate(new Date()) },
        ];
        reached = Number(x.target) > 0 && x.current >= x.target;
      });
      m.close();
      UI.toast(
        reached
          ? `Selamat! Target "${goal.name}" tercapai.`
          : `${Utils.money(v)} ditambahkan ke ${goal.name}.`,
      );
    });
  }

  async function remove(id) {
    const g = Store.getData().goals.find((x) => x.id === id);
    if (!g) return;
    const ok = await UI.confirm({
      title: "Delete saving?",
      message: `Tabungan "${g.name}" beserta saldonya akan dihapus.`,
      confirmText: "Delete",
      danger: true,
      icon: "trash-2",
    });
    if (!ok) return;
    Store.update((d) => {
      d.goals = d.goals.filter((x) => x.id !== id);
    });
    UI.toast("Saving deleted successfully.");
  }

  function init() {
    const find = (id) => Store.getData().goals.find((g) => g.id === id);
    document
      .getElementById("addGoal")
      .addEventListener("click", () => openForm());
    document.getElementById("goalsSection").addEventListener("click", (e) => {
      const a = e.target.closest("[data-gadd]");
      const ed = e.target.closest("[data-gedit]");
      const del = e.target.closest("[data-gdel]");
      if (a) addMoney(find(a.dataset.gadd));
      else if (ed) openForm(find(ed.dataset.gedit));
      else if (del) remove(del.dataset.gdel);
      else if (e.target.closest("[data-add-goal]")) openForm();
    });
    render();
    window.addEventListener("sakuin:data", render);
    if (location.hash === "#goals")
      setTimeout(
        () =>
          document
            .getElementById("goals")
            .scrollIntoView({ behavior: "smooth" }),
        200,
      );
  }

  return { init, render };
})();
