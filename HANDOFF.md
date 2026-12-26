# TQC School App — رہنما فائل / Developer guide

## مالک کے لیے (اردو)
- ایپ: https://aqedu.github.io/TQC/
- APK: https://github.com/aqedu/TQC/releases/latest/download/TQC.apk
- دوبارہ کام کروانا ہو: GitHub کو Claude (یا کسی ڈیولپر) سے جوڑیں اور کہیں: «aqedu/TQC کی HANDOFF.md پڑھیں»۔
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

## Schools
- TQC: the repository root; Supabase project mneswbtwbeksvvelasfv.
- Madrasa Darul Furqan: folder `furqan/` (own `config.js`, logo, icons, manifest); its own Supabase project frgwjtpiqoqrpglmdukk, first set up with `furqan/setup.sql`; student numbers start DF-.
- Code is shared. After changing `index.html` or `version.json` run `python3 tools/schools.py`. Every new `update_X.Y.sql` must be run in **each** school's database.
- Android: one project with two flavors (`tqc`, `furqan`); one workflow run releases TQC.apk and DarulFurqan.apk.

## Planned, not built yet
2. Parents' read-only login.
3. Optional: dashboard quick buttons, student photo, Hijri date, new training video.
4. Left for later by the owner: daily sabaq / sabqi / manzil record.

## Fee challans (TQC only)
`challan.js`: one A4 per student (parent and office copy, side by side on a landscape page) from the Fees page. Enabled by `challan` (due day) and `receiptName` in `config.js`; Darul Furqan has neither.

`update_3.1.sql` (TQC database only): the accountant can read parents' numbers.

## Admission form and course certificate (both schools)
`papers.js`. The certificate is head-only, typed in each time and not stored in the database.

- Arabic shahadah (2.19.0, both schools, head only): shahadah.js writes the details in Amiri (amiri.ttf, OFL) over shahadah-m/f.jpg. The pictures hold the fixed text in Traditional Arabic; rebuild them with `python3 tools/shahadah.py <Traditional Arabic .ttf>`. Never commit that font file.
- 2.20.0: TQC uses the cream glass look (cream.css, switched on in config.js). Darul Furqan keeps the old look. To undo, remove the class line in config.js.

## 2.21.0 — version 4 features (both schools, `CONFIG.v4`)
- Role `admission_officer`: students and parent numbers, final results; no money, attendance or users. The database raises the admission fee invoice for their new students.
- `staff.js`: staff check in / check out (`staff_attendance`, update_4.4.sql), Head Admin leave/holidays (update_4.5.sql) and the monthly report PDF.
- `comms.js`: messages (head and staff) and salaries (head, accountant), update_4.6.sql. A salary payment writes its own expense.
- `lock.js`: fingerprint / face lock on the phone (WebAuthn, per device; a convenience lock, not a permission check).
- `offline.js`, `sw.js`: attendance without internet (update_4.7.sql): a list kept on the phone, a queue, and two database functions.
- `exam.js`: teachers' test papers, saved in `exam_papers` for 7 days.
- Teachers download a class result of their own subjects; final result per student has total, %, grade, position, pass/fail.
- Database: run `update_4.0.sql` once in each school's Supabase.
- 2.24.0: boy / girl on each student (`update_4.1.sql`, both schools): list and result filters, dashboard counts, certificate and message wording, shahadah design.
- 2.25.0: locked Head Admins and a developer (owner) account with no access to school data (`update_4.2.sql`; accounts are set with `set_accounts` in the SQL Editor). A new table needs its own `owner_no_read` policy.
