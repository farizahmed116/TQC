// Staff attendance (check in / check out) and the Head Admin's monthly report (update_4.4.sql).
Object.assign(TEXT.ur, { myAttendance: "میری حاضری", checkIn: "حاضر ہوں", checkOut: "چھٹی", checkOutAsk: "کیا آپ واقعی جا رہے ہیں؟", inAt: "آنا", outAt: "جانا", dayDone: "آج کی حاضری مکمل", notIn: "ابھی حاضری نہیں لگائی", noOut: "روانگی درج نہیں", staffToday: "آج عملے کی حاضری", presentDays: "حاضریاں", fullMonthly: "ماہانہ رپورٹ", monthlyText: "طلبہ، حاضری، امتحان، عملہ، فیس، ڈونیشن اور خرچ کی پوری رپورٹ۔", reportDue: "پچھلے مہینے کی رپورٹ تیار ہے، ڈاؤن لوڈ کر لیں۔", makeReport: "رپورٹ PDF بنائیں", r_students: "طلبہ (کلاس وار)", r_total: "کل", r_new: "نئے داخلے", r_left: "منسوخ / چھوڑ جانے والے", r_att: "طلبہ کی حاضری (کلاس وار)", r_absentees: "زیادہ غیر حاضر طلبہ (3 دن یا زیادہ)", r_exams: "امتحان کے نتائج (پاس 40%)", r_top: "پہلی تین پوزیشنیں", r_staff: "عملے کی حاضری", r_times: "عملے کے آنے جانے کا وقت", r_work: "اساتذہ کا کام", r_days: "حاضری لگائی (دن)", r_tests: "ٹیسٹ درج کیے", r_notes: "نوٹ", r_fees: "اس مہینے کی فیس", r_unpaid: "بقایا والے", r_received: "کس نے کتنی فیس وصول کی", r_donations: "ڈونیشن", r_expenses: "اخراجات", r_summary: "خلاصہ", r_income: "کل آمدن (فیس + ڈونیشن)", r_spent: "کل خرچ", r_left2: "فرق", r_name: "نام", r_role: "عہدہ", r_date: "تاریخ" });
Object.assign(TEXT.en, { myAttendance: "My attendance", checkIn: "Check in", checkOut: "Check out", checkOutAsk: "Are you leaving now?", inAt: "In", outAt: "Out", dayDone: "Today's attendance is complete", notIn: "Not checked in yet", noOut: "No check-out", staffToday: "Staff today", presentDays: "Days present", fullMonthly: "Monthly report", monthlyText: "Students, attendance, exams, staff, fees, donations and expenses in one report.", reportDue: "Last month's report is ready to download.", makeReport: "Make report PDF", r_students: "Students by class", r_total: "Total", r_new: "New admissions", r_left: "Cancelled or left", r_att: "Student attendance by class", r_absentees: "Most absent students (3 days or more)", r_exams: "Exam results (pass 40%)", r_top: "Top three positions", r_staff: "Staff attendance", r_times: "Staff check-in and check-out times", r_work: "Teachers' work", r_days: "Days attendance marked", r_tests: "Tests entered", r_notes: "Notes", r_fees: "This month's fees", r_unpaid: "Unpaid", r_received: "Fees received by", r_donations: "Donations", r_expenses: "Expenses", r_summary: "Summary", r_income: "Total income (fees + donations)", r_spent: "Total expenses", r_left2: "Difference", r_name: "Name", r_role: "Role", r_date: "Date" });

Object.assign(TEXT.ur, { whichReport: "کون سی رپورٹ", fullReport: "مکمل رپورٹ", part_students: "طلبہ اور داخلے", part_att: "طلبہ کی حاضری اور غیر حاضری", part_exams: "امتحان کے نتائج", part_staff: "اساتذہ اور عملے کی حاضری", part_work: "اساتذہ کا کام", part_fees: "فیس", part_money: "ڈونیشن اور اخراجات" });
Object.assign(TEXT.en, { whichReport: "Which report", fullReport: "Full report", part_students: "Students and admissions", part_att: "Student attendance and absence", part_exams: "Exam results", part_staff: "Teacher and staff attendance", part_work: "Teachers' work", part_fees: "Fees", part_money: "Donations and expenses" });

