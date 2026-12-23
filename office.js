// Parents' reports (Head Admin) and expenses with fund balances (Head Admin and Accountant).

// ---------- Parents' reports ----------
const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
function period(kind, date) {
  if (kind === "daily") return [date, date];
  if (kind === "weekly") return [addDays(date, -6), date];
  return [date.slice(0, 7) + "-01", monthEnd(date.slice(0, 7))];
}

function parentData(s, d, x) {
  const mine = list => list.filter(r => r.student_id === s.id);
  const att = mine(d.attendance), count = k => att.filter(a => a.status === k).length;
  return {
    present: count("present"), absent: count("absent"), late: count("late"),
    absentDates: att.filter(a => a.status === "absent").map(a => a.date).sort(),
    tests: mine(d.marks).map(m => ({ date: m.date, subject: d.subjects[m.subject_id] || "", title: m.title, got: Number(m.obtained), total: Number(m.total) })),
    notes: mine(d.comments).map(c => c.note),
    due: mine(d.invoices).reduce((n, i) => n + Math.max(0, balance(i)), 0),
    cls: x.classes[s.class_id] || ""
  };
}

function parentMessage(s, r, label, withFee, withNotes) {
  const lines = [t("waHello"), label, t("student") + ": " + s.name + (r.cls ? " (" + r.cls + ")" : "")];
  lines.push(r.present + r.absent + r.late ? [t("present") + ": " + r.present, t("absent") + ": " + r.absent, t("late") + ": " + r.late].join("، ") : t("noAttendance"));
  if (r.absentDates.length) lines.push(t("absentDates") + ": " + r.absentDates.map(day).join("، "));
  for (const m of r.tests) lines.push(m.subject + " — " + m.title + ": " + m.got + "/" + m.total);
  if (withNotes) for (const n of r.notes) lines.push(t("teacherNote") + ": " + n);
  if (withFee && r.due > 0) lines.push(t("unpaidFee") + ": " + money(r.due));
  lines.push(SCHOOL[lang].name);
  return lines.join("\n");
}

function parentDoc(s, r, label, withFee, withNotes) {
  const blocks = [{ type: "pairs", items: [[t("student"), s.name], [t("father_name"), s.father_name], [t("student_no"), ltr(s.student_no)], [t("class_id"), r.cls]] },
    { type: "pairs", title: t("attendance"), items: [[t("present"), String(r.present)], [t("absent"), String(r.absent)], [t("late"), String(r.late)], ...(r.absentDates.length ? [[t("absentDates"), r.absentDates.map(day).join("، ")]] : [])] }];
  if (r.tests.length) blocks.push({ type: "table", title: t("marks"), columns: [[t("date"), 1.3], [t("subject_id"), 1.5], [t("test"), 2], [t("obtained"), 1], [t("total"), 1]],
    rows: r.tests.map(m => [day(m.date), m.subject, m.title, String(m.got), String(m.total)]) });
  if (withNotes && r.notes.length) blocks.push({ type: "pairs", title: t("teacherNote"), items: r.notes.map((n, i) => [String(i + 1), n]) });
  if (withFee && r.due > 0) blocks.push({ type: "totals", items: [[t("unpaidFee"), money(r.due)]] });
  blocks.push({ type: "sign", labels: [t("head"), t("guardian")] });
  return { title: t("parentReport"), subtitle: label, blocks };
}

