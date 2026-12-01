// «План дня» (уточнение Левона 01.12 22:01): самостоятельный почасовой план крупными мазками, который пишется вручную.
// НИКАКИХ связей с «Задачами», «Входящими» и «Векторами»: задачи сюда не подтягиваются, блоки на задачи не ссылаются.
// Хранение без новой таблицы: блоки — строки pb_events (title, day, time, minutes); отметка «выполнено» — JSON в note.
// Сверху — утреннее и вечернее уведомление; «✕» прячет их только с экрана на этот день, настройки уведомлений не меняются.
import { rows, add, patch, remove, settings } from "./store.js";
import { today, addDays } from "./db.js";
import { $, $$, esc, toast, sheet, confirmBox, dRel } from "./ui.js";

const HOUR = 46; // высота часа на шкале, px
let day = null;

export const meta = (e) => { try { const m = JSON.parse(e.note || ""); return m && m.plan ? m : { text: e.note || "" }; } catch (x) { return { text: e.note || "" }; } };
const toMin = (t) => { const [h, m] = String(t || "").split(":").map(Number); return Number.isFinite(h) ? h * 60 + (m || 0) : null; };
const toTime = (n) => `${String(Math.floor(n / 60) % 24).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
const blockTitle = (e) => e.title || "Блок";
const blocks = (d) => rows("pb_events").filter((e) => e.day === d && toMin(e.time) != null).sort((a, b) => toMin(a.time) - toMin(b.time));

/* ---------- скрытые напоминания: только на этом устройстве и только на выбранный день ---------- */
const hideKey = (d) => "pb_hide_" + d;
const hidden = (d) => { try { return JSON.parse(localStorage.getItem(hideKey(d)) || "[]"); } catch (e) { return []; } };
const setHidden = (d, list) => { try { localStorage.setItem(hideKey(d), JSON.stringify(list)); } catch (e) {} };

function reminders(d) {
  const st = settings(), out = [];
  if (d === today() && st.push_on !== false) {
    out.push({ k: "morning", ic: "☀️", t: `${String(st.morning || "08:00").slice(0, 5)} · утреннее уведомление` });
    out.push({ k: "evening", ic: "🌙", t: `${String(st.evening || "21:00").slice(0, 5)} · вечернее уведомление` });
  }
  return out.sort((a, b) => a.t.localeCompare(b.t));
}

/** Карточка блока (новый — без id). */
function blockSheet(e0, onChange) {
  const isNew = !e0.id, m = meta(e0);
  const e = { title: "", time: "10:00", minutes: 60, day: day || today(), ...e0 };
  const DUR = [15, 30, 45, 60, 90, 120, 150, 180, 240];
  const s = sheet(`<h2>${isNew ? "Новый блок" : "Блок времени"}</h2>
    <input id="bt" placeholder="Название: обед, рутина, клиенты…" value="${esc(e.title)}">
    <div class="row2"><div><label class="f">Начало</label><input type="time" id="bs" value="${e.time}"></div><div><label class="f">Длительность</label><select id="bm">${DUR.map((n) => `<option value="${n}" ${+e.minutes === n ? "selected" : ""}>${n < 60 ? n + " мин" : n / 60 + " ч"}</option>`).join("")}</select></div></div>
    <label class="f">День</label><input type="date" id="bd" value="${e.day}">
    <div class="row" style="margin-top:14px"><button class="btn" data-close>Отмена</button><button class="btn pri grow" id="bsv">${isNew ? "Добавить" : "Сохранить"}</button></div>
    ${isNew ? "" : `<div class="row2"><button class="btn" id="bdn">${m.done ? "Вернуть в работу" : "✓ Выполнено"}</button><button class="btn danger" id="bx">Удалить</button></div>`}`);
  const el = s.el;
  $("#bsv", el).onclick = () => {
    const title = $("#bt", el).value.trim();
    if (!title) return toast("Напишите, чем заняты в это время", true);
    const time = $("#bs", el).value || "10:00";
    const row = { title, time, minutes: +$("#bm", el).value, day: $("#bd", el).value || e.day, note: JSON.stringify({ plan: 1, done: m.done || null, text: m.text || "" }), remind_at: null };
    if (isNew) add("pb_events", row); else patch("pb_events", e.id, row);
    if (row.day !== (day || today())) toast(`Перенесено на ${dRel(row.day, today())}`); else toast(isNew ? "Блок добавлен" : "Сохранено");
    s.close(); onChange && onChange();
  };
  if (!isNew) {
    $("#bdn", el).onclick = () => { toggleBlock(e); s.close(); onChange && onChange(); };
    $("#bx", el).onclick = async () => { if (!(await confirmBox("Удалить блок из плана?", "Удалить"))) return; remove("pb_events", e.id); s.close(); onChange && onChange(); };
  }
}
function toggleBlock(e) { const m = meta(e); patch("pb_events", e.id, { note: JSON.stringify({ plan: 1, done: m.done ? null : new Date().toISOString(), text: m.text || "" }) }); }

export function render(main, arg) {
  if (arg && /^\d{4}-\d{2}-\d{2}$/.test(arg)) { day = arg; history.replaceState(null, "", "#/plan"); }
  const td = today(); if (!day) day = td;
  const list = blocks(day);
  const times = list.flatMap((e) => [toMin(e.time), toMin(e.time) + (+e.minutes || 60)]);
  const h0 = Math.min(7, ...times.map((n) => Math.floor(n / 60))), h1 = Math.max(22, ...times.map((n) => Math.ceil(n / 60)));
  // пересекающиеся блоки — рядом, в колонках
  const cols = []; list.forEach((e) => { const s0 = toMin(e.time); let c = cols.findIndex((end) => end <= s0); if (c < 0) { c = cols.length; cols.push(0); } cols[c] = s0 + (+e.minutes || 60); e._c = c; });
  const nc = Math.max(1, cols.length);
  const hid = hidden(day), rem = reminders(day), remShown = rem.filter((r) => !hid.includes(r.k));
  const done = list.filter((e) => meta(e).done).length, minutes = list.reduce((a, e) => a + (+e.minutes || 60), 0);
  const nowMin = day === td ? new Date().getHours() * 60 + new Date().getMinutes() : null;
  main.innerHTML = `<div class="top" style="margin-top:6px"><button class="btn sm" id="pv" aria-label="Предыдущий день">‹</button><h1 style="margin:0;text-align:center">План · ${esc(dRel(day, td))}</h1><button class="btn sm" id="nx" aria-label="Следующий день">›</button></div>
    ${remShown.length || hid.length ? `<div class="rem">${remShown.map((r) => `<div class="remi"><span>${r.ic}</span><span class="grow">${esc(r.t)}</span><button class="x2" data-h="${r.k}" aria-label="Скрыть">✕</button></div>`).join("")}
      ${hid.length ? `<button class="link small" id="unh">Скрытые напоминания · ${hid.length} — показать</button>` : ""}</div>` : ""}
    <div class="tl" style="height:${(h1 - h0) * HOUR}px">
      ${Array.from({ length: h1 - h0 }, (_, i) => `<div class="hr" data-h="${h0 + i}" style="top:${i * HOUR}px"><span>${String(h0 + i).padStart(2, "0")}:00</span></div>`).join("")}
      ${nowMin != null && nowMin >= h0 * 60 && nowMin <= h1 * 60 ? `<div class="now" style="top:${((nowMin - h0 * 60) * HOUR) / 60}px"></div>` : ""}
      ${list.map((e) => { const s0 = toMin(e.time), mn = +e.minutes || 60, m = meta(e);
        return `<div class="blk${m.done ? " done" : ""}${m.plan ? "" : " ev"}" data-id="${e.id}" style="top:${((s0 - h0 * 60) * HOUR) / 60}px;height:${Math.max(24, (mn * HOUR) / 60 - 3)}px;left:calc(48px + (100% - 48px) * ${e._c} / ${nc});width:calc((100% - 48px) / ${nc} - 3px)">
          <button class="ck${m.done ? " on" : ""}" aria-label="Выполнено"></button><div class="bb"><div class="tt">${esc(blockTitle(e))}</div><div class="s">${e.time}–${toTime(s0 + mn)}</div></div></div>`; }).join("")}
    </div>
    <div class="cap">Итог дня</div>
    <div class="card"><div class="row" style="justify-content:space-between;text-align:center">
      <div><div class="big">${done}/${list.length}</div><div class="small muted">блоков выполнено</div></div>
      <div><div class="big">${Math.round((minutes / 60) * 10) / 10}</div><div class="small muted">часов в плане</div></div></div>
      ${list.length ? `<div class="progress" style="margin-top:10px"><i style="width:${Math.round((done / list.length) * 100)}%"></i></div>` : ""}</div>
    <button class="fab" id="add" aria-label="Новый блок">＋</button>`;
  const re = () => render(main);
  $("#pv", main).onclick = () => { day = addDays(day, -1); re(); };
  $("#nx", main).onclick = () => { day = addDays(day, 1); re(); };
  const nextFree = () => { const st = nowMin != null ? Math.ceil(nowMin / 30) * 30 : 10 * 60; let t = Math.max(st, h0 * 60); for (const e of list) { const a = toMin(e.time), b = a + (+e.minutes || 60); if (t < b && t + 60 > a) t = b; } return toTime(Math.min(t, 23 * 60)); };
  $("#add", main).onclick = () => blockSheet({ day, time: nextFree() }, re);
  $$(".hr", main).forEach((h) => (h.onclick = (ev) => { if (ev.target.closest(".blk")) return; blockSheet({ day, time: String(h.dataset.h).padStart(2, "0") + ":00" }, re); }));
  $$(".blk", main).forEach((b) => {
    const e = () => rows("pb_events").find((x) => x.id === b.dataset.id);
    $(".ck", b).onclick = (ev) => { ev.stopPropagation(); const x = e(); if (x) { toggleBlock(x); re(); } };
    $(".bb", b).onclick = () => blockSheet(e(), re);
  });
  $$("[data-h]", main).forEach((x) => x.tagName === "BUTTON" && (x.onclick = () => { setHidden(day, [...hid, x.dataset.h]); re(); }));
  const unh = $("#unh", main); if (unh) unh.onclick = () => { setHidden(day, []); re(); };
}
