// Attendance and fees.
const money = n => ltr("PKR " + Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 }));
const pad2 = n => String(n).padStart(2, "0");
const today = () => { const d = new Date(); return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); };
const thisMonth = () => today().slice(0, 7);
const monthName = m => new Date(m.slice(0, 7) + "-15").toLocaleDateString(locale(), { month: "long", year: "numeric" });
const monthEnd = m => m + "-" + pad2(new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate());
const canMoney = () => (role === "head" || role === "accountant") && !guest;
const balance = i => Math.round((Number(i.amount) - Number(i.paid)) * 100) / 100;
const feeState = i => balance(i) <= 0 ? "paid" : Number(i.paid) > 0 ? "partial" : "unpaid";
const feeBadge = i => badge(t(feeState(i)), { paid: "ok", partial: "gold", unpaid: "bad" }[feeState(i)]);
const feeTitle = i => i.title || t("monthlyFee");
const picker = (type, value, label, onchange) => {
  const el = h("input", { type, value, ariaLabel: label });
  el.onchange = () => onchange(el.value);
  return h("label", { className: "pick" }, h("small", { textContent: label }), el);
};
const chooser = (value, label, options, onchange) => {
  const el = h("select", { ariaLabel: label }, options.map(([v, textContent]) => h("option", { value: v, textContent })));
  el.value = value;
  el.onchange = () => onchange(el.value);
  return h("label", { className: "pick" }, h("small", { textContent: label }), el);
};
const statLine = list => h("div", { className: "stats" }, list.map(([cls, iconName, label, value]) =>
  h("div", { className: "stat " + cls }, h("i", {}, icon(iconName)), h("span", {}, h("small", { textContent: label }), h("b", { textContent: value })))));

function countMarks(marks) {
  const n = { present: 0, absent: 0, late: 0 };
  for (const m of marks) n[m.status]++;
  return n;
}

