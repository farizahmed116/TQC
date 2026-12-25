// The admission form and the course certificate, drawn as single A4 pages. Both schools use these.
const GOLD = "#b08d3e";
const instituteName = () => CONFIG.receiptName || SCHOOL[lang].name;

async function paper(W, H) {
  const rtl = lang === "ur", family = PDF_FONTS[lang], arabic = '"Noto Naskh Arabic", "Jameel Noori Nastaleeq", serif';
  await Promise.allSettled([document.fonts.load("24px " + family, rtl ? "ابجد" : "abc"), document.fonts.load("700 24px " + family, rtl ? "ابجد" : "abc")]);
  const logo = await loadImage("logo.png?v=2.4.0");
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext("2d");
  c.fillStyle = "#fff"; c.fillRect(0, 0, W, H);
  // x is counted from the side where reading starts.
  const side = (x, w) => rtl ? W - x - w : x;
  const text = (str, x, w, y, size, { bold, color = "#2b2c2e", align = "start", font } = {}) => {
    let px = rtl ? size * 1.2 : size;
    const set = () => c.font = (bold ? "700 " : "400 ") + px + "px " + (font || family);
    set();
    while (c.measureText(str).width > w && px > 11) { px--; set(); }
    c.fillStyle = color; c.textBaseline = "middle"; c.textAlign = align; c.direction = rtl ? "rtl" : "ltr";
    const left = side(x, w);
    c.fillText(str, align === "center" ? left + w / 2 : (align === "start") === !rtl ? left : left + w, y, w);
  };
  const box = (x, y, w, h, { fill, line, width = 1.5, dash } = {}) => {
    const left = side(x, w);
    if (fill) { c.fillStyle = fill; c.fillRect(left, y, w, h); }
    if (line) { c.save(); c.strokeStyle = line; c.lineWidth = width; if (dash) c.setLineDash(dash); c.strokeRect(left, y, w, h); c.restore(); }
  };
  const picture = (cx, cy, maxW, maxH, alpha = 1) => {
    if (!logo) return;
    const k = Math.min(maxW / logo.width, maxH / logo.height);
    c.save(); c.globalAlpha = alpha; c.drawImage(logo, cx - logo.width * k / 2, cy - logo.height * k / 2, logo.width * k, logo.height * k); c.restore();
  };
  const finish = () => {
    if (guest || practiceDirty()) {
      c.save(); c.translate(W / 2, H / 2); c.rotate(-0.5); c.font = "700 150px " + family; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#b4423c2e";
      c.fillText(guest ? "نمونہ SAMPLE" : t("practiceTag"), 0, 0); c.restore();
    }
    return canvas;
  };
  return { c, W, H, rtl, arabic, text, box, picture, finish };
}

