// Keep this equal to version.json and the ?v= values in index.html.
const APP_VERSION = "1.5.0";

// Google or Supabase report a failed sign-in in the address. Read it before anything clears it.
let authError = "";
for (const part of [location.search.slice(1), location.hash.slice(1)]) {
  const p = new URLSearchParams(part);
  authError = authError || p.get("error_description") || p.get("error") || "";
}
if (authError) history.replaceState(null, "", location.pathname);

const $ = id => document.getElementById(id);
const SCREENS = ["status","update","offline","login","app"];
let fullName = "";
let screen = "status", latest = APP_VERSION, client = null, user = null, role = null, msgKey = "", channel = null;
let guest = false;
let view = { page: "home", edit: null, query: "" }, drawing = 0, timer = 0;
let lang = "ur";
try { if (localStorage.getItem("lang") === "en") lang = "en"; } catch (e) {}
const t = key => TEXT[lang][key] || key;

// What each role can open. The database enforces the same rules.
const PAGES = {
  head: ["students","classes","subjects","users","assignments","log"],
  accountant: ["students"],
  teacher: ["classes","subjects","students"]
};

const text = v => v == null ? "" : String(v);
const byId = rows => Object.fromEntries(rows.map(r => [r.id, r.name]));
const userName = u => u.full_name || u.email;

const ENTITIES = {
  students: { table: "students", key: "id", order: "name",
    fields: [["name","text",true],["father_name","text"],["class_id","classes",true],["guardian_phone","tel"],["address","text"],["active","bool"]],
    line: (r, x) => [r.name, [r.student_no, r.father_name, x.classes[r.class_id]].filter(Boolean).join(" · ")] },
  classes: { table: "classes", key: "id", order: "name", fields: [["name","text",true],["active","bool"]], line: r => [r.name, ""] },
  subjects: { table: "subjects", key: "id", order: "name",
    fields: [["name","text",true],["class_id","classes",true],["active","bool"]],
    line: (r, x) => [r.name, x.classes[r.class_id] || ""] },
  users: { table: "allowed_users", key: "email", order: "email",
    fields: [["email","email",true],["full_name","text",true],["role","role",true],["active","bool"]],
    line: r => [userName(r), r.email + " · " + t(r.role)] },
  assignments: { table: "assignments", key: "id", order: "id", noEdit: true, canRemove: true,
    fields: [["teacher_email","teacher",true],["class_id","classes",true],["subject_id","subjects"]],
    line: (r, x) => [x.teachers[r.teacher_email] || r.teacher_email, [x.classes[r.class_id], x.subjects[r.subject_id]].filter(Boolean).join(" · ")] }
};

// Line icons, drawn as SVG paths.
const ICONS = {
  home:"M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  students:"M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5M22 9v6",
  teachers:"M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20c1-4 4-5 7-5s6 1 7 5M16 4a3.5 3.5 0 0 1 0 7M18 15c2 1 3.5 2 4 5",
  classes:"M12 6c-2-2-5-2-9-1v14c4-1 7-1 9 1 2-2 5-2 9-1V5c-4-1-7-1-9 1zM12 6v14",
  subjects:"M4 5a3 3 0 0 1 3-2h13v15H7a3 3 0 0 0-3 3zM4 21V5M8 7h8",
  users:"M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6",
  assignments:"M9 4h6v3H9zM9 5H5v16h14V5h-4M8 14l3 3 5-6",
  log:"M6 2h9l5 5v15H6zM14 2v6h6M9 13h8M9 17h8",
  calendar:"M4 6h16v15H4zM4 10h16M8 3v5M16 3v5",
  menu:"M4 6h16M4 12h16M4 18h16"
};
const COLORS = { students:"#0d5bd7", teachers:"#0f8a55", classes:"#4a23b5", subjects:"#d97b0d", users:"#0b7f8c", assignments:"#a3304f" };

function icon(name) {
  const box = document.createElement("span");
  box.innerHTML = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONS[name] + '"/></svg>';
  return box.firstChild;
}