async function attendanceView(box) {
  const x = await lookups(), classes = x.classRows.filter(c => c.active);
  if (!classes.length) return box.append(card(null, emptyState("classes", t("empty"))));
  if (!classes.some(c => String(c.id) === view.cls)) view.cls = String(classes[0].id);
  view.tab = view.tab || "mark"; view.date = view.date || today(); view.month = view.month || thisMonth();
  const classId = Number(view.cls), className = x.classes[classId];
  const students = (await rows("students", "name")).filter(s => s.class_id === classId && s.active !== false);
  const tab = (key, label) => {
    const b = h("button", { type: "button", className: "chip", textContent: t(label), onclick: () => { view.tab = key; draw(); } });
    b.setAttribute("aria-pressed", view.tab === key);
    return b;
  };
  const classPick = chooser(view.cls, t("class_id"), classes.map(c => [String(c.id), c.name]), v => { view.cls = v; view.draft = null; draw(); });
  box.append(h("div", { className: "chips" }, tab("mark", "takeAttendance"), tab("month", "monthlyReport")));

  if (view.tab === "mark") {
    const saved = await rows("attendance", "id", true, { eq: { class_id: classId, date: view.date } });
    const key = classId + "|" + view.date;
    // The unsaved choices are kept here, so a live update cannot wipe them.
    if (!view.draft || view.draft.key !== key) view.draft = { key, marks: {} };
    const marks = { ...Object.fromEntries(saved.map(m => [m.student_id, m.status])), ...view.draft.marks };
    box.append(card(null, h("div", { className: "filters" }, classPick,
      picker("date", view.date, t("date"), v => { view.date = v > today() || !v ? today() : v; view.draft = null; draw(); }))));
    if (!students.length) return box.append(card(null, emptyState("students", t("noStudents"))));
    const tally = h("small");
    const count = () => {
      const n = countMarks(students.filter(s => marks[s.id]).map(s => ({ status: marks[s.id] })));
      tally.textContent = ["present", "absent", "late"].map(k => t(k) + ": " + n[k]).join("   ");
    };
    const list = h("div", {}, students.map(s => {
      const buttons = ["present", "absent", "late"].map(status => {
        const b = h("button", { type: "button", className: "mark " + status, textContent: t(status), disabled: guest });
        b.setAttribute("aria-pressed", marks[s.id] === status);
        b.onclick = () => {
          marks[s.id] = view.draft.marks[s.id] = status;
          buttons.forEach(o => o.setAttribute("aria-pressed", o === b));
          count();
        };
        return b;
      });
      return h("div", { className: "roll" }, h("div", { className: "who" }, avatar(s.name), h("b", { textContent: s.name, dir: "auto" })), h("div", { className: "marks" }, buttons));
    }));
    const save = btn(t("saveAttendance"), "primary", async () => {
      const chosen = students.filter(s => marks[s.id]).map(s => ({ student_id: s.id, class_id: classId, date: view.date, status: marks[s.id] }));
      if (!chosen.length) return toast(t("nothingMarked"));
      save.disabled = true;
      const { error } = await client.from("attendance").upsert(chosen, { onConflict: "student_id,class_id,date" });
      toast(t(error ? "saveError" : "saved"));
      if (error) save.disabled = false;
      else { view.draft = null; draw(); }
    }, "check");
    save.disabled = guest;
    count();
    box.append(card(null,
      h("div", { className: "rollHead" }, tally, btn(t("allPresent"), "outline", () => { for (const s of students) if (!marks[s.id]) view.draft.marks[s.id] = "present"; draw(); })),
      list, h("div", { className: "actions" }, save)));
    return;
  }

  const month = view.month;
  const all = await rows("attendance", "id", true, { eq: { class_id: classId }, gte: { date: month + "-01" }, lte: { date: monthEnd(month) } });
  const table_ = students.map(s => {
    const n = countMarks(all.filter(m => m.student_id === s.id));
    return { s, n, days: n.present + n.absent + n.late };
  });
  const headings = [t("student"), t("present"), t("absent"), t("late"), t("markedDays")];
  box.append(card(null, h("div", { className: "filters" }, classPick,
    picker("month", month, t("month"), v => { view.month = /^\d{4}-\d{2}$/.test(v) ? v : thisMonth(); draw(); }),
    pdfButton("downloadPdf", "attendance " + className + " " + month, () => ({
      title: t("monthlyReport"), subtitle: t("class_id") + ": " + className + "  •  " + monthName(month),
      blocks: [{ type: "table", columns: [[t("student_no"), 2], [t("student"), 3.5], [t("present"), 1.4], [t("absent"), 1.4], [t("late"), 1.4], [t("markedDays"), 1.6]],
        rows: table_.map(r => [ltr(r.s.student_no), r.s.name, r.n.present, r.n.absent, r.n.late, r.days]) },
        { type: "sign", labels: [t("teacher"), t("head")] }]
    }), "primary"))));
  box.append(card(null, students.length ? table(headings, table_.map(r => ({
    cells: [h("b", { textContent: r.s.name }), String(r.n.present), String(r.n.absent), String(r.n.late), String(r.days)]
  }))) : emptyState("students", t("noStudents"))));
}