Object.assign(TEXT.ur, { staffday: "عملے کی حاضری درست کریں", fixStaff: "حاضری درست کریں / چھٹی", person: "استاد / عملہ", newMark: "حاضری", leave: "رخصت پر", autoMark: "بٹن کے مطابق", leaveReason: "وجہ (رخصت کے لیے لازمی)", needLeaveReason: "رخصت کی وجہ لکھیں۔", holidays: "مدرسے کی چھٹیاں", holidayName: "چھٹی کا نام (مثلاً عید)", addHoliday: "چھٹی لگائیں", holiday: "مدرسے کی چھٹی", monthDays: "اس مہینے کا ریکارڈ", changedBy: "تبدیلی کرنے والا", r_leave: "رخصت", r_changes: "ہیڈ کی تبدیلیاں", r_holidays: "مدرسے کی چھٹیاں", todayIs: "آج" });
Object.assign(TEXT.en, { staffday: "Correct staff attendance", fixStaff: "Correct attendance / holidays", person: "Teacher / staff", newMark: "Attendance", leave: "On leave", autoMark: "As pressed", leaveReason: "Reason (required for leave)", needLeaveReason: "Enter the reason for the leave.", holidays: "School holidays", holidayName: "Holiday name (e.g. Eid)", addHoliday: "Add holiday", holiday: "School holiday", monthDays: "This month's record", changedBy: "Changed by", r_leave: "Leave", r_changes: "Changes by the Head Admin", r_holidays: "School holidays", todayIs: "Today" });

// What a day counts as: the Head Admin's mark wins over the button.
const dayState = r => !r ? "" : r.status || (r.check_in ? "present" : "");
const holidayRows = () => rows("staff_holidays", "date").catch(() => []);  // absent until update_4.5.sql
const STAFF_ROLES = ["teacher", "accountant", "admission_officer"];
const karachi = (iso, options) => new Date(iso).toLocaleTimeString("en-US", { timeZone: "Asia/Karachi", ...options });
const timeOf = iso => iso ? ltr(karachi(iso, { hour: "numeric", minute: "2-digit" })) : "—";
const minutesOf = v => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));
// Late: a teacher who checks in more than 10 minutes after their first class starts.
function isLate(row, links) {
  const starts = links.filter(a => a.teacher_email === row.email && a.start_time).map(a => minutesOf(String(a.start_time)));
  return starts.length > 0 && !!row.check_in && dayState(row) === "present" && minutesOf(karachi(row.check_in, { hour12: false, hour: "2-digit", minute: "2-digit" })) > Math.min(...starts) + 10;
}

// The signed-in person's own button: check in, then check out, then nothing until tomorrow.
async function staffCard() {
  if (guest || !STAFF_ROLES.includes(role)) return null;
  const me = user.email.toLowerCase();
  let mine;
  try { mine = await rows("staff_attendance", "date", true, { eq: { email: me }, gte: { date: thisMonth() + "-01" } }); }
  catch (e) { return null; }  // until update_4.4.sql has run
  const now = mine.find(r => r.date === today());
  const press = async (b, work, kind) => {
    b.disabled = true;
    const { error } = await work();
    if (error && netError(error) && queueStaff(kind)) return goOffline();
    toast(t(error ? "saveError" : "saved"));
    draw();
  };
  const button = (label, kind, work) => btn(t(label), kind + " big", async e => {
    const b = e.currentTarget;
    if (label === "checkOut" && !await ask(t("checkOut"), t("checkOutAsk"), t("checkOut"))) return;
    press(b, work, label === "checkIn" ? "in" : "out");
  }, "check");
  const holiday = (await holidayRows()).find(d => d.date === today());
  // A day the Head Admin has marked, or a holiday, needs no button.
  const marked = now && (now.status || !now.check_in) && dayState(now);
  const action = marked ? h("p", {}, h("b", { textContent: t("todayIs") + ": " + t(marked) }))
    : !now && holiday ? h("p", {}, h("b", { textContent: t("holiday") + " — " + holiday.title }))
    : !now || !now.check_in ? button("checkIn", "primary", () => now ? client.from("staff_attendance").update({ check_in: new Date().toISOString() }).eq("id", now.id)
      : client.from("staff_attendance").insert({ email: me, date: today(), check_in: new Date().toISOString() }))
    : !now.check_out ? button("checkOut", "navy", () => client.from("staff_attendance").update({ check_out: new Date().toISOString() }).eq("id", now.id))
    : h("p", {}, h("b", { textContent: t("dayDone") }));
  // Staff see only the month and how many days they have; the times are for the Head Admin.
  return card(t("myAttendance"),
    now || holiday ? null : h("p", { textContent: t("notIn") }),
    h("div", { className: "actions" }, action),
    h("div", { className: "line" }, h("span", { textContent: monthName(thisMonth()) }), h("b", { textContent: t("presentDays") + ": " + mine.filter(r => dayState(r) === "present").length })));
}