function h(tag, props = {}, ...kids) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids.filter(k => k != null));
  return el;
}

async function rows(table, order, ascending = true, limit = 1000) {
  if (guest) return DEMO[table];
  const { data, error } = await client.from(table).select("*").order(order, { ascending }).limit(limit);
  if (error) throw error;
  return data;
}

// Names used to label ids, limited to what this role may read.
async function lookups() {
  const x = { classes: {}, subjects: {}, teachers: {} };
  x.classRows = await rows("classes", "name"); x.classes = byId(x.classRows);
  if (role !== "accountant") { x.subjectRows = await rows("subjects", "name"); x.subjects = byId(x.subjectRows); }
  if (role === "head") {
    x.teacherRows = (await rows("allowed_users", "email")).filter(u => u.role === "teacher" && u.active);
    x.teachers = Object.fromEntries(x.teacherRows.map(u => [u.email, userName(u)]));
  }
  return x;
}

function go(page, edit = null) { view = { page, edit, query: "" }; menu(false); drawNav(); draw(); window.scrollTo(0, 0); }

function menu(open) {
  $("app").classList.toggle("open", open);
  $("menuBtn").setAttribute("aria-expanded", open);
}

function drawNav() {
  if (!role) return $("nav").replaceChildren();
  $("nav").replaceChildren(...["home", ...PAGES[role]].map(page => h("button",
    { className: "navItem" + (view.page === page ? " on" : ""), onclick: () => go(page) },
    icon(page), h("span", { textContent: t(page === "home" ? "dashboard" : page) }))));
}

async function draw() {
  if (!role) return;
  const turn = ++drawing, box = h("div");
  try {
    if (view.page === "home") await drawHome(box);
    else if (view.page === "log") await drawLog(box);
    else if (view.edit) await drawForm(box);
    else await drawList(box);
  } catch (e) {
    box.replaceChildren(h("p", { className: "error", textContent: t("dbUpdate") }));
  }
  if (turn === drawing) $("view").replaceChildren(box);
}

// An open book with light rising from it.
const BOOK = '<svg class="book" viewBox="0 0 200 120" aria-hidden="true"><defs><radialGradient id="glow"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".9"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient></defs><ellipse cx="100" cy="55" rx="80" ry="55" fill="url(#glow)"/><path d="M14 98C44 88 76 90 100 104c24-14 56-16 86-6v8c-30-9-62-7-86 8-24-15-56-17-86-8z" fill="#d4a017"/><path d="M22 92C46 58 76 56 100 74v26C76 86 48 84 22 92zM178 92c-24-34-54-36-78-18v26c24-14 52-16 78-8z" fill="#fdf6e0" stroke="#d4a017" stroke-width="2"/><path d="M40 82c18-9 34-8 48 0M52 72c12-5 22-4 32 3M160 82c-18-9-34-8-48 0M148 72c-12-5-22-4-32 3" fill="none" stroke="#c9ac6a" stroke-width="2"/></svg>';

function banner() {
  const art = document.createElement("span");
  art.innerHTML = BOOK;
  const today = new Date().toLocaleDateString(lang === "ur" ? "ur-PK-u-ca-gregory-nu-latn" : "en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  return h("div", { className: "banner" }, art.firstChild,
    h("div", { className: "words" },
      h("h2", {}, t("welcome") + (lang === "ur" ? "، " : ", "), h("em", { textContent: $("who").textContent })),
      h("p", { textContent: "TQC - Taleem Quality Center", dir: "ltr" }),
      h("p", { textContent: "«" + t("motto") + "»" })),
    h("div", { className: "today" }, icon("calendar"), h("div", {}, h("b", { textContent: t("today") }), h("div", { textContent: today }))));
}

// Number of active records, counted by the database so large lists stay cheap.
async function countOf(table, teachersOnly) {
  if (guest) return DEMO[table].filter(r => !teachersOnly || r.role === "teacher").length;
  let q = client.from(table).select("*", { count: "exact", head: true });
  if (table !== "assignments") q = q.eq("active", true);
  if (teachersOnly) q = q.eq("role", "teacher");
  const { count, error } = await q;
  if (error) throw error;
  return count;
}