// Documents for one invoice and one receipt.
function invoiceDoc(i, s, x, payments) {
  return {
    title: t("invoice"), subtitle: ltr(i.invoice_no) + "  •  " + monthName(i.month),
    blocks: [
      { type: "pairs", items: [[t("student"), s.name], [t("student_no"), ltr(s.student_no)], [t("father_name"), s.father_name], [t("class_id"), x.classes[s.class_id]],
        [t("issued"), day(i.created_at)], [t("due_date"), i.due_date ? day(i.due_date) : ""], [t("status"), t(feeState(i))]] },
      { type: "table", columns: [[t("description"), 3], [t("amount"), 1]], rows: [[feeTitle(i) + " — " + monthName(i.month), money(i.amount)]] },
      ...(payments.length ? [{ type: "table", title: t("payments"), columns: [[t("receipt_no"), 2], [t("paid_on"), 2], [t("method"), 2], [t("amount"), 2]],
        rows: payments.map(p => [ltr(p.receipt_no), day(p.paid_on), t(p.method), money(p.amount)]) }] : []),
      { type: "totals", items: [[t("amount"), money(i.amount)], [t("paid"), money(i.paid)], [t("balance"), money(balance(i))]] },
      { type: "sign", labels: [t("receivedBy"), t("head")] }
    ]
  };
}
function receiptDoc(p, i, s, x) {
  return {
    title: t("receipt"), subtitle: ltr(p.receipt_no) + "  •  " + day(p.paid_on),
    blocks: [
      { type: "pairs", items: [[t("student"), s.name], [t("student_no"), ltr(s.student_no)], [t("father_name"), s.father_name], [t("class_id"), x.classes[s.class_id]],
        [t("invoice"), ltr(i.invoice_no)], [t("description"), feeTitle(i) + " — " + monthName(i.month)], [t("method"), t(p.method)], [t("receivedBy"), p.received_by ? ltr(p.received_by) : ""]] },
      { type: "totals", items: [[t("received"), money(p.amount)]] },
      { type: "sign", labels: [t("receivedBy"), t("guardian")] }
    ]
  };
}

async function remove(name, id) {
  if (!await ask(t("cancelTitle"), t("cancelText"), t("cancelRecord"))) return false;
  const { error } = await client.from(name).delete().eq("id", id);
  toast(t(error ? "saveError" : "saved"));
  return !error;
}

async function invoiceView(box, x, students) {
  const i = (await rows("fee_invoices", "id", true, { eq: { id: view.id } }))[0];
  if (!i) return go("fees", { month: view.month });
  const s = students.find(st => st.id === i.student_id);
  const payments = await rows("fee_payments", "id", true, { eq: { invoice_id: i.id } });
  const line = (label, value) => h("div", { className: "line" }, h("span", { textContent: label }), h("b", { textContent: value || "—", dir: "auto" }));
  box.append(h("div", { className: "toolbar" }, btn(t("back"), "outline", () => go("fees", { month: view.month })),
    pdfButton("invoicePdf", "invoice " + i.invoice_no, () => invoiceDoc(i, s, x, payments), "primary")));
  const info = card(t("invoice") + " " + i.invoice_no, line(t("student"), s.name), line(t("class_id"), x.classes[s.class_id]), line(t("description"), feeTitle(i)),
    line(t("month"), monthName(i.month)), line(t("due_date"), i.due_date ? day(i.due_date) : ""), line(t("amount"), money(i.amount)),
    line(t("paid"), money(i.paid)), line(t("balance"), money(balance(i))), line(t("status"), t(feeState(i))),
    role === "head" && !guest && Number(i.paid) === 0 ? btn(t("cancelInvoice"), "outline", async () => { if (await remove("fee_invoices", i.id)) go("fees", { month: view.month }); }) : null);
  const side = h("div");
  if (balance(i) > 0 && canMoney()) {
    const form = h("div");
    formView(form, [["details", [["amount", "number", true], ["paid_on", "date", true], ["method", "select", true, ["cash", "bank", "online"].map(m => [m, t(m)])]]]],
      { amount: balance(i), paid_on: today(), method: "cash" },
      async values => {
        if (!(values.amount > 0) || values.amount > balance(i)) return { message: "balance" };
        return (await client.from("fee_payments").insert({ ...values, invoice_id: i.id })).error;
      }, () => draw());
    side.append(h("h3", { textContent: t("collectFee") }), form);
  }
  side.append(card(t("payments"), payments.length ? payments.map(p => h("div", { className: "line" },
    h("div", {}, h("b", { textContent: money(p.amount) }), h("small", { className: "block", textContent: [ltr(p.receipt_no), day(p.paid_on), t(p.method)].join(" · ") })),
    h("span", { className: "rowBtns" }, pdfButton("receipt", "receipt " + p.receipt_no, () => receiptDoc(p, i, s, x)),
      role === "head" && !guest ? btn(t("cancelRecord"), "outline", async () => { if (await remove("fee_payments", p.id)) draw(); }) : null)))
    : emptyState("fees", t("noPayments"))));
  box.append(h("div", { className: "panels" }, info, side));
}

