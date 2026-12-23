# TQC School App — رہنما فائل / Developer guide

## مالک کے لیے (اردو)
- ایپ: https://farizahmed116.github.io/TQC/
- APK: https://github.com/farizahmed116/TQC/releases/latest/download/TQC.apk
- دوبارہ کام کروانا ہو: GitHub کو Claude (یا کسی ڈیولپر) سے جوڑیں اور کہیں: «farizahmed116/TQC کی HANDOFF.md پڑھیں»۔
- پاس ورڈ، خفیہ کیز اور طلبہ کا ڈیٹا کبھی اس ریپو میں نہ لکھیں۔ یہ ریپو سب کے لیے کھلا ہے۔
- ہر مہینے ایپ کی ترتیبات سے Excel اور مکمل بیک اپ ڈاؤن لوڈ کر کے محفوظ رکھیں۔

## For the developer (or a new Claude chat)

**Owner's preferences:** reply in simple, short Urdu; explain first when asked; no fake data or placeholder features; APK only through GitHub.

**Stack:** static HTML/CSS/JS on GitHub Pages + Supabase (Google sign-in, Postgres with RLS, Realtime). Only the publishable key is in `config.js`. Android app is a TWA in `android/`.

**Roles:** head (everything), accountant (finance), teacher (assigned classes, no finance, no guardian numbers). No public signup: only emails listed in `allowed_users`. Permissions are enforced by the database.

**Files:** `app.js` (core, navigation), `school.js` (school screens), `report.js` (PDF), `donations.js`, `care.js` (comments, WhatsApp, backup), `office.js` (parents' reports, expenses), `i18n.js` (Urdu RTL + English), `demo.js` (guest mode sample data).

**Database:** `supabase.sql` then `supabase_update.sql` build it; each change also has its own `update_X.Y.sql`, which the owner runs in the Supabase SQL Editor. SQL must be safe to run again. Test on a real local Postgres, including each role.

**Release a web change:** `git pull`; bump `APP_VERSION` in `app.js`, `version.json` and every `?v=` in `index.html`; commit and push; check the live `version.json`. Installed apps update themselves; no new APK needed.

**New APK** (only for icon or Android changes): GitHub → Actions → Build APK → Run workflow. Needs the repository secret `KEY_PASSWORD`. The signing key is `android/release.p12.enc`; losing the password means installed apps cannot be updated.

**Currency and time:** PKR, Asia/Karachi.

## Planned, not built yet
1. Second school, Madrasa Darul Furqan: separate Supabase project (separate data), same code with its own name, logo, address, link and APK (needs its own Android package ID). The owner of both is head in both, with an "owner" account that another head cannot remove (update_2.8.sql; owners are set by SQL only). Owners are in practice mode (update_2.9.sql); run it in every school database, and again after adding any new table. Waiting for logo, head's Gmail and spelling confirmation.
2. Parents' read-only login.
3. Optional: dashboard quick buttons, student photo, Hijri date, new training video.
4. Left for later by the owner: daily sabaq / sabqi / manzil record.