function panel(title, page, ...kids) {
  return h("div", { className: "panel" },
    h("div", { className: "panelHead" }, h("h3", { textContent: title }),
      h("button", { textContent: t("viewAll"), onclick: () => go(page) })), ...kids);
}

function logLine(r) {
  const d = r.new_data || r.old_data || {};
  return {
    what: [t(r.table_name), d.name || d.email || d.teacher_email, t(r.action)].filter(Boolean).join(" · "),
    by: text(r.user_email) + " · " + new Date(r.at).toLocaleString(lang === "ur" ? "ur-PK-u-ca-gregory-nu-latn" : "en-GB")
  };
}

async function drawHome(box) {
  box.append(banner());
  try {
    const cards = PAGES[role].filter(p => p !== "log");
    if (role === "head") cards.splice(1, 0, "teachers");
    const stats = h("div", { className: "stats" });
    for (const page of cards) {
      const teachers = page === "teachers";
      const count = await countOf(ENTITIES[teachers ? "users" : page].table, teachers);
      const dot = h("i", {}, icon(page));
      dot.style.background = COLORS[page];
      stats.append(h("button", { className: "stat", onclick: () => go(teachers ? "users" : page) },
        dot, h("span", {}, h("b", { textContent: count }), t(page))));
    }
    box.append(stats);

    const panels = h("div", { className: "panels" });
    const classes = (await rows("classes", "name")).filter(c => c.active);
    const students = (await rows("students", "name")).filter(s => s.active);
    if (classes.length) {
      const sizes = classes.map(c => [c.name, students.filter(s => s.class_id === c.id).length]);
      const max = Math.max(1, ...sizes.map(s => s[1]));
      panels.append(panel(t("byClass"), "students", ...sizes.map(([name, n]) => {
        const fill = h("i");
        fill.style.width = (n / max * 100) + "%";
        return h("div", { className: "bar" }, h("div", { textContent: name, dir: "auto" }), h("span", {}, fill), h("b", { textContent: n }));
      })));
    }
    if (role === "head") {
      const recent = [...await rows("activity_log", "id", false, 5)].slice(0, 5);
      panels.append(panel(t("recent"), "log", ...(recent.length ? recent.map(r => {
        const line = logLine(r);
        return h("div", { className: "act" }, h("i", {}, icon(ICONS[r.table_name] ? r.table_name : "users")),
          h("div", {}, h("div", { textContent: line.what }), h("small", { textContent: line.by })));
      }) : [h("p", { textContent: t("empty") })])));
    }
    box.append(panels);
  } catch (e) {
    box.append(h("p", { className: "error", textContent: t("dbUpdate") }));
  }
}

async function drawList(box) {
  const page = view.page, def = ENTITIES[page], head = role === "head" && !guest;
  const x = await lookups();
  const data = await rows(def.table, def.order);
  box.append(h("h2", { textContent: t(page) }));
  if (head) box.append(h("button", { textContent: t("add"), onclick: () => go(page, {}) }));
  const list = h("div");
  const fill = () => {
    const q = view.query.trim().toLowerCase();
    const found = data.map(r => [r, def.line(r, x)]).filter(([, l]) => l.join(" ").toLowerCase().includes(q));
    list.replaceChildren(...found.map(([r, [main, sub]]) => h("div", { className: "item" + (r.active === false ? " off" : "") },
      h("div", {}, h("b", { textContent: main }), h("small", { textContent: sub + (r.active === false ? " · " + t("inactive") : "") })),
      head && !def.noEdit ? h("button", { className: "plain", textContent: t("edit"), onclick: () => go(page, r) }) : null,
      head && def.canRemove ? h("button", { className: "plain", textContent: t("remove"), onclick: async () => {
        if (!confirm(t("sure"))) return;
        const { error } = await client.from(def.table).delete().eq(def.key, r[def.key]);
        if (error) alert(t("saveError"));
        draw();
      } }) : null)));
    if (!found.length) list.append(h("p", { textContent: t("empty") }));
  };
  box.append(h("input", { type: "search", placeholder: t("search"), value: view.query, oninput: e => { view.query = e.target.value; fill(); } }), list);
  fill();
}