async function issueFees(box, x, students) {
  const month = view.month;
  box.append(h("h3", { textContent: t("issueFees") + " — " + monthName(month) }));
  formView(box, [["details", [
    ["cls", "select", false, x.classRows.filter(c => c.active).map(c => [c.id, c.name])],
    ["fee_title", "text"], ["amount", "number", true], ["due_date", "date"]]]], {},
    async values => {
      const existing = await rows("fee_invoices", "id", true, { eq: { month: month + "-01" } });
      const has = new Set(existing.filter(i => i.title === values.fee_title).map(i => i.student_id));
      const cls = Number(values.cls) || null;
      const list = students.filter(s => s.active !== false && (!cls || s.class_id === cls) && !has.has(s.id))
        .map(s => ({ student_id: s.id, month: month + "-01", title: values.fee_title, amount: values.amount, due_date: values.due_date }));
      if (!(values.amount > 0)) return { message: "amount" };
      if (!list.length) return { message: "none" };
      return (await client.from("fee_invoices").insert(list)).error;
    }, () => go("fees", { month }));
  box.append(h("p", { textContent: t("issueHint") }));
}

async function feesView(box) {
  view.month = view.month || thisMonth(); view.cls = view.cls || ""; view.status = view.status || "";
  const x = await lookups(), students = await rows("students", "name");
  if (view.issue) return issueFees(box, x, students);
  if (view.id != null) return invoiceView(box, x, students);
  const month = view.month;
  const byStudent = Object.fromEntries(students.map(s => [s.id, s]));
  const invoices = (await rows("fee_invoices", "id", true, { eq: { month: month + "-01" } }))
    .filter(i => byStudent[i.student_id] && (!view.cls || String(byStudent[i.student_id].class_id) === view.cls))
    .sort((a, b) => byStudent[a.student_id].name.localeCompare(byStudent[b.student_id].name));
  const sum = (list, f) => list.reduce((n, i) => n + Number(f(i)), 0);
  const scope = (view.cls ? x.classes[view.cls] : t("allClasses")) + "  •  " + monthName(month);
  const report = (label, name, list) => pdfButton(label, name + " " + month, () => ({
    title: t(label), subtitle: scope, landscape: true,
    blocks: [{ type: "table", columns: [[t("student_no"), 1.3], [t("student"), 2], [t("class_id"), 1.2], [t("guardian_phone"), 1.7], [t("invoice"), 1.3], [t("amount"), 1.3], [t("paid"), 1.3], [t("balance"), 1.3]],
      rows: list.map(i => { const s = byStudent[i.student_id]; return [ltr(s.student_no), s.name, x.classes[s.class_id], s.guardian_phone && ltr(s.guardian_phone), ltr(i.invoice_no), money(i.amount), money(i.paid), money(balance(i))]; }) },
      { type: "totals", items: [[t("amount"), money(sum(list, i => i.amount))], [t("paid"), money(sum(list, i => i.paid))], [t("balance"), money(sum(list, balance))]] }]
  }));

  box.append(h("div", { className: "toolbar" },
    report("paidList", "paid fees", invoices.filter(i => feeState(i) === "paid")),
    report("unpaidList", "unpaid fees", invoices.filter(i => feeState(i) !== "paid")),
    canMoney() ? btn(t("issueFees"), "primary", () => go("fees", { issue: true, month }), "plus") : null));
  box.append(statLine([["classes", "fees", t("billed"), money(sum(invoices, i => i.amount))], ["students", "check", t("collected"), money(sum(invoices, i => i.paid))], ["users", "log", t("balance"), money(sum(invoices, balance))]]));
  const shown = invoices.filter(i => !view.status || feeState(i) === view.status);
  box.append(card(null, h("div", { className: "filters" },
    picker("month", month, t("month"), v => { view.month = /^\d{4}-\d{2}$/.test(v) ? v : thisMonth(); draw(); }),
    chooser(view.cls, t("class_id"), [["", t("allClasses")], ...x.classRows.map(c => [String(c.id), c.name])], v => { view.cls = v; draw(); }),
    chooser(view.status, t("status"), [["", t("allStatus")], ...["paid", "partial", "unpaid"].map(k => [k, t(k)])], v => { view.status = v; draw(); })),
    shown.length ? h("div", {}, shown.map(i => {
      const s = byStudent[i.student_id];
      return h("button", { type: "button", className: "fee", onclick: () => go("fees", { id: i.id, month }) }, avatar(s.name),
        h("span", { className: "grow" }, h("b", { textContent: s.name, dir: "auto" }), h("small", { textContent: [x.classes[s.class_id], ltr(i.invoice_no), feeTitle(i)].filter(Boolean).join(" · ") })),
        h("span", { className: "end" }, h("b", { textContent: money(balance(i) > 0 ? balance(i) : i.amount) }), feeBadge(i)));
    })) : emptyState("fees", t("noInvoices"))));
}

