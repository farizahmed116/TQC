// Attendance and fees.
const money = n => ltr("PKR " + Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 }));
const pad2 = n => String(n).padStart(2, "0");
// The school is in Pakistan, so its calendar day follows Pakistan time on every phone.
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const yesterday = () => new Date(Date.parse(today()) - 86400000).toISOString().slice(0, 10);
const thisMonth = () => today().slice(0, 7);
const monthName = m => new Date(m.slice(0, 7) + "-15").toLocaleDateString(locale(), { month: "long", year: "numeric" });
const monthEnd = m => m + "-" + pad2(new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate());
const canMoney = () => (role === "head" || role === "accountant") && !guest;
const balance = i => Math.round((Number(i.amount) - Number(i.paid)) * 100) / 100;
const feeState = i => balance(i) <= 0 ? "paid" : Number(i.paid) > 0 ? "partial" : "unpaid";
const feeBadge = i => badge(t(feeState(i)), { paid: "ok", partial: "gold", unpaid: "bad" }[feeState(i)]);
const feeTitle = i => i.title === "admission" ? t("admissionFee") : i.title || t("monthlyFee");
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
  const students = (await studentRows()).filter(s => s.class_id === classId && s.active !== false);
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
    // A teacher can mark or correct today and yesterday only. The database enforces the same rule.
    const locked = guest || (role === "teacher" && view.date < yesterday());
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
        const b = h("button", { type: "button", className: "mark " + status, textContent: t(status), disabled: locked });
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
      if (error && netError(error) && queueClass(classId, className, view.date, Object.fromEntries(chosen.map(c => [c.student_id, c.status])))) { view.draft = null; return goOffline(); }
      toast(t(error ? "saveError" : "saved"));
      if (error) save.disabled = false;
      else { view.draft = null; draw(); }
    }, "check");
    save.disabled = locked;
    count();
    const all = btn(t("allPresent"), "outline", () => { for (const s of students) view.draft.marks[s.id] = "present"; draw(); });
    all.disabled = locked;
    if (locked && !guest) box.append(h("p", { className: "error", textContent: t("attendanceLocked") }));
    box.append(card(null,
      h("div", { className: "rollHead" }, tally, all),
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
    org: CONFIG.receiptName, title: t("invoice"), subtitle: ltr(i.invoice_no) + "  •  " + monthName(i.month),
    stamp: stampFor(balance(i), Number(i.paid)),
    blocks: [
      { type: "pairs", items: [[t("student"), s.name], [t("student_no"), ltr(s.student_no)], [t("father_name"), s.father_name], [t("class_id"), x.classes[s.class_id]],
        [t("issued"), day(i.created_at)], [t("due_date"), i.due_date ? day(i.due_date) : ""], [t("status"), t(feeState(i))]] },
      { type: "table", columns: [[t("description"), 3], [t("amount"), 1]], rows: [[feeTitle(i) + " — " + monthName(i.month), money(i.amount)]] },
      ...(payments.length ? [{ type: "table", title: t("payments"), columns: [[t("receipt_no"), 2], [t("paid_on"), 2], [t("method"), 2], ...(CONFIG.challan ? [[t("receivedBy"), 2.4]] : []), [t("amount"), 2]],
        rows: payments.map(p => [ltr(p.receipt_no), day(p.paid_on), t(p.method), ...(CONFIG.challan ? [nameOf(p.received_by)] : []), money(p.amount)]) }] : []),
      { type: "totals", items: [[t("amount"), money(i.amount)], [t("paid"), money(i.paid)], [t("balance"), money(balance(i))]] },
      { type: "sign", labels: [t("receivedBy"), t("head")] }
    ]
  };
}
function receiptDoc(p, i, s, x) {
  return {
    org: CONFIG.receiptName, title: t("receipt"), subtitle: ltr(p.receipt_no) + "  •  " + day(p.paid_on),
    stamp: stampFor(0, 1),
    blocks: [
      { type: "pairs", items: [[t("student"), s.name], [t("student_no"), ltr(s.student_no)], [t("father_name"), s.father_name], [t("class_id"), x.classes[s.class_id]],
        [t("invoice"), ltr(i.invoice_no)], [t("description"), feeTitle(i) + " — " + monthName(i.month)], [t("method"), t(p.method)], ...(p.account ? [[t("accountShort"), p.account]] : []), [t("receivedBy"), nameOf(p.received_by)]] },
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
    formView(form, [["details", [["amount", "number", true], ["paid_on", "date", true], ["method", "select", true, ["cash", "bank", "online"].map(m => [m, t(m)])], ["account", "text"]]]],
      { amount: balance(i), paid_on: today(), method: "cash" },
      async values => {
        if (!(values.amount > 0) || values.amount > balance(i)) return { message: "balance" };
        if (values.method !== "cash" && !values.account) return { message: "accountNeeded" };
        const result = await payFees(s, x, [i], values);
        return result.error;
      }, () => draw());
    side.append(h("h3", { textContent: t("collectFee") }), form);
  }
  side.append(card(t("payments"), payments.length ? payments.map(p => h("div", { className: "line" },
    h("div", {}, h("b", { textContent: money(p.amount) }), h("small", { className: "block", textContent: [ltr(p.receipt_no), day(p.paid_on), t(p.method), p.account, nameOf(p.received_by)].filter(Boolean).join(" · ") })),
    h("span", { className: "rowBtns" }, pdfButton("receipt", "receipt " + p.receipt_no, () => receiptDoc(p, i, s, x)),
      role === "head" && !guest ? btn(t("cancelRecord"), "outline", async () => { if (await remove("fee_payments", p.id)) draw(); }) : null)))
    : emptyState("fees", t("noPayments"))));
  const share = payShare(s);
  if (share) box.append(share);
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
  const [x, students] = await Promise.all([lookups(), studentRows()]);
  if (view.issue) return issueFees(box, x, students);
  if (view.collect) return collectView(box, x, students);
  if (view.id != null) return invoiceView(box, x, students);
  const month = view.month;
  const byStudent = Object.fromEntries(students.map(s => [s.id, s]));
  const invoices = (await rows("fee_invoices", "id", true, { eq: { month: month + "-01" } }))
    .filter(i => byStudent[i.student_id] && (!view.cls || String(byStudent[i.student_id].class_id) === view.cls))
    .sort((a, b) => byStudent[a.student_id].name.localeCompare(byStudent[b.student_id].name));
  const sum = (list, f) => list.reduce((n, i) => n + Number(f(i)), 0);
  const scope = (view.cls ? x.classes[view.cls] : t("allClasses")) + "  •  " + monthName(month);
  const report = (label, name, list) => pdfButton(label, name + " " + month, () => ({
    title: t(label), subtitle: scope,
    blocks: [{ type: "table", columns: [[t("student_no"), 1.3], [t("student"), 2], [t("class_id"), 1.2], ...(seesPhones() ? [[t("guardian_phone"), 1.7]] : []), [t("invoice"), 1.3], [t("amount"), 1.3], [t("paid"), 1.3], [t("balance"), 1.3]],
      rows: list.map(i => { const s = byStudent[i.student_id]; return [ltr(s.student_no), s.name, x.classes[s.class_id], ...(seesPhones() ? [s.guardian_phone && ltr(s.guardian_phone)] : []), ltr(i.invoice_no), money(i.amount), money(i.paid), money(balance(i))]; }) },
      { type: "totals", items: [[t("amount"), money(sum(list, i => i.amount))], [t("paid"), money(sum(list, i => i.paid))], [t("balance"), money(sum(list, balance))]] }]
  }));

  box.append(h("div", { className: "toolbar" },
    report("paidList", "paid fees", invoices.filter(i => feeState(i) === "paid")),
    report("unpaidList", "unpaid fees", invoices.filter(i => feeState(i) !== "paid")),
    canMoney() ? btn(t("collectFee"), "primary", () => go("fees", { collect: true, month }), "fees") : null,
    canMoney() ? btn(t("issueMonthly"), "primary", () => issueMonthly(x, students, month), "plus") : null,
    canMoney() && CONFIG.challan ? challanButton(students, x.classes, month, view.cls) : null,
    canMoney() ? btn(t("otherFee"), "outline", () => go("fees", { issue: true, month })) : null));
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
  const setup = money_ ? await feeSetup() : null;
  if (setup) box.append(card(t("feeDetails"), [["admissionFee", "admission"], ["monthlyFee", "tuition"]].map(([label, kind]) => h("div", { className: "line" },
    h("span", { textContent: t(label) }), h("b", { textContent: feeText(setup, r, kind) })))));
  const testName = m => [subjects[m.subject_id], m.title].filter(Boolean).join(" — ");
  if (marks_) box.append(card(t("marks"), tests.length ? tests.map(m => h("div", { className: "line" }, h("span", { textContent: testName(m) + " · " + day(m.date), dir: "auto" }),
    h("bdi", { textContent: Number(m.obtained) + " / " + Number(m.total) }))) : emptyState("marks", t("empty"))));
  if (money_) box.append(card(t("fees"), invoices.length ? invoices.map(i => h("button", { type: "button", className: "fee", onclick: () => go("fees", { id: i.id, month: i.month.slice(0, 7) }) },
    h("span", { className: "grow" }, h("b", { textContent: monthName(i.month) }), h("small", { textContent: ltr(i.invoice_no) + " · " + feeTitle(i) })),
    h("span", { className: "end" }, h("b", { textContent: money(i.amount) }), feeBadge(i)))) : emptyState("fees", t("noInvoices"))));
  if (canEdit() && !failed && ["left","expelled","transferred","graduated"].includes(stateOf(r)))
    toolbar.append(pdfButton("certificate", "leaving " + r.student_no, () => certificateDoc(r, x, invoices), "primary"));
  toolbar.append(admissionButton(r, x, setup));
  if (canEdit()) toolbar.append(btn(t("courseCertificate"), "primary", () => go("students", { id: r.id, course: true }), "download"));
  if (canEdit()) toolbar.append(btn(t("shahadah"), "primary", () => go("students", { id: r.id, shahadah: true }), "download"));
  toolbar.append(pdfButton("recordPdf", "student " + r.student_no, () => ({
    title: t("recordPdf"), subtitle: ltr(r.student_no) + "  •  " + r.name,
    blocks: [
      { type: "pairs", title: t("personal"), items: [[t("name"), r.name], [t("gender"), genderName(r)], [t("father_name"), r.father_name], [t("date_of_birth"), r.date_of_birth ? day(r.date_of_birth) : ""]] },
      { type: "pairs", title: t("enrolment"), items: [[t("student_no"), ltr(r.student_no)], [t("class_id"), x.classes[r.class_id]], [t("admission_date"), r.admission_date ? day(r.admission_date) : ""], [t("status"), t(stateOf(r))]] },
      { type: "pairs", title: t("guardian"), items: [[t("guardian_name"), r.guardian_name], ...(seesPhones() ? [[t("guardian_phone"), r.guardian_phone && ltr(r.guardian_phone)]] : []), [t("address"), r.address]] },
      ...(setup ? [{ type: "pairs", title: t("feeDetails"), items: [[t("admissionFee"), feeText(setup, r, "admission")], [t("monthlyFee"), feeText(setup, r, "tuition")]] }] : []),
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
  return card(t("todayClasses"), links.length ? [...links].sort(byTime).map(a => {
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
  const results = role === "head" || (CONFIG.v4 && role === "teacher");
  if (results) box.append(h("div", { className: "chips" }, [["enter", "enterMarks"], ["results", "classResult"]].map(([mode, label]) => {
    const b = h("button", { type: "button", className: "chip", textContent: t(label), onclick: () => { view.mode = mode; draw(); } });
    b.setAttribute("aria-pressed", (view.mode || "enter") === mode);
    return b;
  })));
  if (results && view.mode === "results") return resultsView(box);
  const x = await lookups(), me = user ? user.email.toLowerCase() : "";
  // A teacher gives marks for their own subjects, or every subject of a class assigned as a whole.
  const allowed = x.subjectRows.filter(s => s.active && (role === "head" || x.links.some(a => a.teacher_email === me && a.class_id === s.class_id && (a.subject_id === s.id || !a.subject_id))));
  const classes = x.classRows.filter(c => c.active && allowed.some(s => s.class_id === c.id));
  if (!classes.length) return box.append(card(null, emptyState("subjects", t("noSubjects"))));
  if (!classes.some(c => String(c.id) === view.cls)) view.cls = String(classes[0].id);
  const classId = Number(view.cls), subjects = allowed.filter(s => s.class_id === classId);
  if (!subjects.some(s => String(s.id) === view.sub)) view.sub = String(subjects[0].id);
  const subjectId = Number(view.sub);
  const students = (await studentRows()).filter(s => s.class_id === classId && s.active !== false);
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
  const nameField = field(t("testName"), "text", old ? old.title : d.title, v => d.title = v, old);
  // Suggest names already used in this class, so every subject of one exam gets the same name.
  const used = await rows("test_marks", "date", false, { eq: { class_id: classId } });
  nameField.querySelector("input").setAttribute("list", "examNames");
  nameField.append(h("datalist", { id: "examNames" }, [...new Set(used.map(m => m.title))].map(value => h("option", { value }))));
  box.append(card(null, h("div", { className: "filters" },
    nameField,
    field(t("date"), "date", old ? old.date : d.date, v => d.date = v, old),
    field(t("total"), "number", d.total, v => d.total = v)), list, error, h("div", { className: "actions" },
    old ? pdfButton("resultPdf", "result " + old.title, () => ({
      title: t("marks") + " — " + old.title, subtitle: x.classes[classId] + "  •  " + x.subjects[subjectId] + "  •  " + day(old.date),
      blocks: [{ type: "table", columns: [[t("student_no"), 1.3], [t("student"), 3], [t("obtained"), 1.2], [t("total"), 1.2]],
        rows: students.filter(s => saved[s.id]).map(s => [ltr(s.student_no), s.name, String(Number(saved[s.id].obtained)), String(Number(saved[s.id].total))]) }]
    })) : null, save)));
}

// Head Admin: cancel an admission, or record that a student has left, with date and reason.
async function standingForm(box) {
  const r = (await studentRows()).find(s => s.id === view.standing);
  if (!r || !canEdit()) return go("students");
  let due = 0;
  try { due = (await rows("fee_invoices", "id", true, { eq: { student_id: r.id } })).reduce((n, i) => n + balance(i), 0); } catch (e) {}
  const back = () => go("students", { id: r.id });
  box.append(h("h3", { textContent: t("cancelAdmission") + " — " + r.name }));
  if (due > 0) box.append(h("p", { className: "error", textContent: t("feeDue") + " " + money(due) }));
  formView(box, [["details", [["new_status", "select", true, GONE.map(k => [k, t(k)])], ["status_date", "date", true], ["status_reason", "text", true]]]],
    { new_status: "cancelled", status_date: today() },
    async ({ new_status, status_date, status_reason }) => {
      if (!status_reason) return { message: "reason" };
      return (await client.from("students").update({ status: new_status, status_date, status_reason }).eq("id", r.id)).error;
    }, back);
  box.append(h("p", { className: "hint", textContent: t("standingHint") }));
}

async function readmit(r) {
  if (!await ask(t("readmit"), r.name + " — " + t("readmitText"), t("readmit"))) return;
  const { error } = await client.from("students").update({ status: "active", status_date: today(), status_reason: "" }).eq("id", r.id);
  toast(t(error ? "dbUpdate" : "saved"));
  draw();
}

function certificateDoc(r, x, invoices) {
  const due = invoices.reduce((n, i) => n + balance(i), 0);
  return {
    title: t("certificate"), subtitle: ltr(r.student_no) + "  •  " + r.name,
    blocks: [
      { type: "pairs", items: [[t("name"), r.name], [t("father_name"), r.father_name], [t("date_of_birth"), r.date_of_birth ? day(r.date_of_birth) : ""],
        [t("student_no"), ltr(r.student_no)], [t("class_id"), x.classes[r.class_id]], [t("admission_date"), r.admission_date ? day(r.admission_date) : ""],
        [t("leavingDate"), r.status_date ? day(r.status_date) : ""], [t("status"), t(stateOf(r))], [t("balance"), due > 0 ? money(due) : t("noDues")]] },
      { type: "sign", labels: [t("guardian"), t("head")] }
    ]
  };
}

// Head Admin: move a whole class up, or mark it as having completed its studies.
async function promoteView(box) {
  if (!canEdit()) return go("classes");
  const x = await lookups(), classes = x.classRows.filter(c => c.active), all = await studentRows();
  if (!classes.length) return go("classes");
  if (!classes.some(c => String(c.id) === view.from)) view.from = String(classes[0].id);
  if (view.to === view.from) view.to = "";
  const list = all.filter(s => s.class_id === Number(view.from) && stateOf(s) === "active");
  view.skip = view.skip || new Set();
  const ticks = list.map(s => {
    const input = h("input", { type: "checkbox", role: "switch", className: "switch", checked: !view.skip.has(s.id), ariaLabel: s.name });
    input.onchange = () => input.checked ? view.skip.delete(s.id) : view.skip.add(s.id);
    return h("div", { className: "roll" }, h("div", { className: "who" }, avatar(s.name), h("b", { textContent: s.name, dir: "auto" })), input);
  });
  const go_ = btn(t("promote"), "primary", async () => {
    const ids = list.filter(s => !view.skip.has(s.id)).map(s => s.id);
    if (!view.to || !ids.length) return toast(t("chooseTarget"));
    const where = view.to === "done" ? t("graduated") : x.classes[view.to];
    if (!await ask(t("promote"), ids.length + " " + t("students") + ": " + x.classes[view.from] + " ← " + where, t("promote"))) return;
    go_.disabled = true;
    const values = view.to === "done" ? { status: "graduated", status_date: today(), status_reason: t("courseDone") } : { class_id: Number(view.to) };
    const { error } = await client.from("students").update(values).in("id", ids);
    toast(t(error ? "dbUpdate" : "saved"));
    if (error) go_.disabled = false; else go("classes");
  }, "check");
  box.append(h("div", { className: "toolbar" }, btn(t("back"), "outline", () => go("classes"))),
    card(t("promote"), h("div", { className: "filters" },
      chooser(view.from, t("fromClass"), classes.map(c => [String(c.id), c.name]), v => { view.from = v; view.skip = new Set(); draw(); }),
      chooser(view.to || "", t("toClass"), [["", "—"], ...classes.filter(c => String(c.id) !== view.from).map(c => [String(c.id), c.name]), ["done", t("graduated")]], v => { view.to = v; })),
      list.length ? ticks : emptyState("students", t("noStudents")), list.length ? h("div", { className: "actions" }, go_) : null));
}

// One exam for a whole class: every subject that has marks under the same test name.
async function resultsView(box) {
  const x = await lookups(), classes = x.classRows.filter(c => c.active);
  const own = role === "teacher", grades = !own && !!CONFIG.v4;
  if (!classes.length) return box.append(card(null, emptyState("classes", t("empty"))));
  if (!classes.some(c => String(c.id) === view.cls)) view.cls = String(classes[0].id);
  const classId = Number(view.cls), className = x.classes[classId];
  const marks = await rows("test_marks", "date", true, { eq: { class_id: classId } });
  const norm = v => v.trim().toLowerCase();
  const names = [...new Map(marks.map(m => [norm(m.title), m.title])).entries()].reverse();
  if (!names.some(([k]) => k === view.exam)) view.exam = names.length ? names[0][0] : "";
  view.pass = view.pass == null ? "40" : view.pass;
  const pass = Number(view.pass) || 0, chosen = marks.filter(m => norm(m.title) === view.exam);
  const examName = (names.find(([k]) => k === view.exam) || [])[1] || "";
  const passInput = h("input", { type: "number", min: "0", max: "100", value: view.pass, ariaLabel: t("passPercent"), dir: "ltr" });
  passInput.onchange = () => { view.pass = passInput.value; draw(); };
  box.append(card(null, h("div", { className: "filters" },
    chooser(view.cls, t("class_id"), classes.map(c => [String(c.id), c.name]), v => { view.cls = v; draw(); }),
    chooser(view.exam, t("test"), names, v => { view.exam = v; draw(); }),
    h("label", { className: "pick" }, h("small", { textContent: t("passPercent") }), passInput)),
    h("p", { className: "hint", textContent: t(own ? "ownResultHint" : "examHint") })));
  if (!chosen.length) return box.append(card(null, emptyState("marks", t("empty"))));
  const subjects = x.subjectRows.filter(s => chosen.some(m => m.subject_id === s.id));
  const missing = x.subjectRows.filter(s => s.class_id === classId && s.active && !subjects.includes(s));
  const taking = (await studentRows()).filter(s => chosen.some(m => m.student_id === s.id));
  const students = taking.filter(s => inGroup(s, view.gender));
  box.append(genderChips(view.gender, v => { view.gender = v; draw(); }));
  const unset = taking.filter(s => !s.gender).length;
  if (view.gender && unset) box.append(h("p", { className: "hint", textContent: t("noGender") + " " + unset }));
  if (!students.length) return box.append(card(null, emptyState("students", t("noStudents"))));
  const list = students.map(s => {
    // The newest mark counts if a test name was used twice in one subject.
    const got = subjects.map(j => chosen.filter(m => m.student_id === s.id && m.subject_id === j.id).pop());
    const have = got.filter(Boolean);
    const obtained = have.reduce((n, m) => n + Number(m.obtained), 0), total = have.reduce((n, m) => n + Number(m.total), 0);
    const complete = have.length === subjects.length;
    const passed = complete && have.every(m => Number(m.obtained) * 100 >= pass * Number(m.total));
    return { s, got, obtained, total, percent: total ? Math.round(obtained * 1000 / total) / 10 : 0, complete, passed };
  });
  // Positions go to students who passed; equal percentages share a position.
  const ranked = list.filter(r => r.passed).map(r => r.percent);
  for (const r of list) r.position = r.passed ? String(1 + ranked.filter(p => p > r.percent).length) : "—";
  list.sort((p, q) => q.passed - p.passed || q.percent - p.percent);
  const verdict = r => t(!r.complete ? "incomplete" : r.passed ? "pass" : "fail");
  const grade = r => !r.passed ? "—" : r.percent >= 80 ? "A+" : r.percent >= 70 ? "A" : r.percent >= 60 ? "B" : r.percent >= 50 ? "C" : "D";
  const mark = m => m ? Number(m.obtained) + "/" + Number(m.total) : "—";
  const subtitle = [className, groupName(view.gender), examName].filter(Boolean).join("  •  ");
  const sheet = () => ({
    title: t("classResult"), subtitle,
    blocks: [{ type: "table", columns: [[t("student_no"), 1.3], [t("student"), 2.2], ...subjects.map(j => [j.name, 1]), [t("totalGot"), 1.2], ["%", .8], ...(grades ? [[t("grade"), .8]] : []), ...(own ? [] : [[t("position"), .9]]), [t("result"), 1]],
      rows: list.map(r => [ltr(r.s.student_no), r.s.name, ...r.got.map(m => ltr(mark(m))), ltr(r.obtained + "/" + r.total), ltr(r.percent + "%"), ...(grades ? [ltr(grade(r))] : []), ...(own ? [] : [r.position]), verdict(r)]) },
      { type: "sign", labels: [t("teacher"), t("head")] }]
  });
  const cards = (only) => ({
    title: t(grades ? "finalResult" : "resultCard"), subtitle,
    blocks: (only ? [only] : list).flatMap((r, i) => [...(i ? [{ type: "break" }] : []),
      { type: "pairs", items: [[t("name"), r.s.name], [t("father_name"), r.s.father_name], [t("student_no"), ltr(r.s.student_no)], [t("class_id"), className], [t("test"), examName]] },
      { type: "table", columns: [[t("subject_id"), 3], [t("obtained"), 1.3], [t("total"), 1.3]],
        rows: subjects.map((j, k) => [j.name, r.got[k] ? String(Number(r.got[k].obtained)) : "—", r.got[k] ? String(Number(r.got[k].total)) : "—"]) },
      { type: "totals", items: [[t("totalGot"), ltr(r.obtained + " / " + r.total)], ["%", ltr(r.percent + "%")], ...(grades ? [[t("grade"), ltr(grade(r))]] : []), [t("position"), r.position], [t("result"), verdict(r)]] },
      { type: "sign", labels: [t("guardian"), t("head")] }])
  });
  if (missing.length && !own) box.append(h("p", { className: "hint", textContent: t("missingSubjects") + " " + missing.map(j => j.name).join("، ") }));
  box.append(h("div", { className: "toolbar" }, pdfButton("sheetPdf", ["result", className, groupName(view.gender), examName].filter(Boolean).join(" "), sheet, "primary"),
    own ? null : pdfButton("cardsPdf", "result cards " + className + " " + examName, () => cards())));
  box.append(card(null, table([t("student"), t("totalGot"), "%", ...(grades ? [t("grade")] : []), ...(own ? [] : [t("position")]), t("result"), ...(grades ? [""] : [])], list.map(r => ({
    cells: [h("b", { textContent: r.s.name }), h("bdi", { textContent: r.obtained + " / " + r.total }), h("bdi", { textContent: r.percent + "%" }), ...(grades ? [h("bdi", { textContent: grade(r) })] : []), ...(own ? [] : [r.position]),
      badge(verdict(r), r.passed ? "ok" : r.complete ? "bad" : "gold"),
      ...(grades ? [pdfButton("finalResult", "final result " + r.s.student_no + " " + examName, () => cards(r))] : [])]
  })))));
}

// Fee settings: what each class costs and each student's concession. Teachers never receive these.
async function feeSetup() {
  if (role !== "head" && role !== "accountant") return null;
  try {
    const [classes, students] = await Promise.all([rows("class_fees", "class_id"), rows("student_fees", "student_id")]);
    return { classes: Object.fromEntries(classes.map(r => [r.class_id, r])), students: Object.fromEntries(students.map(r => [r.student_id, r])) };
  } catch (e) { return null; }
}
const CONCESSIONS = ["full", "half", "free", "custom"];
function feeAmount(classFee, concession, custom) {
  const full = Number(classFee) || 0;
  if (concession === "free") return 0;
  if (concession === "half") return Math.round(full / 2);
  return concession === "custom" ? Number(custom) || 0 : full;
}
// kind is "admission" or "tuition".
function studentFee(setup, s, kind) {
  const own = setup.students[s.id] || {}, cls = setup.classes[s.class_id] || {};
  return feeAmount(cls[kind + "_fee"], own[kind] || "full", own[kind + "_custom"]);
}
function feeText(setup, s, kind) {
  const concession = (setup.students[s.id] || {})[kind] || "full", amount = studentFee(setup, s, kind);
  return concession === "full" ? money(amount) : t("con_" + concession) + (concession === "free" ? "" : "  " + money(amount));
}

const stampFor = (due, paid) => due <= 0 ? { text: t("stampPaid"), color: "#167c68" } : paid > 0 ? { text: t("stampPartial"), color: "#a77b16" } : { text: t("unpaid"), color: "#b4423c" };

// The copy handed to the payer: what was paid now, what is still owed, and a stamp.
function paidDoc(s, x, lines, date, method, account) {
  const sum = f => lines.reduce((n, l) => n + f(l), 0), due = sum(l => l.due);
  return {
    org: CONFIG.receiptName, title: t("paidInvoice"), subtitle: lines.map(l => ltr(l.receipt)).join("  "), stamp: stampFor(due, 1),
    blocks: [
      { type: "pairs", items: [[t("student"), s.name], [t("father_name"), s.father_name], [t("student_no"), ltr(s.student_no)], [t("class_id"), x.classes[s.class_id]], [t("paid_on"), day(date)], [t("method"), t(method)], ...(account ? [[t("accountShort"), account]] : []), [t("receivedBy"), $("who").textContent]] },
      { type: "table", columns: [[t("invoice"), 1.6], [t("description"), 2.6], [t("amount"), 1.4], [t("received"), 1.4], [t("balance"), 1.4]],
        rows: lines.map(l => [ltr(l.invoice.invoice_no), feeTitle(l.invoice) + " — " + monthName(l.invoice.month), money(l.invoice.amount), money(l.now), money(l.due)]) },
      { type: "totals", items: [[t("received"), money(sum(l => l.now))], [t("balance"), money(due)]] },
      { type: "sign", labels: [t("receivedBy"), t("guardian")] }
    ]
  };
}

// Pays the oldest invoices first, saves all receipts together and downloads the stamped copy.
let lastPaid = null;
async function payFees(s, x, invoices, { amount, paid_on, method, account }) {
  let left = Math.round(amount * 100);
  const lines = [];
  for (const invoice of [...invoices].sort((a, b) => a.month.localeCompare(b.month) || a.id - b.id)) {
    const owed = Math.round(balance(invoice) * 100), now = Math.min(owed, left);
    left -= now;
    lines.push({ invoice, now: now / 100, due: (owed - now) / 100 });
  }
  const paying = lines.filter(l => l.now > 0);
  const { data, error } = await client.from("fee_payments").insert(paying.map(l => ({ invoice_id: l.invoice.id, amount: l.now, paid_on, method, ...(account ? { account } : {}) }))).select();
  if (error) return { error };
  for (const l of paying) l.receipt = (data.find(p => p.invoice_id === l.invoice.id) || {}).receipt_no || "";
  const doc = () => paidDoc(s, x, paying.map(l => ({ ...l })), paid_on, method, account);
  // Months this payment did not reach are still owed, so they are part of the balance.
  const rest = lines.filter(l => !l.now);
  const full = () => {
    const d = doc(), extra = rest.reduce((n, l) => n + l.due, 0);
    if (extra > 0) {
      const due = paying.reduce((n, l) => n + l.due, 0) + extra;
      d.blocks[1].rows.push(...rest.map(l => [ltr(l.invoice.invoice_no), feeTitle(l.invoice) + " — " + monthName(l.invoice.month), money(l.invoice.amount), money(0), money(l.due)]));
      d.blocks[2].items[1][1] = money(due);
      d.stamp = stampFor(due, 1);
    }
    return d;
  };
  lastPaid = { name: "paid " + s.student_no + " " + paid_on, doc: full, pupil: s.id,
    lines: paying, cls: x.classes[s.class_id] || "", date: paid_on, method,
    amount: paying.reduce((n, l) => n + l.now, 0), due: lines.reduce((n, l) => n + l.due, 0) };
  await downloadPdf(lastPaid.name, full());
  return {};
}

// Collect a fee: class, then student, then amount.
async function collectView(box, x, students) {
  if (!canMoney()) return go("fees", { month: view.month });
  const all = await rows("fee_invoices", "id");
  const owed = id => all.filter(i => i.student_id === id && balance(i) > 0);
  const total = list => list.reduce((n, i) => n + balance(i), 0);
  box.append(h("div", { className: "toolbar" }, btn(t("back"), "outline", () => view.pupil ? go("fees", { collect: true, cls: view.cls, month: view.month }) : go("fees", { month: view.month }))));
  const s = students.find(st => st.id === view.pupil);
  if (!s) {
    const classes = x.classRows.filter(c => c.active);
    if (!classes.length) return box.append(card(null, emptyState("classes", t("empty"))));
    if (!classes.some(c => String(c.id) === view.cls)) view.cls = String(classes[0].id);
    const mine = students.filter(st => st.class_id === Number(view.cls) && (stateOf(st) === "active" || owed(st.id).length));
    const list = h("div");
    const fill = q => {
      const want = q.trim().toLowerCase();
      const byNumber = want.length > 2 ? students.filter(st => owed(st.id).some(i => String(i.invoice_no).toLowerCase().includes(want))) : [];
      const found = [...new Set([...mine.filter(st => [st.name, st.father_name, st.student_no].join(" ").toLowerCase().includes(want)), ...byNumber])];
      list.replaceChildren(...(found.length ? found.map(st => h("button", { type: "button", className: "fee", onclick: () => go("fees", { collect: true, cls: view.cls, month: view.month, pupil: st.id }) },
        avatar(st.name), h("span", { className: "grow" }, h("b", { textContent: st.name, dir: "auto" }), h("small", { textContent: [st.father_name, ltr(st.student_no)].filter(Boolean).join(" · ") })),
        h("span", { className: "end" }, total(owed(st.id)) ? [h("b", { textContent: money(total(owed(st.id))) }), badge(t("unpaid"), "bad")] : badge(t("noDues"), "ok"))))
        : [emptyState("students", t("noMatch"))]));
    };
    box.append(card(t("collectFee"), h("div", { className: "filters" },
      chooser(view.cls, t("class_id"), classes.map(c => [String(c.id), c.name]), v => { view.cls = v; draw(); }),
      h("input", { type: "search", placeholder: t(CONFIG.challan ? "searchChallan" : "searchName"), ariaLabel: t("search"), oninput: e => fill(e.target.value) })), list));
    return fill("");
  }
  const due = owed(s.id).sort((a, b) => a.month.localeCompare(b.month) || a.id - b.id);
  box.append(card(s.name, h("p", { textContent: [s.father_name, x.classes[s.class_id], ltr(s.student_no)].filter(Boolean).join(" · ") }),
    due.map(i => h("div", { className: "line" }, h("span", { textContent: feeTitle(i) + " — " + monthName(i.month) }), h("b", { textContent: money(balance(i)) }))),
    h("div", { className: "line" }, h("span", { textContent: t("balance") }), h("b", { textContent: money(total(due)) }))));
  if (view.done) { const share = payShare(s); if (share) box.append(share); }
  if (lastPaid && view.done) box.append(h("div", { className: "toolbar" }, pdfButton("downloadAgain", lastPaid.name, lastPaid.doc, "primary")));
  if (!due.length) {
    const setup = await feeSetup(), fee = setup ? studentFee(setup, s, "tuition") : 0;
    const has = all.some(i => i.student_id === s.id && i.title === "" && i.month.slice(0, 7) === thisMonth());
    box.append(card(null, emptyState("fees", t("noDues"), fee > 0 && !has && stateOf(s) === "active" ? btn(t("makeThisMonth") + " — " + money(fee), "primary", async () => {
      const { error } = await client.from("fee_invoices").insert({ student_id: s.id, month: thisMonth() + "-01", title: "", amount: fee, ...(CONFIG.challan ? { due_date: dueDay(thisMonth()) } : {}) });
      toast(t(error ? "saveError" : "saved")); draw();
    }, "plus") : null)));
    return;
  }
  const form = h("div");
  formView(form, [["details", [["amount", "number", true], ["paid_on", "date", true], ["method", "select", true, ["cash", "bank", "online"].map(m => [m, t(m)])], ["account", "text"]]]],
    { amount: total(due), paid_on: today(), method: "cash" },
    async values => {
      if (!(values.amount > 0) || values.amount > total(due)) return { message: "balance" };
      if (values.method !== "cash" && !values.account) return { message: "accountNeeded" };
      return (await payFees(s, x, due, values)).error;
    }, () => go("fees", { collect: true, cls: view.cls, month: view.month, pupil: view.pupil, done: true }));
  form.querySelector(".actions .outline").onclick = () => go("fees", { collect: true, cls: view.cls, month: view.month });
  box.append(form);
}

// One button: this month's tuition for every active student, at each one's own rate.
async function issueMonthly(x, students, month) {
  const setup = await feeSetup();
  if (!setup) return toast(t("dbUpdate"));
  const existing = await rows("fee_invoices", "id", true, { eq: { month: month + "-01" } });
  const has = new Set(existing.filter(i => i.title === "").map(i => i.student_id));
  const active = students.filter(s => stateOf(s) === "active" && s.class_id);
  const unset = [...new Set(active.filter(s => !Number((setup.classes[s.class_id] || {}).tuition_fee)).map(s => x.classes[s.class_id]))];
  const list = active.filter(s => !has.has(s.id)).map(s => ({ student_id: s.id, month: month + "-01", title: "", amount: studentFee(setup, s, "tuition"), ...(CONFIG.challan ? { due_date: dueDay(month) } : {}) })).filter(i => i.amount > 0);
  const warn = unset.length ? " " + t("feeNotSet") + " " + unset.join("، ") : "";
  if (!list.length) return toast(t("noneToIssue") + warn);
  if (!await ask(t("issueMonthly"), monthName(month) + ": " + list.length + " " + t("students") + "، " + money(list.reduce((n, i) => n + i.amount, 0)) + "." + warn, t("issueFees"))) return;
  const { error } = await client.from("fee_invoices").insert(list);
  toast(t(error ? "saveError" : "saved"));
  draw();
}
