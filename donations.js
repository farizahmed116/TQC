// Donations: numbered receipts, list and report. Head Admin and Accountant only.
const FUNDS = ["zakat","sadaqah","donation","fitrah","other"];
const AYAH = "مَّثَلُ الَّذِينَ يُنفِقُونَ أَمْوَالَهُمْ فِي سَبِيلِ اللَّهِ كَمَثَلِ حَبَّةٍ أَنبَتَتْ سَبْعَ سَنَابِلَ فِي كُلِّ سُنبُلَةٍ مِّائَةُ حَبَّةٍ ۗ وَاللَّهُ يُضَاعِفُ لِمَن يَشَاءُ ۗ وَاللَّهُ وَاسِعٌ عَلِيمٌ";
const AYAH_URDU = "جو لوگ اپنا مال خدا کی راہ میں خرچ کرتے ہیں ان (کے مال) کی مثال اس دانے کی سی ہے جس سے سات بالیں اگیں اور ہر ایک بال میں سو سو دانے ہوں اور خدا جس (کے مال) کو چاہتا ہے زیادہ کرتا ہے۔ وہ بڑی کشائش والا اور سب کچھ جاننے والا ہے۔";
const SCHOOL = CONFIG.school;

const ONES_EN = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS_EN = "x x twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const ONES_UR = ("صفر ایک دو تین چار پانچ چھ سات آٹھ نو دس گیارہ بارہ تیرہ چودہ پندرہ سولہ سترہ اٹھارہ انیس بیس اکیس بائیس تئیس چوبیس پچیس چھبیس ستائیس اٹھائیس انتیس تیس اکتیس بتیس تینتیس چونتیس پینتیس چھتیس سینتیس اڑتیس انتالیس چالیس اکتالیس بیالیس تینتالیس چوالیس پینتالیس چھیالیس سینتالیس اڑتالیس انچاس پچاس اکاون باون ترپن چون پچپن چھپن ستاون اٹھاون انسٹھ ساٹھ اکسٹھ باسٹھ تریسٹھ چونسٹھ پینسٹھ چھیاسٹھ سڑسٹھ اڑسٹھ انہتر ستر اکہتر بہتر تہتر چوہتر پچھتر چھہتر ستتر اٹھہتر اناسی اسی اکیاسی بیاسی تراسی چوراسی پچاسی چھیاسی ستاسی اٹھاسی نواسی نوے اکانوے بانوے ترانوے چورانوے پچانوے چھیانوے ستانوے اٹھانوے ننانوے").split(" ");

// South Asian grouping: crore, lakh, thousand, hundred.
function numberWords(n, ur) {
  if (ur ? n < 100 : n < 20) return (ur ? ONES_UR : ONES_EN)[n];
  if (!ur && n < 100) return TENS_EN[Math.floor(n / 10)] + (n % 10 ? "-" + ONES_EN[n % 10] : "");
  for (const [size, en, urdu] of [[10000000, "crore", "کروڑ"], [100000, "lakh", "لاکھ"], [1000, "thousand", "ہزار"], [100, "hundred", "سو"]])
    if (n >= size) return numberWords(Math.floor(n / size), ur) + " " + (ur ? urdu : en) + (n % size ? " " + numberWords(n % size, ur) : "");
}
function amountWords(amount, ur) {
  const total = Math.round(Number(amount) * 100), whole = Math.floor(total / 100), paisa = total % 100;
  if (ur) return numberWords(whole, true) + " روپے" + (paisa ? " " + numberWords(paisa, true) + " پیسے" : "") + " صرف";
  const s = numberWords(whole, false) + " rupees" + (paisa ? " and " + numberWords(paisa, false) + " paisa" : "") + " only";
  return s[0].toUpperCase() + s.slice(1);
}

const fundName = d => d.fund === "other" && d.purpose ? d.purpose : t("fund_" + d.fund);