// Fee and attendance history on a student's page, plus the downloadable form.
async function studentExtras(box, r, x, toolbar) {
  const money_ = role === "head" || role === "accountant", marks_ = role === "head" || role === "teacher";
  let invoices = [], marks = [], failed = false, tests = [], subjects = x.subjects;
  if (marks_) try { tests = await rows("test_marks", "date", false, { eq: { student_id: r.id } }); } catch (e) {}
  try {
    if (money_) invoices = await rows("fee_invoices", "id", true, { eq: { student_id: r.id } });
    if (marks_) marks = await rows("attendance", "id", true, { eq: { student_id: r.id } });
  } catch (e) { failed = true; }
  const n = countMarks(marks);
  if (failed) box.append(card(null, emptyState("refresh", t("dbUpdate"))));
  if (marks_) box.append(card(t("attendance"), statLine(["present", "absent", "late"].map(k => [k, "attendance", t(k), n[k]]))));
  const testName = m => [subjects[m.subject_id], m.title].filter(Boolean).join(" — ");
  if (marks_) box.append(card(t("marks"), tests.length ? tests.map(m => h("div", { className: "line" }, h("span", { textContent: testName(m) + " · " + day(m.date), dir: "auto" }),
    h("bdi", { textContent: Number(m.obtained) + " / " + Number(m.total) }))) : emptyState("marks", t("empty"))));
  if (money_) box.append(card(t("fees"), invoices.length ? invoices.map(i => h("button", { type: "button", className: "fee", onclick: () => go("fees", { id: i.id, month: i.month.slice(0, 7) }) },
    h("span", { className: "grow" }, h("b", { textContent: monthName(i.month) }), h("small", { textContent: ltr(i.invoice_no) + " · " + feeTitle(i) })),
    h("span", { className: "end" }, h("b", { textContent: money(i.amount) }), feeBadge(i)))) : emptyState("fees", t("noInvoices"))));
  toolbar.append(pdfButton("studentForm", "student " + r.student_no, () => ({
    title: t("studentForm"), subtitle: ltr(r.student_no) + "  •  " + r.name,
    blocks: [
      { type: "pairs", title: t("personal"), items: [[t("name"), r.name], [t("father_name"), r.father_name], [t("date_of_birth"), r.date_of_birth ? day(r.date_of_birth) : ""]] },
      { type: "pairs", title: t("enrolment"), items: [[t("student_no"), ltr(r.student_no)], [t("class_id"), x.classes[r.class_id]], [t("admission_date"), r.admission_date ? day(r.admission_date) : ""], [t("status"), t(r.active === false ? "inactive" : "active")]] },
      { type: "pairs", title: t("guardian"), items: [[t("guardian_name"), r.guardian_name], [t("guardian_phone"), r.guardian_phone && ltr(r.guardian_phone)], [t("address"), r.address]] },
      ...(marks_ && !failed ? [{ type: "pairs", title: t("attendance"), items: ["present", "absent", "late"].map(k => [t(k), String(n[k])]) }] : []),
      ...(marks_ && tests.length ? [{ type: "table", title: t("marks"), columns: [[t("test"), 3], [t("date"), 1.6], [t("obtained"), 1], [t("total"), 1]],
        rows: tests.map(m => [testName(m), day(m.date), String(Number(m.obtained)), String(Number(m.total))]) }] : []),
      ...(money_ && !failed ? [{ type: "table", title: t("fees"), columns: [[t("month"), 2], [t("invoice"), 2], [t("amount"), 1.5], [t("paid"), 1.5], [t("balance"), 1.5]],
        rows: invoices.map(i => [monthName(i.month), ltr(i.invoice_no), money(i.amount), money(i.paid), money(balance(i))]) }] : []),
      { type: "sign", labels: [t("guardian"), t("head")] }
    ]
  })));
}