// The Head Admin's read-only list for today.
async function staffToday(x) {
  if (guest || role !== "head") return null;
  let list;
  try { list = await rows("staff_attendance", "id", true, { eq: { date: today() } }); } catch (e) { return null; }
  const people = x.users.filter(u => STAFF_ROLES.includes(u.role) && u.active !== false);
  if (!people.length) return null;
  const holiday = (await holidayRows()).find(d => d.date === today());
  return card(t("staffToday"), holiday ? h("p", {}, h("b", { textContent: t("holiday") + " — " + holiday.title })) : null, people.map(u => {
    const r = list.find(a => a.email === u.email), state = dayState(r);
    const value = state === "leave" || state === "absent" ? t(state) : !state ? t("notIn")
      : [r.check_in ? t("inAt") + ": " + timeOf(r.check_in) : t("present"), r.check_out ? t("outAt") + ": " + timeOf(r.check_out) : "", isLate(r, x.links) ? t("late") : "", r.offline_in || r.offline_out ? t("offMark") : ""].filter(Boolean).join("  •  ");
    return h("div", { className: "line" }, h("b", { textContent: userName(u), dir: "auto" }), h("span", { textContent: value }));
  }), h("div", { className: "actions" }, btn(t("fixStaff"), "outline", () => go("staffday"))));
}

// The Head Admin's screen for leave, a missed check-in and school holidays.
async function staffDayView(box) {
  if (role !== "head" || guest) return go("home");
  const x = await lookups(), people = x.users.filter(u => STAFF_ROLES.includes(u.role) && u.active !== false);
  const date = view.date && view.date <= today() ? view.date : today();
  const person = people.find(u => u.email === view.email) || people[0];
  let list, holidays;
  try { list = await rows("staff_attendance", "date", true, { gte: { date: date.slice(0, 7) + "-01" }, lte: { date: monthEnd(date.slice(0, 7)) } }); holidays = await rows("staff_holidays", "date"); }
  catch (e) { return box.append(card(null, emptyState("refresh", t("dbUpdate")))); }
  const stay = more => go("staffday", { date, email: person && person.email, ...more });
  const me = user.email.toLowerCase();
  const input = (type, value, label, props = {}) => h("input", { type, value, ariaLabel: label, dir: "auto", ...props });
  const field = (label, el) => h("label", { className: "field" }, h("span", { textContent: label }), el);
  if (person) {
    const row = list.find(r => r.email === person.email && r.date === date);
    const when = input("date", date, t("date"), { max: today(), dir: "ltr" });
    when.onchange = () => stay({ date: when.value });
    const reason = input("text", row ? row.reason || "" : "", t("leaveReason")), error = h("p", { className: "error", role: "alert" });
    const current = row ? row.status || "" : "";
    const mark = status => async () => {
      if (status === "leave" && !reason.value.trim()) return error.textContent = t("needLeaveReason");
      const values = { status, reason: reason.value.trim(), set_by: me };
      const q = client.from("staff_attendance");
      const { error: failed } = await (row ? q.update(values).eq("id", row.id) : q.insert({ email: person.email, date, check_in: null, ...values }));
      if (failed) return error.textContent = t("dbUpdate");
      toast(t("saved")); draw();
    };
    box.append(card(null, h("div", { className: "filters stack" }, chooser(person.email, t("person"), people.map(u => [u.email, userName(u)]), v => stay({ email: v }))),
      h("div", { className: "fields" }, field(t("date"), when), field(t("leaveReason"), reason)), error,
      h("p", {}, h("small", { textContent: t("newMark") })),
      h("div", { className: "chips" }, [["present", "present"], ["leave", "leave"], ["absent", "absent"], ["", "autoMark"]].map(([status, label]) => {
        const b = h("button", { type: "button", className: "chip", textContent: t(label), onclick: mark(status) });
        b.setAttribute("aria-pressed", current === status);
        return b;
      }))));
    const mine = list.filter(r => r.email === person.email && dayState(r)).reverse();
    box.append(card(t("monthDays"), mine.length ? mine.map(r => h("div", { className: "line" },
      h("b", { textContent: day(r.date) }), h("span", { textContent: [t(dayState(r)), r.reason, r.offline_in || r.offline_out ? t("offMark") : ""].filter(Boolean).join(" — ") }))) : emptyState("log", t("empty"))));
  }
  const holidayDate = input("date", date, t("date"), { dir: "ltr" }), title = input("text", "", t("holidayName")), problem = h("p", { className: "error", role: "alert" });
  const add = btn(t("addHoliday"), "primary", async () => {
    if (!holidayDate.value || !title.value.trim()) return problem.textContent = t("holidayName");
    const { error: failed } = await client.from("staff_holidays").insert({ date: holidayDate.value, title: title.value.trim(), set_by: me });
    if (failed) return problem.textContent = t("saveError");
    toast(t("saved")); draw();
  }, "plus");
  box.append(card(t("holidays"), h("div", { className: "fields" }, field(t("date"), holidayDate), field(t("holidayName"), title)), problem, h("div", { className: "actions" }, add),
    holidays.filter(d => d.date.slice(0, 4) === date.slice(0, 4)).map(d => h("div", { className: "line" }, h("b", { textContent: day(d.date) + " — " + d.title }),
      btn(t("remove"), "outline", async () => {
        if (!await ask(t("remove"), d.title, t("remove"))) return;
        const { error: failed } = await client.from("staff_holidays").delete().eq("date", d.date);
        toast(t(failed ? "saveError" : "saved")); draw();
      })))));
}
VIEWS.staffday = staffDayView;

