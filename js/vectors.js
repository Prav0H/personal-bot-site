// «Векторы»: направления (Дентдилер, Потолочники, Переезд…). У каждого — своя матрица Эйзенхауэра из его задач.
// Хранятся в той же таблице pb_goals, что и прежние «Цели», — старые записи сохранены и стали векторами.
import { rows, add, patch, remove, get } from "./store.js";
import { today } from "./db.js";
import { $, esc, toast, sheet, confirmBox, plural } from "./ui.js";
import { quad } from "./model.js";
import { taskSheet, taskRow, bindTasks, matrixHtml, bindMatrix } from "./tasks.js";

const active = () => rows("pb_goals").filter((g) => g.status !== "done").sort((a, b) => (a.sort ?? 99) - (b.sort ?? 99) || String(a.created_at).localeCompare(String(b.created_at)));

function vectorSheet(g0, onChange) {
  const isNew = !g0?.id, g = { title: "", why: "", ...g0 };
  const s = sheet(`<h2>${isNew ? "Новый вектор" : "Вектор"}</h2>
    <input id="vt" placeholder="Например: Дентдилер" value="${esc(g.title)}">
    <label class="f">Описание (необязательно)</label><textarea id="vw" placeholder="Куда движемся">${esc(g.why || "")}</textarea>
    <button class="btn pri wide" id="vs" style="margin-top:14px">${isNew ? "Создать" : "Сохранить"}</button>
    ${isNew ? "" : `<div class="row2"><button class="btn" id="va">${g.status === "done" ? "Вернуть из архива" : "В архив"}</button><button class="btn danger" id="vx">Удалить</button></div>`}`);
  const el = s.el;
  if (isNew) setTimeout(() => $("#vt", el).focus(), 50);
  $("#vs", el).onclick = () => {
    const title = $("#vt", el).value.trim(); if (!title) return toast("Название вектора", true);
    const row = { title, why: $("#vw", el).value.trim() };
    const saved = isNew ? add("pb_goals", { ...row, status: "active", milestones: [], sort: rows("pb_goals").length }) : patch("pb_goals", g.id, row);
    s.close(); toast(isNew ? "Вектор создан" : "Сохранено"); if (isNew) location.hash = "#/vector/" + saved.id; else onChange && onChange();
  };
  if (!isNew) {
    $("#va", el).onclick = () => { patch("pb_goals", g.id, { status: g.status === "done" ? "active" : "done" }); s.close(); location.hash = "#/vectors"; };
    $("#vx", el).onclick = async () => {
      if (!(await confirmBox("Удалить вектор? Задачи останутся и уйдут во «Входящие».", "Удалить"))) return;
      rows("pb_tasks").filter((t) => t.goal_id === g.id).forEach((t) => patch("pb_tasks", t.id, { goal_id: null }));
      remove("pb_goals", g.id); s.close(); location.hash = "#/vectors";
    };
  }
}

export function render(main, id) {
  if (id) return detail(main, id);
  const td = today(), list = active(), arch = rows("pb_goals").filter((g) => g.status === "done");
  const inboxN = rows("pb_tasks").filter((t) => !t.done_at && !t.goal_id).length;
  main.innerHTML = `<div class="cap" style="margin-top:6px">Векторы</div><h1>Куда движемся</h1>
    ${list.map((g) => {
      const ts = rows("pb_tasks").filter((t) => t.goal_id === g.id), open = ts.filter((t) => !t.done_at), done = ts.length - open.length;
      const q1 = open.filter((t) => quad(t, td) === 1).length, late = open.filter((t) => t.day && t.day < td).length;
      return `<a class="card" href="#/vector/${g.id}" style="display:block;color:inherit">
        <div class="row" style="justify-content:space-between"><b style="font-size:15px">${esc(g.title)}</b><span class="small muted">${open.length} ${plural(open.length, "задача", "задачи", "задач")}</span></div>
        <div class="progress" style="margin:9px 0 8px"><i style="width:${ts.length ? Math.round((done / ts.length) * 100) : 0}%"></i></div>
        <div class="row small muted" style="justify-content:space-between"><span>сделано ${done} из ${ts.length}</span><span${q1 ? ' style="color:var(--gold2)"' : ""}>срочно и важно: ${q1}</span>${late ? `<span style="color:var(--bad)">просрочено: ${late}</span>` : ""}</div></a>`;
    }).join("") || `<div class="empty">Векторов пока нет</div>`}
    <button class="btn wide" id="nv" style="border-color:var(--gold);color:var(--gold2)">＋ Новый вектор</button>
    <a class="card flat" href="#/tasks/inbox" style="display:block;color:inherit;margin-top:12px"><div class="row" style="justify-content:space-between"><span>📥 Входящие — задачи без вектора</span><b>${inboxN}</b></div></a>
    ${arch.length ? `<div class="cap">Архив · ${arch.length}</div><div class="card flat">${arch.map((g) => `<a class="li" href="#/vector/${g.id}" style="color:inherit"><span class="ic">✓</span><div class="tx">${esc(g.title)}</div></a>`).join("")}</div>` : ""}`;
  $("#nv", main).onclick = () => vectorSheet({}, () => render(main));
}

