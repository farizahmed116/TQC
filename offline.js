// Attendance without internet (update_4.7.sql): students' register and the staff member's own check in / out.
// While online the app keeps a small list on the phone; offline entries wait in a queue and are sent later.
Object.assign(TEXT.ur, { offTitle: "نیٹ نہیں — صرف حاضری", offPractice: "پریکٹس — کچھ بھی محفوظ یا ارسال نہیں ہوگا", offOthers: "فیس، رپورٹس، پیغامات اور باقی چیزوں کے لیے نیٹ چاہیے۔", offSaved: "فون میں محفوظ ہو گئی۔ نیٹ آنے پر بھیجی جائے گی۔", offWaiting: "ابھی نہیں بھیجے گئے اندراج", offSendNow: "ابھی بھیجیں", offSent: "آف لائن حاضری بھیج دی گئی", offRejected: "یہ حاضری نہیں بھیجی جا سکی، ہیڈ ایڈمن کو بتائیں", offOk: "ٹھیک ہے", offMark: "آف لائن", offListFrom: "فہرست کب کی ہے", offNoClass: "کوئی کلاس محفوظ نہیں۔ نیٹ پر ایک بار ایپ کھولیں۔", offLogout: "کچھ حاضری ابھی نہیں بھیجی گئی۔ وہ اسی فون میں رہے گی اور دوبارہ اسی ای میل سے لاگ ان پر بھیجی جائے گی۔" });
Object.assign(TEXT.en, { offTitle: "No internet — attendance only", offPractice: "Practice — nothing is saved or sent", offOthers: "Fees, reports, messages and everything else need internet.", offSaved: "Saved on this phone. It will be sent when there is internet.", offWaiting: "Entries not sent yet", offSendNow: "Send now", offSent: "Offline attendance sent", offRejected: "This attendance could not be sent. Tell the Head Admin", offOk: "OK", offMark: "Offline", offListFrom: "List saved on", offNoClass: "No class saved. Open the app once with internet.", offLogout: "Some attendance is not sent yet. It stays on this phone and is sent when you sign in with the same email again." });

const keep = (name, value) => { try { value === undefined ? localStorage.removeItem(name + "-" + CONFIG.code) : localStorage.setItem(name + "-" + CONFIG.code, JSON.stringify(value)); return true; } catch (e) { return false; } };
const kept = name => { try { return JSON.parse(localStorage.getItem(name + "-" + CONFIG.code)); } catch (e) { return null; } };
const queue = () => kept("tqcQueue") || [];
const myQueue = () => queue().filter(q => user && q.uid === user.id);
const rejected = () => (kept("tqcRejected") || []).filter(q => user && q.uid === user.id);
const netError = e => !navigator.onLine || !!e && /fetch|network|load failed/i.test(e.message || "");

function addQueue(item) {
  // A register saved twice for the same class and day replaces the earlier one.
  const rest = queue().filter(q => !(item.type === "class" && q.type === "class" && q.uid === user.id && q.classId === item.classId && q.date === item.date));
  const ok = keep("tqcQueue", [...rest, { ...item, practice: practice.on || !!(kept("tqcOffline") || {}).practice, id: Date.now() + "-" + Math.random().toString(36).slice(2, 7), uid: user.id }]);
  toast(t(ok ? "offSaved" : "saveError"));
  return ok;
}
const queueClass = (classId, className, date, marks) => addQueue({ type: "class", classId, className, date, marks });
const queueStaff = kind => addQueue({ type: kind, at: new Date().toISOString() });

let sending = false;
async function sendQueue() {
  if (sending || !client || !user || !myQueue().length) return;
  sending = true;
  let sent = 0;
  try {
    for (const q of myQueue()) {
      if (q.practice) { keep("tqcQueue", queue().filter(x => x.id !== q.id)); toast(t("practiceSaved")); continue; }
      const { data, error } = q.type === "class" ? await client.rpc("offline_attendance", { p_class: q.classId, p_date: q.date, p_marks: q.marks })
        : await client.rpc("offline_staff", { p_kind: q.type, p_at: q.at });
      // No connection, or update_4.7.sql not run yet: keep it and try again later.
      if (error && !/^offline:/.test(error.message)) break;
      keep("tqcQueue", queue().filter(x => x.id !== q.id));
      if (error || data === "head") keep("tqcRejected", [...(kept("tqcRejected") || []), q]); else sent++;
    }
  } finally { sending = false; }
  if (sent) toast(t("offSent") + " (" + sent + ")");
}

