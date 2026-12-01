// Быстрый ввод по ссылке (Siri, «Команды»): #/add?text=… — Кайрос сам разбирает фразу; t=task|idea|expense — подсказка типа.
import { toast } from "./ui.js";
import { parse } from "./parse.js";
import { commit, autoType, goalsList } from "./voice.js";
import { cats } from "./model.js";
import { hints } from "./assistant.js";

export function handleQuick() {
  const m = location.hash.match(/^#\/add\?(.*)$/);
  if (!m) return null;
  const q = new URLSearchParams(m[1]);
  const text = (q.get("text") || "").trim(), hint = q.get("t");
  history.replaceState(null, "", location.pathname + location.search);
  if (!text) { toast("Пустой текст — нечего записать", true); return "tasks"; }
  const p = parse(text, cats(), hints(), goalsList());
  const type = hint === "idea" ? "idea" : hint === "task" ? "task" : autoType(p); // 01.12: только задачи и идеи
  try {
    toast(commit(p, type));
    return type === "idea" ? "in/ideas" : "tasks";
  } catch (e) { toast(e.message, true); return "tasks"; }
}
