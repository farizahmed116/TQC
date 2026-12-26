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
function seedPractice() { practice.tables = practiceData(user.email.toLowerCase()); }

function practiceData(mine) {
  const pad = n => String(n).padStart(2, "0"), iso = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const now = new Date(), ago = n => iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));
  const month = back => iso(new Date(now.getFullYear(), now.getMonth() - back, 1)).slice(0, 7);
  const stamp = n => ago(n) + "T09:00:00";
  const head = "head@practice.invalid", teacher = "teacher@practice.invalid", accounts = "accounts@practice.invalid", office = "office@practice.invalid";
  const users = [[head, "حافظ محمد سلیم", "head"], [mine, "قاری حمزہ علی", "teacher"], [teacher, "قاری بلال احمد", "teacher"], [accounts, "محمد عمران", "accountant"], [office, "طاہر محمود", "admission_officer"]]
    .map(([email, full_name, role]) => ({ email, full_name, role, active: true }));
  const classes = ["نورانی قاعدہ", "ناظرہ قرآن", "حفظ قرآن"].map((name, i) => ({ id: i + 1, name, active: true }));
  const subjects = [[1, "قاعدہ"], [1, "دعائیں"], [2, "تجوید"], [2, "اسلامیات"], [3, "حفظ"], [3, "تجوید"]]
    .map(([class_id, name], i) => ({ id: i + 1, class_id, name, active: true }));
  const assignments = [[mine, 1, 1, "08:00", "08:45"], [mine, 1, 2, "08:45", "09:30"], [mine, 2, 3, "10:00", "10:45"], [teacher, 2, 4, "08:00", "08:45"], [teacher, 3, 5, "09:00", "11:00"], [teacher, 3, 6, "11:00", "11:45"]]
    .map(([teacher_email, class_id, subject_id, start_time, end_time], i) => ({ id: i + 1, teacher_email, class_id, subject_id, start_time, end_time }));

  const students = [["محمد احمد", "عبدالرشید", "m", 1], ["عائشہ بی بی", "محمد اسلم", "f", 1], ["عبداللہ", "غلام رسول", "m", 1], ["فاطمہ نور", "شاہد اقبال", "f", 1],
    ["حسن رضا", "محمد یوسف", "m", 2], ["مریم فاطمہ", "نذیر احمد", "f", 2], ["علی حیدر", "محمد اکرم", "m", 2],
    ["زینب", "عبدالغفار", "f", 3], ["عمر فاروق", "محمد صدیق", "m", 3], ["خدیجہ", "رفیق احمد", "f", 3]]
    .map(([name, father_name, gender, class_id], i) => ({ id: i + 1, student_no: "ST-" + String(i + 1).padStart(4, "0"), name, father_name, gender, class_id, admission_date: ago(100 - i * 6), created_at: stamp(100 - i * 6), status: "active", active: true }));
  const student_contacts = students.map(s => ({ student_id: s.id, guardian_phone: "0300 0000000" }));

  // Every day since the start of last month, except Sundays.
  const attendance = [];
  for (let back = 65; back >= 0; back--) {
    const date = ago(back);
    if (date < month(1) + "-01" || back && new Date(date + "T12:00:00").getDay() === 0) continue;
    for (const s of students) {
      const k = back + s.id * 3, often = s.id === 3 && back % 6 === 0;
      attendance.push({ id: attendance.length + 1, student_id: s.id, class_id: s.class_id, date, status: often || k % 13 === 0 ? "absent" : k % 9 === 0 ? "late" : "present", marked_by: s.class_id === 3 ? teacher : mine, marked_at: stamp(back) });
    }
  }

  const test_marks = [];
  for (const [title, total, back] of [["ماہانہ ٹیسٹ", 50, 40], ["سہ ماہی امتحان", 100, 10]])
    for (const s of students) for (const sub of subjects.filter(x => x.class_id === s.class_id))
      test_marks.push({ id: test_marks.length + 1, student_id: s.id, class_id: s.class_id, subject_id: sub.id, title, date: ago(back), total, obtained: Math.round(total * (96 - (s.id * 7 + sub.id * 5 + back) % 38) / 100), marked_by: mine });

  const class_fees = [{ class_id: 1, admission_fee: 1000, tuition_fee: 1500 }, { class_id: 2, admission_fee: 1500, tuition_fee: 2000 }, { class_id: 3, admission_fee: 2000, tuition_fee: 2500 }];
  const student_fees = [{ student_id: 4, admission: "full", admission_custom: 0, tuition: "half", tuition_custom: 0 }, { student_id: 10, admission: "free", admission_custom: 0, tuition: "free", tuition_custom: 0 }];
  const fee_invoices = [], fee_payments = [];
  for (const back of [1, 0]) for (const s of students.filter(x => x.id !== 10)) {
    const amount = class_fees[s.class_id - 1].tuition_fee / (s.id === 4 ? 2 : 1), id = fee_invoices.length + 1;
    const paid = back ? (s.id === 7 ? 0 : amount) : [amount, amount, 0, amount, 1000, 0, 0, amount, amount][s.id - 1];
    fee_invoices.push({ id, invoice_no: "INV-" + String(id).padStart(5, "0"), student_id: s.id, month: month(back) + "-01", title: "", amount, paid, due_date: month(back) + "-10", created_by: accounts, created_at: month(back) + "-01T09:00:00" });
    if (paid) fee_payments.push({ id: fee_payments.length + 1, receipt_no: "RCP-" + String(fee_payments.length + 1).padStart(5, "0"), invoice_id: id, amount: paid, paid_on: back ? month(1) + "-05" : ago(Math.min(now.getDate() - 1, s.id)), method: "cash", account: "", received_by: accounts, created_at: stamp(back ? 35 : 1) });
  }

  const donations = [["حاجی عبدالکریم", 25000, "zakat", "cash", 20], ["محمد نعیم", 10000, "donation", "bank", 12], ["ایک خیر خواہ", 5000, "sadaqah", "cash", 6], ["شیخ امجد", 15000, "donation", "online", 2], ["حاجی عبدالکریم", 20000, "zakat", "cash", 45], ["محمد نعیم", 8000, "donation", "bank", 38]]
    .map(([donor_name, amount, fund, method, back], i) => ({ id: i + 1, receipt_no: i + 1, donor_name, donor_phone: "", amount, fund, purpose: "", method, ref_no: "", account: method === "cash" ? "" : "Practice account", received_on: ago(back), received_by: accounts, cancelled: false, cancel_reason: "", created_at: stamp(back) }));
  const expenses = [["salary", 18000, "fees", "قاری بلال احمد", 24], ["electricity", 6200, "donation", "بجلی کا دفتر", 15], ["stationery", 2350, "fees", "کتاب گھر", 8], ["food", 4800, "zakat", "طلبہ کا کھانا", 3], ["salary", 18000, "fees", "قاری بلال احمد", 52], ["gas", 2100, "donation", "گیس کا دفتر", 39]]
    .map(([category, amount, fund, paid_to, back], i) => ({ id: i + 1, spent_on: ago(back), amount, category, fund, paid_to, note: "", method: "cash", account: "", created_by: accounts, cancelled: false, cancel_reason: "", created_at: stamp(back) }));
  const student_comments = [[3, "تین دن سے سبق یاد نہیں کر رہا، گھر پر توجہ دیں۔", false, ""], [6, "تلفظ میں بہت بہتری آئی ہے۔", false, ""], [1, "دیر سے آتا ہے۔", true, "والد سے بات ہو گئی"]]
    .map(([student_id, note, resolved, resolve_note], i) => ({ id: i + 1, student_id, note, created_by: mine, created_at: stamp(i + 1), resolved, resolve_note }));
  const exam_papers = [{ id: 1, created_by: mine, class_id: 1, subject_id: 1, title: "ہفتہ وار ٹیسٹ", paper_time: "30 منٹ", created_at: stamp(1), questions: [
    { type: "qa", text: "حروف تہجی کتنے ہیں؟", marks: 5, options: [], lines: 2 },
    { type: "mcq", text: "حرکات کتنی ہیں؟", marks: 2, options: ["دو", "تین", "چار"], lines: 0 },
    { type: "blank", text: "زبر کے نیچے والی حرکت کو ______ کہتے ہیں۔", marks: 2, options: [], lines: 0 },
    { type: "tf", text: "پیش حرف کے اوپر آتا ہے۔", marks: 1, options: [], lines: 0 }] }];
  const activity_log = [[head, "INSERT", "students", { name: "خدیجہ" }, 5], [accounts, "INSERT", "donations", { donor_name: "شیخ امجد" }, 2], [head, "UPDATE", "students", { name: "عمر فاروق" }, 1]]
    .map(([user_email, action, table_name, new_data, back], i) => ({ id: i + 1, user_email, action, table_name, new_data, at: stamp(back) }));
  // Staff check-ins up to yesterday, so today's button is there to try.
  const staff_attendance = [];
  for (const date of [...new Set(attendance.map(a => a.date))].filter(d => d < ago(0))) for (const [i, email] of [mine, teacher, accounts, office].entries()) {
    const k = Number(date.slice(8)) + i * 4;
    if (k % 11 === 0) continue;
    // Times are Pakistan time: around 8:00 to 13:00.
    staff_attendance.push({ id: staff_attendance.length + 1, email, date, check_in: date + "T" + (k % 7 === 0 ? "03:25" : "02:55") + ":00Z", check_out: date + "T08:00:00Z" });
  }
  const staff_salaries = [[mine, 20000], [teacher, 18000], [accounts, 25000], [office, 16000]].map(([email, amount]) => ({ email, amount }));
  const salary_payments = [];
  const messages = [{ id: 1, from_email: head, to_email: mine, body: "کل صبح 9 بجے تمام اساتذہ کی میٹنگ ہے۔", created_at: stamp(1), read_at: null },
    { id: 2, from_email: teacher, to_email: "", body: "مجھے پرسوں کی رخصت چاہیے۔", created_at: stamp(0), read_at: null }];
  return { staff_salaries, salary_payments, messages, staff_attendance, staff_holidays: [], allowed_users: users, classes, subjects, assignments, students, student_contacts, attendance, test_marks, class_fees, student_fees, fee_invoices, fee_payments, donations, expenses, student_comments, exam_papers, activity_log };
}

