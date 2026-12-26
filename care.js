// Parent numbers (Head Admin only), teachers' comments, WhatsApp and backups.

// Students with the parent's number attached. The database gives numbers to the Head Admin only,
// and in TQC also to the accountant (read only).
const seesPhones = () => role === "head" || role === "admission_officer" || (role === "accountant" && !!CONFIG.challan);
async function studentRows() {
  const head = seesPhones();
  // Until the database update has run there is no contacts table; the number is then still on the student.
  const [students, contacts] = await Promise.all([rows("students", "name"), head && !guest ? rows("student_contacts", "student_id").catch(() => null) : []]);
  if (guest || !contacts) return students;
  const phones = Object.fromEntries(contacts.map(c => [c.student_id, c.guardian_phone]));
  return students.map(s => ({ ...s, guardian_phone: head ? phones[s.id] || "" : "" }));
}

// Pakistani numbers are typed as 03xx…; WhatsApp needs the country code.
function waNumber(phone) {
  let n = String(phone || "").replace(/[^\d+]/g, "");
  if (n.startsWith("+")) n = n.slice(1);
  else if (n.startsWith("00")) n = n.slice(2);
  else if (n.startsWith("0")) n = "92" + n.slice(1);
  else if (n.length === 10 && n.startsWith("3")) n = "92" + n;
  return /^\d{10,15}$/.test(n) ? n : "";
}
function waButton(s, message) {
  if (!seesPhones() || guest || !waNumber(s.guardian_phone)) return null;
  return h("a", { className: "wa", target: "_blank", rel: "noopener", textContent: t("whatsapp"),
    href: "https://wa.me/" + waNumber(s.guardian_phone) + "?text=" + encodeURIComponent((practiceDirty() ? t("practiceTag") + "\n" : "") + message) });
}
// Boy or girl is recorded on the student, so it works for separate and mixed classes alike.
Object.assign(TEXT.ur, { everyone: "سب", boys: "طلبہ", girls: "طالبات", sonOf: "ولد", daughterOf: "بنت", waAboutBoy: "آپ کے بیٹے کے بارے میں", waAboutGirl: "آپ کی بیٹی کے بارے میں", noGender: "ان طلبہ میں طالب / طالبہ نہیں لکھا:" });
Object.assign(TEXT.en, { everyone: "All", boys: "Boys", girls: "Girls", sonOf: "Son of", daughterOf: "Daughter of", waAboutBoy: "About your son", waAboutGirl: "About your daughter", noGender: "Students without boy / girl:" });
const byWord = (s, boy, girl, unset) => t(s.gender === "f" ? girl : s.gender === "m" ? boy : unset);
const genderName = s => s.gender ? byWord(s, "boy", "girl") : "";
const parentLabel = s => byWord(s, "sonOf", "daughterOf", "father_name");
const inGroup = (s, group) => !group || s.gender === group;
const groupName = group => group ? t(group === "f" ? "girls" : "boys") : "";
const genderChips = (current, pick) => h("div", { className: "chips genderChips" }, [["", "everyone"], ["m", "boys"], ["f", "girls"]].map(([value, label]) => {
  const b = h("button", { type: "button", className: "chip", textContent: t(label), onclick: () => pick(value) });
  b.setAttribute("aria-pressed", (current || "") === value);
  return b;
}));
const waMessage = (s, note) => [t("waHello"), byWord(s, "waAboutBoy", "waAboutGirl", "waAbout") + " " + s.name + ":", note || "", SCHOOL[lang].name].filter(Boolean).join("\n");