// Class times. Each assignment repeats daily between its start and end time.
const hm = v => text(v).slice(0, 5);
const clock = v => v ? new Date("2000-01-01T" + hm(v)).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "";
const timeRange = a => a.start_time && a.end_time ? ltr(clock(a.start_time) + " – " + clock(a.end_time)) : t("noTime");
const byTime = (a, b) => (hm(a.start_time) || "99").localeCompare(hm(b.start_time) || "99");
const lessonName = (a, x) => [x.subjects[a.subject_id], x.classes[a.class_id]].filter(Boolean).join(" — ");

function todayClasses(links, x) {
  const d = new Date(), now = pad2(d.getHours()) + ":" + pad2(d.getMinutes());
  return card(t("todayClasses"), bellControls(links, x), links.length ? [...links].sort(byTime).map(a => {
    const running = a.start_time && hm(a.start_time) <= now && now < hm(a.end_time);
    return h("div", { className: "line lesson" + (running ? " now" : "") },
      h("b", { textContent: lessonName(a, x), dir: "auto" }),
      h("span", {}, running ? badge(t("now"), "ok") : null, h("bdi", { textContent: timeRange(a) })));
  }) : emptyState("classes", t("empty")));
}

// The Head Admin sets the times for one teacher.
async function timesForm(box) {
  const x = await lookups(), u = x.users.find(r => r.email === view.times);
  const links = x.links.filter(a => a.teacher_email === view.times).sort(byTime);
  if (!u || !links.length) return go("teachers");
  const fields = links.map(a => {
    const make = (v, label) => h("input", { type: "time", value: hm(v), ariaLabel: label });
    return { a, start: make(a.start_time, t("startTime")), end: make(a.end_time, t("endTime")) };
  });
  const error = h("p", { className: "error", role: "alert" });
  const save = h("button", { type: "submit", className: "primary" }, icon("check"), h("span", { textContent: t("save") }));
  const form = h("form", {}, card(t("classTimes") + " — " + userName(u), fields.map(f => h("div", { className: "slot" },
    h("b", { textContent: lessonName(f.a, x), dir: "auto" }),
    h("div", { className: "filters" }, h("label", { className: "pick" }, h("small", { textContent: t("startTime") }), f.start),
      h("label", { className: "pick" }, h("small", { textContent: t("endTime") }), f.end))))),
    error, h("div", { className: "actions" }, btn(t("back"), "outline", () => go("teachers")), save));
  form.onsubmit = async e => {
    e.preventDefault();
    const set = fields.filter(f => f.start.value || f.end.value).sort((p, q) => p.start.value.localeCompare(q.start.value));
    if (set.some(f => !f.start.value || !f.end.value || f.end.value <= f.start.value)) return error.textContent = t("badTime");
    if (set.some((f, i) => i && f.start.value < set[i - 1].end.value)) return error.textContent = t("timeClash");
    save.disabled = true;
    for (const f of fields) {
      const values = { start_time: f.start.value || null, end_time: f.end.value || null };
      if (hm(f.a.start_time) === f.start.value && hm(f.a.end_time) === f.end.value) continue;
      const { error: failed } = await client.from("assignments").update(values).eq("id", f.a.id);
      if (failed) { save.disabled = false; return error.textContent = t("dbUpdate"); }
    }
    toast(t("saved"));
    go("teachers");
  };
  box.append(form);
}