function choices(type, x) {
  if (type === "role") return ["teacher","accountant","head"].map(r => [r, t(r)]);
  if (type === "teacher") return x.teacherRows.map(u => [u.email, userName(u)]);
  if (type === "classes") return x.classRows.filter(c => c.active).map(c => [c.id, c.name]);
  return x.subjectRows.filter(s => s.active).map(s => [s.id, s.name + " — " + text(x.classes[s.class_id])]);
}

async function drawForm(box) {
  const page = view.page, def = ENTITIES[page], row = view.edit, isNew = row[def.key] === undefined;
  const x = await lookups();
  const inputs = {};
  const form = h("form");
  for (const [name, type, required] of def.fields) {
    const label = t(name === "role" ? "role_field" : name);
    let input;
    if (type === "bool") {
      input = h("input", { type: "checkbox", checked: row[name] !== false });
      form.append(h("label", { className: "check" }, input, label));
    } else {
      if (["role","teacher","classes","subjects"].includes(type)) {
        input = h("select", {}, h("option", { value: "", textContent: "—" }),
          ...choices(type, x).map(([value, textContent]) => h("option", { value, textContent })));
      } else input = h("input", { type, dir: "auto" });
      input.value = text(row[name]);
      input.required = !!required;
      // The email is the account's identity, so it cannot be edited.
      if (name === "email" && !isNew) input.disabled = true;
      form.append(h("label", {}, label), input);
    }
    inputs[name] = [input, type];
  }
  const error = h("p", { className: "error" });
  const save = h("button", { type: "submit", textContent: t("save") });
  form.append(error, h("div", { className: "row" }, save,
    h("button", { type: "button", className: "plain", textContent: t("cancel"), onclick: () => go(page) })));
  form.onsubmit = async e => {
    e.preventDefault();
    const values = {};
    for (const [name, [input, type]] of Object.entries(inputs)) {
      if (input.disabled) continue;
      let v = type === "bool" ? input.checked : input.value.trim();
      if (type === "email") v = v.toLowerCase();
      if (type === "classes" || type === "subjects") v = v ? Number(v) : null;
      values[name] = v;
    }
    save.disabled = true;
    const q = client.from(def.table);
    const res = isNew ? await q.insert(values) : await q.update(values).eq(def.key, row[def.key]);
    if (res.error) {
      save.disabled = false;
      error.textContent = t(/active head/.test(res.error.message) ? "lastHead" : "saveError");
    } else go(page);
  };
  box.append(h("h2", { textContent: t(page) }), form);
}

async function drawLog(box) {
  const data = await rows("activity_log", "id", false, 100);
  box.append(h("h2", { textContent: t("log") }));
  for (const r of data) {
    const line = logLine(r);
    box.append(h("div", { className: "item" }, h("div", {},
      h("b", { textContent: line.what }), h("small", { textContent: line.by }))));
  }
  if (!data.length) box.append(h("p", { textContent: t("empty") }));
}

// Redraws every visible string, so switching needs no reload.
function render() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ur" ? "rtl" : "ltr";
  document.title = t("title");
  document.querySelectorAll("[data-t]").forEach(el => el.textContent = t(el.dataset.t));
  document.querySelectorAll("[data-lang]").forEach(b => b.setAttribute("aria-pressed", b.dataset.lang === lang));
  $("msg").textContent = [msgKey ? t(msgKey) : "", authError].filter(Boolean).join(" — ");
  $("role").textContent = guest ? t("guest") : role ? t(role) : "";
  $("who").textContent = guest ? t("guest") : fullName || (user ? user.email.split("@")[0] : "");
  if (guest) $("role").textContent = t("head");
  drawNav();
  $("demoNote").hidden = !guest;
}

