// Вход: тот же аккаунт, что в Tropos — только по коду (4 или 6 цифр, как в Tropos; имя не выбирается) или по почте и паролю.
import { sb, tg } from "./db.js";
import { $, $$, esc } from "./ui.js";

const pref = (k, v) => { try { if (v === undefined) return localStorage.getItem("pb_" + k); localStorage.setItem("pb_" + k, v); } catch (e) { return null; } };

export async function loginScreen(app, onDone, msg = "") {
  pref("people", ""); pref("last", ""); // прежний экран хранил имена на телефоне
  app.innerHTML = `<div class="login"><div class="logo"><img src="icons/icon-192.png" alt="">КАЙРОС</div><div id="lb"></div>
    <p class="hint center" style="margin-top:14px">Код нужен последний раз — дальше Кайрос открывается на этом телефоне сам, без кода.</p>
    <button class="btn ghost sm" id="byMail" style="margin-top:4px;opacity:.6">или по почте и паролю</button></div>`;
  $("#byMail").onclick = () => mailForm(app, onDone);
  const lb = $("#lb");
  let len = pref("pin_len") === "6" ? 6 : 4, code = "", busy = false;
  const dots = () => $$(".pin-dots i", lb).forEach((x, i) => x.classList.toggle("on", i < code.length));
  const draw = (err = "") => {
    code = "";
    lb.innerHTML = `<h2 class="center">Введите код</h2><p class="muted center small">Тот же код, что для входа в Tropos</p>
      <div class="pin-dots">${"<i></i>".repeat(len)}</div><div class="pin-err">${esc(err)}</div>
      <div class="pin-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, "", 0, "⌫"].map((k) => (k === "" ? "<span></span>" : `<button data-k="${k}" aria-label="${k === "⌫" ? "Стереть" : k}">${k}</button>`)).join("")}</div>`;
    $$("[data-k]", lb).forEach((b) => (b.onclick = () => press(b.dataset.k)));
  };
  const go = async () => {
    busy = true; lb.style.opacity = ".5";
    try {
      const j = await tg({ login: "code", code });
      const { error } = await sb.auth.verifyOtp({ token_hash: j.token_hash, type: "magiclink" });
      if (error) throw new Error(error.message);
      try { const { data: { user } } = await sb.auth.getUser(); const pr = await sb.from("profiles").select("name").eq("id", user.id).maybeSingle(); if (pr.data && pr.data.name) pref("name", pr.data.name); } catch (e) {} // имя для приветствия
      onDone();
    } catch (e) { busy = false; lb.style.opacity = ""; draw(e.message); $(".pin-dots", lb).classList.add("shake"); }
  };
  const press = (k) => { if (busy) return; if (k === "⌫") code = code.slice(0, -1); else if (code.length < len) code += k; dots(); if (code.length === len) go(); };
  draw(msg);
  tg({ login: "cfg" }).then((j) => { const n = j.len === 6 ? 6 : 4; pref("pin_len", String(n)); if (n !== len && !code && $(".pin-pad", lb)) { len = n; draw(msg); } }).catch(() => {});
}

function mailForm(app, onDone, msg = "") {
  app.innerHTML = `<div class="login"><div class="logo"><img src="icons/icon-192.png" alt="">КАЙРОС</div>
    <form id="lf" class="card"><h2>Вход</h2>${msg ? `<p class="pin-err" style="text-align:left">${esc(msg)}</p>` : ""}
    <label class="f">Почта</label><input name="email" type="email" autocomplete="username" autocapitalize="none" required>
    <label class="f">Пароль</label><input name="password" type="password" autocomplete="current-password" required>
    <button class="btn pri wide" style="margin-top:14px">Войти</button>
    <p class="hint">Почта и пароль — те же, что в программе Tropos.</p></form>
    <button class="btn ghost" id="byPin">Войти по коду</button></div>`;
  $("#byPin").onclick = () => loginScreen(app, onDone);
  $("#lf").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, b = $("button", f);
    b.disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim().toLowerCase(), password: f.password.value });
    b.disabled = false;
    if (error) return mailForm(app, onDone, /invalid/i.test(error.message) ? "Неверная почта или пароль" : error.message);
    onDone();
  };
}
