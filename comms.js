// Messages between the Head Admin and staff, and salaries for the Head Admin and Accountant (update_4.6.sql).
Object.assign(TEXT.ur, { messages: "پیغامات", newMessage: "نیا پیغام", sendTo: "کس کو", allStaff: "سب عملہ", allTeachers: "تمام اساتذہ", toHead: "ہیڈ ایڈمن کو", headAdminName: "ہیڈ ایڈمن", messageText: "پیغام لکھیں", send: "بھیجیں", sent: "پیغام بھیج دیا", needMessage: "پیغام لکھیں۔", reply: "جواب دیں", readDone: "پڑھ لیا", notRead: "ابھی نہیں پڑھا", newBadge: "نیا", unreadCount: "نئے پیغام", readMessages: "پیغام پڑھیں", fromName: "از", toName: "بنام", salary: "تنخواہ", monthlySalary: "ماہانہ تنخواہ", saveSalary: "تنخواہ محفوظ کریں", noSalary: "ابھی کسی کی تنخواہ درج نہیں۔ ہیڈ ایڈمن پہلے تنخواہ لکھے۔", bonus: "اضافہ / بونس", deduction: "کٹوتی", advance: "پہلے دی ہوئی ایڈوانس", netPay: "ادا کرنے کی رقم", paySalary: "تنخواہ ادا کریں", payConfirm: "یہ رقم ادا شدہ درج ہو کر اخراجات میں چلی جائے گی۔", salaryPaid: "ادا شدہ", notPaid: "ابھی ادا نہیں", slip: "تنخواہ سلپ", sheet: "تنخواہ شیٹ PDF", salaryNote: "نوٹ", paidOn: "ادائیگی کی تاریخ", nothingToPay: "ادا کرنے کی رقم صفر سے زیادہ ہونی چاہیے۔", attendanceMonth: "حاضری / رخصت / غیر حاضری", advanceHint: "ایڈوانس دیتے وقت اسے اخراجات میں بھی درج کریں۔", receiverSignature: "وصول کرنے والے کے دستخط" });
Object.assign(TEXT.en, { messages: "Messages", newMessage: "New message", sendTo: "To", allStaff: "All staff", allTeachers: "All teachers", toHead: "To the Head Admin", headAdminName: "Head Admin", messageText: "Write your message", send: "Send", sent: "Message sent", needMessage: "Write a message.", reply: "Reply", readDone: "Read", notRead: "Not read yet", newBadge: "New", unreadCount: "New messages", readMessages: "Read messages", fromName: "From", toName: "To", salary: "Salary", monthlySalary: "Monthly salary", saveSalary: "Save salary", noSalary: "No salaries entered yet. The Head Admin enters them first.", bonus: "Bonus / addition", deduction: "Deduction", advance: "Advance already given", netPay: "Amount to pay", paySalary: "Pay salary", payConfirm: "This is recorded as paid and added to expenses.", salaryPaid: "Paid", notPaid: "Not paid yet", slip: "Salary slip", sheet: "Salary sheet PDF", salaryNote: "Note", paidOn: "Paid on", nothingToPay: "The amount to pay must be above zero.", attendanceMonth: "Present / leave / absent", advanceHint: "Record an advance in expenses when you give it.", receiverSignature: "Receiver's signature" });
ICONS.messages = "M3 5h18v14H3zM3 6l9 7 9-7";
ICONS.salary = "M3 7h18v12H3zM3 7l3-3h12l3 3M16 13h.01";
PAGES.head.splice(PAGES.head.indexOf("fees") + 1, 0, "salary");
PAGES.accountant.splice(PAGES.accountant.indexOf("fees") + 1, 0, "salary");
for (const r of Object.keys(PAGES)) PAGES[r].splice(PAGES[r].indexOf("settings"), 0, "messages");

// ---------- Messages ----------
const myMail = () => user.email.toLowerCase();
const incoming = m => role === "head" ? m.to_email === "" : m.to_email === myMail();
const messageRows = () => rows("messages", "id", false, {}, 100);

// The red number on "Messages" and on "More" (where Messages sits on a phone).
let unread = 0;
function paintUnread() {
  for (const b of document.querySelectorAll("[data-page=messages], [data-page=more]")) {
    const old = b.querySelector(".dot");
    if (old) old.remove();
    if (unread && role) b.append(h("b", { className: "dot", textContent: unread > 9 ? "9+" : unread }));
  }
}
async function countUnread() {
  let n = 0;
  if (role && !guest) try { n = (await messageRows()).filter(m => incoming(m) && !m.read_at).length; } catch (e) {}
  unread = n; paintUnread();
}