async function drawReceipt(d) {
  const ur = lang === "ur", family = PDF_FONTS[lang], arabic = '"Noto Naskh Arabic", serif', urdu = PDF_FONTS.ur;
  await Promise.allSettled([document.fonts.load("24px " + family, ur ? "ابجد" : "abc"), document.fonts.load("700 24px " + family, ur ? "ابجد" : "abc"),
    document.fonts.load("700 40px " + arabic, AYAH), document.fonts.load("24px " + urdu, AYAH_URDU)]);
  const logo = await loadImage("logo.png?v=2.4.0");
  const W = 1754, H = 1240, M = 90, inner = W - 2 * M;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext("2d");
  // s is the distance from the side where reading starts.
  const at = (s, w) => ur ? W - M - s - w : M + s;
  const write = (str, x, y, size, { bold, color = "#2b2c2e", align = "left", font = family, rtl = ur, max } = {}) => {
    c.font = (bold ? "700 " : "400 ") + size + "px " + font;
    c.fillStyle = color; c.textAlign = align; c.textBaseline = "middle"; c.direction = rtl ? "rtl" : "ltr";
    c.fillText(str, x, y, max);
  };
  const start = (str, s, y, size, o = {}) => write(str, ur ? W - M - s : M + s, y, size, { ...o, align: ur ? "right" : "left" });
  // A label, then the value written on a ruled line.
  const field = (label, value, s, w, y, size = 34) => {
    start(label, s, y, 30, { color: "#5d6b7e" });
    const lw = c.measureText(label).width + 20;
    c.fillStyle = "#9a9ca0"; c.fillRect(at(s + lw, w - lw), y + 30, w - lw, 2);
    write(value, at(s + lw, w - lw) + (w - lw) / 2, y, size, { bold: true, color: "#1c2a6b", align: "center", max: w - lw - 16 });
  };

  c.fillStyle = "#fff"; c.fillRect(0, 0, W, H);
  c.strokeStyle = CONFIG.colors.brand; c.lineWidth = 6; c.strokeRect(30, 30, W - 60, H - 60);
  if (logo) { const lw = Math.min(300, 150 * logo.width / logo.height); c.drawImage(logo, at(0, lw), 70, lw, lw * logo.height / logo.width); }
  const school = SCHOOL[lang], cx = at(320, inner - 320) + (inner - 320) / 2;
  write(CONFIG.receiptName || school.name, cx, ur ? 115 : 105, 68, { bold: true, align: "center", max: inner - 340 });
  if (!CONFIG.receiptName) write(school.address, cx, ur ? 200 : 180, 26, { color: "#5d6b7e", align: "center", max: inner - 340 });
  c.fillStyle = CONFIG.colors.brand; c.fillRect(M, 235, inner, 4);

  // Without the verse (TQC) the lines spread out to fill the page.
  const verse = !CONFIG.noVerse, row = n => verse ? 295 + n * 85 : 310 + n * 115, drop = verse ? 0 : 180;
  field(t("receiptNo"), ltr(String(d.receipt_no)), 0, 500, row(0));
  field(t("date"), day(d.received_on), inner - 500, 500, row(0));
  field(t("receivedFrom"), d.donor_name, 0, inner, row(1));
  field(t("sumOf"), amountWords(d.amount, ur), 0, inner, row(2));
  field(t("onAccountOf"), fundName(d), 0, inner, row(3));
  field(t("payBy"), [t(d.method), d.account, d.ref_no && ltr(d.ref_no)].filter(Boolean).join(" — "), 0, inner, row(4));

  // Amount box on the reading side, signature line on the other.
  c.strokeStyle = CONFIG.colors.navy; c.lineWidth = 4; c.strokeRect(at(0, 470), 700 + drop, 470, 100);
  write(money(d.amount), at(0, 470) + 235, 752 + drop, 46, { bold: true, align: "center", rtl: false, max: 440 });
  const sx = at(inner - 520, 520);
  c.fillStyle = CONFIG.colors.navy; c.fillRect(sx, 795 + drop, 520, 2);
  write(t("signature") + ": " + nameOf(d.received_by), sx + 260, 828 + drop, 26, { color: "#5d6b7e", align: "center", max: 510 });
  const stamp = d.cancelled ? { text: t("stampCancelled"), color: CONFIG.colors.brand } : { text: t("stampReceived"), color: "#167c68" };
  c.save();
  c.translate(sx + 260, 728 + drop); c.rotate(-0.12);
  c.strokeStyle = stamp.color; c.globalAlpha = .88; c.lineWidth = 7; c.strokeRect(-180, -58, 360, 116);
  c.lineWidth = 2; c.strokeRect(-168, -46, 336, 92);
  write(stamp.text, 0, 0, ur ? 46 : 50, { bold: true, color: stamp.color, align: "center", max: 320 });
  c.restore();

  // The verse, always in Arabic, with its Urdu translation in smaller type.
  if (verse) {
  c.fillStyle = "#f7f5ef"; c.fillRect(M, 865, inner, 285);
  const lines = (str, size, font, top, gap, color, bold) => {
    c.font = (bold ? "700 " : "400 ") + size + "px " + font;
    const out = [""];
    for (const word of str.split(" ")) {
      const next = out[out.length - 1] ? out[out.length - 1] + " " + word : word;
      if (c.measureText(next).width > inner - 80 && out[out.length - 1]) out.push(word); else out[out.length - 1] = next;
    }
    out.forEach((l, i) => write(l, W / 2, top + i * gap, size, { bold, color, font, align: "center", rtl: true }));
    return top + out.length * gap;
  };
  let y = lines(AYAH, 36, arabic, 905, 62, "#1f2022", true);
  y = lines(AYAH_URDU, 27, urdu, y + 8, 54, "#4a4c50");
  write("سورۃ البقرۃ 2:261", W / 2, y + 4, 20, { color: CONFIG.colors.brand, font: urdu, align: "center", rtl: true });
  }

  // Sample data must never pass for a real record.
  if (guest || practiceDirty()) { c.save(); c.translate(W / 2, H / 2); c.rotate(-0.5); write(guest ? "نمونہ SAMPLE" : t("practiceTag"), 0, 0, 150, { bold: true, color: "#b4423c2e", align: "center" }); c.restore(); }
  return canvas;
}