const entryName = q => q.type === "class" ? (q.className || "") + " — " + day(q.date) : t(q.type === "in" ? "checkIn" : "checkOut") + " — " + new Date(q.at).toLocaleString(locale());

// Cards on the online dashboard about anything still waiting or refused.
function offlineNotice() {
  if (guest || !user) return null;
  const waiting = myQueue(), bad = rejected();
  if (!waiting.length && !bad.length) return null;
  return h("div", {},
    waiting.length ? card(t("offWaiting") + ": " + waiting.length, btn(t("offSendNow"), "primary", async () => { await sendQueue(); draw(); })) : null,
    bad.length ? card(t("offRejected"), bad.map(q => h("p", { textContent: entryName(q), dir: "auto" })),
      btn(t("offOk"), "outline", () => { keep("tqcRejected", (kept("tqcRejected") || []).filter(x => x.uid !== user.id)); draw(); })) : null);
}

// What the offline screen needs, and no more: class lists with names, and the person's own day.
// The developer account has only invented practice data: it can try this screen, and nothing is ever sent.
let saving = false, again = false;
async function saveOffline(owner) {
  if (guest || !user || (owner && !practice.on)) return;
  if (saving) { again = true; return; }  // the role was switched meanwhile: save once more afterwards
  saving = true;
  try {
    const me = user.email.toLowerCase(), data = { user: { id: user.id, email: user.email, user_metadata: { lang } }, role, name: $("who").textContent, practice: practice.on, at: new Date().toISOString(), classes: [], marks: {}, staff: null };
    if (role === "head" || role === "teacher") {
      const [classes, students, links] = await Promise.all([rows("classes", "name"), studentRows(), rows("assignments", "id")]);
      const mine = new Set(links.filter(a => a.teacher_email === me).map(a => a.class_id));
      const marks = await rows("attendance", "id", true, { eq: { date: today() } });
      data.classes = classes.filter(c => c.active && (role === "head" || mine.has(c.id))).map(c => ({ id: c.id, name: c.name,
        students: students.filter(s => s.class_id === c.id && s.active !== false).map(s => ({ id: s.id, name: s.name })) }));
      for (const m of marks) (data.marks[m.class_id + "|" + m.date] = data.marks[m.class_id + "|" + m.date] || {})[m.student_id] = m.status;
    }
    if (STAFF_ROLES.includes(role)) {
      const own = (await rows("staff_attendance", "date", true, { eq: { email: me, date: today() } }))[0];
      data.staff = { date: today(), in: !!(own && own.check_in), out: !!(own && own.check_out), marked: own && own.status || "" };
    }
    keep("tqcOffline", data);
  } catch (e) { /* the earlier copy stays */ }
  saving = false;
  if (again) { again = false; saveOffline(owner); }
}

