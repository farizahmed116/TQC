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
async function drawPages({ title, subtitle, blocks, landscape, sample, stamp, org, showAddress }) {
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
    c.fillStyle = color;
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
    if (b.type === "who") {
      [[t("name"), 0, inner * .55], [t("rollNo"), inner * .6, inner * .4]].forEach(([label, s, w]) => {
        write(label + ":", s, w, y, 22); c.fillStyle = "#2b2c2e"; c.fillRect(left(s + 150, w - 150), y + lineH(22) - 8, w - 150, 2);
      });
      y += lineH(22) + 4;
    }
    if (b.type === "section") {
      room(lineH(24) + 120);
      c.fillStyle = "#f1ede8"; c.fillRect(M, y, inner, lineH(24) + 10);
      write(b.text, 14, inner - 200, y + 5, 24, { bold: true });
      write("(" + b.marks + ")", inner - 130, 116, y + 5, 22, { bold: true, align: "end" });
      y += lineH(24) + 14;
    }
    if (b.type === "question") {
      const lines = wrap(b.n + ".  " + b.text, inner - 130, 23);
      const extra = b.kind === "qa" ? b.lines * 52 : b.kind === "mcq" ? Math.ceil(b.options.length / 2) * lineH(21) : b.kind === "tf" ? lineH(21) : 0;
      room(lines.length * lineH(23) + extra + 10);
      write("[" + b.marks + "]", inner - 90, 90, y, 21, { align: "end", color: "#5d6b7e" });
      lines.forEach((l, i) => write(l, 0, inner - 130, y + i * lineH(23), 23));
      y += lines.length * lineH(23);
      if (b.kind === "mcq") {
        b.options.forEach((o, i) => {
          const s = 50 + (i % 2) * (inner / 2), top = y + Math.floor(i / 2) * lineH(21);
          c.strokeStyle = "#2b2c2e"; c.lineWidth = 2; c.beginPath(); c.arc(left(s + 12, 0), top + lineH(21) / 2, 11, 0, 7); c.stroke();
          write(o, s + 36, inner / 2 - 100, top, 21);
        });
        y += Math.ceil(b.options.length / 2) * lineH(21);
      }
      if (b.kind === "tf") { write(t("trueFalse"), 50, inner - 100, y, 21); y += lineH(21); }
      if (b.kind === "qa") for (let i = 0; i < b.lines; i++) { y += 52; c.fillStyle = "#c9c4bd"; c.fillRect(left(30, inner - 30), y, inner - 30, 1.5); }
      y -= 8;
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
    c.fillStyle = CONFIG.colors.brand; c.fillRect(M, H - 72, inner, 2);
    write(t("printedOn") + " " + day(new Date()), 0, 500, H - 62, 16, { color: "#5d6b7e" });
    write(ltr((i + 1) + " / " + pages.length), inner - 200, 200, H - 62, 16, { color: "#5d6b7e", align: "end" });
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