// Opens the phone's share sheet with the PDF, so it can go straight to WhatsApp; otherwise downloads it.
async function sharePdf(name, doc) {
  toast(t("preparing"));
  try {
    const blob = toPdf(await drawPages(doc));
    const file = new File([blob], (CONFIG.code + " " + name).replace(/[\\/:*?"<>|#&']+/g, " ").replace(/\s+/g, "-") + ".pdf", { type: "application/pdf" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; }
      catch (e) { if (e.name === "AbortError") return; }
    }
    saveBlob(blob, name);
  } catch (e) { toast(t("pdfError")); }
}

async function reportsView(box) {
  if (role !== "head") return go("home");
  view.kind = view.kind || "weekly"; view.date = view.date || today(); view.fee = view.fee !== false; view.notes = !!view.notes;
  const [from, to] = period(view.kind, view.date);
  const range = { gte: { date: from }, lte: { date: to } };
  const [x, students, attendance, marks, comments, invoices] = await Promise.all([lookups(), studentRows(),
    rows("attendance", "id", true, range), rows("test_marks", "id", true, range),
    guest ? [] : rows("student_comments", "id").catch(() => []), rows("fee_invoices", "id")]);
  const classes = x.classRows.filter(c => c.active);
  if (!classes.length) return box.append(card(null, emptyState("classes", t("empty"))));
  if (!classes.some(c => String(c.id) === view.cls)) view.cls = String(classes[0].id);
  const d = { attendance, marks, invoices, subjects: x.subjects,
    comments: comments.filter(c => { const on = String(c.created_at).slice(0, 10); return on >= from && on <= to; }) };
  const label = t("report_" + view.kind) + " — " + (view.kind === "daily" ? day(to) : view.kind === "weekly" ? day(from) + " " + t("to") + " " + day(to) : monthName(to));
  const tick = (key, text_) => {
    const input = h("input", { type: "checkbox", role: "switch", className: "switch", checked: view[key], onchange: () => { view[key] = input.checked; draw(); } });
    return h("label", { className: "field check" }, h("span", { textContent: t(text_) }), input);
  };
  box.append(card(null, h("div", { className: "chips" }, ["daily", "weekly", "monthly"].map(k => {
      const b = h("button", { type: "button", className: "chip", textContent: t("report_" + k), onclick: () => { view.kind = k; draw(); } });
      b.setAttribute("aria-pressed", view.kind === k);
      return b;
    })),
    h("div", { className: "filters" }, chooser(view.cls, t("class_id"), classes.map(c => [String(c.id), c.name]), v => { view.cls = v; draw(); }),
      picker("date", view.date, t("date"), v => { view.date = !v || v > today() ? today() : v; draw(); })),
    tick("fee", "includeFee"), tick("notes", "includeNotes"), h("small", { textContent: label })));
  const mine = students.filter(s => String(s.class_id) === view.cls && stateOf(s) === "active");
  box.append(card(null, mine.length ? mine.map(s => {
    const r = parentData(s, d, x);
    const share = btn(t("sharePdf"), "outline", async () => { share.disabled = true; try { await sharePdf(t("parentReport") + " " + s.student_no + " " + to, parentDoc(s, r, label, view.fee, view.notes)); } finally { share.disabled = false; } }, "download");
    return h("div", { className: "donation" }, h("div", { className: "line" }, h("b", { textContent: s.name, dir: "auto" }),
        h("small", { textContent: [t("present") + " " + r.present, t("absent") + " " + r.absent, t("late") + " " + r.late].join(" · ") })),
      h("div", { className: "toolbar" }, waButton(s, parentMessage(s, r, label, view.fee, view.notes)) || h("small", { textContent: t("noNumber") }), share));
  }) : emptyState("students", t("noStudents"))));
}

// ---------- Expenses ----------
const CATEGORIES = ["salary","rent","electricity","gas","water","stationery","repair","food","other"];
const SOURCES = ["fees","donation","zakat","sadaqah","fitrah","other"];
const fundLabel = f => f === "fees" ? t("fees") : t("fund_" + f);
const total = list => Math.round(list.reduce((n, r) => n + Number(r.amount), 0) * 100) / 100;

// The paper for one expense: who was paid, how much, from which fund and account.
function voucherDoc(e) {
  return {
    title: t("voucher"), subtitle: ltr("EXP-" + e.id) + "  •  " + day(e.spent_on),
    stamp: e.cancelled ? { text: t("stampCancelled"), color: CONFIG.colors.brand } : undefined,
    blocks: [
      { type: "pairs", items: [[t("paid_to"), e.paid_to], [t("category"), t("cat_" + e.category)], [t("fund"), fundLabel(e.fund)], [t("method"), t(e.method)],
        ...(e.account ? [[t("accountShort"), e.account]] : []), ...(e.note ? [[t("note"), e.note]] : []), [t("enteredBy"), nameOf(e.created_by)]] },
      { type: "totals", items: [[t("amount"), money(e.amount)]] },
      { type: "sign", labels: [t("enteredBy"), t("receiverSign")] }
    ]
  };
}

async function expensesView(box) {
  const [all, payments, gifts] = await Promise.all([rows("expenses", "id", false), rows("fee_payments", "id"), rows("donations", "id"), loadStaff()]);
  const back = () => go("expenses", { month: view.month });
  if (view.add && canMoney()) {
    return formView(box, [["details", [["amount","number",true],["category","select",true,CATEGORIES.map(c => [c, t("cat_" + c)])],["fund","select",true,SOURCES.map(f => [f, fundLabel(f)])],["paid_to","text",true],["note","text"],["method","select",true,["cash","cheque","bank","online"].map(m => [m, t(m)])],["account","text"],["spent_on","date",true]]]],
      { fund: "fees", method: "cash", spent_on: today() },
      async values => {
        if (!(values.amount > 0)) return { message: "amount" };
        if (!values.paid_to) return { message: "paidToNeeded" };
        if (values.method !== "cash" && !values.account) return { message: "accountNeeded" };
        if (!values.account) delete values.account;
        const { data, error } = await client.from("expenses").insert(values).select();
        if (error) return error;
        await loadStaff();
        await downloadPdf("voucher " + data[0].id, voucherDoc(data[0]));
      }, back);
  }
  if (view.cancel && role === "head") {
    const e = all.find(r => r.id === view.cancel);
    box.append(card(t("cancelExpense"), h("p", { textContent: t("cat_" + e.category) + " — " + money(e.amount) })));
    return formView(box, [["details", [["cancel_reason","text",true]]]], {}, async values => {
      if (!values.cancel_reason) return { message: "reason" };
      return (await client.from("expenses").update({ cancelled: true, cancel_reason: values.cancel_reason }).eq("id", e.id)).error;
    }, back);
  }
  const month = view.month == null ? thisMonth() : view.month, inMonth = d => !month || String(d).startsWith(month);
  const spent = all.filter(e => !e.cancelled), given = gifts.filter(g => !g.cancelled);
  const shown = all.filter(e => inMonth(e.spent_on)), valid = shown.filter(e => !e.cancelled);
  const feesIn = total(payments.filter(p => inMonth(p.paid_on))), giftsIn = total(given.filter(g => inMonth(g.received_on)));
  const periodName = month ? monthName(month) : t("allTime");
  // Balances run over everything recorded in the app, whatever month is on screen.
  const funds = SOURCES.map(f => {
    const got = total(f === "fees" ? payments : given.filter(g => g.fund === f)), out = total(spent.filter(e => e.fund === f));
    return { f, got, out, left: Math.round((got - out) * 100) / 100 };
  }).filter(r => r.got || r.out);
  const report = () => ({
    title: t("expenseReport"), subtitle: periodName, landscape: true,
    blocks: [
      { type: "table", columns: [[t("date"), 1.2], [t("category"), 1.3], [t("paid_to"), 1.8], [t("note"), 2.4], [t("fund"), 1.1], [t("amount"), 1.3]],
        rows: [...shown].reverse().map(e => [day(e.spent_on), t("cat_" + e.category), e.paid_to, [e.account, e.note].filter(Boolean).join(" — ") + (e.cancelled ? " (" + t("stampCancelled") + ")" : ""), fundLabel(e.fund), money(e.amount)]) },
      { type: "totals", items: [[t("incomeFees"), money(feesIn)], [t("incomeDonations"), money(giftsIn)], [t("totalSpent"), money(total(valid))], [t("net"), money(feesIn + giftsIn - total(valid))]] },
      { type: "table", title: t("fundBalances"), columns: [[t("fund"), 2], [t("received"), 1.5], [t("totalSpent"), 1.5], [t("balance"), 1.5]],
        rows: funds.map(r => [fundLabel(r.f), money(r.got), money(r.out), money(r.left)]) }
    ]
  });
  const line = (label, value, bad) => h("div", { className: "line" }, h("span", { textContent: label }), h("b", { textContent: value, className: bad ? "error" : "" }));
  const months = [...new Set([thisMonth(), ...all.map(e => e.spent_on.slice(0, 7)), ...payments.map(p => p.paid_on.slice(0, 7)), ...gifts.map(g => g.received_on.slice(0, 7))])].sort().reverse();
  box.append(h("div", { className: "toolbar" }, canMoney() ? btn(t("addExpense"), "primary", () => go("expenses", { add: true, edit: true }), "plus") : null,
    pdfButton("downloadPdf", "expenses " + (month || "all"), report)));
  box.append(h("div", { className: "filters" }, chooser(month, t("month"), [["", t("allTime")], ...months.map(m => [m, monthName(m)])], v => { view.month = v; draw(); })));
  box.append(card(t("summary") + " — " + periodName, line(t("incomeFees"), money(feesIn)), line(t("incomeDonations"), money(giftsIn)), line(t("totalSpent"), money(total(valid))),
    line(t("net"), money(feesIn + giftsIn - total(valid)), feesIn + giftsIn < total(valid))));
  box.append(card(t("fundBalances"), funds.length ? funds.map(r => line(fundLabel(r.f), money(r.left), r.left < 0)) : emptyState("fees", t("empty")), h("small", { textContent: t("fundNote") })));
  box.append(card(t("expenses"), shown.length ? shown.map(e => h("div", { className: "donation" },
    h("div", { className: "line" }, h("b", { textContent: t("cat_" + e.category) + (e.paid_to ? " — " + e.paid_to : ""), dir: "auto" }), h("b", { textContent: money(e.amount) })),
    h("small", { textContent: [day(e.spent_on), fundLabel(e.fund), e.account, e.note, nameOf(e.created_by)].filter(Boolean).join(" · ") }),
    e.cancelled ? h("p", { className: "error", textContent: t("stampCancelled") + ": " + e.cancel_reason }) : null,
    h("div", { className: "toolbar" }, pdfButton("voucherPdf", "voucher " + e.id, () => voucherDoc(e)),
      role === "head" && !guest && !e.cancelled ? btn(t("cancelExpense"), "danger", () => go("expenses", { cancel: e.id, month, edit: true })) : null)))
    : emptyState("fees", t("empty"))));
}
