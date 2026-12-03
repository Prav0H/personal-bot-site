// Задачи: матрица Эйзенхауэра (по сроку внутри квадранта), карточка задачи, перенос с причиной, отметка «готово».
import { rows, add, patch, remove } from "./store.js";
import { today, addDays } from "./db.js";
import { $, $$, esc, toast, sheet, confirmBox, dRel, dShort, DICT } from "./ui.js";
import { QUAD, quad, quadFlags, byDeadline, isUrgent, isLate, defaultRemind, REPEAT, nextDay, REMIND, remindAt, remindLabel, goalName, WHO, splitWho, aiStatus } from "./model.js";

export function deadline(t, td = today()) {
  if (!t.day) return "когда-нибудь";
  return (isLate(t) ? "просрочено · " : t.day > addDays(td, 2) ? "до " : "") + dRel(t.day, td) + (t.time ? " · " + t.time : "");
}

/** Отметить выполненной (с повтором — создаёт следующую). */
export function toggleDone(t) {
  const done = !t.done_at;
  patch("pb_tasks", t.id, { done_at: done ? new Date().toISOString() : null });
  if (done && navigator.vibrate) navigator.vibrate(12);
  if (done && t.repeat) {
    const nd = nextDay(t.day || today(), t.repeat);
    if (nd && !rows("pb_tasks").some((x) => x.title === t.title && x.day === nd && !x.done_at)) {
      add("pb_tasks", { title: t.title, note: t.note || "", day: nd, time: t.time || "", area: t.area || "личное", important: !!t.important, urgent: false, repeat: t.repeat, goal_id: t.goal_id || null, remind_at: t.remind_at ? remindAt(nd, t.time, guessRemind(t)) : null });
      toast(`Готово ✓ Следующий раз — ${dRel(nd, today())}`); return;
    }
  }
  if (done) toast("Готово ✓ — теперь в «Сделанных задачах»");
}
function guessRemind(t) {
  if (!t.remind_at || !t.day) return "";
  const r = new Date(t.remind_at), base = new Date(t.day + "T" + (t.time || "09:00") + ":00");
  const m = Math.round((base - r) / 6e4);
  return ["0", "15", "60"].includes(String(m)) ? String(m) : r.getHours() === 18 ? "1440" : r.getHours() === 10 ? "m10" : "0";
}

export function taskRow(t, td = today()) {
  const q = quad(t, td), late = isLate(t);
  const meta = [
    `<span class="tag ${q === 1 ? "gold" : q === 3 ? "terra" : ""}">${QUAD[q].t.toLowerCase()}</span>`,
    `<span${late ? ' style="color:var(--bad)"' : ""}>${esc(t.day === td && !t.time ? "сегодня" : deadline(t, td))}</span>`,
    t.goal_id ? `<span>→ ${esc(goalName(t.goal_id))}</span>` : `<span>входящие</span>`,
    t.assignee === "claude" || t.assignee === "gpt" ? `<span class="tag gold">${t.assignee === "gpt" ? "GPT" : "Claude"}${aiStatus(t) ? " · " + esc(aiStatus(t).text) : t.ai_run ? " · запущено" : " · не запущено"}</span>` : "",
    t.repeat ? "<span>🔁</span>" : "", t.remind_at && !t.reminded ? "<span>🔔</span>" : "", t.moves ? `<span>↪×${t.moves}</span>` : "",
  ].filter(Boolean).join("");
  return `<div class="task${t.done_at ? " done" : ""}" data-id="${t.id}"><button class="ck${t.done_at ? " on" : ""}" aria-label="Готово"></button>
    <div class="t"><div class="tt">${esc(t.title)}</div><div class="meta">${meta}</div></div></div>`;
}
export function bindTasks(root, onChange) {
  $$(".task", root).forEach((row) => {
    const t = () => rows("pb_tasks").find((x) => x.id === row.dataset.id);
    $(".ck", row).onclick = (e) => { e.stopPropagation(); const x = t(); if (x) { toggleDone(x); onChange && onChange(); } };
    $(".t", row).onclick = () => { const x = t(); if (x) taskSheet(x, onChange); };
  });
}

