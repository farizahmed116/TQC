// Practice mode for an "owner" account (management): everything can be tried, nothing is saved.
// The developer account: the database gives it no school data and refuses its changes (update_4.2.sql).
const practice = { on: false, tables: {} };
const practiceDirty = () => practice.on && Object.keys(practice.tables).length > 0;

function showPractice(on) {
  practice.on = on; practice.tables = {};
  if (on) seedPractice();
  paintPractice();
}

// Invented data to try each role on. It lives only in memory, and the signed-in account plays the teacher.
function seedPractice() {
  const mine = user.email.toLowerCase();
  const copy = JSON.parse(JSON.stringify(DEMO).split("teacher@example.com").join(mine));
  copy.students.forEach((s, i) => Object.assign(s, { status: "active", gender: i % 2 ? "f" : "m" }));
  copy.student_contacts = []; copy.exam_papers = [];
  practice.tables = copy;
}

const PRACTICE_ROLES = ["head", "teacher", "admission_officer", "accountant"];
function practiceRole(next) {
  role = next; view = { page: "home" };
  render(); paintPractice(); go("home");
}

// A teacher only gets their own classes, as the database would give them.
function practiceScope(name, list) {
  if (role !== "teacher") return list;
  const mine = user.email.toLowerCase();
  const links = (practice.tables.assignments || []).filter(a => a.teacher_email === mine);
  const classes = new Set(links.map(a => String(a.class_id)));
  const students = () => new Set(practice.tables.students.filter(s => classes.has(String(s.class_id))).map(s => String(s.id)));
  if (name === "assignments") return links;
  if (name === "classes") return list.filter(r => classes.has(String(r.id)));
  if (["subjects", "students", "attendance", "test_marks"].includes(name)) return list.filter(r => classes.has(String(r.class_id)));
  if (name === "student_comments") { const own = students(); return list.filter(r => own.has(String(r.student_id))); }
  if (name === "exam_papers") return list.filter(r => r.created_by === mine);
  if (name === "student_contacts") return [];
  return list;
}

function paintPractice() {
  const bar = $("practice");
  bar.hidden = !practice.on;
  const roles = () => h("div", { className: "roles" }, h("small", { textContent: t("practiceRole") }),
    PRACTICE_ROLES.filter(r => PAGES[r]).map(r => {
      const b = h("button", { type: "button", textContent: t(r), onclick: () => practiceRole(r) });
      b.setAttribute("aria-pressed", r === role);
      return b;
    }));
  bar.replaceChildren(...(practice.on ? [h("span", { textContent: t("practiceBar") }),
    h("button", { type: "button", textContent: t("practiceReset"), onclick: clearPractice }), roles()] : []));
}
function clearPractice() { seedPractice(); toast(t("practiceCleared")); draw(); }

const same = (a, b) => String(a) === String(b);
const passes = (row, [op, k, v]) => op === "eq" ? same(row[k], v) : op === "in" ? v.some(x => same(row[k], x)) : op === "gte" ? row[k] >= v : row[k] <= v;

// What the database would have filled in by itself.
function practiceDefaults(name, row, all) {
  const next = key => all.reduce((n, r) => Math.max(n, Number(r[key]) || 0), 0) + 1;
  const now = new Date().toISOString(), date = today(), by = user.email.toLowerCase(), id = next("id"), p = "P-" + id;
  const filled = {
    classes: { id, active: true }, subjects: { id, active: true }, assignments: { id },
    students: { id, student_no: p, active: true, status: "active", admission_date: date, created_at: now },
    attendance: { id, marked_by: by, marked_at: now }, test_marks: { id, date, marked_by: by },
    fee_invoices: { id, invoice_no: p, paid: 0, created_by: by, created_at: now },
    fee_payments: { id, receipt_no: p, paid_on: date, received_by: by, created_at: now },
    donations: { id, receipt_no: next("receipt_no"), received_on: date, received_by: by, cancelled: false, cancel_reason: "", created_at: now },
    expenses: { id, spent_on: date, created_by: by, cancelled: false, cancel_reason: "", created_at: now },
    exam_papers: { id, created_by: by, created_at: now },
    student_comments: { id, created_by: by, created_at: now, resolved: false, resolve_note: "" }
  }[name] || {};
  // Numbers the database assigns are never taken from the form.
  const forced = {}; for (const k of ["student_no", "invoice_no", "receipt_no", "paid"]) if (k in filled) forced[k] = filled[k];
  return { ...filled, ...row, ...forced };
}

