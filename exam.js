// Version 4 (switched on in config.js): the Admission Officer's screens and teachers' test papers.
const QTYPES = ["qa", "mcq", "blank", "tf"];
Object.assign(TEXT.ur, { admission_officer: "داخلہ انچارج", results: "فائنل رزلٹ", finalResult: "فائنل رزلٹ", ownResultHint: "اس رزلٹ میں صرف آپ کے اپنے مضامین کے نمبر ہیں۔", exam: "امتحانی پرچہ", q_qa: "سوال جواب", q_mcq: "ایم سی کیوز", q_blank: "خالی جگہ", q_tf: "صحیح / غلط", h_qa: "درج ذیل سوالات کے جواب لکھیں", h_mcq: "درست جواب پر نشان لگائیں", h_blank: "خالی جگہ پُر کریں", h_tf: "صحیح یا غلط لکھیں", question: "سوال لکھیں", qmarks: "اس سوال کے نمبر", ansLines: "جواب کی لائنیں", option: "آپشن", addQ: "سوال شامل کریں", totalMarks: "کل نمبر", makePaper: "پرچہ PDF بنائیں", savePaper: "پرچہ محفوظ کریں", newPaper: "نیا پرچہ", savedPapers: "محفوظ پرچے", daysLeft: "دن باقی", keepHint: "پرچہ 7 دن تک محفوظ رہتا ہے۔ ڈاؤن لوڈ کی ہوئی PDF آپ کے فون میں رہتی ہے۔", paperName: "ٹیسٹ کا نام", rollNo: "رول نمبر", paperTime: "وقت", paperNeeds: "ٹیسٹ کا نام اور کم از کم ایک سوال لکھیں۔", qNeeds: "سوال اور اس کے نمبر لکھیں۔ MCQ میں کم از کم دو آپشن لکھیں۔", openPaper: "کھولیں", gotMarks: "حاصل کردہ نمبر", tfRight: "صحیح جملے کے آگے", tfWrong: "اور غلط جملے کے آگے", tfEnd: "کا نشان لگائیں" });
Object.assign(TEXT.en, { admission_officer: "Admission Officer", results: "Final results", finalResult: "Final result", ownResultHint: "This result has the marks of your own subjects only.", exam: "Test paper", q_qa: "Question & answer", q_mcq: "MCQs", q_blank: "Fill in the blank", q_tf: "True / False", h_qa: "Answer the following questions", h_mcq: "Tick the correct answer", h_blank: "Fill in the blanks", h_tf: "Write True or False", question: "Question", qmarks: "Marks for this question", ansLines: "Answer lines", option: "Option", addQ: "Add question", totalMarks: "Total marks", makePaper: "Make paper PDF", savePaper: "Save paper", newPaper: "New paper", savedPapers: "Saved papers", daysLeft: "days left", keepHint: "A paper is kept for 7 days. Downloaded PDFs stay on your phone.", paperName: "Test name", rollNo: "Roll number", paperTime: "Time", paperNeeds: "Enter the test name and at least one question.", qNeeds: "Enter the question and its marks. An MCQ needs at least two options.", openPaper: "Open", gotMarks: "Marks obtained", tfRight: "Mark true with", tfWrong: "and false with", tfEnd: "" });

if (typeof DEMO !== "undefined") DEMO.exam_papers = [];
const examPaper = {};
const blankQuestion = () => ({ text: "", marks: "", lines: "4", options: ["", "", "", ""] });
const resetPaper = () => Object.assign(examPaper, { owner: user ? user.id : "", id: null, sub: "", title: "", time: "", type: "qa", list: [], q: blankQuestion() });
resetPaper();

function paperDoc(cls, sub) {
  const total = examPaper.list.reduce((n, q) => n + q.marks, 0);
  const blocks = [];
  let n = 0;
  for (const type of QTYPES) {
    const qs = examPaper.list.filter(q => q.type === type);
    if (!qs.length) continue;
    blocks.push({ type: "section", text: t("h_" + type), marks: qs.reduce((s, q) => s + q.marks, 0),
      signs: type === "tf" ? [t("tfRight"), "tick", t("tfWrong"), "cross", t("tfEnd")] : null });
    for (const q of qs) blocks.push({ type: "question", n: ++n, kind: type, text: q.text, options: q.options, marks: q.marks, lines: q.lines });
  }
  blocks.push({ type: "marked" });
  return { title: examPaper.title, blocks, paper: { cls, subject: sub, total, time: examPaper.time } };
}

