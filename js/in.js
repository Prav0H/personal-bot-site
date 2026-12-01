// «Входящие» (основной раздел, 01.12): «Входящие задачи» — задачи без вектора, «Входящие идеи» — идеи (pb_ideas).
// Идеи хранятся отдельно и сами в задачи не превращаются — только кнопкой «в задачу», если решите.
import { rows, add, patch, remove } from "./store.js";
import { today } from "./db.js";
import { $, $$, esc, toast, dRel } from "./ui.js";
import { byDeadline } from "./model.js";
import { taskRow, bindTasks, taskSheet } from "./tasks.js";
import { ideaSheet } from "./ideas.js";

let tab = "tasks";

/** Фразы, которые Siri не разобрала (pb_inbox), становятся обычными задачами без вектора — во «Входящих задачах». */
export function phrasesToTasks() {
  const list = [...rows("pb_inbox")];
  list.forEach((it) => {
    const g = it.guess || {};
    if (g.type === "idea" && g.confident) add("pb_ideas", { text: g.title || it.text, area: "личное" });
    else add("pb_tasks", { title: String(g.title || it.text).slice(0, 200), note: g.title && g.title !== it.text ? "Сказано: " + it.text : "", day: null, time: "", important: false, urgent: false, area: "личное", goal_id: null, in_plan: false, moves: 0 });
    remove("pb_inbox", it.id);
  });
  return list.length > 0;
}
const openIdeas = () => rows("pb_ideas").filter((i) => !["done", "dropped", "work"].includes(i.status)).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));

export function render(main, arg) {
  if (arg === "ideas" || arg === "tasks") { tab = arg; history.replaceState(null, "", "#/in"); }
  const td = today();
  const tasks = rows("pb_tasks").filter((t) => !t.done_at && !t.goal_id).sort(byDeadline);
  const ideas = openIdeas();
  main.innerHTML = `<h1 style="margin-top:6px">Входящие</h1>
    <div class="seg" id="sg" style="margin:10px 0">${[["tasks", `Задачи · ${tasks.length}`], ["ideas", `Идеи · ${ideas.length}`]].map(([k, l]) => `<button data-s="${k}" class="${tab === k ? "on" : ""}">${l}</button>`).join("")}</div>
    ${tab === "tasks"
      ? `<div class="card flat">${tasks.map((t) => taskRow(t, td)).join("") || `<div class="empty">Пусто</div>`}</div>`
      : `<div class="card flat">${ideas.map((i) => `<div class="task" data-idea="${i.id}"><span class="ic" style="width:22px;text-align:center">💡</span><div class="t"><div class="tt">${esc(i.text)}</div>
          <div class="meta"><span>${dRel(String(i.created_at).slice(0, 10), td)}</span>${i.area === "работа" ? "<span>работа</span>" : ""}<button class="chip" data-tt style="padding:2px 8px;font-size:11px">в задачу</button></div></div></div>`).join("") || `<div class="empty">Пусто. Скажите 🎙 «идея …»</div>`}</div>`}
    <button class="fab" id="add" aria-label="Добавить">＋</button>`;
  const re = () => render(main);
  $$("#sg button", main).forEach((b) => (b.onclick = () => { tab = b.dataset.s; re(); }));
  $("#add", main).onclick = () => (tab === "tasks" ? taskSheet({}, re) : ideaSheet({}, re));
  if (tab === "tasks") bindTasks(main, re);
  $$("[data-idea]", main).forEach((row) => {
    const i = () => rows("pb_ideas").find((x) => x.id === row.dataset.idea);
    $(".t", row).onclick = (e) => { if (!e.target.closest("[data-tt]")) ideaSheet(i(), re); };
    $("[data-tt]", row).onclick = () => {
      const x = i(); if (!x) return;
      const t = add("pb_tasks", { title: x.text.split("\n")[0].slice(0, 140), note: x.text.length > 140 ? x.text : "", day: null, time: "", important: true, urgent: false, area: x.area === "работа" ? "работа" : "личное", goal_id: null, in_plan: false, moves: 0 });
      patch("pb_ideas", x.id, { status: "work" });
      toast("Идея стала задачей — она во «Входящих задачах»"); tab = "tasks"; re(); setTimeout(() => taskSheet(t, re), 250);
    };
  });
}