// Each part of the report can also be taken on its own.
const REPORT_PARTS = {
  students: ["r_students", "r_new", "r_left"], att: ["r_att", "r_absentees"], exams: ["r_exams", "r_top"],
  staff: ["r_staff", "r_changes", "r_holidays", "r_times"], work: ["r_work"], fees: ["r_fees", "r_unpaid", "r_received"], money: ["r_donations", "r_expenses", "totals"]
};
const reportKey = "tqcMonthly" + (CONFIG.code === "TQC" ? "" : "-" + CONFIG.code);
const lastMonth = () => { const [y, m] = thisMonth().split("-").map(Number); return m === 1 ? (y - 1) + "-12" : y + "-" + pad2(m - 1); };

async function monthlyDoc(month, part = "") {
  const start = month + "-01", end = monthEnd(month), inMonth = v => String(v || "").slice(0, 7) === month;
  const [x, students, attendance, marks, invoices, payments, donations, expenses, comments, staffRows] = await Promise.all([
    lookups(), studentRows(),
    rows("attendance", "id", true, { gte: { date: start }, lte: { date: end } }),
    rows("test_marks", "id", true, { gte: { date: start }, lte: { date: end } }),
    rows("fee_invoices", "id"), rows("fee_payments", "id"), rows("donations", "id"), rows("expenses", "id"),
    rows("student_comments", "id"),
    rows("staff_attendance", "date", true, { gte: { date: start }, lte: { date: end } }).catch(() => null)]);
  const holidays = (await holidayRows()).filter(d => inMonth(d.date)), closed = new Set(holidays.map(d => d.date));
  const byStudent = Object.fromEntries(students.map(s => [s.id, s]));
  const nameOfStudent = id => (byStudent[id] || {}).name || "", className = id => x.classes[id] || "";
  const sum = (list, key = "amount") => Math.round(list.reduce((n, r) => n + Number(r[key]), 0) * 100) / 100;
  const table = (key, columns, list) => ({ type: "table", key, title: t(key), columns, rows: list });
  const blocks = [];

  // Students
  const enrolled = students.filter(s => (!s.admission_date || s.admission_date <= end) && (stateOf(s) === "active" || s.status_date > end));
  const classRows = x.classRows.filter(c => c.active || enrolled.some(s => s.class_id === c.id));
  const count = list => [list.filter(s => s.gender === "m").length, list.filter(s => s.gender === "f").length, list.length];
  blocks.push(table("r_students", [[t("class_id"), 3], [groupName("m"), 1], [groupName("f"), 1], [t("r_total"), 1]],
    [...classRows.map(c => [c.name, ...count(enrolled.filter(s => s.class_id === c.id))]), [t("r_total"), ...count(enrolled)]]));
  const admitted = students.filter(s => inMonth(s.admission_date));
  blocks.push(table("r_new", [[t("r_name"), 3], [t("class_id"), 2], [t("r_date"), 2]], admitted.map(s => [s.name, className(s.class_id), day(s.admission_date)])));
  const gone = students.filter(s => stateOf(s) !== "active" && inMonth(s.status_date));
  blocks.push(table("r_left", [[t("r_name"), 3], [t("class_id"), 2], [t("status"), 2], [t("reason"), 3]], gone.map(s => [s.name, className(s.class_id), t(stateOf(s)), s.status_reason])));

  // Student attendance
  const tally = list => ["present", "absent", "late"].map(k => list.filter(a => a.status === k).length);
  blocks.push(table("r_att", [[t("class_id"), 3], [t("present"), 1], [t("absent"), 1], [t("late"), 1], ["%", 1]], classRows.map(c => {
    const [p, a, l] = tally(attendance.filter(r => r.class_id === c.id));
    return [c.name, p, a, l, p + a + l ? Math.round((p + l) * 100 / (p + a + l)) + "%" : "—"];
  })));
  const absences = {};
  for (const a of attendance) if (a.status === "absent") absences[a.student_id] = (absences[a.student_id] || 0) + 1;
  blocks.push(table("r_absentees", [[t("r_name"), 3], [t("class_id"), 2], [t("absent"), 1]],
    Object.entries(absences).filter(e => e[1] >= 3).sort((a, b) => b[1] - a[1]).map(([id, n]) => [nameOfStudent(id), className((byStudent[id] || {}).class_id), n])));

  // Exams: one exam is the same test name in one class; passing needs 40% in every subject.
  const exams = {};
  for (const m of marks) {
    const exam = exams[m.class_id + "|" + m.title.trim()] ||= { cls: m.class_id, title: m.title.trim(), students: {} };
    const s = exam.students[m.student_id] ||= { got: 0, total: 0, passed: true };
    s.got += Number(m.obtained); s.total += Number(m.total);
    if (Number(m.obtained) * 100 < 40 * Number(m.total)) s.passed = false;
  }
  const results = [], top = [];
  for (const e of Object.values(exams)) {
    const list = Object.entries(e.students).map(([id, s]) => ({ id, passed: s.passed, percent: Math.round(s.got * 1000 / s.total) / 10 }));
    const passed = list.filter(s => s.passed).sort((a, b) => b.percent - a.percent);
    results.push([className(e.cls), e.title, list.length, passed.length, list.length - passed.length]);
    for (const s of passed) {
      const place = 1 + passed.filter(p => p.percent > s.percent).length;
      if (place <= 3) top.push([className(e.cls), e.title, place, nameOfStudent(s.id), s.percent + "%"]);
    }
  }
  blocks.push(table("r_exams", [[t("class_id"), 3], [t("test"), 3], [t("students"), 1], [t("pass"), 1], [t("fail"), 1]], results));
  blocks.push(table("r_top", [[t("class_id"), 2], [t("test"), 2], [t("position"), 1], [t("r_name"), 3], ["%", 1]], top));

  // Staff. A working day is a day on which anyone checked in.
  const people = x.users.filter(u => STAFF_ROLES.includes(u.role) && u.active !== false);
  if (staffRows) {
    const working = [...new Set(staffRows.filter(dayState).map(r => r.date))].filter(d => !closed.has(d));
    blocks.push(table("r_staff", [[t("r_name"), 3], [t("r_role"), 2], [t("present"), 1], [t("late"), 1], [t("r_leave"), 1], [t("absent"), 1]], people.map(u => {
      const mine = staffRows.filter(r => r.email === u.email), days = state => mine.filter(r => dayState(r) === state);
      const absent = working.filter(d => { const state = dayState(mine.find(r => r.date === d)); return state === "absent" || !state && d !== today(); });
      return [userName(u), t(u.role), days("present").length, days("present").filter(r => isLate(r, x.links)).length, days("leave").length, absent.length];
    })));
    blocks.push(table("r_changes", [[t("r_date"), 2], [t("r_name"), 3], [t("status"), 2], [t("reason"), 3], [t("changedBy"), 2]],
      staffRows.filter(r => r.status).map(r => [day(r.date), nameOf(r.email), t(r.status), r.reason, nameOf(r.set_by)])));
    blocks.push(table("r_holidays", [[t("r_date"), 2], [t("r_name"), 4]], holidays.map(d => [day(d.date), d.title])));
  }
  blocks.push(table("r_work", [[t("r_name"), 3], [t("class_id"), 3], [t("students"), 1], [t("r_days"), 1], [t("r_tests"), 1], [t("r_notes"), 1]],
    people.filter(u => u.role === "teacher").map(u => {
      const classes = [...new Set(x.links.filter(a => a.teacher_email === u.email).map(a => a.class_id))];
      return [userName(u), classes.map(className).join("، "), enrolled.filter(s => classes.includes(s.class_id)).length,
        new Set(attendance.filter(a => a.marked_by === u.email).map(a => a.date)).size,
        new Set(marks.filter(m => m.marked_by === u.email).map(m => m.class_id + "|" + m.subject_id + "|" + m.title)).size,
        comments.filter(c => c.created_by === u.email && inMonth(c.created_at)).length];
    })));

  // Money
  const billed = invoices.filter(i => inMonth(i.month)), received = payments.filter(p => inMonth(p.paid_on));
  const line = (label, value) => [t(label), value];
  blocks.push({ type: "pairs", key: "r_fees", title: t("r_fees"), items: [line("billed", money(sum(billed))), line("collected", money(sum(billed, "paid"))), line("balance", money(sum(billed) - sum(billed, "paid")))] });
  blocks.push(table("r_unpaid", [[t("r_name"), 3], [t("class_id"), 2], [t("balance"), 2]],
    billed.filter(i => balance(i) > 0).map(i => [nameOfStudent(i.student_id), className((byStudent[i.student_id] || {}).class_id), money(balance(i))])));
  blocks.push(table("r_received", [[t("r_name"), 3], [t("amount"), 2]],
    [...new Set(received.map(p => p.received_by))].map(who => [nameOf(who), money(sum(received.filter(p => p.received_by === who)))])));
  const gifts = donations.filter(d => !d.cancelled && inMonth(d.received_on)), spent = expenses.filter(e => !e.cancelled && inMonth(e.spent_on));
  const grouped = (list, key) => [...new Set(list.map(r => r[key]))].map(k => [k, money(sum(list.filter(r => r[key] === k)))]);
  blocks.push(table("r_donations", [[t("fund"), 3], [t("amount"), 2]], grouped(gifts, "fund").map(([k, v]) => [t("fund_" + k), v])));
  blocks.push(table("r_expenses", [[t("category"), 3], [t("amount"), 2]], grouped(spent, "category").map(([k, v]) => [t("cat_" + k), v])));
  const income = sum(received) + sum(gifts);
  blocks.push({ type: "totals", key: "totals", items: [[t("r_income"), money(income)], [t("r_spent"), money(sum(spent))], [t("r_left2"), money(income - sum(spent))]] });

  if (staffRows) blocks.push(table("r_times", [[t("r_date"), 2], [t("r_name"), 3], [t("inAt"), 2], [t("outAt"), 2]],
      staffRows.filter(r => r.check_in).map(r => [day(r.date), nameOf(r.email), timeOf(r.check_in), r.check_out ? timeOf(r.check_out) : t("noOut")])));

  return { title: part ? t("part_" + part) : t("fullMonthly"), subtitle: monthName(month), blocks: part ? blocks.filter(b => REPORT_PARTS[part].includes(b.key)) : blocks };
}