// The choice is kept on this device and, once signed in, on the user's account.
function setLang(next, save = true) {
  lang = next;
  try { localStorage.setItem("lang", lang); } catch (e) {}
  render();
  if (save && client && user) client.auth.updateUser({ data: { lang } }).catch(() => {});
}

function show(name) {
  screen = name;
  SCREENS.forEach(s => $(s).hidden = s !== name);
  document.body.classList.toggle("in", name === "app");
  menu(false);
}

async function isCurrent() {
  try {
    const res = await fetch("version.json?t=" + Date.now(), { cache: "no-store" });
    if (!res.ok) throw new Error(res.status);
    latest = (await res.json()).version;
  } catch (e) { show("offline"); return false; }
  if (latest !== APP_VERSION) { show("update"); return false; }
  return true;
}

function loadScript(src) {
  return new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = src; s.onload = ok; s.onerror = fail;
    document.head.appendChild(s);
  });
}

function toLogin(key = "") {
  user = null; role = null; guest = false; msgKey = key; fullName = ""; view = { page: "home", edit: null, query: "" };
  if (channel) { client.removeChannel(channel); channel = null; }
  $("view").replaceChildren();
  render(); show("login");
}

// Live updates: redraw when the database changes, but never over an open form.
function listen() {
  if (channel) return;
  channel = client.channel("db").on("postgres_changes", { event: "*", schema: "public" }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => { if (!view.edit && !document.activeElement.matches("input")) draw(); }, 500);
  }).subscribe();
}

async function start() {
  show("status");
  if (!await isCurrent()) return;
  if (!CONFIG.url || !CONFIG.key) { toLogin("notSet"); $("loginBtn").disabled = true; return; }
  try {
    if (!client) {
      await loadScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2");
      client = supabase.createClient(CONFIG.url, CONFIG.key);
    }
    const { data: { session } } = await client.auth.getSession();
    if (!session) { toLogin(authError ? "error" : ""); return; }
    const email = session.user.email.toLowerCase();
    const { data, error } = await client.from("allowed_users").select("*").eq("email", email).maybeSingle();
    if (error) throw error;
    if (!data || data.active === false || !PAGES[data.role]) {
      await client.auth.signOut();
      toLogin("notAllowed");
      return;
    }
    user = session.user; role = data.role; fullName = data.full_name || ""; msgKey = ""; authError = "";
    const saved = user.user_metadata && user.user_metadata.lang;
    if (saved === "ur" || saved === "en") setLang(saved, false); else setLang(lang);
    if (await isCurrent()) { show("app"); listen(); go("home"); }
  } catch (e) {
    toLogin("error");
  }
}

document.querySelectorAll("[data-lang]").forEach(b => b.onclick = () => { setLang(b.dataset.lang); draw(); });
$("menuBtn").append(icon("menu"));
$("menuBtn").onclick = () => menu(!$("app").classList.contains("open"));
$("scrim").onclick = () => menu(false);
document.addEventListener("keydown", e => { if (e.key === "Escape") menu(false); });
// Reload past the cache, keeping what Google sign-in put in the address.
$("updateBtn").onclick = () => {
  const p = new URLSearchParams(location.search);
  p.set("v", latest); p.set("t", Date.now());
  location.replace(location.pathname + "?" + p + location.hash);
};
$("retryBtn").onclick = start;
$("loginBtn").onclick = () => client.auth.signInWithOAuth({
  provider: "google",
  options: { redirectTo: location.origin + location.pathname }
});
$("logoutBtn").onclick = async () => { if (!guest) await client.auth.signOut(); toLogin(); };
// Guest mode: the Head Admin screens over sample data, read-only, with no database access.
$("guestBtn").onclick = () => {
  guest = true; role = "head"; msgKey = "";
  show("app"); render(); go("home");
};

// Re-check when the app comes back to the screen, and every 5 minutes.
async function recheck() {
  if (screen === "app" || screen === "login") await isCurrent();
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) recheck(); });
setInterval(recheck, 5 * 60 * 1000);

render();
start();
