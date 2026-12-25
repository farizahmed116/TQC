// Supabase project URL and PUBLISHABLE (anon) key only.
// Never put the secret / service_role key here: this repository is public.
const CONFIG = {
  // Monthly challans: the day of the month fees are due, and the name printed on fee papers.
  // Admission Officer role, test papers, final results (needs update_4.0.sql).
  v4: true,
  challan: 10, receiptName: "TQC Institute", noVerse: true,
  code: "TQC", apk: "https://github.com/aqedu/TQC/releases/latest/download/TQC.apk",
  colors: { navy: "#333436", brand: "#c60000", accent: "#ff9b9b" },
  school: {
    en: { name: "The Quran Class", address: "H # 29, Zeeshan Housing Society, New Citizen Colony, Qasimabad Hyderabad." },
    ur: { name: "دی قرآن کلاس", address: "مکان نمبر 29، ذیشان ہاؤسنگ سوسائٹی، نیو سٹیزن کالونی، قاسم آباد، حیدرآباد۔" }
  },
  url: "https://mneswbtwbeksvvelasfv.supabase.co",
  key: "sb_publishable_wtlkGOGp_4Cb0kDhU7o9yw_4wrI0Ab5"
};
// TQC wears the "cream glass" look (cream.css).
document.documentElement.classList.add("cream");
document.querySelector("meta[name=theme-color]").content = "#f6f2ed";