async function downloadReceipt(d) {
  toast(t("preparing"));
  saveBlob(toPdf({ pages: [await drawReceipt(d)], landscape: true }), "receipt " + d.receipt_no + " " + d.donor_name);
}
const receiptButton = (d, label = "receiptPdf", kind = "outline") => btn(t(label), kind, async e => {
  const b = e.currentTarget; b.disabled = true;
  try { await downloadReceipt(d); } finally { b.disabled = false; }
}, "download");

// The receipt as a WhatsApp message to the donor's own number, in both schools.
function donorButton(d) {
  if (!canMoney() || d.cancelled || !waNumber(d.donor_phone)) return null;
  const line = (label, value) => value ? label + ": " + value : null;
  const message = [
    practiceDirty() ? t("practiceTag") : null,
    "*" + (CONFIG.receiptName || SCHOOL[lang].name) + " — " + t("donationSlip") + "*", t("waHello"), "",
    line(t("receiptNo"), ltr(String(d.receipt_no))), line(t("date"), day(d.received_on)), line(t("donor_name"), d.donor_name),
    "*" + t("received") + ": PKR " + Number(d.amount).toLocaleString("en-US", { maximumFractionDigits: 2 }) + "*",
    line(t("sumOf"), amountWords(d.amount, lang === "ur")), line(t("fund"), fundName(d)), line(t("purpose"), d.fund === "other" ? "" : d.purpose),
    line(t("payBy"), [t(d.method), d.account, d.ref_no && ltr(d.ref_no)].filter(Boolean).join(" — ")),
    line(t("receivedBy"), nameOf(d.received_by)), "", t("waDonationThanks")
  ].filter(v => v !== null).join("\n");
  return h("a", { className: "wa", target: "_blank", rel: "noopener", textContent: t("sendDonor"),
    href: "https://wa.me/" + waNumber(d.donor_phone) + "?text=" + encodeURIComponent(message) });
}