const PRACTICE_ROLES = ["head", "teacher", "admission_officer", "accountant"];
function practiceRole(next) {
  role = next; view = { page: "home" };
  render(); paintPractice(); go("home");
}

// A teacher only gets their own classes, as the database would give them.
function practiceScope(name, list) {
  if (name === "messages" && role !== "head") return list.filter(m => m.to_email === user.email.toLowerCase() || m.to_email === "" && m.from_email === user.email.toLowerCase());
  if (name === "staff_attendance" && role !== "head") return list.filter(r => r.email === user.email.toLowerCase());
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
    staff_attendance: { id, email: by, date, check_in: now, check_out: null, status: "", reason: "", set_by: "" },
    student_comments: { id, created_by: by, created_at: now, resolved: false, resolve_note: "" },
    messages: { id, created_at: now, read_at: null },
    salary_payments: { id, paid_by: by, paid_at: now, cancelled: false }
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
    // The database writes a salary's expense itself.
    if (name === "salary_payments" && q.op === "insert") for (const r of list.slice(-q.values.length)) {
      r.net = Number(r.base) + Number(r.bonus) - Number(r.deduction) - Number(r.advance);
      r.name = (practice.tables.allowed_users.find(u => u.email === r.email) || {}).full_name || r.email;
      const spent = await load("expenses"), row = practiceDefaults("expenses", { amount: r.net, category: "salary", fund: r.fund, paid_to: r.name, note: r.month.slice(0, 7), method: r.method, account: r.account }, spent);
      spent.push(row); r.expense_id = row.id;
      const made = out.find(o => o.id === r.id); if (made) Object.assign(made, r);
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