// A card at the top of every dashboard that shows who wrote and what they wrote.
async function messageNotice() {
  if (guest) return null;
  let list;
  try { list = await messageRows(); } catch (e) { return null; }  // until update_4.6.sql has run
  const fresh = list.filter(m => incoming(m) && !m.read_at);
  if (!fresh.length) return null;
  if (role === "head") await loadStaff();
  const box = card(null,
    h("h2", {}, icon("messages"), h("span", { textContent: t("unreadCount") + ": " + fresh.length })),
    fresh.slice(0, 2).map(m => h("button", { type: "button", className: "preview", onclick: () => go("messages") },
      h("b", { textContent: role === "head" ? nameOf(m.from_email) : t("headAdminName") }), h("span", { textContent: m.body, dir: "auto" }))),
    btn(t("readMessages"), "primary", () => go("messages")));
  box.classList.add("newMail");
  return box;
}

async function messagesView(box) {
  if (guest) return box.append(card(null, emptyState("log", t("empty"))));
  let list;
  try { list = await messageRows(); } catch (e) { return box.append(card(null, emptyState("refresh", t("dbUpdate")))); }
  await loadStaff();
  const head = role === "head";
  const people = head ? (await rows("allowed_users", "email")).filter(u => STAFF_ROLES.includes(u.role) && u.active !== false) : [];
  const who = email => head ? nameOf(email) : email === myMail() ? $("who").textContent : t("headAdminName");

  const draft = h("textarea", { rows: 3, maxLength: 1000, ariaLabel: t("messageText"), placeholder: t("messageText"), dir: "auto", value: view.text || "" });
  draft.oninput = () => { view.text = draft.value; };
  const error = h("p", { className: "error", role: "alert" });
  const choice = view.to || "all";
  const send = btn(t("send"), "primary", async () => {
    const body = draft.value.trim();
    if (!body) return error.textContent = t("needMessage");
    const targets = !head ? [""] : choice === "all" ? people.map(u => u.email) : choice === "teachers" ? people.filter(u => u.role === "teacher").map(u => u.email) : [choice];
    if (!targets.length) return error.textContent = t("empty");
    send.disabled = true;
    const { error: failed } = await client.from("messages").insert(targets.map(to_email => ({ from_email: myMail(), to_email, body })));
    send.disabled = false;
    if (failed) return error.textContent = t("saveError");
    view.text = ""; toast(t("sent")); draw();
  }, "check");
  box.append(card(t("newMessage"),
    head ? h("div", { className: "filters stack" }, chooser(choice, t("sendTo"), [["all", t("allStaff")], ["teachers", t("allTeachers")], ...people.map(u => [u.email, userName(u)])], v => { view.to = v; }))
      : h("p", {}, h("small", { textContent: t("toHead") })),
    draft, error, h("div", { className: "actions" }, send)));

  box.append(card(t("messages"), list.length ? list.map(m => {
    const mine = !incoming(m), fresh = !mine && !m.read_at;
    return h("div", { className: "message" + (fresh ? " fresh" : "") },
      h("div", { className: "line" }, h("b", { textContent: mine ? t("toName") + ": " + (m.to_email ? who(m.to_email) : t("headAdminName")) : t("fromName") + ": " + who(head ? m.from_email : "") }),
        h("small", { textContent: new Date(m.created_at).toLocaleString(locale(), { dateStyle: "medium", timeStyle: "short" }) })),
      h("p", { textContent: m.body, dir: "auto" }),
      mine ? h("small", { textContent: m.read_at ? "✓ " + t("readDone") : t("notRead") })
        : h("div", { className: "toolbar" }, fresh ? badge(t("newBadge"), "gold") : null,
          head ? btn(t("reply"), "outline", () => { go("messages", { to: m.from_email }); }) : null));
  }) : emptyState("log", t("empty"))));

  // Opening the page is reading what has arrived.
  for (const m of list.filter(m => incoming(m) && !m.read_at)) await client.from("messages").update({ read_at: new Date().toISOString() }).eq("id", m.id);
  countUnread();
}
VIEWS.messages = messagesView;

