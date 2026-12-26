// Fingerprint / face lock. The phone itself checks the finger or face (WebAuthn); the app only learns "yes" or "no".
// It guards an already signed-in app on this phone. Roles and permissions are still enforced by the database.
Object.assign(TEXT.ur, { lockTitle: "فنگر پرنٹ / فیس لاک", lockOffer: "کیا اس فون پر ایپ کھولنے کے لیے فنگر پرنٹ یا فیس لاک لگائیں؟", lockOn: "لاک لگائیں", lockOff: "لاک ہٹائیں", lockLater: "ابھی نہیں", lockIsOn: "لاک لگا ہوا ہے", lockIsOff: "لاک نہیں لگا", lockDone: "فنگر پرنٹ لاک لگ گیا", lockRemoved: "لاک ہٹا دیا", lockFailed: "تصدیق نہیں ہو سکی۔ دوبارہ کوشش کریں۔", lockScreen: "ایپ لاک ہے", lockOpen: "فنگر پرنٹ / فیس سے کھولیں" });
Object.assign(TEXT.en, { lockTitle: "Fingerprint / face lock", lockOffer: "Lock this app on this phone with your fingerprint or face?", lockOn: "Turn on lock", lockOff: "Remove lock", lockLater: "Not now", lockIsOn: "The lock is on", lockIsOff: "The lock is off", lockDone: "Fingerprint lock is on", lockRemoved: "Lock removed", lockFailed: "Could not confirm. Try again.", lockScreen: "The app is locked", lockOpen: "Open with fingerprint / face" });

const LOCK_AFTER = 60 * 1000;  // locks again after this long in the background
let unlocked = false, hiddenAt = 0;
const lockKey = (kind = "") => "tqcLock" + kind + "-" + CONFIG.code + "-" + user.id;
const lockRead = key => { try { return localStorage.getItem(key); } catch (e) { return null; } };
const lockWrite = (key, value) => { try { value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value); return true; } catch (e) { return false; } };
const random = () => crypto.getRandomValues(new Uint8Array(32));
async function lockAvailable() {
  try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch (e) { return false; }
}

async function lockEnable() {
  try {
    const made = await navigator.credentials.create({ publicKey: {
      challenge: random(), rp: { name: CONFIG.code },
      user: { id: new TextEncoder().encode(CONFIG.code + ":" + user.id), name: user.email, displayName: CONFIG.code + " — " + user.email },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
      timeout: 60000, attestation: "none" } });
    if (!lockWrite(lockKey(), btoa(String.fromCharCode(...new Uint8Array(made.rawId))))) throw new Error("storage");
    unlocked = true; toast(t("lockDone"));
    return true;
  } catch (e) { toast(t("lockFailed")); return false; }
}
async function lockCheck() {
  try {
    const id = Uint8Array.from(atob(lockRead(lockKey())), c => c.charCodeAt(0));
    await navigator.credentials.get({ publicKey: { challenge: random(), allowCredentials: [{ type: "public-key", id, transports: ["internal"] }], userVerification: "required", timeout: 60000 } });
    return true;
  } catch (e) { return false; }
}

function lockClose() {
  const screenEl = $("lockScreen");
  if (screenEl) screenEl.remove();
  $("app").inert = $("offwork").inert = false;
}
function lockShow() {
  if ($("lockScreen")) return;
  unlocked = false;
  document.querySelectorAll("dialog").forEach(d => d.close());
  const error = h("p", { className: "error", role: "alert" });
  let busy = false;
  const open = async () => {
    if (busy) return;
    busy = true; error.textContent = "";
    const ok = await lockCheck();
    busy = false;
    if (ok) { unlocked = true; lockClose(); } else error.textContent = t("lockFailed");
  };
  // Logging out here removes the lock too, so a broken sensor can never shut someone out: Google sign-in is needed again.
  const out = btn(t("logout"), "outline", () => { lockWrite(lockKey(), null); lockClose(); logout(true); });
  $("app").inert = $("offwork").inert = true;
  document.body.append(h("div", { id: "lockScreen", role: "dialog", ariaModal: "true" },
    h("img", { src: "logo.png", alt: "" }), h("h2", { textContent: t("lockScreen") }), btn(t("lockOpen"), "primary", open), error, out));
  open();
}

// Called once the person is signed in and allowed.
async function lockStart() {
  if (lockRead(lockKey())) { if (!unlocked) lockShow(); return; }
  if (lockRead(lockKey("Asked")) || !await lockAvailable() || !user) return;
  const d = h("dialog", {}, h("h3", { textContent: t("lockTitle") }), h("p", { textContent: t("lockOffer") }),
    h("div", { className: "actions" }, btn(t("lockLater"), "outline", () => d.close()), btn(t("lockOn"), "primary", async () => { await lockEnable(); d.close(); if (view.page === "settings") draw(); })));
  d.onclose = () => { if (user) lockWrite(lockKey("Asked"), "1"); d.remove(); };
  document.body.append(d);
  d.showModal();
}

// The switch in Settings.
function lockCard() {
  if (guest || !user || !window.PublicKeyCredential) return null;
  const box = h("div");
  const fill = () => {
    const on = !!lockRead(lockKey());
    box.replaceChildren(h("p", { textContent: t(on ? "lockIsOn" : "lockIsOff") }),
      on ? btn(t("lockOff"), "outline", async () => { if (await lockCheck()) { lockWrite(lockKey(), null); toast(t("lockRemoved")); fill(); } else toast(t("lockFailed")); })
        : btn(t("lockOn"), "primary", async () => { if (await lockEnable()) fill(); }));
  };
  fill();
  return card(t("lockTitle"), box);
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) hiddenAt = Date.now();
  else if ((screen === "app" || screen === "offwork") && user && hiddenAt && Date.now() - hiddenAt > LOCK_AFTER && lockRead(lockKey())) lockShow();
});