// Test marks: one row per student, subject, test name and date.
async function marksView(box) {
  const x = await lookups(), me = user ? user.email.toLowerCase() : "";
  // A teacher gives marks for their own subjects, or every subject of a class assigned as a whole.
  const allowed = x.subjectRows.filter(s => s.active && (role === "head" || x.links.some(a => a.teacher_email === me && a.class_id === s.class_id && (a.subject_id === s.id || !a.subject_id))));
  const classes = x.classRows.filter(c => c.active && allowed.some(s => s.class_id === c.id));
  if (!classes.length) return box.append(card(null, emptyState("subjects", t("noSubjects"))));
  if (!classes.some(c => String(c.id) === view.cls)) view.cls = String(classes[0].id);
  const classId = Number(view.cls), subjects = allowed.filter(s => s.class_id === classId);
  if (!subjects.some(s => String(s.id) === view.sub)) view.sub = String(subjects[0].id);
  const subjectId = Number(view.sub);
  const students = (await rows("students", "name")).filter(s => s.class_id === classId && s.active !== false);
  const all = await rows("test_marks", "date", false, { eq: { class_id: classId, subject_id: subjectId } });
  const id = m => m.date + "|" + m.title;
  const tests = [...new Map(all.map(m => [id(m), m])).values()];
  const old = tests.find(m => id(m) === view.test);
  if (!old) view.test = "";
  const key = [classId, subjectId, view.test].join("|");
  if (!view.draft || view.draft.key !== key) view.draft = { key, title: "", date: today(), total: old ? String(Number(old.total)) : "", marks: {} };
  const d = view.draft, saved = Object.fromEntries(all.filter(m => id(m) === view.test).map(m => [m.student_id, m]));
  const field = (label, type, value, oninput, locked) => {
    const el = h("input", { type, value, ariaLabel: label, disabled: guest || !!locked, dir: "auto" });
    el.oninput = () => oninput(el.value);
    return h("label", { className: "pick" }, h("small", { textContent: label }), el);
  };
  box.append(card(null, h("div", { className: "filters" },
    chooser(view.cls, t("class_id"), classes.map(c => [String(c.id), c.name]), v => { view.cls = v; view.test = ""; draw(); }),
    chooser(view.sub, t("subject_id"), subjects.map(s => [String(s.id), s.name]), v => { view.sub = v; view.test = ""; draw(); }),
    chooser(view.test, t("test"), [["", t("newTest")], ...tests.map(m => [id(m), m.title + " — " + day(m.date)])], v => { view.test = v; view.draft = null; draw(); }))));
  if (!students.length) return box.append(card(null, emptyState("students", t("noStudents"))));
  const value = s => s.id in d.marks ? d.marks[s.id] : saved[s.id] ? String(Number(saved[s.id].obtained)) : "";
  const list = students.map(s => {
    const el = h("input", { type: "number", min: "0", step: "any", inputMode: "decimal", dir: "ltr", className: "score", value: value(s), disabled: guest, ariaLabel: t("obtained") + " " + s.name });
    el.oninput = () => d.marks[s.id] = el.value;
    return h("div", { className: "roll" }, h("div", { className: "who" }, avatar(s.name), h("b", { textContent: s.name, dir: "auto" })), el);
  });
  const error = h("p", { className: "error", role: "alert" });
  const save = btn(t("saveMarks"), "primary", async () => {
    const title = old ? old.title : d.title.trim(), date = old ? old.date : d.date, total = Number(d.total);
    if (!title || !date || !(total > 0)) return error.textContent = t("testNeeds");
    if (students.some(s => value(s) !== "" && !(Number(value(s)) >= 0 && Number(value(s)) <= total))) return error.textContent = t("badMarks");
    const chosen = students.filter(s => value(s) !== "").map(s => ({ student_id: s.id, class_id: classId, subject_id: subjectId, title, date, total, obtained: Number(value(s)) }));
    const cleared = students.filter(s => value(s) === "" && saved[s.id]).map(s => saved[s.id].id);
    if (!chosen.length && !cleared.length) return error.textContent = t("noMarks");
    save.disabled = true;
    let failed = chosen.length ? (await client.from("test_marks").upsert(chosen, { onConflict: "student_id,subject_id,title,date" })).error : null;
    for (const gone of cleared) failed = failed || (await client.from("test_marks").delete().eq("id", gone)).error;
    toast(t(failed ? "saveError" : "saved"));
    if (failed) save.disabled = false;
    else { view.test = date + "|" + title; view.draft = null; draw(); }
  }, "check");
  save.disabled = guest;
  box.append(card(null, h("div", { className: "filters" },
    field(t("testName"), "text", old ? old.title : d.title, v => d.title = v, old),
    field(t("date"), "date", old ? old.date : d.date, v => d.date = v, old),
    field(t("total"), "number", d.total, v => d.total = v)), list, error, h("div", { className: "actions" },
    old ? pdfButton("resultPdf", "result " + old.title, () => ({
      title: t("marks") + " — " + old.title, subtitle: x.classes[classId] + "  •  " + x.subjects[subjectId] + "  •  " + day(old.date),
      blocks: [{ type: "table", columns: [[t("student_no"), 1.3], [t("student"), 3], [t("obtained"), 1.2], [t("total"), 1.2]],
        rows: students.filter(s => saved[s.id]).map(s => [ltr(s.student_no), s.name, String(Number(saved[s.id].obtained)), String(Number(saved[s.id].total))]) }]
    })) : null, save)));
}