async function admissionPage(r, x, setup) {
  const p = await paper(1240, 1754), { c, W, H, text, box, picture } = p, M = 80, inner = W - 2 * M;
  const { navy, brand } = CONFIG.colors;
  c.strokeStyle = navy; c.lineWidth = 4; c.strokeRect(30, 30, W - 60, H - 60);
  c.strokeStyle = GOLD; c.lineWidth = 1.5; c.strokeRect(42, 42, W - 84, H - 84);
  picture(W / 2, 600 + 250, 620, 620, .045);

  picture(W / 2, 130, 260, 120);
  text(instituteName(), M, inner, 232, 46, { bold: true, color: navy, align: "center" });
  text(SCHOOL[lang].address, M, inner, 292, 17, { color: "#5d6b7e", align: "center" });
  box(M, 322, inner, 66, { fill: navy });
  text(t("admissionForm"), M, inner, 355, 30, { bold: true, color: "#fff", align: "center" });

  // Registration details beside the space for a photograph.
  const cell = (x0, y, w, label, value, lw = 230) => {
    box(x0, y, lw, 56, { fill: "#f1f3f6", line: "#b9c0ca" });
    box(x0 + lw, y, w - lw, 56, { line: "#b9c0ca" });
    text(label, x0 + 14, lw - 28, y + 28, 19, { color: "#5d6b7e" });
    text(value || "", x0 + lw + 16, w - lw - 32, y + 28, 22, { bold: true });
  };
  const top = 420;
  [[t("student_no"), ltr(r.student_no)], [t("admission_date"), r.admission_date ? day(r.admission_date) : ""], [t("class_id"), x.classes[r.class_id]], [t("status"), t(stateOf(r))]]
    .forEach(([label, value], i) => cell(M, top + i * 56, inner - 250, label, value));
  box(M + inner - 220, top, 220, 260, { line: "#8a93a0", width: 2, dash: [10, 8] });
  text(t("photo"), M + inner - 220, 220, top + 130, 22, { color: "#8a93a0", align: "center" });

  let y = 710;
  const section = title => {
    box(M, y, 10, 44, { fill: brand });
    text(title, M + 24, inner - 24, y + 22, 25, { bold: true, color: navy });
    y += 56;
  };
  const rows_ = list => { for (const [label, value] of list) { cell(M, y, inner, label, value, 300); y += 56; } y += 22; };
  section(t("personal"));
  rows_([[t("name"), r.name], [t("gender"), genderName(r)], [t("father_name"), r.father_name], [t("date_of_birth"), r.date_of_birth ? day(r.date_of_birth) : ""], [t("address"), r.address]]);
  section(t("guardian"));
  rows_([[t("guardian_name"), r.guardian_name], ...(seesPhones() ? [[t("guardian_phone"), r.guardian_phone && ltr(r.guardian_phone)]] : [])]);
  if (setup) {
    section(t("feeDetails"));
    rows_([[t("admissionFee"), feeText(setup, r, "admission")], [t("monthlyFee"), feeText(setup, r, "tuition")]]);
  }

  // The declaration and signatures sit at the foot of the page.
  box(M, 1440, inner, 100, { fill: "#f7f8fa", line: "#b9c0ca" });
  text(t("declaration1"), M + 20, inner - 40, 1472, 19, { align: "center" });
  text(t("declaration2"), M + 20, inner - 40, 1512, 19, { align: "center" });
  [["guardianSign", M], ["headSign", M + inner - 300]].forEach(([key, x0]) => {
    box(x0, 1640, 300, 2, { fill: "#2b2c2e" });
    text(t(key), x0, 300, 1668, 18, { color: "#5d6b7e", align: "center" });
  });
  box(M + (inner - 220) / 2, 1570, 220, 110, { line: "#8a93a0", dash: [9, 7] });
  text(t("stampHere"), M + (inner - 220) / 2, 220, 1625, 20, { color: "#8a93a0", align: "center" });
  return p.finish();
}

const gradeFor = percent => percent >= 80 ? "A+" : percent >= 70 ? "A" : percent >= 60 ? "B" : percent >= 50 ? "C" : percent >= 40 ? "D" : "";

