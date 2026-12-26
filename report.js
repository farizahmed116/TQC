// Makes real PDF files in the browser. Each page is drawn on a canvas, so the browser
// joins Urdu letters and lays out right-to-left text itself. No outside library.
const PDF_FONTS = { en: 'Inter, "Noto Naskh Arabic", sans-serif', ur: '"Jameel Noori Nastaleeq", "Noto Naskh Arabic", serif' };

// Numbers, ids and phones keep their own left-to-right order inside Urdu text.
const ltr = v => "\u2066" + v + "\u2069";

function loadImage(src) {
  return new Promise(done => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = src; });
}

// blocks: {type:"pairs",title,items:[[label,value]]} | {type:"table",title,columns:[[label,width]],rows} |
//         {type:"totals",items} | {type:"sign",labels}
async function drawPages({ title, subtitle, blocks, landscape, sample, stamp, org, showAddress, paper }) {
  const rtl = lang === "ur", family = PDF_FONTS[lang];
  await Promise.allSettled([document.fonts.load("24px " + family, rtl ? "ابجد" : "abc"), document.fonts.load("700 24px " + family, rtl ? "ابجد" : "abc")]);
  const logo = await loadImage("logo.png?v=2.4.0");
  const W = landscape ? 1754 : 1240, H = landscape ? 1240 : 1754, M = 70, inner = W - 2 * M;
  const pages = [];
  let c, y;

  const font = (size, bold) => { c.font = (bold ? "700 " : "400 ") + (rtl ? size * 1.22 : size + 1) + "px " + family; };
  const lineH = size => Math.round(size * (rtl ? 2 : 1.45));
  // s is the distance from the side where reading starts.
  const left = (s, w) => rtl ? W - M - s - w : M + s;
  const write = (str, s, w, top, size, { bold, color = "#2b2c2e", align = "start" } = {}) => {
    font(size, bold);
    // A test paper is printed in black ink only.
    c.fillStyle = paper && color !== "#fff" ? "#000" : color;
    c.direction = rtl ? "rtl" : "ltr";
    c.textBaseline = "middle";
    const x = left(s, w);
    c.textAlign = align;
    const at = align === "center" ? x + w / 2 : (align === "start") === !rtl ? x : x + w;
    c.fillText(str, at, top + lineH(size) / 2);
  };
  const wrap = (str, w, size, bold) => {
    font(size, bold);
    const out = [];
    let line = "";
    for (const word of String(str).split(/\s+/)) {
      const next = line ? line + " " + word : word;
      if (c.measureText(next).width <= w) { line = next; continue; }
      if (line) out.push(line);
      line = word;
      // A single word wider than the cell is broken.
      while (c.measureText(line).width > w && line.length > 1) {
        let n = line.length - 1;
        while (n > 1 && c.measureText(line.slice(0, n)).width > w) n--;
        out.push(line.slice(0, n)); line = line.slice(n);
      }
    }
    out.push(line);
    return out;
  };

  const newPage = () => {
    const canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    c = canvas.getContext("2d");
    pages.push(canvas);
    c.fillStyle = "#fff"; c.fillRect(0, 0, W, H);
    if (paper) return paperHead();
    c.fillStyle = CONFIG.colors.brand; c.fillRect(0, 150, W, 6);
    if (logo) {
      const lw = Math.min(250, 130 * logo.width / logo.height), lh = lw * logo.height / logo.width;
      c.drawImage(logo, left(0, lw), (150 - lh) / 2, lw, lh);
    }
    if (CONFIG.receiptName) {
      // Logo at the side, the institute's name on its own in the middle, the document title below.
      write(CONFIG.receiptName, 0, inner, 34, 36, { bold: true, color: CONFIG.colors.navy, align: "center" });
      // TQC prints its address on the admission form only.
      if (showAddress) write(SCHOOL[lang].address, 0, inner, 108, 15, { color: "#5d6b7e", align: "center" });
      y = 170;
      write(title, 0, inner, y, 28, { bold: true, color: CONFIG.colors.brand, align: "center" });
      y += lineH(28) + 4;
    } else {
      write(title, inner - 640, 640, 40, 32, { bold: true, color: CONFIG.colors.navy, align: "end" });
      write(org || SCHOOL[lang].name, inner - 640, 640, 84, 20, { bold: true, color: CONFIG.colors.brand, align: "end" });
      wrap(SCHOOL[lang].address, 640, 15).slice(0, 2).forEach((line, i) => write(line, inner - 640, 640, 112 + i * (rtl ? 26 : 20), 15, { color: "#5d6b7e", align: "end" }));
      y = 185;
    }
    if (subtitle) { write(subtitle, 0, inner, y, 21, { color: "#5d6b7e" }); y += lineH(21) + 12; }
  };
  const box = (s, w, top, h, line = 2) => { c.strokeStyle = "#000"; c.lineWidth = line; c.strokeRect(left(s, w), top, w, h); };
  const rule = (s, w, top, h = 2) => { c.fillStyle = "#000"; c.fillRect(left(s, w), top, w, h); };
  // The top of a test paper: a double frame, a grey logo, and a box of details; names go on page one.
  const paperHead = () => {
    c.strokeStyle = "#000"; c.lineWidth = 4; c.strokeRect(34, 34, W - 68, H - 68);
    c.lineWidth = 1; c.strokeRect(44, 44, W - 88, H - 88);
    y = 66;
    if (pages.length > 1) { write(title + "  •  " + paper.subject, 0, inner, y, 20, { bold: true, align: "center" }); y += lineH(20) + 8; rule(0, inner, y); y += 18; return; }
    if (logo) {
      const lw = Math.min(190, 100 * logo.width / logo.height), lh = lw * logo.height / logo.width;
      const grey = document.createElement("canvas"); grey.width = logo.width; grey.height = logo.height;
      const g = grey.getContext("2d"); g.drawImage(logo, 0, 0);
      const d = g.getImageData(0, 0, grey.width, grey.height), p = d.data;
      for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = Math.round((.3 * p[i] + .59 * p[i + 1] + .11 * p[i + 2]) * .55);
      g.putImageData(d, 0, 0);
      c.drawImage(grey, left(0, lw), y + 4, lw, lh);
    }
    write(CONFIG.receiptName || SCHOOL[lang].name, 200, inner - 400, y, 36, { bold: true, align: "center" });
    y += lineH(36);
    write(title, 200, inner - 400, y, 26, { bold: true, align: "center" });
    y += lineH(26) + 14;
    const cells = [[t("class_id"), paper.cls], [t("subject_id"), paper.subject], [t("totalMarks"), String(paper.total)], [t("paperTime"), paper.time || "—"]];
    const cw = inner / cells.length, ch = lineH(17) + lineH(22) + 14;
    cells.forEach(([label, value], i) => {
      box(i * cw, cw, y, ch);
      write(label, i * cw, cw, y + 4, 17, { align: "center" });
      write(value, i * cw, cw, y + 6 + lineH(17), 22, { bold: true, align: "center" });
    });
    y += ch + 18;
    [[t("name"), 0, inner * .5], [t("rollNo"), inner * .52, inner * .22], [t("date"), inner * .76, inner * .24]].forEach(([label, s, w]) => {
      font(21); const used = c.measureText(label + ":").width + 14;
      write(label + ":", s, w, y, 21); rule(s + used, w - used, y + lineH(21) - 8);
    });
    y += lineH(21) + 14; rule(0, inner, y, 3); y += 20;
  };
  const room = h => { if (y + h > H - 100) { newPage(); return true; } return false; };
  const heading = text => {
    if (!text) return;
    room(lineH(24) + 90);
    write(text, 0, inner, y, 24, { bold: true, color: CONFIG.colors.navy });
    y += lineH(24) + 6;
  };

  newPage();
  for (const b of blocks) {
    if (b.type === "break") { newPage(); continue; }
    if (b.type === "section" && paper && b.signs) {
      room(lineH(24) + 120);
      let s = 0;
      for (const part of b.signs) {
        font(23, true);
        if (part !== "tick" && part !== "cross") { const w = c.measureText(part).width; write(part, s, w, y, 23, { bold: true }); s += w + 8; continue; }
        const x = left(s, 28), mid = y + lineH(23) / 2;
        c.strokeStyle = "#000"; c.lineWidth = 4; c.lineCap = "round"; c.beginPath();
        if (part === "tick") { c.moveTo(x + 2, mid + 1); c.lineTo(x + 10, mid + 11); c.lineTo(x + 27, mid - 12); }
        else { c.moveTo(x + 4, mid - 10); c.lineTo(x + 24, mid + 10); c.moveTo(x + 24, mid - 10); c.lineTo(x + 4, mid + 10); }
        c.stroke(); c.lineCap = "butt";
        s += 36;
      }
      box(inner - 110, 110, y + 2, lineH(24) - 4);
      write(String(b.marks), inner - 110, 110, y, 22, { bold: true, align: "center" });
      y += lineH(24) + 4; rule(0, inner, y, 2); y += 10;
    } else if (b.type === "section" && paper) {
      room(lineH(24) + 120);
      write(b.text, 0, inner - 130, y, 24, { bold: true });
      box(inner - 110, 110, y + 2, lineH(24) - 4);
      write(String(b.marks), inner - 110, 110, y, 22, { bold: true, align: "center" });
      y += lineH(24) + 4; rule(0, inner, y, 2); y += 10;
    } else if (b.type === "section") {
      room(lineH(24) + 120);
      c.fillStyle = "#f1ede8"; c.fillRect(M, y, inner, lineH(24) + 10);
      write(b.text, 14, inner - 200, y + 5, 24, { bold: true });
      write("(" + b.marks + ")", inner - 130, 116, y + 5, 22, { bold: true, align: "end" });
      y += lineH(24) + 14;
    }
    if (b.type === "question") {
      const bracket = b.kind === "tf", width = inner - (bracket ? 270 : 130);
      const lines = wrap(b.n + ".  " + b.text, width, 23);
      const extra = b.kind === "qa" ? b.lines * 52 : b.kind === "mcq" ? Math.ceil(b.options.length / 2) * lineH(21) : 0;
      room(lines.length * lineH(23) + extra + 10);
      write("[" + b.marks + "]", inner - 90, 90, y, 21, { align: "end", color: "#5d6b7e" });
      lines.forEach((l, i) => write(l, 0, width, y + i * lineH(23), 23));
      // An empty bracket for the tick or the cross.
      if (bracket) { write("(", inner - 240, 20, y, 30, { align: "center" }); write(")", inner - 130, 20, y, 30, { align: "center" }); }
      y += lines.length * lineH(23);
      if (b.kind === "mcq") {
        b.options.forEach((o, i) => {
          const s = 50 + (i % 2) * (inner / 2), top = y + Math.floor(i / 2) * lineH(21);
          c.strokeStyle = "#2b2c2e"; c.lineWidth = 2; c.beginPath(); c.arc(left(s + 12, 0), top + lineH(21) / 2, 11, 0, 7); c.stroke();
          write(o, s + 36, inner / 2 - 100, top, 21);
        });
        y += Math.ceil(b.options.length / 2) * lineH(21);
      }
      if (b.kind === "qa") for (let i = 0; i < b.lines; i++) { y += 52; c.fillStyle = paper ? "#777" : "#c9c4bd"; c.fillRect(left(30, inner - 30), y, inner - 30, 1.5); }
      y -= 8;
    }
    if (b.type === "marked") {
      room(150); y += 40;
      box(0, 380, y, 90, 3); write(t("gotMarks") + ":", 16, 250, y + 24, 22, { bold: true });
      rule(inner - 340, 340, y + 70); write(t("teacherSign"), inner - 340, 340, y + 76, 18, { align: "center" });
      y += 100;
    }
    if (b.type === "pairs") {
      heading(b.title);
      for (const [label, value] of b.items) {
        const lines = wrap(value || "—", inner - 340, 21);
        const h = lines.length * lineH(21) + 12;
        room(h);
        write(label, 12, 300, y + 6, 21, { color: "#5d6b7e" });
        lines.forEach((l, i) => write(l, 340, inner - 340, y + 6 + i * lineH(21), 21, { bold: true }));
        y += h;
        c.fillStyle = "#e8edf2"; c.fillRect(M, y - 1, inner, 1);
      }
    }
    if (b.type === "table") {
      heading(b.title);
      const sum = b.columns.reduce((n, col) => n + col[1], 0);
      const widths = b.columns.map(col => col[1] / sum * inner);
      const n = b.columns.length, size = n > 11 ? 13 : n > 7 ? 15 : 18, pad = n > 7 ? 4 : 8;
      const row = (cells, head, shade) => {
        const lines = cells.map((v, i) => wrap(v === 0 ? "0" : v || "—", widths[i] - 2 * pad, size, head));
        const h = Math.max(...lines.map(l => l.length)) * lineH(size) + 12;
        if (!head && room(h)) row(b.columns.map(col => col[0]), true);
        if (head) room(h + 80);
        if (head || shade) { c.fillStyle = head ? CONFIG.colors.navy : "#f5f7fa"; c.fillRect(M, y, inner, h); }
        let s = 0;
        lines.forEach((l, i) => {
          l.forEach((text, n) => write(text, s + pad, widths[i] - 2 * pad, y + 6 + n * lineH(size), size, { bold: head, color: head ? "#fff" : "#2b2c2e" }));
          s += widths[i];
        });
        y += h;
        c.fillStyle = "#e8edf2"; c.fillRect(M, y - 1, inner, 1);
      };
      row(b.columns.map(col => col[0]), true);
      b.rows.forEach((cells, i) => row(cells, false, i % 2));
      if (!b.rows.length) { write(t("empty"), 0, inner, y + 10, 20, { align: "center", color: "#5d6b7e" }); y += lineH(20) + 20; }
    }
    if (b.type === "totals") {
      const h = lineH(24) + 20;
      for (const [label, value] of b.items) {
        room(h);
        c.fillStyle = CONFIG.colors.navy; c.fillRect(left(inner - 560, 560), y + 6, 560, h - 4);
        write(label, inner - 540, 250, y + 14, 22, { color: CONFIG.colors.accent });
        write(value, inner - 280, 260, y + 14, 24, { bold: true, color: "#fff", align: "end" });
        y += h + 2;
      }
    }
    if (b.type === "sign") {
      room(170);
      y += 110;
      b.labels.forEach((label, i) => {
        const s = i ? inner - 340 : 0;
        c.fillStyle = "#2b2c2e"; c.fillRect(left(s, 340), y, 340, 2);
        write(label, s, 340, y + 8, 18, { align: "center", color: "#5d6b7e" });
      });
      y += 60;
    }
    // The stamp sits beside the totals, on the side the figures do not use.
    if (b.type === "totals" && stamp) {
      c.save();
      c.translate(left(180, 0), y + 6);
      c.rotate(-0.25);
      c.strokeStyle = c.fillStyle = stamp.color; c.globalAlpha = .85; c.lineWidth = 7;
      c.strokeRect(-150, -60, 300, 120); c.lineWidth = 2; c.strokeRect(-138, -48, 276, 96);
      c.font = "700 " + (rtl ? 50 : 46) + "px " + family; c.textAlign = "center"; c.textBaseline = "middle"; c.direction = rtl ? "rtl" : "ltr";
      c.fillText(stamp.text, 0, 0);
      c.restore();
    }
    y += 22;
  }

  pages.forEach((canvas, i) => {
    c = canvas.getContext("2d");
    if (paper) write(ltr((i + 1) + " / " + pages.length), 0, inner, H - 82, 16, { align: "center" });
    else {
      c.fillStyle = CONFIG.colors.brand; c.fillRect(M, H - 72, inner, 2);
      write(t("printedOn") + " " + day(new Date()), 0, 500, H - 62, 16, { color: "#5d6b7e" });
      write(ltr((i + 1) + " / " + pages.length), inner - 200, 200, H - 62, 16, { color: "#5d6b7e", align: "end" });
    }
    // Sample data must never pass for a real record.
    if (sample || practiceDirty()) {
      c.save();
      c.translate(W / 2, H / 2); c.rotate(-0.6);
      c.font = "700 150px " + family; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#b4423c2e";
      c.fillText(sample ? "نمونہ SAMPLE" : t("practiceTag"), 0, 0);
      c.restore();
    }
  });
  return { pages, landscape };
}