// Class bell. The Android app sets phone alarms; an open page also beeps by itself.
let bellLessons = [], sound = null;
const rung = new Set();
const bellList = (links, x) => [...links].filter(a => a.start_time).sort(byTime).map(a => ({ at: hm(a.start_time), name: lessonName(a, x).replace(/[|\n]/g, " ") }));
function watchBell(x) { bellLessons = bellList(x.links.filter(a => a.teacher_email === user.email.toLowerCase()), x); }

function bellControls(links, x) {
  if (role !== "teacher" || guest) return null;
  const data = bellList(links, x).map(l => l.at + "|" + l.name).join("\n");
  if (!/Android/i.test(navigator.userAgent)) return h("p", { className: "hint", textContent: t("bellOpenOnly") });
  let sent = "";
  try { sent = localStorage.getItem("tqcBell") || ""; } catch (e) {}
  const send = value => {
    try { localStorage.setItem("tqcBell", value); } catch (e) {}
    location.href = "intent://set?d=" + encodeURIComponent(value) + "#Intent;scheme=tqcbell;package=io.github.farizahmed116.tqc;end";
    setTimeout(draw, 1500);
  };
  return h("div", { className: "bell" },
    h("div", { className: "rowBtns" }, data ? btn(t("bellSet"), "primary", () => send(data)) : null, sent ? btn(t("bellOff"), "outline", () => send("")) : null),
    h("p", { className: "hint", textContent: t(sent && sent !== data ? "bellChanged" : "bellHint") }));
}

// Two short beeps. Browsers allow sound only after the page has been touched once.
addEventListener("pointerdown", () => {
  try { sound = sound || new (window.AudioContext || window.webkitAudioContext)(); sound.resume(); } catch (e) {}
});
function beep() {
  if (!sound) return;
  for (const start of [0, .35]) {
    const tone = sound.createOscillator(), volume = sound.createGain();
    tone.frequency.value = 880; volume.gain.value = .25;
    tone.connect(volume).connect(sound.destination);
    tone.start(sound.currentTime + start); tone.stop(sound.currentTime + start + .2);
  }
}
function ringIfDue() {
  if (role !== "teacher" || guest) return;
  const d = new Date(), now = pad2(d.getHours()) + ":" + pad2(d.getMinutes());
  for (const l of bellLessons) {
    const key = today() + l.at + l.name;
    if (l.at !== now || rung.has(key)) continue;
    rung.add(key); beep();
    if (navigator.vibrate) navigator.vibrate([200, 150, 200]);
    toast(t("classNow") + " " + l.name);
  }
}
setInterval(ringIfDue, 10000);