async function examView(box) {
  // Nothing typed by one person is shown to the next one who signs in on the same phone.
  if (examPaper.owner !== (user ? user.id : "")) resetPaper();
  const x = await lookups(), me = user ? user.email.toLowerCase() : "";
  // A teacher gets only the subjects the Head Admin assigned to them.
  const subs = x.subjectRows.filter(s => s.active && (role === "head" || x.links.some(a => a.teacher_email === me && a.class_id === s.class_id && (a.subject_id === s.id || !a.subject_id))));
  if (!subs.length) return box.append(card(null, emptyState("subjects", t("noSubjects"))));
  const sub = subs.find(s => String(s.id) === examPaper.sub) || subs[0];
  examPaper.sub = String(sub.id);
  let saved = [], offline = false;
  try { saved = await rows("exam_papers", "id", false); } catch (e) { offline = true; }
  const week = 7 * 864e5, left = p => Math.ceil((Date.parse(p.created_at) + week - Date.now()) / 864e5);
  saved = saved.filter(p => left(p) > 0 && subs.some(s => s.id === p.subject_id));

  const error = h("p", { className: "error", role: "alert" });
  const save = async quiet => {
    const title = examPaper.title.trim();
    if (!title || !examPaper.list.length) return quiet ? null : (error.textContent = t("paperNeeds"));
    if (guest) return;
    const values = { class_id: sub.class_id, subject_id: sub.id, title, paper_time: examPaper.time, questions: examPaper.list };
    const q = client.from("exam_papers");
    const { data, error: failed } = await (examPaper.id == null ? q.insert(values) : q.update(values).eq("id", examPaper.id)).select();
    if (failed) return error.textContent = t("dbUpdate");
    // An expired paper no longer matches; it is saved again as a new one.
    if (!data.length) { examPaper.id = null; return save(quiet); }
    examPaper.id = data[0].id;
    if (!quiet) { toast(t("saved")); draw(); }
  };

  const input = (value, type, on, props = {}) => { const el = h("input", { type, value, dir: "auto", ...props }); el.oninput = () => on(el.value); return el; };
  const field = (label, el) => h("label", { className: "field" }, h("span", { textContent: label }), el);
  box.append(card(null, h("div", { className: "filters" },
    chooser(String(sub.id), t("subject_id"), subs.map(s => [String(s.id), s.name + " — " + x.classes[s.class_id]]), v => { examPaper.sub = v; draw(); })),
    h("div", { className: "fields" }, field(t("paperName"), input(examPaper.title, "text", v => examPaper.title = v)), field(t("paperTime"), input(examPaper.time, "text", v => examPaper.time = v)))));
  const chips = h("div", { className: "chips" }, QTYPES.map(k => {
    const b = h("button", { type: "button", className: "chip", textContent: t("q_" + k), onclick: () => { examPaper.type = k; draw(); } });
    b.setAttribute("aria-pressed", examPaper.type === k);
    return b;
  }));
  const q = examPaper.q, qError = h("p", { className: "error", role: "alert" });
  const add = btn(t("addQ"), "primary", () => {
    const mcq = examPaper.type === "mcq", options = mcq ? q.options.map(o => o.trim()).filter(Boolean) : [];
    if (!q.text.trim() || !(Number(q.marks) > 0) || (mcq && options.length < 2)) return qError.textContent = t("qNeeds");
    const lines = examPaper.type === "qa" ? Math.min(20, Math.max(0, Math.round(Number(q.lines) || 0))) : 0;
    examPaper.list.push({ type: examPaper.type, text: q.text.trim(), marks: Number(q.marks), options, lines });
    examPaper.q = { ...blankQuestion(), marks: q.marks, lines: q.lines };
    draw();
  }, "plus");
  box.append(card(null, chips, h("div", { className: "fields" }, field(t("question"), input(q.text, "text", v => q.text = v)),
    ...(examPaper.type === "mcq" ? q.options.map((o, i) => field(t("option") + " " + (i + 1), input(o, "text", v => q.options[i] = v))) : []),
    field(t("qmarks"), input(q.marks, "number", v => q.marks = v, { min: "0", step: "any" })),
    examPaper.type === "qa" ? field(t("ansLines"), input(q.lines, "number", v => q.lines = v, { min: "0", max: "20" })) : null),
    qError, h("div", { className: "actions" }, add)));

  const total = examPaper.list.reduce((n, r) => n + r.marks, 0);
  const keep = btn(t("savePaper"), "outline", () => save(false), "check");
  keep.disabled = guest;
  // Making the PDF also saves the paper, so it is not lost by forgetting the other button.
  const pdf = pdfButton("makePaper", () => "paper " + examPaper.title, () => { save(true); return paperDoc(x.classes[sub.class_id], sub.name); }, "primary");
  box.append(card(t("totalMarks") + ": " + total, examPaper.list.map((r, i) => h("div", { className: "line" },
    h("div", {}, h("b", { textContent: (i + 1) + ". " + r.text, dir: "auto" }), h("small", { className: "block", textContent: t("q_" + r.type) + " · " + r.marks + (r.type === "qa" ? " · " + t("ansLines") + ": " + r.lines : "") })),
    btn(t("remove"), "outline", () => { examPaper.list.splice(i, 1); draw(); }))),
    error, examPaper.list.length ? h("div", { className: "actions" }, btn(t("newPaper"), "outline", () => { const s = examPaper.sub; resetPaper(); examPaper.sub = s; draw(); }), keep, pdf) : null));

  box.append(card(t("savedPapers"), h("p", { className: "hint", textContent: t("keepHint") }),
    offline ? emptyState("refresh", t("dbUpdate")) : saved.length ? saved.map(p => h("div", { className: "line" },
      h("div", {}, h("b", { textContent: p.title, dir: "auto" }), h("small", { className: "block", textContent: [x.subjects[p.subject_id], x.classes[p.class_id], left(p) + " " + t("daysLeft")].filter(Boolean).join(" · ") })),
      h("div", { className: "rowBtns" }, btn(t("openPaper"), "outline", () => {
        resetPaper();
        Object.assign(examPaper, { id: p.id, sub: String(p.subject_id), title: p.title, time: p.paper_time, list: p.questions.map(o => ({ ...o })) });
        draw(); window.scrollTo(0, 0);
      }), btn(t("remove"), "outline", async () => {
        if (!await ask(t("remove"), p.title, t("remove"))) return;
        const { error: failed } = await client.from("exam_papers").delete().eq("id", p.id);
        if (failed) return toast(t("saveError"));
        if (examPaper.id === p.id) examPaper.id = null;
        draw();
      })))) : emptyState("marks", t("empty"))));
}

if (CONFIG.v4) {
  ICONS.exam = ICONS.marks;
  ICONS.results = ICONS.reports;
  PAGES.teacher.splice(3, 0, "exam");
  PAGES.head.splice(3, 0, "exam");
  PAGES.admission_officer = ["students", "results", "settings"];
  VIEWS.exam = examView;
  VIEWS.results = box => resultsView(box);
}