async function certificatePage(r, d) {
  const p = await paper(1754, 1240), { c, W, H, rtl, arabic, text, box, picture } = p;
  const { navy, brand } = CONFIG.colors;
  c.fillStyle = "#fdfbf5"; c.fillRect(0, 0, W, H);
  c.strokeStyle = navy; c.lineWidth = 16; c.strokeRect(34, 34, W - 68, H - 68);
  c.strokeStyle = GOLD; c.lineWidth = 5; c.strokeRect(56, 56, W - 112, H - 112);
  c.lineWidth = 1.5; c.strokeRect(68, 68, W - 136, H - 136);
  // Corner ornaments.
  for (const [cx, cy] of [[68, 68], [W - 68, 68], [68, H - 68], [W - 68, H - 68]]) {
    c.save(); c.translate(cx, cy);
    for (const [size, fill] of [[34, navy], [24, GOLD], [11, "#fdfbf5"]]) {
      c.fillStyle = fill; c.fillRect(-size, -size, 2 * size, 2 * size);
      c.rotate(Math.PI / 4); c.fillRect(-size, -size, 2 * size, 2 * size); c.rotate(-Math.PI / 4);
    }
    c.restore();
  }
  picture(W / 2, 650, 700, 560, .05);

  c.font = "400 34px " + arabic; c.fillStyle = "#4a4c50"; c.textAlign = "center"; c.textBaseline = "middle"; c.direction = "rtl";
  c.fillText("بِسْمِ اللّٰہِ الرَّحْمٰنِ الرَّحِیْمِ", W / 2, 118);
  picture(W / 2, 205, 240, 110);
  text(instituteName(), 150, W - 300, 310, 48, { bold: true, color: navy, align: "center" });
  text(t("certTitle"), 150, W - 300, 405, 62, { bold: true, color: brand, align: "center" });
  c.fillStyle = GOLD; c.fillRect(W / 2 - 220, 462, 440, 3);
  text(t("certGiven"), 150, W - 300, 505, 26, { color: "#5d6b7e", align: "center" });
  text(r.name, 250, W - 500, 590, 58, { bold: true, color: navy, align: "center" });
  c.fillStyle = "#c9b98c"; c.fillRect(W / 2 - 380, 640, 760, 2);
  text([r.father_name && parentLabel(r) + (r.gender ? " " : ": ") + r.father_name, t("student_no") + ": " + ltr(r.student_no)].filter(Boolean).join("    •    "), 150, W - 300, 678, 24, { color: "#4a4c50", align: "center" });
  text(t("certDid"), 150, W - 300, 735, 27, { align: "center" });
  text("« " + d.course_name + " »", 200, W - 400, 798, 38, { bold: true, color: brand, align: "center" });
  const period = [d.from_date && day(d.from_date), d.to_date && day(d.to_date)].filter(Boolean).join(" " + t("to") + " ");
  if (period) text(t("duration") + ": " + period, 150, W - 300, 852, 22, { color: "#5d6b7e", align: "center" });

  const figures = [["obtained", ltr(d.obtained + " / " + d.total)], ["percentage", ltr(d.percent + "%")], ["grade", ltr(d.grade)]];
  figures.forEach(([key, value], i) => {
    const w = 300, x0 = W / 2 - 480 + i * 330;
    box(x0, 892, w, 116, { fill: "#fff", line: GOLD, width: 2.5 });
    box(x0, 892, w, 42, { fill: navy });
    text(t(key), x0, w, 913, 19, { color: "#fff", align: "center" });
    text(value, x0, w, 972, 36, { bold: true, color: navy, align: "center" });
  });

  [["teacherSign", 170], ["headSign", W - 170 - 380]].forEach(([key, x0]) => {
    box(x0, 1095, 380, 2, { fill: "#2b2c2e" });
    text(t(key), x0, 380, 1124, 20, { color: "#4a4c50", align: "center" });
  });
  c.save(); c.strokeStyle = GOLD; c.lineWidth = 2; c.setLineDash([9, 7]); c.beginPath(); c.arc(W / 2, 1085, 62, 0, 2 * Math.PI); c.stroke(); c.restore();
  text(t("stampHere"), W / 2 - 60, 120, 1085, 19, { color: "#8a93a0", align: "center" });
  text(t("certNo") + ": " + ltr(d.number) + "    •    " + t("issued") + ": " + day(today()), 300, W - 600, 1165, 17, { color: "#5d6b7e", align: "center" });
  return p.finish();
}

const admissionButton = (r, x, setup) => btn(t("admissionForm"), "primary", async e => {
  const b = e.currentTarget; b.disabled = true;
  try {
    toast(t("preparing"));
    saveBlob(toPdf({ pages: [await admissionPage(r, x, setup)], landscape: false }), "admission " + r.student_no);
  } catch (err) { toast(t("pdfError")); } finally { b.disabled = false; }
}, "download");

// Head Admin: enter the course result, then the certificate downloads.
async function certificateForm(box, r, x) {
  const tests = await rows("test_marks", "date", false, { eq: { student_id: r.id } }).catch(() => []);
  const sum = key => tests.reduce((n, m) => n + Number(m[key]), 0);
  let made = false;
  const back = () => { go("students", { id: r.id }); if (made) toast(t("downloaded")); };
  box.append(card(t("courseCertificate") + " — " + r.name, h("p", { textContent: t("certHint") })));
  formView(box, [["details", [["course_name", "text", true], ["from_date", "date"], ["to_date", "date", true], ["obtained", "number", true], ["total", "number", true], ["grade", "text"]]]],
    { course_name: x.classes[r.class_id] || "", from_date: r.admission_date || "", to_date: today(), obtained: tests.length ? sum("obtained") : "", total: tests.length ? sum("total") : "" },
    async d => {
      if (!d.course_name || !(d.total > 0) || !(d.obtained >= 0 && d.obtained <= d.total)) return { message: "badMarks" };
      const percent = Math.round(d.obtained / d.total * 1000) / 10;
      const grade = d.grade || gradeFor(percent);
      if (!grade) return { message: "failGrade" };
      const data = { ...d, percent, grade, number: "CERT-" + r.student_no + "-" + d.to_date.slice(0, 4) };
      saveBlob(toPdf({ pages: [await certificatePage(r, data)], landscape: true }), "certificate " + r.student_no);
      made = true;
    }, back);
  box.querySelector("button[type=submit] span").textContent = t("makeCertificate");
}