// A minimal PDF: one JPEG picture per A4 page.
function toPdf({ pages, landscape }) {
  const [pw, ph] = landscape ? [842, 595] : [595, 842];
  const parts = [], offsets = [];
  let length = 0;
  const add = x => { const bytes = typeof x === "string" ? new TextEncoder().encode(x) : x; parts.push(bytes); length += bytes.length; };
  const object = (n, ...body) => { offsets[n] = length; add(n + " 0 obj\n"); body.forEach(add); add("\nendobj\n"); };
  add("%PDF-1.4\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, "<< /Type /Pages /Count " + pages.length + " /Kids [" + pages.map((p, i) => (3 + i * 3) + " 0 R").join(" ") + "] >>");
  pages.forEach((canvas, i) => {
    const n = 3 + i * 3;
    const jpg = Uint8Array.from(atob(canvas.toDataURL("image/jpeg", 0.9).split(",")[1]), ch => ch.charCodeAt(0));
    const draw = "q " + pw + " 0 0 " + ph + " 0 0 cm /I Do Q";
    object(n, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + pw + " " + ph + "] /Resources << /XObject << /I " + (n + 2) + " 0 R >> >> /Contents " + (n + 1) + " 0 R >>");
    object(n + 1, "<< /Length " + draw.length + " >>\nstream\n" + draw + "\nendstream");
    object(n + 2, "<< /Type /XObject /Subtype /Image /Width " + canvas.width + " /Height " + canvas.height + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + jpg.length + " >>\nstream\n", jpg, "\nendstream");
  });
  const xref = length, count = offsets.length;
  add("xref\n0 " + count + "\n0000000000 65535 f \n");
  for (let n = 1; n < count; n++) add(String(offsets[n]).padStart(10, "0") + " 00000 n \n");
  add("trailer\n<< /Size " + count + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF");
  return new Blob(parts, { type: "application/pdf" });
}

function saveBlob(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = (CONFIG.code + " " + name.trim()).replace(/[\\/:*?"<>|#&']+/g, " ").replace(/\s+/g, "-") + ".pdf";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  toast(t("downloaded"));
}

async function downloadPdf(name, doc) {
  toast(t("preparing"));
  try {
    const blob = toPdf(await drawPages({ ...doc, sample: guest }));
    saveBlob(blob, typeof name === "function" ? name() : name);
  } catch (e) {
    toast(t("pdfError"));
  }
}
const pdfButton = (label, name, make, kind = "outline") => btn(t(label), kind, async e => {
  const b = e.currentTarget;
  b.disabled = true;
  try { await downloadPdf(name, await make()); } finally { b.disabled = false; }
}, "download");