function practiceTable(name, real) {
  const load = async table => {
    if (practice.tables[table]) return practice.tables[table];
    const all = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await real(table).select("*").range(from, from + 999);
      if (error) throw error;
      all.push(...data.map(r => ({ ...r })));
      if (data.length < 1000) return practice.tables[table] = practice.tables[table] || all;
    }
  };
  const resum = async ids => {
    const invoices = await load("fee_invoices"), payments = await load("fee_payments");
    for (const i of invoices) if (ids.includes(i.id)) i.paid = payments.filter(p => p.invoice_id === i.id).reduce((n, p) => n + Number(p.amount), 0);
  };
  const run = async q => {
    const list = await load(name), match = r => q.filters.every(f => passes(r, f));
    let out = [];
    if (q.op === "select") out = practiceScope(name, list).filter(match);
    if (q.op === "insert") for (const v of q.values) { const row = practiceDefaults(name, v, list); list.push(row); out.push(row); }
    if (q.op === "update") { out = list.filter(match); for (const r of out) Object.assign(r, q.values[0]); }
    if (q.op === "upsert") for (const v of q.values) {
      const old = q.keys.length && list.find(r => q.keys.every(k => same(r[k], v[k])));
      if (old) { Object.assign(old, v); out.push(old); } else { const row = practiceDefaults(name, v, list); list.push(row); out.push(row); }
    }
    if (q.op === "delete") {
      out = list.filter(match);
      if (name === "fee_invoices" && (await load("fee_payments")).some(p => out.some(i => i.id === p.invoice_id))) return { data: null, error: { message: "has payments" } };
      practice.tables[name] = list.filter(r => !out.includes(r));
    }
    if (name === "students" && q.op !== "delete") for (const r of out) r.active = !r.status || r.status === "active";
    if (name === "fee_payments" && q.op !== "select") await resum(out.map(p => p.invoice_id));
    if (q.sort) { const [k, up] = q.sort; out = [...out].sort((a, b) => (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * (up ? 1 : -1)); }
    if (q.slice) out = out.slice(...q.slice);
    out = out.map(r => ({ ...r }));
    return { data: q.one ? out[0] || null : out, error: null };
  };
  const query = (op, values = [], keys = []) => {
    const q = { op, values: [].concat(values), keys, filters: [] };
    const api = {
      select: () => api, maybeSingle: () => (q.one = true, api),
      order: (k, o) => (q.sort = [k, !o || o.ascending !== false], api),
      range: (a, b) => (q.slice = [a, b + 1], api), limit: n => (q.slice = [0, n], api),
      then: (ok, fail) => run(q).then(ok, fail)
    };
    for (const f of ["eq", "in", "gte", "lte"]) api[f] = (k, v) => (q.filters.push([f, k, v]), api);
    return api;
  };
  return {
    select: (...a) => practice.tables[name] ? query("select") : real(name).select(...a),
    insert: v => query("insert", v), update: v => query("update", v), delete: () => query("delete"),
    upsert: (v, o) => query("upsert", v, o && o.onConflict ? o.onConflict.split(",") : ["id"])
  };
}

function practiceClient(c) {
  const real = c.from.bind(c);
  c.from = name => practice.on ? practiceTable(name, real) : real(name);
  return c;
}