// One comment, with what each role may do with it.
function commentItem(c, s, x) {
  const head = role === "head";
  const item = h("div", { className: "donation" },
    h("div", { className: "line" }, h("b", { textContent: s ? s.name + (x.classes[s.class_id] ? " — " + x.classes[s.class_id] : "") : "", dir: "auto" }),
      badge(t(c.resolved ? "resolved" : "open"), c.resolved ? "ok" : "gold")),
    h("p", { textContent: c.note, dir: "auto" }),
    h("small", { textContent: (head ? nameOf(c.created_by) + " · " : "") + new Date(c.created_at).toLocaleString(locale()) }),
    c.resolved && c.resolve_note ? h("p", { textContent: t("outcome") + ": " + c.resolve_note, dir: "auto" }) : null);
  if (head && s) {
    const note = h("input", { type: "text", placeholder: t("outcomeHint"), ariaLabel: t("outcome"), dir: "auto" });
    item.append(c.resolved ? "" : note, h("div", { className: "toolbar" }, waButton(s, waMessage(s, c.note)),
      c.resolved ? null : btn(t("markResolved"), "primary", async () => {
        const { error } = await client.from("student_comments").update({ resolved: true, resolve_note: note.value.trim() }).eq("id", c.id);
        toast(t(error ? "saveError" : "saved")); if (!error) draw();
      }, "check")));
  }
  return item;
}

function commentForm(s) {
  const note = h("textarea", { rows: 3, placeholder: t("commentHint"), ariaLabel: t("comment"), dir: "auto" });
  const send = btn(t("sendToHead"), "primary", async () => {
    if (!note.value.trim()) return toast(t("commentEmpty"));
    send.disabled = true;
    const { error } = await client.from("student_comments").insert({ student_id: s.id, note: note.value.trim() });
    send.disabled = false;
    toast(t(error ? "saveError" : "commentSent")); if (!error) { note.value = ""; draw(); }
  }, "check");
  return h("div", {}, note, h("div", { className: "toolbar" }, send));
}

// Comments on the student's own page.
async function studentComments(box, s, x) {
  if (guest || (role !== "head" && role !== "teacher")) return;
  try {
    const list = await rows("student_comments", "id", false, { eq: { student_id: s.id } });
    box.append(card(t("comments"), commentForm(s), list.map(c => commentItem(c, s, x))));
  } catch (e) { box.append(card(t("comments"), emptyState("refresh", t("dbUpdate")))); }
}

async function commentsView(box) {
  if (guest) return box.append(card(null, emptyState("comments", t("empty"))));
  const [x, students, list] = await Promise.all([lookups(), studentRows(), rows("student_comments", "id", false)]);
  const byStudent = Object.fromEntries(students.map(s => [s.id, s]));
  const open = list.filter(c => !c.resolved), done = list.filter(c => c.resolved);
  if (role === "teacher") box.append(card(null, h("p", { textContent: t("commentHow") })));
  box.append(card(t("open") + " (" + open.length + ")", open.length ? open.map(c => commentItem(c, byStudent[c.student_id], x)) : emptyState("comments", t("noComments"))));
  if (done.length) box.append(card(t("resolved") + " (" + done.length + ")", done.slice(0, 50).map(c => commentItem(c, byStudent[c.student_id], x))));
}