async function donationsView(box) {
  const all = await rows("donations", "receipt_no", false);
  const back = () => go("donations", { month: view.month });
  if (view.add && canMoney()) {
    return formView(box, [["details", [["donor_name","text",true],["donor_phone","tel"],["amount","number",true],["fund","select",true,FUNDS.map(f => [f, t("fund_" + f)])],["purpose","text"],["method","select",true,["cash","cheque","draft","bank","online"].map(m => [m, t(m)])],["account","text"],["ref_no","text"],["received_on","date",true]]]],
      { fund: "donation", method: "cash", received_on: today() },
      async values => {
        if (!(values.amount > 0)) return { message: "amount" };
        if (values.method !== "cash" && !values.account) return { message: "accountNeeded" };
        if (!values.account) delete values.account;
        const { data, error } = await client.from("donations").insert(values).select();
        if (error) return error;
        view.saved = data[0].id;
        await loadStaff();
        await downloadReceipt(data[0]);
      }, () => go("donations", { saved: view.saved }));
  }
  if (view.cancel && role === "head") {
    const d = all.find(r => r.id === view.cancel);
    box.append(card(t("cancelReceipt") + " " + ltr(String(d.receipt_no)), h("p", { textContent: d.donor_name + " — " + money(d.amount) })));
    return formView(box, [["details", [["cancel_reason","text",true]]]], {}, async values => {
      if (!values.cancel_reason) return { message: "reason" };
      return (await client.from("donations").update({ cancelled: true, cancel_reason: values.cancel_reason }).eq("id", d.id)).error;
    }, back);
  }
  const month = view.month == null ? thisMonth() : view.month, fund = view.fund || "";
  const shown = all.filter(d => (!month || d.received_on.startsWith(month)) && (!fund || d.fund === fund));
  const valid = shown.filter(d => !d.cancelled), sum = list => list.reduce((n, d) => n + Number(d.amount), 0);
  const period = month ? monthName(month) : t("allTime");
  const report = () => ({
    title: t("donationReport"), subtitle: period + (fund ? " — " + t("fund_" + fund) : ""), landscape: true,
    blocks: [
      { type: "table", columns: [[t("receiptNo"), .8], [t("date"), 1.3], [t("donor_name"), 2.4], [t("fund"), 1.6], [t("method"), 1.1], ...(CONFIG.challan ? [[t("receivedBy"), 1.8]] : []), [t("amount"), 1.5]],
        rows: [...shown].reverse().map(d => [ltr(String(d.receipt_no)), day(d.received_on), d.donor_name, fundName(d) + (d.cancelled ? " (" + t("stampCancelled") + ")" : ""), t(d.method), ...(CONFIG.challan ? [nameOf(d.received_by)] : []), money(d.amount)]) },
      { type: "totals", items: [...FUNDS.filter(f => valid.some(d => d.fund === f)).map(f => [t("fund_" + f), money(sum(valid.filter(d => d.fund === f)))]), [t("total_sum"), money(sum(valid))]] }
    ]
  });
  const months = [...new Set([thisMonth(), ...all.map(d => d.received_on.slice(0, 7))])].sort().reverse();
  const saved = all.find(d => d.id === view.saved);
  box.append(h("div", { className: "toolbar" },
    canMoney() ? btn(t("receiveDonation"), "primary", () => go("donations", { add: true, edit: true }), "plus") : null,
    shown.length ? pdfButton("downloadPdf", "donations " + (month || "all"), report) : null));
  if (saved) box.append(card(t("receiptReady") + " " + ltr(String(saved.receipt_no)),
    waNumber(saved.donor_phone) ? null : h("p", { textContent: t("noDonorNumber") }),
    h("div", { className: "toolbar" }, donorButton(saved), receiptButton(saved, "receiptPdf", "primary"))));
  box.append(h("div", { className: "filters" },
    chooser(month, t("month"), [["", t("allTime")], ...months.map(m => [m, monthName(m)])], v => { view.month = v; draw(); }),
    chooser(fund, t("fund"), [["", t("allFunds")], ...FUNDS.map(f => [f, t("fund_" + f)])], v => { view.fund = v; draw(); })));
  box.append(card(t("total_sum") + " — " + period, FUNDS.filter(f => valid.some(d => d.fund === f)).map(f => h("div", { className: "line" }, h("span", { textContent: t("fund_" + f) }), h("b", { textContent: money(sum(valid.filter(d => d.fund === f))) }))),
    h("div", { className: "line" }, h("span", { textContent: t("total_sum") }), h("b", { textContent: money(sum(valid)) }))));
  box.append(card(null, shown.length ? shown.map(d => h("div", { className: "donation" },
    h("div", { className: "line" }, h("b", { textContent: d.donor_name, dir: "auto" }), h("b", { textContent: money(d.amount) })),
    h("small", { textContent: [t("receiptNo") + " " + d.receipt_no, day(d.received_on), fundName(d), nameOf(d.received_by)].join(" · ") }),
    d.cancelled ? h("p", { className: "error", textContent: t("stampCancelled") + ": " + d.cancel_reason }) : null,
    h("div", { className: "toolbar" }, donorButton(d), receiptButton(d), role === "head" && !guest && !d.cancelled ? btn(t("cancelReceipt"), "danger", () => go("donations", { cancel: d.id, month, edit: true })) : null)))
    : emptyState("fees", t("empty"))));
}