/** Карточка задачи (новая — если t без id). */
export function taskSheet(t0, onChange) {
  const isNew = !t0.id, t = { title: "", note: "", day: today(), time: "", area: "личное", important: false, urgent: false, repeat: "", goal_id: null, assignee: "me", ...t0 };
  let who = t.assignee || "me";
  const HINT = { me: "", claude: "Claude Code начнёт работу по кнопке «▶ Запустить» (или если сказать голосом «Claude, сделай …»).", gpt: "GPT возьмёт задачу по кнопке «▶ Запустить», когда вы откроете его в ChatGPT." };
  let q = isNew && t0.important === undefined ? 2 : quad(t);
  const goals = rows("pb_goals").filter((g) => g.status !== "done");
  const s = sheet(`<h2>${isNew ? "Новая задача" : "Задача"}</h2>
    <textarea id="tt" rows="2" style="min-height:54px" placeholder="Что сделать?">${esc(t.title)}</textarea>
    <label class="f">Кто делает</label><div class="seg" id="tw">${WHO.map(([k, l]) => `<button data-w="${k}" class="${who === k ? "on" : ""}">${l}</button>`).join("")}</div>
    <p class="hint" id="twh" style="margin:4px 0 0">${HINT[who]}</p>
    ${!isNew && (t.assignee === "claude" || t.assignee === "gpt") ? `<div class="row" style="margin-top:8px;align-items:center">${t.ai_run ? `<span class="small grow">🤖 ${esc(aiStatus(t)?.text || (t.assignee === "gpt" ? "ждёт GPT" : "запущено"))}${aiStatus(t)?.url ? ` · <a href="${esc(aiStatus(t).url)}" target="_blank" rel="noopener">отчёт</a>` : ""}</span>` : `<button class="btn pri sm" id="trun">▶ Запустить ${t.assignee === "gpt" ? "GPT" : "Claude"}</button>`}</div>` : ""}
    <label class="f">Квадрант</label><div class="chips" id="tq">${[1, 2, 3, 4].map((k) => `<button class="chip${q === k ? " on" : ""}" data-q="${k}">${QUAD[k].t}</button>`).join("")}</div>
    <div class="row3"><div><label class="f">Вектор</label><select id="tg"><option value="">Входящие</option>${goals.map((g) => `<option value="${g.id}" ${t.goal_id === g.id ? "selected" : ""}>${esc(g.title)}</option>`).join("")}</select></div>
      <div><label class="f">Срок</label><input type="date" id="td" value="${t.day || ""}"></div><div><label class="f">Время</label><input type="time" id="tm" value="${t.time || ""}"></div></div>
    <div class="row" style="margin-top:6px"><button class="btn sm" id="nod">Без срока</button><button class="btn sm" data-d="0">Сегодня</button><button class="btn sm" data-d="1">Завтра</button></div>
    <label class="f">Описание</label><textarea id="tn" placeholder="Подробности, ссылка на сайт…">${esc(t.note)}</textarea>${DICT}
    <div class="row2"><div><label class="f">🔔 Напомнить</label><select id="tr">${REMIND.map(([v, l]) => `<option value="${v}" ${v === (isNew ? defaultRemind(t.time) : guessRemind(t)) ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <div><label class="f">🔁 Повтор</label><select id="trp">${REPEAT.map(([v, l]) => `<option value="${v}" ${(t.repeat || "") === v ? "selected" : ""}>${l}</option>`).join("")}</select></div></div>
    <div class="row" style="margin-top:12px"><button class="btn" data-close>Отмена</button><button class="btn pri grow" id="ts">${isNew ? "Добавить" : "Сохранить"}</button></div>
    ${isNew ? "" : `<div class="row2"><button class="btn" id="tmv">↪ Перенести</button><button class="btn danger" id="tx">Удалить</button></div>
      ${t.moves ? `<p class="hint">Переносилась ${t.moves} раз. <a href="#" id="hist">История</a></p>` : ""}`}`);
  const el = s.el;
  if (isNew) setTimeout(() => $("#tt", el).focus(), 50);
  $$("#tw button", el).forEach((b) => (b.onclick = () => { who = b.dataset.w; $$("#tw button", el).forEach((x) => x.classList.toggle("on", x === b)); $("#twh", el).textContent = HINT[who]; }));
  let qTouched = false;
  $$("#tq .chip", el).forEach((b) => (b.onclick = () => { q = +b.dataset.q; qTouched = true; $$("#tq .chip", el).forEach((x) => x.classList.toggle("on", x === b)); }));
  $("#tm", el).onchange = (e) => { if (e.target.value && !$("#tr", el).value) $("#tr", el).value = "0"; }; // время указали — напомнить в это время
  $("#nod", el).onclick = () => { $("#td", el).value = ""; $("#tm", el).value = ""; };
  $$("[data-d]", el).forEach((b) => (b.onclick = () => ($("#td", el).value = addDays(today(), +b.dataset.d))));
  $("#ts", el).onclick = () => {
    let title = $("#tt", el).value.trim(); if (!title) return toast("Напишите, что сделать", true);
    const sw = splitWho(title); if (sw.who) { title = sw.title; who = sw.who; }
    const day = $("#td", el).value || null, time = day ? $("#tm", el).value : "";
    const ro = $("#tr", el).value, ra = remindAt(day, time, ro);
    const row = { title, note: $("#tn", el).value.trim(), day, time, ...(qTouched ? quadFlags(q) : { important: q <= 2, urgent: q === 1 || q === 3 ? !!t.urgent || q === 1 && !t.day : false }), repeat: $("#trp", el).value, goal_id: $("#tg", el).value || null, assignee: who };
    if (ra !== (t.remind_at || null)) { row.remind_at = ra; row.reminded = false; }
    if (isNew) add("pb_tasks", { ...t0, ...row, in_plan: false, moves: 0 }); else patch("pb_tasks", t.id, row);
    s.close(); toast(isNew ? (who === "me" ? "Задача добавлена" : "Задача добавлена — запустите кнопкой «▶ Запустить»") : "Сохранено"); onChange && onChange();
  };
  const run = $("#trun", el);
  if (run) run.onclick = () => { patch("pb_tasks", t.id, { ai_run: true, assignee: who === "me" ? t.assignee : who }); s.close(); toast(t.assignee === "gpt" ? "GPT возьмёт задачу, когда вы откроете его" : "Запущено — Claude Code начинает 🤖"); onChange && onChange(); };
  if (!isNew) {
    $("#tmv", el).onclick = () => { s.close(); setTimeout(() => moveSheet(t, onChange), 220); };
    $("#tx", el).onclick = async () => { if (!(await confirmBox("Удалить задачу?", "Удалить"))) return; remove("pb_tasks", t.id); s.close(); onChange && onChange(); };
    const h = $("#hist", el);
    if (h) h.onclick = (e) => { e.preventDefault(); const mv = rows("pb_moves").filter((m) => m.task_id === t.id).sort((a, b) => String(a.created_at).localeCompare(b.created_at)); h.parentElement.innerHTML = mv.map((m) => `${dShort(String(m.created_at).slice(0, 10))}: → ${m.to_day ? dShort(m.to_day) : "когда-нибудь"}${m.reason ? ` — ${esc(m.reason)}` : ""}`).join("<br>") || "Нет записей"; };
  }
}

/** Перенос с причиной. */
export function moveSheet(t, onChange, title = "Перенести задачу") {
  const td = today();
  const opts = [["Завтра", addDays(td, 1)], ["Послезавтра", addDays(td, 2)], ["Через неделю", addDays(td, 7)], ["Когда-нибудь", ""]];
  let to = opts[0][1];
  const s = sheet(`<h2>${esc(title)}</h2><p class="quote">«${esc(t.title)}»</p>
    <div class="chips" id="mo">${opts.map(([l, v], i) => `<button class="chip${i === 0 ? " on" : ""}" data-v="${v}">${l}</button>`).join("")}</div>
    <input type="date" id="md" value="${to}" style="margin-top:8px">
    <label class="f">Почему переносите?</label>
    <div class="chips" id="mr">${["Не хватило времени", "Срочное вытеснило", "Нет сил", "Жду других", "Передумал"].map((r) => `<button class="chip" data-r="${r}">${r}</button>`).join("")}</div>
    <textarea id="mt" placeholder="Своими словами — пригодится в обзоре" style="margin-top:8px"></textarea>${DICT}
    <button class="btn pri wide" id="mg" style="margin-top:12px">Перенести</button>`);
  const el = s.el;
  $$("#mo .chip", el).forEach((b) => (b.onclick = () => { $$("#mo .chip", el).forEach((x) => x.classList.toggle("on", x === b)); to = b.dataset.v; $("#md", el).value = to; }));
  $("#md", el).onchange = (e) => { to = e.target.value; $$("#mo .chip", el).forEach((x) => x.classList.toggle("on", x.dataset.v === to)); };
  $$("#mr .chip", el).forEach((b) => (b.onclick = () => b.classList.toggle("on")));
  $("#mg", el).onclick = () => {
    const reason = [...$$("#mr .chip.on", el).map((b) => b.dataset.r), $("#mt", el).value.trim()].filter(Boolean).join(". ");
    add("pb_moves", { task_id: t.id, task_title: t.title, from_day: t.day, to_day: to || null, reason });
    patch("pb_tasks", t.id, { day: to || null, moves: (t.moves || 0) + 1, in_plan: false, remind_at: t.remind_at ? remindAt(to, t.time, guessRemind(t)) : null, reminded: false });
    s.close(); toast(to ? `Перенесено на ${dRel(to, td)}` : "Убрано в «когда-нибудь»"); onChange && onChange();
  };
}

/* ====== матрица Эйзенхауэра (общая для векторов) ====== */
// rows = true — экран «Задачи» (03.12): четыре полосы на всю ширину друг под другом, порядок 1 → 3 → 2 → 4
export function matrixHtml(open, td = today(), showVec = true, rows = false) {
  const Q = [[], [], [], [], []];
  open.forEach((t) => Q[quad(t, td)].push(t));
  Q.forEach((l) => l.sort(open[0]?.done_at ? (a, b) => String(b.done_at).localeCompare(String(a.done_at)) : byDeadline));
  return `<div class="mx${rows ? " rows" : ""}">${(rows ? [1, 3, 2, 4] : [1, 2, 3, 4]).map((k) => `<div class="q ${QUAD[k].cls}" data-q="${k}"><div class="qh"><span>${QUAD[k].t}</span><b>${Q[k].length}</b></div><div class="qs">
      ${Q[k].map((t) => `<div class="qi${t.done_at ? " done" : isLate(t) ? " late" : ""}" data-id="${t.id}"><button class="ck${t.done_at ? " on" : ""}" aria-label="Готово"></button><div><div class="tt">${esc(t.title)}</div><div class="s${isLate(t) ? " late" : ""}">${t.done_at ? "сделано " + dShort(String(t.done_at).slice(0, 10)) : esc(deadline(t, td))}${showVec && t.goal_id ? " · " + esc(goalName(t.goal_id)) : ""}</div></div></div>`).join("") || `<div class="s dim" style="font-size:11px;padding:6px 0">${QUAD[k].s}</div>`}</div><div class="more">листайте →</div></div>`).join("")}</div>`;
}
export function bindMatrix(main, re) {
  main._re = re;
  $$(".qs", main).forEach((qs) => { const upd = () => qs.parentElement.classList.toggle("has-more", qs.scrollWidth - qs.clientWidth - qs.scrollLeft > 8); upd(); qs.addEventListener("scroll", upd, { passive: true }); });
  $$(".qi", main).forEach((el) => {
    const t = () => rows("pb_tasks").find((x) => x.id === el.dataset.id);
    $(".ck", el).onclick = (e) => { e.stopPropagation(); el.style.opacity = ".4"; toggleDone(t()); setTimeout(re, 250); };
    el.onclick = () => taskSheet(t(), re);
    dragTask(el, main, (q) => { patch("pb_tasks", el.dataset.id, quadFlags(q)); toast(`→ ${QUAD[q].t}`); re(); }, re);
  });
}

/* ====== экран «Задачи»: матрица всех актуальных задач, фильтры, «Сделанные задачи» ====== */
const F = { vector: "", period: "all" }; // vector: "" — все, "none" — без вектора, иначе id вектора
let doneMode = false, aiMode = false;
const PERIODS = [["all", "Любой срок"], ["late", "Просрочено"], ["today", "Сегодня"], ["week", "7 дней"], ["month", "30 дней"], ["nodate", "Без срока"]];
function byPeriod(t, td) {
  const d = doneMode ? String(t.done_at).slice(0, 10) : t.day;
  if (F.period === "all") return true;
  if (F.period === "nodate") return !doneMode && !t.day;
  if (!d) return false;
  if (F.period === "late") return !doneMode && isLate(t);
  if (F.period === "today") return doneMode ? d === td : d <= td;
  const n = F.period === "week" ? 6 : 29;
  return doneMode ? d >= addDays(td, -n) : d <= addDays(td, n);
}
const byVector = (t) => !F.vector || (F.vector === "none" ? !t.goal_id : t.goal_id === F.vector);

function filterSheet(onChange) {
  const goals = rows("pb_goals").filter((g) => g.status !== "done");
  const vecs = [["", "Все"], ...goals.map((g) => [g.id, g.title]), ["none", "Без вектора"]];
  const s = sheet(`<h2>Фильтры</h2>
    <label class="f">Вектор</label><div class="chips" id="fv">${vecs.map(([v, l]) => `<button class="chip${F.vector === v ? " on" : ""}" data-v="${v}">${esc(l)}</button>`).join("")}</div>
    <label class="f">${doneMode ? "Когда сделано" : "Срок"}</label><div class="chips" id="fp">${PERIODS.filter(([k]) => !doneMode || !["late", "nodate"].includes(k)).map(([k, l]) => `<button class="chip${F.period === k ? " on" : ""}" data-p="${k}">${doneMode && k === "week" ? "За 7 дней" : doneMode && k === "month" ? "За 30 дней" : l}</button>`).join("")}</div>
    <div class="row" style="margin-top:14px"><button class="btn" id="fr">Сбросить</button><button class="btn pri grow" data-close>Готово</button></div>`, { onClose: onChange });
  const el = s.el;
  $$("#fv .chip", el).forEach((b) => (b.onclick = () => { F.vector = b.dataset.v; $$("#fv .chip", el).forEach((x) => x.classList.toggle("on", x === b)); }));
  $$("#fp .chip", el).forEach((b) => (b.onclick = () => { F.period = b.dataset.p; $$("#fp .chip", el).forEach((x) => x.classList.toggle("on", x === b)); }));
  $("#fr", el).onclick = () => { F.vector = ""; F.period = "all"; s.close(); };
}

export function render(main, arg) {
  if (arg === "done") { doneMode = true; aiMode = false; history.replaceState(null, "", "#/tasks"); }
  if (arg === "ai") { aiMode = true; history.replaceState(null, "", "#/tasks"); }
  if (aiMode) return renderAI(main);
  const td = today(), all = rows("pb_tasks");
  const base = all.filter((t) => (doneMode ? t.done_at : !t.done_at));
  const list = base.filter((t) => byVector(t) && byPeriod(t, td));
  const nF = (F.vector ? 1 : 0) + (F.period !== "all" ? 1 : 0);
  const fLabel = [F.vector ? (F.vector === "none" ? "без вектора" : goalName(F.vector)) : "", F.period !== "all" ? PERIODS.find(([k]) => k === F.period)[1].toLowerCase() : ""].filter(Boolean).join(" · ");
  // 03.12: экран во всю высоту — верхняя панель «Фильтры · Сделанные · ИИ · +», под ней четыре полосы матрицы; большого плюса нет
  main.classList.add("fit");
  main.innerHTML = `<div class="top tk-top"><h1>${doneMode ? "Сделанные задачи" : "Задачи"}</h1><span class="small muted">${list.length}${list.length !== base.length ? " из " + base.length : ""}</span><a class="small muted" href="#/settings" aria-label="Настройки">⚙</a></div>
    <div class="tk-bar">
      <button class="btn sm${nF ? " pri" : ""}" id="flt">Фильтры${nF ? " · " + nF : ""}</button>
      <button class="btn sm${doneMode ? " pri" : ""}" id="dn">${doneMode ? "‹ Актуальные" : "Сделанные"}</button>
      <button class="btn sm" id="ai">ИИ${aiCount() ? " · " + aiCount() : ""}</button>
      ${doneMode ? "" : `<button class="btn sm pri plus" id="add" aria-label="Новая задача">＋</button>`}</div>
    ${fLabel ? `<p class="small muted tk-f">${esc(fLabel)}</p>` : ""}
    ${matrixHtml(list, td, true, true)}`;
  const re = () => render(main);
  $("#flt", main).onclick = () => filterSheet(re);
  $("#dn", main).onclick = () => { doneMode = !doneMode; F.period = "all"; re(); };
  $("#ai", main).onclick = () => { aiMode = true; re(); };
  const add = $("#add", main); if (add) add.onclick = () => taskSheet(F.vector && F.vector !== "none" ? { goal_id: F.vector } : {}, re);
  bindMatrix(main, re);
}

/* ====== «Claude и GPT»: задачи нейросетей и их статусы ====== */
const aiCount = () => rows("pb_tasks").filter((t) => !t.done_at && (t.assignee === "claude" || t.assignee === "gpt")).length;
function renderAI(main) {
  main.classList.remove("fit");
  const td = today(), all = rows("pb_tasks");
  const block = (who, label) => {
    const open = all.filter((t) => t.assignee === who && !t.done_at).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    const done = all.filter((t) => t.assignee === who && t.done_at).sort((a, b) => String(b.done_at).localeCompare(String(a.done_at))).slice(0, 10);
    return `<div class="cap">${label} · ${open.length}</div><div class="card flat">${[...open, ...done].map((t) => aiRow(t, td)).join("") || `<div class="empty">Задач нет</div>`}</div>`;
  };
  main.innerHTML = `<div class="top" style="margin-top:6px"><h1 style="margin:0">Claude и GPT</h1></div>
    <div class="row" style="margin:10px 0"><button class="btn sm" id="back">‹ Все задачи</button><span class="grow"></span><button class="btn sm pri plus" id="add" aria-label="Новая задача">＋</button></div>
    ${block("claude", "Claude Code")}${block("gpt", "GPT")}`;
  const re = () => render(main);
  $("#back", main).onclick = () => { aiMode = false; re(); };
  $("#add", main).onclick = () => taskSheet({ assignee: "claude" }, re);
  bindTasks(main, re);
  $$("[data-run]", main).forEach((b) => (b.onclick = (e) => { e.stopPropagation(); const id = b.closest(".task").dataset.id, t = rows("pb_tasks").find((x) => x.id === id); patch("pb_tasks", id, { ai_run: true }); toast(t?.assignee === "gpt" ? "GPT возьмёт задачу, когда вы откроете его" : "Запущено — Claude Code начинает 🤖"); re(); }));
}
function aiRow(t, td) {
  const st = aiStatus(t);
  const tone = !st ? "" : /готово/.test(st.text) ? "color:var(--ok,#7bc47f)" : /ошибка|не отправлено/.test(st.text) ? "color:var(--bad)" : "color:var(--gold2)";
  const meta = [t.ai_run ? `<span style="${tone}">${esc(st ? st.text : t.assignee === "gpt" ? "ждёт GPT" : "запущено")}</span>` : t.done_at ? "" : `<button class="chip" data-run style="padding:2px 9px;font-size:11px">▶ Запустить</button>`, t.done_at ? "<span>закрыта</span>" : "",
    st && st.url ? `<a href="${esc(st.url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">отчёт ↗</a>` : "", `<span>${esc(t.day === td && !t.time ? "сегодня" : deadline(t, td))}</span>`].filter(Boolean).join("");
  return `<div class="task${t.done_at ? " done" : ""}" data-id="${t.id}"><button class="ck${t.done_at ? " on" : ""}" aria-label="Готово"></button>
    <div class="t"><div class="tt">${esc(t.title)}</div><div class="meta">${meta}</div></div></div>`;
}

/** Перетаскивание между квадрантами: мышью и пальцем (удержать ~0,3 с). */
function dragTask(el, main, onDrop, re) {
  let timer, ghost, sx, sy, active = false, over = null;
  const qAt = (x, y) => document.elementFromPoint(x, y)?.closest(".q");
  const start = (x, y) => {
    active = true; el.style.opacity = ".35"; navigator.vibrate && navigator.vibrate(10);
    ghost = el.cloneNode(true); Object.assign(ghost.style, { position: "fixed", zIndex: 70, pointerEvents: "none", width: el.offsetWidth + "px", background: "var(--card2)", borderRadius: "10px", padding: "6px", boxShadow: "0 8px 24px rgba(0,0,0,.5)", left: x - 30 + "px", top: y - 20 + "px" });
    document.body.append(ghost);
  };
  const moveTo = (x, y) => { if (!active) return; ghost.style.left = x - 30 + "px"; ghost.style.top = y - 20 + "px"; const q = qAt(x, y); if (q !== over) { over?.classList.remove("drop"); over = q; over?.classList.add("drop"); } };
  const end = () => {
    clearTimeout(timer);
    if (!active) return;
    active = false; ghost?.remove(); el.style.opacity = ""; over?.classList.remove("drop");
    const q = over ? +over.dataset.q : 0; over = null;
    if (q && q !== +el.closest(".q").dataset.q) onDrop(q);
  };
  el.addEventListener("touchstart", (e) => { const p = e.touches[0]; sx = p.clientX; sy = p.clientY; timer = setTimeout(() => start(sx, sy), 320); }, { passive: true });
  el.addEventListener("touchmove", (e) => { const p = e.touches[0]; if (!active) { if (Math.hypot(p.clientX - sx, p.clientY - sy) > 8) clearTimeout(timer); return; } e.preventDefault(); moveTo(p.clientX, p.clientY); }, { passive: false });
  el.addEventListener("touchend", (e) => { if (active) e.preventDefault(); end(); });
  el.addEventListener("contextmenu", (e) => active && e.preventDefault());
  el.draggable = true;
  el.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/plain", el.dataset.id); });
  if (!main.dataset.dnd) {
    main.dataset.dnd = 1;
    main.addEventListener("dragover", (e) => { if (e.target.closest(".q")) e.preventDefault(); });
    main.addEventListener("drop", (e) => { const q = e.target.closest(".q"); const id = e.dataTransfer.getData("text/plain"); if (q && id) { e.preventDefault(); patch("pb_tasks", id, quadFlags(+q.dataset.q)); (main._re || (() => render(main)))(); } });
  }
}
