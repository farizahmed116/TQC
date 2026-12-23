// Monthly fee challan: one A4 page per student, parents' copy and office copy in two columns.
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
  // A4 lying down: two columns side by side, parents' copy first in reading order.
  const W = 1754, H = 1240, COL = W / 2, M = 40, inner = COL - 2 * M;
  // One canvas is reused, so a long list does not fill the phone's memory.
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext("2d"), pages = [];
  let x0 = 0;
  const left = (s, w) => x0 + (rtl ? COL - M - s - w : M + s);
  const write = (str, s, w, mid, size, { bold, color = "#2b2c2e", align = "start" } = {}) => {
    let px = rtl ? size * 1.22 : size;
    const font = () => c.font = (bold ? "700 " : "400 ") + px + "px " + family;
    font();
    while (c.measureText(str).width > w && px > 11) { px--; font(); }
    c.fillStyle = color; c.direction = rtl ? "rtl" : "ltr"; c.textBaseline = "middle"; c.textAlign = align;
    const x = left(s, w);
    c.fillText(str, align === "center" ? x + w / 2 : (align === "start") === !rtl ? x : x + w, mid, w);
  };
  // One row of a ruled table: cells are [text, width, options].
  const row = (y, h, cells) => {
    let s = 0;
    for (const [text, w, o = {}] of cells) {
      const x = left(s, w);
      if (o.fill) { c.fillStyle = o.fill; c.fillRect(x, y, w, h); }
      c.strokeStyle = "#b9c0ca"; c.lineWidth = 1.2; c.strokeRect(x, y, w, h);
      if (text) write(text, s + 12, w - 24, y + h / 2, o.size || 18, o);
      s += w;
    }
    return y + h;
  };
  const band = (y, h, fill, s = 0, w = inner) => { c.fillStyle = fill; c.fillRect(left(s, w), y, w, h); };

  const column = (e, at, copy, issued) => {
    x0 = at;
    const { navy, brand, accent } = CONFIG.colors;
    // A double frame around each copy.
    c.strokeStyle = navy; c.lineWidth = 3; c.strokeRect(at + 18, 18, COL - 36, H - 36);
    c.lineWidth = 1; c.strokeRect(at + 25, 25, COL - 50, H - 50);
    if (logo) {
      // A faint logo behind the figures.
      const mw = 430, mh = mw * logo.height / logo.width;
      c.save(); c.globalAlpha = .05; c.drawImage(logo, at + (COL - mw) / 2, 560 - mh / 2, mw, mh); c.restore();
      const lw = Math.min(150, 82 * logo.width / logo.height), lh = lw * logo.height / logo.width;
      c.drawImage(logo, left(0, lw), 86 - lh / 2, lw, lh);
    }
    write(billName(), 0, inner, 86, 42, { bold: true, color: navy, align: "center" });
    band(144, 5, brand);
    band(160, 52, navy);
    write(t("challanTitle") + " — " + monthName(month), 16, inner - 260, 186, 23, { bold: true, color: "#fff" });
    band(169, 34, "#fff", inner - 214, 200);
    write(t(copy), inner - 208, 188, 187, 18, { bold: true, color: brand, align: "center" });

    const label = { color: "#5d6b7e", size: 16, fill: "#f1f3f6" }, value = { bold: true }, half_ = inner / 2;
    const two = (y, a, av, b, bv, bo = value) => row(y, 44, [[t(a), 150, label], [av || "—", half_ - 150, value], [t(b), 150, label], [bv || "—", half_ - 150, bo]]);
    let y = 226;
    y = two(y, "challanNo", ltr(e.no), "student_no", ltr(e.s.student_no));
    y = row(y, 44, [[t("student"), 150, label], [e.s.name, inner - 150, { bold: true, size: 20 }]]);
    y = row(y, 44, [[t("father_name"), 150, label], [e.s.father_name || "—", inner - 150, value]]);
    y = two(y, "class_id", e.cls, "month", monthName(month));
    y = two(y, "issued", day(issued), "due_date", day(dueDay(month)), { bold: true, color: brand });

    y += 14;
    const widths = [64, inner - 264, 200], head = { bold: true, color: "#fff", fill: navy };
    y = row(y, 42, [["#", widths[0], { ...head, align: "center" }], [t("description"), widths[1], head], [t("amount"), widths[2], { ...head, align: "end" }]]);
    const line = (no, text, amount) => y = row(y, 44, [[no, widths[0], { align: "center" }], [text, widths[1]], [amount, widths[2], { bold: true, align: "end" }]]);
    const shown = e.now.length > 3 ? [{ title: e.now.map(feeTitle).join(rtl ? "، " : ", "), sum: e.now.reduce((n, i) => n + balance(i), 0) }]
      : e.now.map(i => ({ title: feeTitle(i), sum: balance(i) }));
    shown.forEach((r, i) => line(String(i + 1), r.title + " — " + monthName(month), num(r.sum)));
    const months = [...new Set(e.old.map(i => i.month.slice(0, 7)))];
    const range = !months.length ? "" : " (" + (months.length > 2 ? monthName(months[0]) + " – " + monthName(months[months.length - 1]) : months.map(monthName).join(rtl ? "، " : ", ")) + ")";
    line(String(shown.length + 1), t("arrears") + range, num(e.arrears));
    y = row(y, 58, [[t("totalDue"), inner - 250, { bold: true, size: 24, color: accent, fill: navy }], [num(e.total), 250, { bold: true, size: 28, color: "#fff", fill: brand, align: "end" }]]);

    // Filled in by hand at the office; these sit at a fixed height on every page.
    band(756, 36, "#e7eaef");
    write(t("officeUse"), 14, inner - 28, 774, 18, { bold: true, color: navy });
    y = row(792, 40, [[t("method"), 170, label], ["", inner - 170]]);
    ["cash", "bank", "online"].forEach((key, i) => {
      const s = 190 + i * 200;
      c.strokeStyle = navy; c.lineWidth = 2; c.strokeRect(left(s, 20), 802, 20, 20);
      write(t(key), s + 32, 150, 812, 18);
    });
    y = row(y, 40, [[t("received"), 170, label], ["", half_ - 170], [t("paid_on"), 150, label], ["", half_ - 150]]);
    y = row(y, 40, [[t("balance"), 170, label], ["", half_ - 170], [t("receipt_no"), 150, label], ["", half_ - 150]]);
    row(y, 40, [[t("receiverName"), 260, label], ["", inner - 260]]);

    c.strokeStyle = "#b9c0ca"; c.lineWidth = 1.2; c.strokeRect(left(0, inner), 962, inner, 124);
    write(t("instructions"), 14, inner - 28, 982, 18, { bold: true, color: brand });
    [t("note1") + " " + day(dueDay(month)), t("note2"), t("note3")].forEach((text, i) => write("•  " + text, 14, inner - 28, 1013 + i * 28, 16));

    // Only the office stamp goes here; nobody signs.
    c.save(); c.strokeStyle = "#8a93a0"; c.lineWidth = 2; c.setLineDash([9, 7]);
    c.strokeRect(left((inner - 320) / 2, 320), 1096, 320, 108); c.restore();
    write(t("stampHere"), (inner - 320) / 2, 320, 1150, 22, { color: "#8a93a0", align: "center" });
  };

  const issued = today();
  for (let n = 0; n < list.length; n++) {
    c.fillStyle = "#fff"; c.fillRect(0, 0, W, H);
    column(list[n], rtl ? COL : 0, "parentCopy", issued);
    column(list[n], rtl ? 0 : COL, "officeCopy", issued);
    // The cutting line.
    c.save(); c.strokeStyle = "#8a93a0"; c.lineWidth = 2; c.setLineDash([14, 10]);
    c.beginPath(); c.moveTo(COL, 20); c.lineTo(COL, H - 20); c.stroke(); c.restore();
    c.font = "26px sans-serif"; c.fillStyle = "#8a93a0"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("✂", COL, 18);
    if (guest || practiceDirty()) {
      c.save(); c.translate(W / 2, H / 2); c.rotate(-0.6);
      c.font = "700 150px " + family; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#b4423c2e";
      c.fillText(guest ? "نمونہ SAMPLE" : t("practiceTag"), 0, 0); c.restore();
    }
    const url = canvas.toDataURL("image/jpeg", 0.88);
    pages.push({ width: W, height: H, toDataURL: () => url });
    await new Promise(done => setTimeout(done));
  }
  return { pages, landscape: true };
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