// ---------- Backup ----------
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function crc32(bytes) { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

// A zip without compression, which is all an .xlsx file needs to be.
function zip(files) {
  const enc = new TextEncoder(), out = [], central = [];
  const u16 = n => [n & 255, (n >> 8) & 255], u32 = n => [...u16(n & 0xffff), ...u16(n >>> 16)];
  let offset = 0;
  for (const [name, content] of files) {
    const data = enc.encode(content), id = enc.encode(name);
    const common = [...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(33), ...u32(crc32(data)), ...u32(data.length), ...u32(data.length), ...u16(id.length), ...u16(0)];
    const local = new Uint8Array([...u32(0x04034b50), ...common]);
    out.push(local, id, data);
    central.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...common, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)]), id);
    offset += local.length + id.length + data.length;
  }
  const size = central.reduce((n, p) => n + p.length, 0);
  const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(size), ...u32(offset), ...u16(0)]);
  return new Blob([...out, ...central, end], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

// sheets: [name, [[heading, ...], [value, ...]]]. Text is stored as text, so nothing is run as a formula.
function xlsx(sheets, rtl) {
  const xml = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const col = i => (i >= 26 ? col(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + i % 26);
  const cell = (v, r, i) => typeof v === "number" ? `<c r="${col(i)}${r}"><v>${v}</v></c>`
    : `<c r="${col(i)}${r}" t="inlineStr"><is><t xml:space="preserve">${xml(v == null ? "" : v)}</t></is></c>`;
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const ns = "http://schemas.openxmlformats.org/", main = ns + "spreadsheetml/2006/main", rel = ns + "officeDocument/2006/relationships";
  return zip([
    ["[Content_Types].xml", head + `<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` + sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("") + "</Types>"],
    ["_rels/.rels", head + `<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", head + `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>` + sheets.map((s, i) => `<sheet name="${xml(s[0].replace(/[\\/?*\[\]:]/g, " ").slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("") + "</sheets></workbook>"],
    ["xl/_rels/workbook.xml.rels", head + `<Relationships xmlns="${ns}package/2006/relationships">` + sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("") + "</Relationships>"],
    ...sheets.map(([, data], i) => [`xl/worksheets/sheet${i + 1}.xml`, head + `<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0"${rtl ? ' rightToLeft="1"' : ""}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols><col min="1" max="${data[0].length}" width="20" customWidth="1"/></cols><sheetData>` + data.map((row, r) => `<row r="${r + 1}">` + row.map((v, j) => cell(v, r + 1, j)).join("") + "</row>").join("") + "</sheetData></worksheet>"])
  ]);
}

const BACKUP_TABLES = [["allowed_users","email"],["classes","id"],["subjects","id"],["students","id"],["student_contacts","student_id"],["assignments","id"],["attendance","id"],["test_marks","id"],
  ["class_fees","class_id"],["student_fees","student_id"],["fee_invoices","id"],["fee_payments","id"],["donations","id"],["expenses","id"],["student_comments","id"],["activity_log","id"],["staff_attendance","id"],["staff_holidays","date"],["messages","id"],["staff_salaries","email"],["salary_payments","id"]];
const backupKey = "tqcBackup" + (CONFIG.code === "TQC" ? "" : "-" + CONFIG.code);
function lastBackup() { try { return Number(localStorage.getItem(backupKey)) || 0; } catch (e) { return 0; } }

function saveFile(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// Every table, read in full. If any one fails, nothing is saved: half a backup is worse than none.
async function readAll() {
  if (practiceDirty()) clearPractice();  // a backup holds only what is really saved
  const lists = await Promise.all(BACKUP_TABLES.map(([name, key]) => /^(staff_|messages|salary_)/.test(name) ? rows(name, key).catch(() => []) : rows(name, key)));  // absent until update_4.4.sql
  return Object.fromEntries(BACKUP_TABLES.map(([name], i) => [name, lists[i]]));
}

function backupSheets(d) {
  const by = (list, key = "id") => Object.fromEntries(list.map(r => [r[key], r]));
  const classes = by(d.classes), subjects = by(d.subjects), students = by(d.students), invoices = by(d.fee_invoices), phones = by(d.student_contacts, "student_id");
  const cls = id => (classes[id] || {}).name || "", st = id => students[id] || {}, who = id => [st(id).student_no || "", st(id).name || ""];
  const sheet = (title, headings, data) => [t(title), [headings.map(k => t(k)), ...data]];
  const num = v => Number(v) || 0;
  return [
    sheet("students", ["student_no","name","father_name","class_id","date_of_birth","admission_date","guardian_name","guardian_phone","address","status"],
      d.students.map(s => [s.student_no, s.name, s.father_name, cls(s.class_id), s.date_of_birth, s.admission_date, s.guardian_name, (phones[s.id] || {}).guardian_phone, s.address, t(stateOf(s))])),
    sheet("attendance", ["date","student_no","name","class_id","status"], d.attendance.map(a => [a.date, ...who(a.student_id), cls(a.class_id), t(a.status)])),
    sheet("marks", ["date","student_no","name","class_id","subject_id","test","total","obtained"],
      d.test_marks.map(m => [m.date, ...who(m.student_id), cls(m.class_id), (subjects[m.subject_id] || {}).name, m.title, num(m.total), num(m.obtained)])),
    sheet("fees", ["invoice","student_no","name","month","description","amount","paid","balance"],
      d.fee_invoices.map(i => [i.invoice_no, ...who(i.student_id), String(i.month).slice(0, 7), feeTitle(i), num(i.amount), num(i.paid), balance(i)])),
    sheet("payments", ["receiptNo","invoice","name","date","amount","method","account"],
      d.fee_payments.map(p => [p.receipt_no, (invoices[p.invoice_id] || {}).invoice_no, st((invoices[p.invoice_id] || {}).student_id).name, p.paid_on, num(p.amount), t(p.method), p.account])),
    sheet("donations", ["receiptNo","date","donor_name","donor_phone","fund","method","account","ref_no","amount","status"],
      d.donations.map(r => [num(r.receipt_no), r.received_on, r.donor_name, r.donor_phone, fundName(r), t(r.method), r.account, r.ref_no, num(r.amount), r.cancelled ? t("stampCancelled") : ""])),
    sheet("expenses", ["date","category","paid_to","note","fund","method","account","amount","status"],
      d.expenses.map(e => [e.spent_on, t("cat_" + e.category), e.paid_to, e.note, fundLabel(e.fund), t(e.method), e.account, num(e.amount), e.cancelled ? t("stampCancelled") : ""])),
    sheet("comments", ["date","student_no","name","comment","outcome"], d.student_comments.map(c => [String(c.created_at).slice(0, 10), ...who(c.student_id), c.note, c.resolve_note])),
    sheet("r_staff", ["date","email","inAt","outAt","status","reason"], d.staff_attendance.map(a => [a.date, a.email, a.check_in ? timeOf(a.check_in) : "", a.check_out ? timeOf(a.check_out) : "", dayState(a) ? t(dayState(a)) : "", a.reason || ""])),
    sheet("r_holidays", ["date","description"], d.staff_holidays.map(a => [a.date, a.title])),
    sheet("salary", ["month","name","monthlySalary","netPay","status"], d.salary_payments.map(p => [String(p.month).slice(0, 7), p.name, num(p.base), num(p.net), p.cancelled ? t("stampCancelled") : t("salaryPaid")])),
    sheet("messages", ["date","fromName","toName","comment"], d.messages.map(m => [String(m.created_at).slice(0, 10), m.from_email, m.to_email || t("headAdminName"), m.body])),
    sheet("users", ["full_name","email","role_field","active"], d.allowed_users.map(u => [u.full_name, u.email, t(u.role), u.active ? t("active") : t("inactive")]))
  ];
}

async function makeBackup(kind) {
  toast(t("preparingBackup"));
  try {
    const data = await readAll();
    if (kind === "excel") saveFile(xlsx(backupSheets(data), lang === "ur"), CONFIG.code.replace(/ /g, "-") + "-" + today() + ".xlsx");
    else saveFile(new Blob([JSON.stringify({ app: CONFIG.code, version: APP_VERSION, made: new Date().toISOString(), tables: data })], { type: "application/json" }), CONFIG.code.replace(/ /g, "-") + "-full-backup-" + today() + ".json");
    try { localStorage.setItem(backupKey, Date.now()); } catch (e) {}
    toast(t("downloaded"));
  } catch (e) { toast(t("backupError")); }
}

function backupCard() {
  if (role !== "head" || guest) return null;
  const button = (kind, label, style) => btn(t(label), style, async e => {
    const b = e.currentTarget; b.disabled = true;
    try { await makeBackup(kind); } finally { b.disabled = false; }
  }, "download");
  return card(t("backup"), h("p", { textContent: t("backupText") }),
    h("p", {}, h("small", { textContent: t("lastBackup") + ": " + (lastBackup() ? day(new Date(lastBackup())) : t("never")) })),
    h("div", { className: "toolbar" }, button("excel", "backupExcel", "primary"), button("full", "backupFull", "outline")));
}
// The dashboard reminds the Head Admin when a week has passed.
const backupReminder = () => role === "head" && !guest && Date.now() - lastBackup() > 7 * 864e5
  ? card(t("backup"), h("p", { textContent: t("backupDue") }), btn(t("backupNow"), "primary", () => go("settings"), "download")) : null;
