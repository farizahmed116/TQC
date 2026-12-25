// The Arabic certificate (shahadah). Its fixed text is already drawn in Traditional Arabic inside shahadah-m/f.jpg
// (see tools/shahadah.py); only the pupil's details and the course name are written here, in Amiri. Both schools.
const SHAHADAH_COURSES = ["حِفْظِ الْقُرْآنِ الْكَرِيْمِ", "قِرَاءَةِ الْقُرْآنِ الْكَرِيْمِ نَظَرًا", "تَفْسِيْرِ الْقُرْآنِ الْكَرِيْمِ", "التَّجْوِيْدِ"];
const arabicGrade = percent => percent >= 80 ? "مُمْتَاز" : percent >= 70 ? "جَيِّدٌ جِدًّا" : percent >= 60 ? "جَيِّد" : percent >= 40 ? "مَقْبُوْل" : "";

async function shahadahPage(d) {
  await Promise.all([document.fonts.load("48px Amiri", "ابجد"), document.fonts.load("48px Amiri", "Abc 123")]);
  const picture = await loadImage("shahadah-" + d.gender + ".jpg?v=2.19.1");
  if (!picture) throw new Error("picture");
  const W = 1754, H = 1240, slots = SHAHADAH_SLOTS[CONFIG.code + " " + d.gender];
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext("2d");
  c.drawImage(picture, 0, 0, W, H);
  c.textAlign = "center"; c.textBaseline = "middle";
  const write = (key, value, size = 46, color = "#0a1f55") => {
    const [x, y, w] = slots[key];
    c.direction = /[\u0600-\u06ff]/.test(value) ? "rtl" : "ltr";
    do c.font = size + "px Amiri, serif"; while (c.measureText(value).width > w - 12 && --size > 16);
    c.fillStyle = color;
    c.fillText(value, x, y - 4);
  };
  write("title", d.course_name, 60, "#a8262d");
  write("name", d.name);
  write("father", d.father_name);
  write("born", String(d.birth_year), 42);
  write("course", d.course_name, 44);
  write("year", String(d.end_year), 42);
  write("marks", d.obtained + " / " + d.total, 40, "#141414");
  write("grade", d.grade, 42, "#1d6b45");
  write("date", d.issue_date.split("-").reverse().join("-"), 40, "#141414");
  if (guest || practiceDirty()) {
    c.save(); c.translate(W / 2, H / 2); c.rotate(-0.5); c.direction = "rtl"; c.font = "700 150px Amiri, serif"; c.fillStyle = "#b4423c2e";
    c.fillText(guest ? "نمونہ SAMPLE" : t("practiceTag"), 0, 0); c.restore();
  }
  return canvas;
}

// Head Admin: check the spelling, type the course, then the certificate downloads.
async function shahadahForm(box, r, x) {
  const tests = await rows("test_marks", "date", false, { eq: { student_id: r.id } }).catch(() => []);
  const sum = key => tests.reduce((n, m) => n + Number(m[key]), 0);
  let made = false;
  const back = () => { go("students", { id: r.id }); if (made) toast(t("downloaded")); };
  box.append(card(t("shahadah") + " — " + r.name, h("p", { textContent: t("shahadahHint") })));
  formView(box, [["details", [["name", "text", true], ["father_name", "text", true], ["gender", "select", true, [["m", t("boy")], ["f", t("girl")]]],
    ["birth_year", "number", true], ["course_name", "select", true, [...SHAHADAH_COURSES.map(value => [value, value]), ["other", t("otherCourse")]]], ["course_other", "text"], ["end_year", "number", true], ["obtained", "number", true], ["total", "number", true], ["grade", "text"], ["issue_date", "date", true]]]],
    { name: r.name, father_name: r.father_name || "", gender: r.gender || "", birth_year: (r.date_of_birth || "").slice(0, 4), course_name: "", end_year: today().slice(0, 4),
      obtained: tests.length ? sum("obtained") : "", total: tests.length ? sum("total") : 100, issue_date: today() },
    async d => {
      if (d.course_name === "other") d.course_name = d.course_other;
      if (!d.course_name || !(d.total > 0) || !(d.obtained >= 0 && d.obtained <= d.total)) return { message: "badMarks" };
      const grade = d.grade || arabicGrade(d.obtained / d.total * 100);
      if (!grade) return { message: "failGrade" };
      saveBlob(toPdf({ pages: [await shahadahPage({ ...d, grade })], landscape: true }), "shahadah " + r.student_no);
      made = true;
    }, back);
  // The box for a course of one's own appears only after choosing "Other".
  const course = box.querySelector("select[name=course_name]"), other = box.querySelector("input[name=course_other]");
  const show = () => { const on = course.value === "other"; other.closest("label").style.display = on ? "" : "none"; other.required = on; };
  course.onchange = show;
  show();
  box.querySelector("button[type=submit] span").textContent = t("makeShahadah");
}
