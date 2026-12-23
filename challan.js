// Monthly fee challan: one A4 page per student, parents' copy on top, office copy below.
// Only schools with CONFIG.challan use it.
const billName = () => CONFIG.receiptName || SCHOOL[lang].name;
const dueDay = month => month + "-" + pad2(CONFIG.challan || 10);
const num = n => ltr("PKR " + Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 }));

// One entry per student who owes something up to the chosen month.
function challanList(students, invoices, month, classes) {
  return students.map(s => {
    const due = invoices.filter(i => i.student_id === s.id && i.month.slice(0, 7) <= month && balance(i) > 0)
      .sort((a, b) => a.month.localeCompare(b.month) || a.id - b.id);
    const now = due.filter(i => i.month.slice(0, 7) === month), old = due.filter(i => i.month.slice(0, 7) < month);
    const sum = list => list.reduce((n, i) => n + balance(i), 0);
    return { s, cls: classes[s.class_id] || "", now, old, arrears: sum(old), total: sum(due), no: due.length ? (now[0] || due[0]).invoice_no : "" };
  }).filter(c => c.total > 0).sort((a, b) => a.cls.localeCompare(b.cls) || a.s.name.localeCompare(b.s.name));
}

async function drawChallans(list, month) {
  const rtl = lang === "ur", family = PDF_FONTS[lang];
  await Promise.allSettled([document.fonts.load("24px " + family, rtl ? "ابجد" : "abc"), document.fonts.load("700 24px " + family, rtl ? "ابجد" : "abc")]);
  const logo = await loadImage("logo.png?v=2.4.0");
  const W = 1240, H = 1754, HALF = H / 2, M = 60, inner = W - 2 * M;
  // One canvas is reused, so a long list does not fill the phone's memory.
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext("2d"), pages = [];
  const left = (s, w) => rtl ? W - M - s - w : M + s;
  const write = (str, s, w, mid, size, { bold, color = "#2b2c2e", align = "start" } = {}) => {
    let px = rtl ? size * 1.22 : size;
    const font = () => c.font = (bold ? "700 " : "400 ") + px + "px " + family;
    font();
    while (c.measureText(str).width > w && px > 11) { px--; font(); }
    c.fillStyle = color; c.direction = rtl ? "rtl" : "ltr"; c.textBaseline = "middle"; c.textAlign = align;
    const x = left(s, w);
    c.fillText(str, align === "center" ? x + w / 2 : (align === "start") === !rtl ? x : x + w, mid, w);
  };
  const rule = (y, color = "#dfe4ea") => { c.fillStyle = color; c.fillRect(M, y, inner, 1); };

  const half = (e, top, copy) => {
    write(billName(), 170, inner - 460, top + 55, 34, { bold: true, color: CONFIG.colors.navy });
    write(SCHOOL[lang].address, 170, inner - 170, top + 103, 16, { color: "#5d6b7e" });
    if (logo) {
      const lw = Math.min(150, 90 * logo.width / logo.height), lh = lw * logo.height / logo.width;
      c.drawImage(logo, left(0, lw), top + 72 - lh / 2, lw, lh);
    }
    c.fillStyle = CONFIG.colors.navy; c.fillRect(left(inner - 270, 270), top + 30, 270, 50);
    write(t(copy), inner - 270, 270, top + 55, 21, { bold: true, color: "#fff", align: "center" });
    c.fillStyle = CONFIG.colors.brand; c.fillRect(M, top + 130, inner, 4);
    write(t("challanTitle") + " — " + monthName(month), 0, inner, top + 165, 25, { bold: true, color: CONFIG.colors.brand, align: "center" });
    const pair = (col, row, label, value) => {
      const s = col * (inner / 2 + 10), y = top + 212 + row * 44;
      write(label, s, 180, y, 18, { color: "#5d6b7e" });
      write(value || "—", s + 185, inner / 2 - 195, y, 20, { bold: true });
    };
    pair(0, 0, t("challanNo"), ltr(e.no)); pair(1, 0, t("due_date"), day(dueDay(month)));
    pair(0, 1, t("student"), e.s.name); pair(1, 1, t("father_name"), e.s.father_name);
    pair(0, 2, t("class_id"), e.cls); pair(1, 2, t("student_no"), ltr(e.s.student_no));

    let y = top + 350;
    const line = (label, value, shade) => {
      if (shade) { c.fillStyle = "#f5f7fa"; c.fillRect(M, y, inner, 46); }
      write(label, 16, inner - 340, y + 23, 19);
      write(value, inner - 300, 284, y + 23, 20, { bold: true, align: "end" });
      y += 46; rule(y);
    };
    const shown = e.now.length > 3 ? [{ title: e.now.map(feeTitle).join("، "), sum: e.now.reduce((n, i) => n + balance(i), 0) }]
      : e.now.map(i => ({ title: feeTitle(i), sum: balance(i) }));
    shown.forEach((r, i) => line(r.title + " — " + monthName(month), num(r.sum), i % 2 === 0));
    const months = [...new Set(e.old.map(i => i.month.slice(0, 7)))];
    const range = !months.length ? "" : " (" + (months.length > 3 ? monthName(months[0]) + " – " + monthName(months[months.length - 1]) : months.map(monthName).join(rtl ? "، " : ", ")) + ")";
    line(t("arrears") + range, num(e.arrears), shown.length % 2 === 0);
    y += 10;
    c.fillStyle = CONFIG.colors.navy; c.fillRect(M, y, inner, 58);
    write(t("totalDue"), 20, 420, y + 29, 24, { color: CONFIG.colors.accent });
    write(num(e.total), inner - 340, 320, y + 29, 28, { bold: true, color: "#fff", align: "end" });

    // Filled in by hand at the office; the blanks sit at a fixed height on every page.
    const by = top + 700;
    [["received", 0], ["paid_on", 1], ["balance", 2]].forEach(([key, i]) => {
      const w = inner / 3 - 20, s = i * (inner / 3 + 10);
      write(t(key) + ":", s, w, by, 18, { color: "#5d6b7e" });
      c.fillStyle = "#2b2c2e"; c.fillRect(left(s, w), by + 34, w, 1);
    });
    [["guardian", 0], ["officeSign", inner - 340]].forEach(([key, s]) => {
      c.fillStyle = "#2b2c2e"; c.fillRect(left(s, 340), top + 802, 340, 2);
      write(t(key), s, 340, top + 825, 17, { color: "#5d6b7e", align: "center" });
    });
    write(t("payBy") + " " + day(dueDay(month)), 360, inner - 720, top + 825, 17, { bold: true, color: CONFIG.colors.brand, align: "center" });
  };

  for (let n = 0; n < list.length; n++) {
    c.fillStyle = "#fff"; c.fillRect(0, 0, W, H);
    half(list[n], 0, "parentCopy");
    half(list[n], HALF, "officeCopy");
    // The cutting line.
    c.save(); c.strokeStyle = "#8a93a0"; c.lineWidth = 2; c.setLineDash([14, 10]);
    c.beginPath(); c.moveTo(20, HALF); c.lineTo(W - 20, HALF); c.stroke(); c.restore();
    c.font = "26px sans-serif"; c.fillStyle = "#8a93a0"; c.textAlign = "left"; c.textBaseline = "middle"; c.fillText("✂", 24, HALF);
    if (guest || practiceDirty()) {
      c.save(); c.translate(W / 2, H / 2); c.rotate(-0.6);
      c.font = "700 150px " + family; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#b4423c2e";
      c.fillText(guest ? "نمونہ SAMPLE" : t("practiceTag"), 0, 0); c.restore();
    }
    const url = canvas.toDataURL("image/jpeg", 0.88);
    pages.push({ width: W, height: H, toDataURL: () => url });
    await new Promise(done => setTimeout(done));
  }
  return { pages, landscape: false };
}

function challanButton(students, classes, month, cls) {
  const b = btn(t("printChallans"), "primary", async () => {
    b.disabled = true;
    try {
      const mine = students.filter(s => !cls || String(s.class_id) === cls);
      const invoices = await rows("fee_invoices", "id");
      const ids = new Set(mine.map(s => s.id));
      if (!invoices.some(i => ids.has(i.student_id) && i.month.slice(0, 7) === month)) return toast(t("issueFirst"));
      const list = challanList(mine, invoices, month, classes);
      if (!list.length) return toast(t("noDues"));
      toast(t("preparing"));
      saveBlob(toPdf(await drawChallans(list, month)), "challans " + month + (cls ? " " + classes[cls] : ""));
    } catch (e) {
      toast(t("pdfError"));
    } finally {
      b.disabled = false;
    }
  }, "download");
  return b;
}
