// Madrasa Darul Furqan. Supabase project URL and PUBLISHABLE key only; never a secret key (this repository is public).
const CONFIG = {
  // Admission Officer role, test papers, final results (needs update_4.0.sql).
  v4: true,
  code: "Darul Furqan", apk: "https://github.com/aqedu/TQC/releases/latest/download/DarulFurqan.apk",
  colors: { navy: "#0a1f55", brand: "#0c3487", accent: "#f6c65b" },
  school: {
    en: { name: "Madrasa Darul Furqan", address: "Abadi Khaliqabad, Jassoke Sheller, Hujra Shah Muqeem, Tehsil Depalpur, District Okara." },
    ur: { name: "مدرسہ دارالفرقان", address: "آبادی خالق آباد، جسوکے شیلر، حجرہ شاہ مقیم، تحصیل دیپالپور، ضلع اوکاڑہ" }
  },
  url: "https://frgwjtpiqoqrpglmdukk.supabase.co",
  key: "sb_publishable_QVYspGZ7M_uBcDsR1_FilQ_G6Ut0bDI"
};
// The same "cream glass" look as TQC (cream.css).
document.documentElement.classList.add("cream");
document.querySelector("meta[name=theme-color]").content = "#f6f2ed";