let offClass = "";
function drawOffline() {
  const data = kept("tqcOffline"), box = $("offwork");
  if (!data) return;
  const waiting = myQueue(), date = today();
  const nodes = [h("h2", { textContent: t("offTitle") }), data.practice ? h("p", {}, h("b", { textContent: t("offPractice") })) : null, h("p", {}, h("small", { textContent: t("offListFrom") + ": " + new Date(data.at).toLocaleString(locale()) }))];
  if (waiting.length) nodes.push(card(t("offWaiting") + ": " + waiting.length, waiting.map(q => h("p", { textContent: entryName(q), dir: "auto" }))));

  if (STAFF_ROLES.includes(data.role)) {
    const own = data.staff && data.staff.date === date ? data.staff : { in: false, out: false, marked: "" };
    const queued = kind => waiting.some(q => q.type === kind && new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date(q.at)) === date);
    const inDone = own.in || queued("in"), outDone = own.out || queued("out");
    const press = async kind => {
      if (kind === "out" && !await ask(t("checkOut"), t("checkOutAsk"), t("checkOut"))) return;
      if (queueStaff(kind)) drawOffline();
    };
    nodes.push(card(t("myAttendance"), own.marked ? h("p", {}, h("b", { textContent: t("todayIs") + ": " + t(own.marked) }))
      : !inDone ? btn(t("checkIn"), "primary big", () => press("in"), "check")
      : !outDone ? btn(t("checkOut"), "navy big", () => press("out"), "check")
      : h("p", {}, h("b", { textContent: t("dayDone") }))));
  }

  if (data.role === "head" || data.role === "teacher") {
    if (!data.classes.length) nodes.push(card(null, h("p", { textContent: t("offNoClass") })));
    else {
      const current = data.classes.find(c => String(c.id) === offClass) || data.classes[0];
      offClass = String(current.id);
      const key = current.id + "|" + date;
      const queuedMarks = (waiting.find(q => q.type === "class" && q.classId === current.id && q.date === date) || {}).marks;
      const marks = { ...data.marks[key], ...queuedMarks };
      const list = current.students.map(s => {
        const buttons = ["present", "absent", "late"].map(status => {
          const b = h("button", { type: "button", className: "mark " + status, textContent: t(status) });
          b.setAttribute("aria-pressed", marks[s.id] === status);
          b.onclick = () => {
            marks[s.id] = status;
            data.marks[key] = { ...marks }; keep("tqcOffline", data);  // the choices survive closing the app
            buttons.forEach(o => o.setAttribute("aria-pressed", o === b));
          };
          return b;
        });
        return h("div", { className: "roll" }, h("div", { className: "who" }, h("b", { textContent: s.name, dir: "auto" })), h("div", { className: "marks" }, buttons));
      });
      nodes.push(card(t("takeAttendance") + " — " + day(date),
        h("div", { className: "filters stack" }, chooser(offClass, t("class_id"), data.classes.map(c => [String(c.id), c.name]), v => { offClass = v; drawOffline(); })),
        h("div", { className: "toolbar" }, btn(t("allPresent"), "outline", () => { data.marks[key] = Object.fromEntries(current.students.map(s => [s.id, "present"])); keep("tqcOffline", data); drawOffline(); })),
        list, h("div", { className: "actions" }, btn(t("saveAttendance"), "primary", () => {
          const chosen = Object.fromEntries(current.students.filter(s => marks[s.id]).map(s => [s.id, marks[s.id]]));
          if (!Object.keys(chosen).length) return toast(t("nothingMarked"));
          if (queueClass(current.id, current.name, date, chosen)) drawOffline();
        }, "check"))));
    }
  }
  nodes.push(h("p", {}, h("small", { textContent: t("offOthers") })), btn(t("retry"), "outline", () => start()));
  box.replaceChildren(...nodes.filter(Boolean));
}

// Without internet: the attendance screen if this phone has a saved list, else the plain "offline" message.
function goOffline() {
  const data = kept("tqcOffline");
  if (!data || (user && data.user.id !== user.id)) return show("offline");
  if (!user) { user = data.user; role = data.role; $("who").textContent = data.name; setLang(data.user.user_metadata.lang, false); }
  // Choices made on the online screen but not yet saved come along.
  if (view.draft) { data.marks[view.draft.key] = { ...data.marks[view.draft.key], ...view.draft.marks }; keep("tqcOffline", data); view.draft = null; }
  show("offwork"); drawOffline();
  if (lockRead(lockKey()) && !unlocked) lockShow();
}

// Offline copies of the app's own files, once per version.
async function warmShell() {
  if (!navigator.serviceWorker || !window.caches) return;
  const base = document.querySelector('script[src*="app.js"]').src;
  try {
    await navigator.serviceWorker.register(new URL("sw.js", base).pathname);
    if (kept("tqcWarm") === APP_VERSION) return;
    const cache = await caches.open("tqc-shell-v1");
    const urls = [location.origin + location.pathname, ...[...document.querySelectorAll("script[src], link[rel=stylesheet], link[rel=manifest], img[src]")].map(e => e.src || e.href),
      new URL("jameel.woff2", base).href, new URL("logo.png", location.href).href];
    let all = true;
    for (const url of new Set(urls)) {
      try {
        const own = new URL(url).origin === location.origin;
        const res = await fetch(url, own ? {} : { mode: "no-cors" });
        if (!res.ok && res.type !== "opaque") { all = false; continue; }
        if (own) await cache.delete(url, { ignoreSearch: true });
        await cache.put(url, res);
      } catch (e) { all = false; }
    }
    if (all) keep("tqcWarm", APP_VERSION);
  } catch (e) {}
}

addEventListener("online", () => {
  if (screen === "offwork") start();
  else if (screen === "app") sendQueue().then(draw);
});
// A phone does not always say the signal is back, so try quietly every minute.
setInterval(async () => {
  if (screen !== "offwork" || !navigator.onLine || document.querySelector("dialog")) return;
  try { if ((await fetch("version.json?t=" + Date.now(), { cache: "no-store" })).ok) start(); } catch (e) {}
}, 60 * 1000);