// The whole receipt as a WhatsApp message, so it reaches the parent without choosing a chat.
function paidMessage(s, p) {
  const sum = n => "PKR " + Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
  const line = (key, value) => value ? t(key) + ": " + value : "";
  return [
    "*" + billName() + " — " + t("feeReceipt") + "*", t("waHello"), "",
    line("student", s.name), line("father_name", s.father_name), line("student_no", ltr(s.student_no)), line("class_id", p.cls),
    ...p.lines.flatMap(l => ["", line("challanNo", ltr(l.invoice.invoice_no)), line("receipt_no", ltr(l.receipt)),
      feeTitle(l.invoice) + " — " + monthName(l.invoice.month) + ": " + sum(l.invoice.amount), line("received", sum(l.now))]),
    "", line("paid_on", day(p.date)), line("method", t(p.method)), line("receivedBy", $("who").textContent),
    "*" + t("totalReceived") + ": " + sum(p.amount) + "*", "*" + t("balance") + ": " + sum(p.due) + "*", "",
    p.due > 0 ? t("waPartPaid") : "✅ " + t("waAllPaid"), t("waThanks")
  ].filter((v, i, all) => v || all[i - 1]).join("\n");
}

// Right after a payment: one tap opens the parent's chat with the receipt already written.
// WhatsApp does not let a web page attach a file to a number, so the PDF is a separate, optional step.
function payShare(s) {
  if (!CONFIG.challan || guest || !lastPaid || lastPaid.pupil !== s.id) return null;
  const chat = waButton(s, paidMessage(s, lastPaid));
  if (chat) chat.textContent = t("sendMessage");
  const send = btn(t("sendPdfWa"), chat ? "outline" : "primary", async () => {
    send.disabled = true;
    try { await sharePdf(lastPaid.name, lastPaid.doc()); } finally { send.disabled = false; }
  }, "download");
  const hint = chat ? "shareHint" : seesPhones() ? "noNumber" : "shareHintNoNumber";
  return card(t("sendToParent"), h("p", { textContent: t(hint) }), h("div", { className: "toolbar" }, chat, send));
}