function monthlyCard() {
  if (role !== "head" || guest) return null;
  const input = h("input", { type: "month", value: view.reportMonth || lastMonth(), max: thisMonth(), ariaLabel: t("month"), dir: "ltr" });
  input.onchange = () => { view.reportMonth = input.value; };
  const which = chooser(view.reportPart || "", t("whichReport"), [["", t("fullReport")], ...Object.keys(REPORT_PARTS).map(k => [k, t("part_" + k)])], v => { view.reportPart = v; });
  const make = pdfButton("makeReport", () => "report " + (view.reportPart ? view.reportPart + " " : "") + input.value, async () => {
    const month = input.value || lastMonth(), part = view.reportPart || "", doc = await monthlyDoc(month, part);
    if (!part && month === lastMonth()) try { localStorage.setItem(reportKey, month); } catch (e) {}
    return doc;
  }, "primary");
  return card(t("fullMonthly"), h("p", { textContent: t("monthlyText") }), h("div", { className: "filters stack" }, which, h("label", { className: "pick" }, h("small", { textContent: t("month") }), input)), h("div", { className: "toolbar" }, make));
}
// Shown on the dashboard for the first ten days of a month, until the report has been made.
function monthlyReminder() {
  let done = "";
  try { done = localStorage.getItem(reportKey) || ""; } catch (e) {}
  return role === "head" && !guest && Number(today().slice(8)) <= 10 && done !== lastMonth()
    ? card(t("fullMonthly"), h("p", { textContent: t("reportDue") }), btn(t("fullMonthly"), "primary", () => go("settings"), "download")) : null;
}