// ---------- Salaries ----------
// Days present, on leave and absent for each person in a month, by the same rules as the monthly report.
async function staffDays(month) {
  try {
    // The Accountant cannot read attendance itself; the database returns only the counts.
    if (role !== "head" && !practice.on) {
      const { data, error } = await client.rpc("staff_days", { p_month: month + "-01" });
      if (error) throw error;
      return email => { const r = data.find(d => d.email === email); return r ? [r.present, r.leave, r.absent] : null; };
    }
    const [list, holidays] = await Promise.all([practice.on ? (practice.tables.staff_attendance || []).filter(r => r.date.slice(0, 7) === month)
      : rows("staff_attendance", "date", true, { gte: { date: month + "-01" }, lte: { date: monthEnd(month) } }), holidayRows()]);
    const closed = new Set(holidays.map(d => d.date));
    const working = [...new Set(list.filter(dayState).map(r => r.date))].filter(d => !closed.has(d));
    return email => {
      const mine = list.filter(r => r.email === email), count = state => mine.filter(r => dayState(r) === state).length;
      const absent = working.filter(d => { const state = dayState(mine.find(r => r.date === d)); return state === "absent" || !state && d !== today(); }).length;
      return [count("present"), count("leave"), absent];
    };
  } catch (e) { return null; }
}

const payRows = (p, extra = []) => [[t("monthlySalary"), money(p.base)], ...(Number(p.bonus) ? [[t("bonus"), money(p.bonus)]] : []),
  ...(Number(p.deduction) ? [[t("deduction"), money(p.deduction)]] : []), ...(Number(p.advance) ? [[t("advance"), money(p.advance)]] : []), ...extra];

function slipDoc(p, days) {
  return { title: t("slip"), subtitle: monthName(String(p.month).slice(0, 7)), blocks: [
    { type: "pairs", items: [[t("name"), p.name], ...payRows(p, [[t("method"), t(p.method)], ...(p.account ? [[t("accountShort"), p.account]] : []), [t("paidOn"), day(p.paid_at)],
      ...(days ? [[t("attendanceMonth"), ltr(days.join(" / "))]] : []), ...(p.note ? [[t("salaryNote"), p.note]] : [])])] },
    { type: "totals", items: [[t("netPay"), money(p.net)]] },
    { type: "sign", labels: [t("headSign"), t("receiverSignature")] }
  ] };
}