let showDone = false;
function detail(main, id) {
  const g = get("pb_goals", id);
  if (!g) { main.innerHTML = `<a class="back" href="#/vectors">‹ Векторы</a><div class="empty">Вектор не найден</div>`; return; }
  const td = today(), ts = rows("pb_tasks").filter((t) => t.goal_id === g.id);
  const open = ts.filter((t) => !t.done_at), done = ts.filter((t) => t.done_at).sort((a, b) => String(b.done_at).localeCompare(String(a.done_at)));
  main.innerHTML = `<a class="back" href="#/vectors">‹ Векторы</a>
    <div class="top"><h1>${esc(g.title)}</h1><button class="btn sm" id="ed">Изменить</button></div>
    ${g.why ? `<p class="voice">${esc(g.why)}</p>` : ""}
    <div class="row small muted" style="justify-content:space-between;margin:2px 0 10px"><span>открыто: <b>${open.length}</b></span><span>сделано: <b>${done.length}</b> из ${ts.length}</span></div>
    ${matrixHtml(open, td)}
    <button class="btn wide" id="at" style="margin-top:8px">＋ Задача в «${esc(g.title)}»</button>
    ${done.length ? `<button class="btn ghost wide" id="sd" style="margin-top:8px">${showDone ? "Скрыть выполненные" : `Выполненные · ${done.length}`}</button>
      ${showDone ? `<div class="card flat" id="dl">${done.map((t) => taskRow(t, td)).join("")}</div>` : ""}` : ""}`;
  const re = () => detail(main, id);
  $("#ed", main).onclick = () => vectorSheet(g, re);
  $("#at", main).onclick = () => taskSheet({ goal_id: g.id, important: true, day: null }, re);
  const sd = $("#sd", main); if (sd) sd.onclick = () => { showDone = !showDone; re(); };
  bindMatrix(main, re);
  const dl = $("#dl", main); if (dl) bindTasks(dl, re);
}

/* ---------- стартовое наполнение (решение Левона 01.12): векторы Дентдилер и Потолочники + задачи из центра tropos ---------- */
const SEED_VECTORS = [["Дентдилер", "Сайт и магазин Dentdealer"], ["Потолочники", "Партнёрский проект для потолочников"]];
const SEED_TASKS = [
  ["Выбрать сервер и перенести Dentdealer", "Дентдилер", true],
  ["Устранить тормоза Dentdealer", "Дентдилер", true],
  ["Проект: анимационный сериал о богах Древней Греции", null, false],
  ["Создать ИИ-ассистента для верующих христиан", null, false],
  ["Проверить подключение Obsidian к ChatGPT", null, false],
  ["Внедрить полезные Claude Skills и создать собственные", null, false],
  ["Проверить Gamma и DeepL Voice", null, false],
  ["Создать сайт", null, false],
];
/** Один раз: пока вектора «Дентдилер» нет — создать оба вектора и задачи (одинаковых по названию не дублирует). */
export function seed() {
  const goals = rows("pb_goals");
  if (goals.some((g) => g.title === "Дентдилер")) return false;
  const ids = {};
  SEED_VECTORS.forEach(([title, why], i) => {
    const ex = goals.find((g) => g.title === title);
    ids[title] = ex ? ex.id : add("pb_goals", { title, why, status: "active", milestones: [], sort: i - 2 }).id;
  });
  const have = new Set(rows("pb_tasks").filter((t) => !t.done_at).map((t) => String(t.title).toLowerCase()));
  SEED_TASKS.forEach(([title, v, imp]) => {
    if (!have.has(title.toLowerCase())) add("pb_tasks", { title, note: "Из задач центра tropos (hub/records)", day: null, time: "", area: "работа", important: imp, urgent: false, goal_id: v ? ids[v] : null, in_plan: false, moves: 0 });
  });
  return true;
}
