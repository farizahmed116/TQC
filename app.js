// Keep this equal to version.json and the ?v= values in index.html.
const APP_VERSION = "1.3.0";

// Google or Supabase report a failed sign-in in the address. Read it before anything clears it.
let authError = "";
for (const part of [location.search.slice(1), location.hash.slice(1)]) {
  const p = new URLSearchParams(part);
  authError = authError || p.get("error_description") || p.get("error") || "";
}
if (authError) history.replaceState(null, "", location.pathname);

const $ = id => document.getElementById(id);
const SCREENS = ["status","update","offline","login","app"];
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

function go(page, edit = null) { view = { page, edit, query: "" }; draw(); }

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

async function drawHome(box) {
  const cards = h("div", { className: "cards" });
  for (const page of PAGES[role]) {
    let count = null;
    if (page !== "log" && guest) count = DEMO[ENTITIES[page].table].length;
    else if (page !== "log") {
      let q = client.from(ENTITIES[page].table).select("*", { count: "exact", head: true });
      if (page !== "assignments") q = q.eq("active", true);
      const res = await q;
      if (res.error) throw res.error;
      count = res.count;
    }
    cards.append(h("button", { className: "card", onclick: () => go(page) },
      count == null ? null : h("b", { textContent: count }), t(page)));
  }
  box.append(cards);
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
    const d = r.new_data || r.old_data || {};
    box.append(h("div", { className: "item" }, h("div", {},
      h("b", { textContent: [t(r.table_name), d.name || d.email || d.teacher_email, t(r.action)].filter(Boolean).join(" · ") }),
      h("small", { textContent: text(r.user_email) + " · " + new Date(r.at).toLocaleString(lang === "ur" ? "ur-PK" : "en-GB") }))));
  }
  if (!data.length) box.append(h("p", { textContent: t("empty") }));
}

// Redraws every visible string, so switching needs no reload.
function render() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ur" ? "rtl" : "ltr";
  document.title = t("title");
  document.querySelectorAll("[data-t]").forEach(el => el.textContent = t(el.dataset.t));
  $("langBtn").textContent = lang === "ur" ? "English" : "اردو";
  $("msg").textContent = [msgKey ? t(msgKey) : "", authError].filter(Boolean).join(" — ");
  $("role").textContent = guest ? t("guest") : role ? t(role) : "";
  $("who").textContent = user ? user.email : "";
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
  user = null; role = null; guest = false; msgKey = key;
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
    user = session.user; role = data.role; msgKey = ""; authError = "";
    const saved = user.user_metadata && user.user_metadata.lang;
    if (saved === "ur" || saved === "en") setLang(saved, false); else setLang(lang);
    if (await isCurrent()) { show("app"); listen(); go("home"); }
  } catch (e) {
    toLogin("error");
  }
}

$("langBtn").onclick = () => { setLang(lang === "ur" ? "en" : "ur"); draw(); };
$("homeBtn").onclick = () => go("home");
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
  render(); show("app"); go("home");
};

// Re-check when the app comes back to the screen, and every 5 minutes.
async function recheck() {
  if (screen === "app" || screen === "login") await isCurrent();
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) recheck(); });
setInterval(recheck, 5 * 60 * 1000);

render();
start();
