// Кайрос — точка входа: вход, нижняя панель с голосом, переходы. Все экраны загружены заранее и рисуются из памяти.
import { session, allowed, logout, MOCK, ensureDeviceKey, deviceLogin } from "./db.js";
import { $, $$, esc, toast, icon } from "./ui.js";
import { loginScreen } from "./login.js";
import * as store from "./store.js";
const rows0 = (t) => store.rows(t);
// Упрощено 01.12: «Задачи», «Входящие», «Векторы», «План дня». Прежние экраны (Сегодня, Финансы, Привычки, Календарь, Идеи…) убраны
// из интерфейса, их файлы и данные в базе сохранены — вернуть можно, добавив сюда обратно.
import * as tasks from "./tasks.js";
import * as vectors from "./vectors.js";
import * as inbox from "./inbox.js";
import * as inb from "./in.js";
import * as plan from "./plan.js";
import * as settings from "./settings.js";
import * as siri from "./siri.js";
import { openVoice } from "./voice.js";

export const S = { uid: null, get set() { return store.settings(); } };
export const VERSION = "3.0";

const PAGES = { tasks, vectors, vector: vectors, in: inb, plan, inbox, settings, siri };
const ALIAS = { goals: "vectors", goal: "vector", today: "plan", evening: "plan", calendar: "plan", ideas: "in" }; // старые ссылки «Цели» ведут в «Векторы»
const TAB = { vector: "vectors", inbox: "in", settings: "tasks", siri: "tasks" };
const TABS = [["tasks", "Задачи"], ["in", "Входящие"], ["mic", ""], ["vectors", "Векторы"], ["plan", "План"]]; // порядок утверждён Левоном 03.12, голос — посередине
const app = $("#app");

function shell() {
  app.innerHTML = `<main id="main"></main><span class="sync" id="sync"></span>
    <nav class="tabs">${TABS.map(([k, l]) => (k === "mic" ? `<button class="mic" id="mic" aria-label="Голосовой ввод">${icon("mic")}</button>` : `<a href="#/${k}" data-tab="${k}">${icon(k)}${l}</a>`)).join("")}</nav>`;
  $("#mic").onclick = () => openVoice(() => route(true));
}

let current = "";
function route(keepScroll) {
  if (!S.uid) return;
  if (location.hash.startsWith("#/add?")) { import("./quick.js").then(({ handleQuick }) => { const to = handleQuick(); location.hash = "#/" + (to || "tasks"); }); return; }
  const [name0 = "tasks", arg] = location.hash.replace(/^#\/?/, "").split("/");
  const name = ALIAS[name0] || name0, page = PAGES[name] ? name : "tasks";
  $$(".tabs a").forEach((a) => a.classList.toggle("on", a.dataset.tab === (TAB[page] || page)));
  const main = $("#main"), key = page + "/" + (arg || "");
  const y = keepScroll === true && key === current ? main.scrollTop : 0;
  current = key;
  main.classList.remove("fit"); // «Задачи» во всю высоту — только на своём экране
  try { PAGES[page].render(main, arg ? decodeURIComponent(arg) : undefined); }
  catch (e) { console.error(e); main.innerHTML = `<div class="card"><h2>Что-то пошло не так</h2><p class="muted">${esc(e.message)}</p><button class="btn wide" onclick="location.reload()">Обновить</button></div>`; }
  main.scrollTop = y;
}
export const refresh = () => route(true);

function syncBadge() { const n = store.pending(); const el = $("#sync"); if (el) el.textContent = n ? (navigator.onLine ? "↻ " + n : "нет сети · " + n) : ""; }

async function boot() {
  if ("serviceWorker" in navigator && !MOCK) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (!reloaded && !document.querySelector(".sheet-wrap")) { reloaded = true; location.reload(); } });
    navigator.serviceWorker.addEventListener("message", (e) => { if (e.data?.url) location.href = e.data.url; });
  }
  let s = null;
  try { s = await session(); } catch (e) { s = null; }
  if (!s && (await deviceLogin())) { try { s = await session(); } catch (e) { s = null; } }
  if (!s) return loginScreen(app, boot);
  ensureDeviceKey(); // после входа код больше не спрашиваем — см. db.js
  // проверка доступа — в фоне, если на устройстве уже есть данные
  const cached = (() => { try { return localStorage.getItem("pb_cache_" + s.user.id); } catch (e) { return null; } })();
  if (!cached && !(await allowed())) {
    app.innerHTML = `<div class="login"><div class="logo"><img src="icons/icon-192.png" alt="">КАЙРОС</div><div class="card"><h2>Нет доступа</h2><p class="muted">Кайрос — только для владельца. Вы вошли как ${esc(s.user?.email || "")}.</p><button class="btn wide" id="out">Выйти</button></div></div>`;
    $("#out").onclick = logout; return;
  }
  S.uid = s.user.id;
  if (!cached) app.innerHTML = `<div class="boot">Собираю ваши записи…</div>`;
  await store.init(S.uid);
  shell();
  if (!location.hash || location.hash === "#/" || location.hash === "#/today") location.hash = "#/tasks"; // 03.12: при открытии — «Задачи»
  route();
  // векторы Дентдилер и Потолочники + задачи из центра — один раз, после свежих данных из базы
  let seeded = false;
  const trySeed = () => { if (seeded || (!MOCK && !store.syncedAt())) return; seeded = true; const a = vectors.seed(), b = inb.phrasesToTasks(); if (a || b) route(true); };
  trySeed();
  store.onChange((kind) => { syncBadge(); if (kind === "remote") { trySeed(); if (seeded && rows0("pb_inbox").length) inb.phrasesToTasks(); } if (kind === "remote" && !document.querySelector(".sheet-wrap") && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) route(true); });
  syncBadge(); addEventListener("online", syncBadge); addEventListener("offline", syncBadge);
  // раз в минуту и при возврате в приложение — перерисовать, чтобы просрочка краснела вовремя (не мешаем, если открыта карточка или ввод)
  const tickRefresh = () => { if (document.visibilityState === "visible" && !document.querySelector(".sheet-wrap") && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) route(true); };
  setInterval(tickRefresh, 60e3); document.addEventListener("visibilitychange", tickRefresh);
}

window.addEventListener("hashchange", () => route());
// iPhone после закрытия клавиатуры иногда оставляет страницу сдвинутой вверх — возвращаем на место
document.addEventListener("focusout", () => setTimeout(() => { if (!["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) window.scrollTo(0, 0); }, 60));
boot();