async function salaryView(box) {
  if (!(role === "head" || role === "accountant") || guest) return go("home");
  const month = view.month || thisMonth(), head = role === "head";
  let salaries, payments;
  try { [salaries, payments] = await Promise.all([rows("staff_salaries", "email"), rows("salary_payments", "id", true, { eq: { month: month + "-01" } })]); }
  catch (e) { return box.append(card(null, emptyState("refresh", t("dbUpdate")))); }
  await loadStaff();
  const users = head ? (await rows("allowed_users", "email")).filter(u => STAFF_ROLES.includes(u.role) && u.active !== false) : [];
  const emails = head ? users.map(u => u.email) : salaries.map(s => s.email);
  const nameFor = email => userName(users.find(u => u.email === email) || { email, full_name: staff[email] || "" });
  const days = await staffDays(month);
  const paidFor = email => payments.find(p => p.email === email && !p.cancelled);
  const baseOf = email => Number((salaries.find(s => s.email === email) || {}).amount) || 0;
  const number = (value, label) => h("input", { type: "number", min: "0", step: "any", value: value || "", ariaLabel: label, dir: "ltr", inputMode: "decimal" });
  const field = (label, el) => h("label", { className: "field" }, h("span", { textContent: label }), el);

  if (view.pay && emails.includes(view.pay) && !paidFor(view.pay)) {
    const email = view.pay, base = baseOf(email);
    const bonus = number("", t("bonus")), deduction = number("", t("deduction")), advance = number("", t("advance"));
    const note = h("input", { type: "text", ariaLabel: t("salaryNote"), dir: "auto" }), account = h("input", { type: "text", ariaLabel: t("account"), dir: "auto" });
    let method = "cash", fund = "fees";
    const total = h("b"), error = h("p", { className: "error", role: "alert" });
    const net = () => Math.round((base + (Number(bonus.value) || 0) - (Number(deduction.value) || 0) - (Number(advance.value) || 0)) * 100) / 100;
    const show = () => { total.textContent = money(net()); };
    bonus.oninput = deduction.oninput = advance.oninput = show; show();
    const pay = btn(t("paySalary"), "primary", async () => {
      if (!(net() > 0) || [bonus, deduction, advance].some(x => Number(x.value) < 0)) return error.textContent = t("nothingToPay");
      if (method !== "cash" && !account.value.trim()) return error.textContent = t("accountNeeded");
      if (!await ask(t("paySalary"), nameFor(email) + " — " + money(net()) + ". " + t("payConfirm"), t("paySalary"))) return;
      pay.disabled = true;
      const { error: failed } = await client.from("salary_payments").insert({ email, month: month + "-01", base, bonus: Number(bonus.value) || 0, deduction: Number(deduction.value) || 0,
        advance: Number(advance.value) || 0, method, fund, account: account.value.trim(), note: note.value.trim() });
      pay.disabled = false;
      if (failed) return error.textContent = t("saveError");
      toast(t("saved")); go("salary", { month });
    }, "check");
    const counts = days && days(email);
    return box.append(card(nameFor(email) + " — " + monthName(month),
      h("div", { className: "line" }, h("span", { textContent: t("monthlySalary") }), h("b", { textContent: money(base) })),
      counts ? h("div", { className: "line" }, h("span", { textContent: t("attendanceMonth") }), h("b", { textContent: ltr(counts.join(" / ")) })) : null,
      h("div", { className: "fields" }, field(t("bonus"), bonus), field(t("deduction"), deduction), field(t("advance"), advance), field(t("salaryNote"), note)),
      h("p", {}, h("small", { textContent: t("advanceHint") })),
      h("div", { className: "filters stack" }, chooser(method, t("method"), ["cash", "cheque", "bank", "online"].map(m => [m, t(m)]), v => { method = v; }),
        chooser(fund, t("fund"), SOURCES.map(f => [f, fundLabel(f)]), v => { fund = v; })),
      h("div", { className: "fields" }, field(t("account"), account)),
      h("div", { className: "line" }, h("span", { textContent: t("netPay") }), total), error,
      h("div", { className: "actions" }, pay, btn(t("cancel"), "outline", () => go("salary", { month })))));
  }

  const input = h("input", { type: "month", value: month, max: thisMonth(), ariaLabel: t("month"), dir: "ltr" });
  input.onchange = () => input.value && go("salary", { month: input.value });
  const sheet = () => ({ title: t("salary"), subtitle: monthName(month), blocks: [
    { type: "table", title: "", columns: [[t("name"), 3], [t("monthlySalary"), 2], [t("bonus"), 2], [t("deduction"), 2], [t("advance"), 2], [t("netPay"), 2], [t("status"), 2]],
      rows: emails.filter(e => baseOf(e) || paidFor(e)).map(e => { const p = paidFor(e); return p
        ? [p.name, money(p.base), money(p.bonus), money(p.deduction), money(p.advance), money(p.net), t("salaryPaid")]
        : [nameFor(e), money(baseOf(e)), "—", "—", "—", "—", t("notPaid")]; }) },
    { type: "totals", items: [[t("salaryPaid"), money(payments.filter(p => !p.cancelled).reduce((n, p) => n + Number(p.net), 0))]] },
    { type: "sign", labels: [t("headSign"), t("accountant")] }
  ] });
  box.append(card(null, h("div", { className: "filters stack" }, h("label", { className: "pick" }, h("small", { textContent: t("month") }), input)),
    h("div", { className: "toolbar" }, pdfButton("sheet", "salary " + month, sheet))));
  if (!emails.length || (!head && !salaries.length)) return box.append(card(null, emptyState("log", t("noSalary"))));

  for (const email of emails) {
    const p = paidFor(email), base = baseOf(email), counts = days && days(email);
    let editor = null;
    if (head) {
      const amount = number(base, t("monthlySalary"));
      editor = h("div", { className: "salaryEdit" }, field(t("monthlySalary"), amount), btn(t("saveSalary"), "outline", async () => {
        if (!(Number(amount.value) > 0)) return toast(t("badAmount"));
        const { error: failed } = await client.from("staff_salaries").upsert({ email, amount: Number(amount.value) }, { onConflict: "email" });
        toast(t(failed ? "saveError" : "saved")); draw();
      }));
    }
    box.append(card(nameFor(email),
      editor || h("div", { className: "line" }, h("span", { textContent: t("monthlySalary") }), h("b", { textContent: money(base) })),
      counts ? h("div", { className: "line" }, h("span", { textContent: t("attendanceMonth") }), h("b", { textContent: ltr(counts.join(" / ")) })) : null,
      h("div", { className: "line" }, h("span", { textContent: monthName(month) }), h("b", { textContent: p ? t("salaryPaid") + ": " + money(p.net) : t("notPaid") })),
      h("div", { className: "toolbar" }, p ? pdfButton("slip", "salary slip " + p.name + " " + month, () => slipDoc(p, counts), "primary")
        : base ? btn(t("paySalary"), "primary", () => go("salary", { month, pay: email })) : null)));
  }
}
VIEWS.salary = salaryView;
