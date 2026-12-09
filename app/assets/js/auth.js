// ══════════════════════════════════════════════════════════
//  AUTH — Anmeldung für Spendly
//  Anmeldung, Registrierung und Passwort-Reset laufen über
//  Supabase Auth (Client: sb, siehe assets/js/supabase.js).
//  Passwörter speichert Supabase nur als bcrypt-Hash.
//  "Angemeldet bleiben" bestimmt, ob die Sitzung im localStorage
//  oder nur im sessionStorage liegt. Die Fehlversuch-Sperre hier
//  ist eine zusätzliche Bremse pro Gerät.
// ══════════════════════════════════════════════════════════

translatePage(); // Seite sofort übersetzen (siehe i18n.js)

const ATTEMPTS_KEY    = 'budgetApp_authAttempts'; // { count, lockUntil }
const MAX_ATTEMPTS    = 5;
const LOCK_MS         = 60 * 1000;        // 60s Sperre

// ── LOCKOUT / BRUTE-FORCE THROTTLE ─────────────────────────
function getAttempts() {
  try { return JSON.parse(localStorage.getItem(ATTEMPTS_KEY)) || { count: 0, lockUntil: 0 }; }
  catch (e) { return { count: 0, lockUntil: 0 }; }
}
function setAttempts(a) { localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(a)); }
function registerFailedAttempt() {
  const a = getAttempts();
  a.count += 1;
  if (a.count >= MAX_ATTEMPTS) { a.lockUntil = Date.now() + LOCK_MS; a.count = 0; }
  setAttempts(a);
  return a;
}
function clearAttempts() { localStorage.removeItem(ATTEMPTS_KEY); }
function lockRemainingMs() {
  const a = getAttempts();
  return Math.max(0, a.lockUntil - Date.now());
}

// ── SESSION ─────────────────────────────────────────────────
function logout() {
  sb.auth.signOut()
    .catch(() => {})
    .finally(() => {
      // Offline schlägt signOut() fehl und lässt die Sitzung liegen →
      // lokal gespeicherte Sitzung in jedem Fall entfernen
      _authStorage.removeItem(SB_STORAGE_KEY);
      // Auch aus den eingebetteten Einstellungen (iframe) die ganze Seite umleiten
      window.top.location.href = 'login.html';
    });
}

// ── PROFIL (Einstellungen) ──────────────────────────────────
// ── ACCOUNT BEARBEITEN (Einstellungen) ──────────────────────
// Der Benutzername liegt in den Metadaten des Logins. Eine neue E-Mail-Adresse
// gilt erst, wenn sie über den Link in der Bestätigungs-Mail bestätigt wurde.
function updateProfileAvatar() {
  const name = document.getElementById('profileUsername').value.trim();
  document.getElementById('profileAvatar').textContent = name.charAt(0).toUpperCase();
}
let _profileEmail = '';
// Benutzername; bei Google-Accounts ohne eigenen Namen der Name von Google
function _displayName(user) {
  const m = user.user_metadata || {};
  return m.username || m.full_name || m.name || '';
}
// Hat der Account ein Spendly-Passwort (Anmeldung mit E-Mail) oder nur Google?
function _hasPassword(user) {
  const p = (user.app_metadata && user.app_metadata.providers) || [user.app_metadata && user.app_metadata.provider];
  return p.includes('email');
}
function initProfilePage() {
  if (!document.getElementById('profileUsername')) return;
  sb.auth.getSession()
    .then(({ data }) => {
      const user = data.session && data.session.user;
      if (!user) return;
      document.getElementById('profileUsername').value = _displayName(user);
      _profileEmail = user.email || '';
      // Nur mit Google angemeldet: kein Spendly-Passwort, also nichts zu ändern
      if (!_hasPassword(user)) {
        document.getElementById('pwChangeBtn').hidden = true;
        document.getElementById('profileProviderNote').hidden = false;
      }
      document.getElementById('profileEmail').value = _profileEmail;
      updateProfileAvatar();
    })
    .catch(() => {});
}
function saveProfile() {
  const username = document.getElementById('profileUsername').value.trim();
  const emailEl = document.getElementById('profileEmail');
  const email = emailEl.value.trim().toLowerCase();
  const btn = document.getElementById('profileSaveBtn');
  const errEl = document.getElementById('profileError');
  errEl.textContent = '';
  if (username.length < 3) {
    errEl.textContent = t('Der Benutzername braucht mindestens 3 Zeichen.');
    return;
  }
  if (!email || !emailEl.checkValidity()) {
    errEl.textContent = t('Bitte gib eine gültige E-Mail-Adresse ein.');
    return;
  }
  const emailChanged = email !== _profileEmail.toLowerCase();
  btn.disabled = true;
  sb.auth.updateUser(emailChanged ? { email, data: { username } } : { data: { username } })
    .then(({ error }) => {
      if (error) throw error;
      if (emailChanged) showToast('Bestätigungs-Mail gesendet', { text: 'Bestätige die neue Adresse über den Link in der Mail.' });
      else showToast('Gespeichert');
    })
    .catch(error => {
      errEl.textContent = error && error.code === 'email_exists'
        ? t('Diese E-Mail-Adresse wird schon verwendet.')
        : t('Das hat nicht geklappt. Bitte prüfe deine Verbindung und versuche es erneut.');
    })
    .finally(() => { btn.disabled = false; });
}

// ── PASSWORT ÄNDERN (Einstellungen) ─────────────────────────
// Das aktuelle Passwort wird zuerst geprüft, damit niemand an einem
// entsperrten Gerät das Passwort einfach ändern kann.
const PW_FIELDS = ['pwCurrent', 'pwNew', 'pwNewConfirm'];
function openPasswordModal() {
  PW_FIELDS.forEach(id => {
    const input = document.getElementById(id);
    input.value = '';
    input.type = 'password';
    input.parentElement.querySelector('.pw-toggle').innerHTML = '<span class="ico ico-eye_open"></span>';
  });
  showPwStrength('pwNew', 'pwNewStrength');
  document.getElementById('passwordError').textContent = '';
  document.getElementById('passwordModal').classList.add('show');
}
function closePasswordModal() {
  document.getElementById('passwordModal').classList.remove('show');
}
async function savePassword() {
  const current = document.getElementById('pwCurrent').value;
  const password = document.getElementById('pwNew').value;
  const confirm = document.getElementById('pwNewConfirm').value;
  const errEl = document.getElementById('passwordError');
  const btn = document.getElementById('passwordSaveBtn');
  errEl.textContent = '';
  if (!current) { errEl.textContent = t('Bitte gib dein aktuelles Passwort ein.'); return; }
  const pwMiss = pwMissing(password);
  if (pwMiss.length) { errEl.textContent = pwMissingText('Nicht gespeichert', pwMiss); return; }
  if (password !== confirm) { errEl.textContent = t('Passwörter stimmen nicht überein.'); return; }
  btn.disabled = true;
  try {
    const { data } = await sb.auth.getSession();
    const email = data.session && data.session.user.email;
    const check = await sb.auth.signInWithPassword({ email, password: current });
    if (check.error) {
      errEl.textContent = check.error.status === 400
        ? t('Das aktuelle Passwort stimmt nicht.')
        : t('Verbindungsfehler. Bitte erneut versuchen.');
      return;
    }
    const { error } = await sb.auth.updateUser({ password });
    if (error) {
      errEl.textContent = error.code === 'same_password'
        ? t('Das neue Passwort muss sich vom alten unterscheiden.')
        : t('Das Passwort konnte nicht geändert werden.');
      return;
    }
    closePasswordModal();
    showToast('Passwort geändert');
  } catch (e) {
    errEl.textContent = t('Verbindungsfehler. Bitte erneut versuchen.');
  } finally {
    btn.disabled = false;
  }
}

// ── SPENDLY-KONTO LÖSCHEN (Einstellungen) ───────────────────
// Die Datenbankfunktion delete_my_account() löscht das Login; die Daten in
// user_data werden dadurch mitgelöscht (siehe supabase/schema.sql).
function _deleteAccountInput() { return document.getElementById('deleteAccountInput'); }
function updateDeleteAccountBtn() {
  document.getElementById('deleteAccountBtn').disabled = _deleteAccountInput().value.trim().toUpperCase() !== t('LÖSCHEN');
}
function openDeleteAccountModal() {
  _deleteAccountInput().value = '';
  document.getElementById('deleteAccountError').textContent = '';
  updateDeleteAccountBtn();
  document.getElementById('deleteAccountModal').classList.add('show');
}
function closeDeleteAccountModal() {
  document.getElementById('deleteAccountModal').classList.remove('show');
}
function confirmDeleteAccount() {
  const btn = document.getElementById('deleteAccountBtn');
  const errEl = document.getElementById('deleteAccountError');
  btn.disabled = true;
  errEl.textContent = '';
  deleteMyAccount()
    .then(() => { window.top.location.href = 'login.html'; })
    .catch(() => {
      errEl.textContent = t('Der Account konnte nicht gelöscht werden. Bitte prüfe deine Verbindung und versuche es erneut.');
      btn.disabled = false;
    });
}

// Löscht den angemeldeten Account auf dem Server und die Kopie in diesem
// Browser. Auch für die öffentliche Seite konto-loeschen.html.
function deleteMyAccount() {
  return sb.rpc('delete_my_account').then(({ error }) => {
    if (error) throw error;
    // Lokale Kopie entfernen. budgetApp_owner bleibt absichtlich stehen: So
    // wird ein Rest der Daten nie in ein später erstelltes Konto hochgeladen.
    ['budgetApp_v2', 'budgetApp_unsynced', 'spendly_lastEntry', 'spendly_hideBalance'].forEach(k => {
      try { localStorage.removeItem(k); } catch (e) {}
    });
    _authStorage.removeItem(SB_STORAGE_KEY);
  });
}

// Der Seitenschutz läuft über requireLogin() im <head>; hier werden
// nur Benutzername und E-Mail in den Einstellungen angezeigt.
function renderAuthProfile() {
  const nameEl  = document.getElementById('authProfileName');
  const emailEl = document.getElementById('authProfileEmail');
  if (!nameEl || !emailEl) return;
  sb.auth.getSession()
    .then(({ data }) => {
      const user = data.session && data.session.user;
      if (!user) return;
      nameEl.textContent  = _displayName(user) || '…';
      emailEl.textContent = user.email || '…';
    })
    .catch(() => {});
}

// ══════════════════════════════════════════════════════════
//  LOGIN-SEITE: nur aktiv, wenn die entsprechenden Elemente
//  existieren (also auf login.html)
// ══════════════════════════════════════════════════════════
const onLoginPage = !!document.getElementById('loginForm');

if (onLoginPage) {
  initLoginPage();
}

function initLoginPage() {
  if (new URLSearchParams(location.search).has('oauth')) { showStep('oauth'); finishGoogleLogin(); }
  else if (isGuest() && new URLSearchParams(location.search).get('gast') === 'account') showGuestRegister();
  else if (hasAccountOnDevice()) showStep('login'); else showStep('start');
  // Wer als Gast etwas eingetragen hat, erfährt vor dem Einloggen, dass es nicht mitkommt
  const gd = isGuest() && guestData();
  if (gd && ((gd.entries || []).length || (gd.accounts || []).length || gd.budget)) document.getElementById('guestLoginNote').hidden = false;
  updateLockoutUI();
  setInterval(updateLockoutUI, 1000);

  document.getElementById('regPassword').addEventListener('input', updatePwStrength);

  ['resetModal'].forEach(id => {
    const m = document.getElementById(id);
    if (m) m.addEventListener('click', e => { if (e.target === m) m.classList.remove('show'); });
  });
}

// Wer sich auf diesem Gerät schon einmal angemeldet hat, landet direkt beim Einloggen
const HAS_ACCOUNT_KEY = 'spendly_hasAccount';
function markHasAccount() { try { localStorage.setItem(HAS_ACCOUNT_KEY, '1'); } catch (e) {} }
function hasAccountOnDevice() { try { return !!localStorage.getItem(HAS_ACCOUNT_KEY); } catch (e) { return false; } }

// Ablauf: zuerst zeigen, was Spendly kann, dann einrichten (Konto, Budget),
// und erst am Schluss registrieren. Die Angaben aus dem Einrichten werden
// lokal gemerkt und beim ersten Login ins neue Konto übernommen.
function showStep(step) {
  // Liste hier drin, weil showStep schon beim Laden der Seite läuft (vor späteren const)
  const AUTH_STEPS = { start: 'startForm', goal: 'goalForm', account: 'accountForm', budget: 'budgetForm', preview: 'previewForm', login: 'loginForm', register: 'registerForm', oauth: 'oauthWait' };
  // Das Bild mit dem Handy gehört nur zum Start; CSS liest den Schritt aus data-step
  const shell = document.getElementById('authShell');
  const prev = shell ? shell.dataset.step : '';
  if (shell) shell.dataset.step = step;
  Object.entries(AUTH_STEPS).forEach(([key, id]) => {
    document.getElementById(id).hidden = key !== step;
  });
  // Übergang: vorwärts kommt der neue Schritt von rechts, zurück von links.
  // Nicht beim ersten Laden der Seite (dann ist prev der Startwert aus dem HTML).
  const ORDER = ['start', 'goal', 'account', 'budget', 'preview', 'register'];
  const el = document.getElementById(AUTH_STEPS[step]);
  if (el && prev && prev !== step && document.readyState === 'complete') {
    const back = ORDER.indexOf(step) < ORDER.indexOf(prev) || (step === 'start' && prev === 'login');
    el.classList.remove('step-in-next', 'step-in-back');
    void el.offsetWidth; // Animation neu starten
    el.classList.add(back ? 'step-in-back' : 'step-in-next');
    el.addEventListener('animationend', () => el.classList.remove('step-in-next', 'step-in-back'), { once: true });
  }
  ['onbGoalError', 'onbAccountError', 'onbBudgetError', 'loginError', 'registerError'].forEach(id => {
    const el = document.getElementById(id);
    if (el && !el.dataset.lockout) el.textContent = '';
  });
  const notice = document.getElementById('registerExistsNotice');
  if (notice) notice.hidden = true;
  // Rechtlicher Hinweis gehört nur zu Start und Registrierung
  const foot = document.querySelector('.auth-footnote');
  if (foot) foot.hidden = step !== 'start' && step !== 'register';
  window.scrollTo(0, 0);
}
function _focusFirstEmpty(ids) {
  const el = ids.map(id => document.getElementById(id)).find(i => !i.value) || document.getElementById(ids[ids.length - 1]);
  el.focus();
}

function handleStart(event) {
  event.preventDefault();
  showStep('goal');
  return false;
}

// ── EINRICHTEN VOR DER REGISTRIERUNG ─────────────────────────
// Gleiches Format wie in main.js (state.accounts, state.budget)
const _onb = { goal: '', account: null, budget: 0 };
window._onb = _onb; // liest die Vorschau (preview.html) im iframe
function _parseAmount(v) { return parseFloat(String(v).trim().replace(/[\s'’]/g, '').replace(',', '.')); }
function _uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2); }

function onbGoalNext(event) {
  if (event) event.preventDefault();
  const picked = document.querySelector('input[name="onbGoal"]:checked');
  if (!picked) { document.getElementById('onbGoalError').textContent = t('Wähle ein Ziel aus oder tippe auf «Später».'); return false; }
  _onb.goal = picked.value;
  showStep('account');
  return false;
}

// Antippen einer Ziel-Karte wählt sie und geht nach einem kurzen Moment weiter
// (die Auswahl soll noch sichtbar sein). Tastatur: Pfeiltasten wählen nur aus.
let _goalTimer = null;
document.addEventListener('click', e => {
  const card = e.target.closest && e.target.closest('.onb-goal');
  if (!card || e.detail === 0) return; // detail 0 = Tastatur, nicht weiterspringen
  clearTimeout(_goalTimer);
  _goalTimer = setTimeout(() => {
    if (document.getElementById('authShell').dataset.step === 'goal') onbGoalNext();
  }, 250);
});

function onbAccountNext(event) {
  if (event) event.preventDefault();
  const name = document.getElementById('onbAccountName').value.trim();
  const raw = document.getElementById('onbAccountBalance').value.trim();
  const balance = _parseAmount(raw);
  const err = document.getElementById('onbAccountError');
  if (!name) { err.textContent = t('Gib dem Konto einen Namen, zum Beispiel Raiffeisen, oder tippe auf «Später».'); return false; }
  if (!raw) { err.textContent = t('Gib das aktuelle Guthaben ein, zum Beispiel 1250.50, oder tippe auf «Später».'); return false; }
  if (isNaN(balance)) { err.textContent = t('Das Guthaben ist keine gültige Zahl, zum Beispiel 1250.50.'); return false; }
  _onb.account = { id: (_onb.account && _onb.account.id) || _uid(), name, balance, visible: true };
  showStep('budget');
  return false;
}
function onbBudgetNext(event) {
  if (event) event.preventDefault();
  const val = _parseAmount(document.getElementById('onbBudget').value);
  const err = document.getElementById('onbBudgetError');
  if (isNaN(val) || val <= 0) { err.textContent = t('Gib einen Betrag ein, zum Beispiel 2000, oder tippe auf «Später».'); return false; }
  _onb.budget = val;
  showPreview();
  return false;
}
// Budget-Vorschläge: Antippen füllt das Feld, gewählter Chip in Pink-hell
document.addEventListener('click', e => {
  const chip = e.target.closest('.onb-chip');
  if (!chip) return;
  const input = document.getElementById('onbBudget');
  input.value = chip.dataset.amount;
  document.getElementById('onbBudgetError').textContent = '';
  syncBudgetChips();
});
function syncBudgetChips() {
  const v = _parseAmount(document.getElementById('onbBudget').value);
  document.querySelectorAll('.onb-chip').forEach(c => {
    const on = Number(c.dataset.amount) === v;
    c.classList.toggle('on', on);
    c.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}
document.addEventListener('input', e => { if (e.target.id === 'onbBudget') syncBudgetChips(); });

function onbSkip(which) {
  if (which === 'goal') {
    _onb.goal = '';
    document.querySelectorAll('input[name="onbGoal"]').forEach(r => { r.checked = false; });
    showStep('account');
  }
  else if (which === 'account') { _onb.account = null; showStep('budget'); }
  else { _onb.budget = 0; showPreview(); }
}

// Vorschau: die Startseite der App mit den eigenen Angaben (preview.html im
// iframe). Erst beim ersten Zeigen laden; danach nur neu zeichnen.
function showPreview() {
  const frame = document.getElementById('previewFrame');
  if (!frame.getAttribute('src')) frame.src = 'preview.html';
  else { try { frame.contentWindow.renderPreview(); } catch (e) {} }
  showStep('preview');
  fitPreviewPhone();
}
// Handy und Tablet: das Handy im Rahmen so gross machen, dass es den Platz bis
// zum Knopf füllt (gleiches Seitenverhältnis), auf kleinen Handys kleiner. Am Computer gilt der Laptop aus auth.css.
const PV_RATIO = 390 / 848; // Breite zu Höhe des Bildschirms im Handy
function fitPreviewPhone() {
  const phone = document.querySelector('.onb-phone');
  if (!phone) return;
  phone.style.removeProperty('--pv-h');
  phone.style.removeProperty('--pv-scale');
  if (window.innerWidth >= 1024 || document.getElementById('authShell').dataset.step !== 'preview') return;
  const btn = document.querySelector('#previewForm .auth-submit');
  const screenH = phone.querySelector('.onb-phone-screen').getBoundingClientRect().height;
  const gap = btn.getBoundingClientRect().top - phone.getBoundingClientRect().bottom - 32; // 24 Abstand + 8 Knopf
  // Ragt die Seite über den Bildschirm hinaus (kleines Handy), um so viel kleiner
  const overflow = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const colW = phone.parentElement.getBoundingClientRect().width - 16;
  // Kleine Handys: auch kleiner werden (min. 300px), damit der Knopf sichtbar bleibt
  const h = Math.max(300, Math.min(screenH + gap - overflow, 620, colW / PV_RATIO));
  phone.style.setProperty('--pv-h', Math.round(h) + 'px');
  phone.style.setProperty('--pv-scale', (h * PV_RATIO / 390).toFixed(4));
}
window.addEventListener('resize', fitPreviewPhone);

// Tastatur am Handy: die Höhe des sichtbaren Bereichs als --vvh setzen, damit
// die Knöpfe unten über der Tastatur stehen bleiben (iPhone verkleinert die Seite nicht)
if (window.visualViewport) {
  const setVvh = () => document.documentElement.style.setProperty('--vvh', Math.round(window.visualViewport.height) + 'px');
  window.visualViewport.addEventListener('resize', setVvh);
  setVvh();
}
function onbPreviewNext(event) {
  if (event) event.preventDefault();
  showStep('register');
  return false;
}

// Nach erfolgreicher Registrierung: Angaben als lokalen Stand ablegen. main.js lädt
// ihn beim ersten Öffnen hoch, weil das neue Konto auf dem Server noch leer ist.
function saveOnboardingData() {
  if (_onb.goal) { try { localStorage.setItem('spendly_goal', _onb.goal); } catch (e) {} }
  if (!_onb.account && !(_onb.budget > 0)) return;
  try {
    const state = {
      balance: 0, budget: _onb.budget || 0, entries: [],
      accounts: _onb.account ? [_onb.account] : [],
      recurringIncome: [], recurringExpense: [], recurringTransfers: [],
      appliedRecurringMonths: [], customExpenseCats: [], customIncomeCats: [],
    };
    localStorage.setItem('budgetApp_v2', JSON.stringify(state));
    // Fremden lokalen Stand nicht mehr einem anderen Konto zuordnen
    localStorage.removeItem('budgetApp_owner');
    localStorage.removeItem('budgetApp_unsynced');
    // Die Einrichtungs-Fenster in der App sind damit erledigt
    localStorage.setItem('spendly_onboarded', '1');
  } catch (e) {}
}

// ── GASTMODUS (siehe supabase.js) ────────────────────────────
// Ohne Account in die App. Aus dem letzten Einrichtungsschritt kommen Konto und
// Budget mit, damit man gleich mit den eigenen Angaben weitermacht.
function startGuestMode(withOnboarding) {
  let data = null;
  if (withOnboarding && (_onb.account || _onb.budget > 0)) {
    data = { budget: _onb.budget || 0, accounts: _onb.account ? [_onb.account] : [] };
  }
  startGuest(data);
  window.location.href = 'index.html';
}
// Vom Gastmodus zur Registrierung («Account erstellen» in der App)
function showGuestRegister() {
  _guestRegisterView = true;
  showStep('register');
  document.getElementById('registerTitle').textContent = t('Nimm deine Einträge mit');
  document.getElementById('registerSub').textContent = t('Erstelle einen Account. Alles, was du als Gast eingetragen hast, wird übernommen und bleibt gespeichert.');
  document.getElementById('registerGuestEntry').hidden = true;
  const dots = document.querySelector('#registerForm .onb-progress');
  if (dots) dots.hidden = true;
  // Zurück führt in die App, nicht in die Einrichtung
  document.querySelectorAll('#registerForm .auth-back, #registerForm .onb-back-bottom').forEach(b => {
    b.onclick = () => { window.location.href = 'index.html'; };
  });
}
// Nach der Registrierung aus dem Gastmodus: Gast-Stand wie beim Einrichten als
// lokalen Stand ablegen. main.js lädt ihn beim ersten Login ins neue Konto hoch.
function saveGuestForAccount() {
  const data = guestData();
  endGuest();
  if (!data) return;
  try {
    localStorage.setItem('budgetApp_v2', JSON.stringify(data));
    localStorage.removeItem('budgetApp_owner');
    localStorage.removeItem('budgetApp_unsynced');
    localStorage.setItem('spendly_onboarded', '1');
  } catch (e) {}
}

// ── MIT GOOGLE ANMELDEN ─────────────────────────────────────
// Ein Knopf für beides: Gibt es zur Google-Adresse noch keinen Account, legt
// Supabase ihn an, sonst wird man eingeloggt (gleiche E-Mail wie ein
// bestehender Account = derselbe Account). Google schickt zurück auf
// login.html?oauth=google; finishGoogleLogin() macht dort den Rest.
// Was beim Einrichten eingegeben wurde, merkt sich der Tab bis zur Rückkehr.
const OAUTH_PENDING_KEY = 'spendly_oauthPending';
let _guestRegisterView = false;
function _googleBtns(disabled) {
  document.querySelectorAll('.auth-google').forEach(b => { b.disabled = disabled; b.setAttribute('aria-busy', disabled ? 'true' : 'false'); });
}
async function signInWithGoogle(from) {
  const errEl = document.getElementById(from === 'login' ? 'loginError' : 'registerError');
  if (!errEl.dataset.lockout) errEl.textContent = '';
  _googleBtns(true);
  // Einloggen: «Angemeldet bleiben» gilt auch hier. Registrieren: immer angemeldet bleiben.
  const remember = from === 'login' ? document.getElementById('loginRemember').checked : true;
  setRememberLogin(remember);
  try {
    sessionStorage.setItem(OAUTH_PENDING_KEY, JSON.stringify({ from, onb: _onb, guestRegister: _guestRegisterView }));
  } catch (e) {}
  let res;
  try {
    res = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin + '/login.html?oauth=google',
        skipBrowserRedirect: true,
        queryParams: { prompt: 'select_account' }, // Konto immer wählen lassen (geteilte Geräte)
      },
    });
  } catch (e) { res = { error: e }; }
  if (res.error || !res.data || !res.data.url) {
    errEl.textContent = t('Anmeldung mit Google hat nicht geklappt, weil die Verbindung unterbrochen wurde. Versuche es nochmals oder melde dich mit E-Mail an.');
    _googleBtns(false);
    return;
  }
  // Ist Google bei Supabase (noch) nicht eingeschaltet, zeigt Supabase sonst nur
  // eine leere Fehlerseite. Kurz vorher fragen; im Zweifel einfach weiter.
  try {
    const check = await fetch(res.data.url, { redirect: 'manual' });
    if (check.type !== 'opaqueredirect' && check.status >= 400) {
      errEl.textContent = t('Anmeldung mit Google geht gerade nicht, weil sie noch nicht eingerichtet ist. Melde dich vorerst mit E-Mail an.');
      _googleBtns(false);
      return;
    }
  } catch (e) {}
  window.location.href = res.data.url;
}

// Zurück von Google. Neuer Account: Gast-Stand bzw. Angaben aus dem Einrichten
// übernehmen (wie bei der Registrierung) und den Namen von Google als
// Benutzernamen setzen. Bestehender Account: wie Einloggen (Gast-Stand verfällt).
async function finishGoogleLogin() {
  let pending = {};
  try {
    pending = JSON.parse(sessionStorage.getItem(OAUTH_PENDING_KEY)) || {};
    sessionStorage.removeItem(OAUTH_PENDING_KEY);
  } catch (e) {}
  if (pending.onb) Object.assign(_onb, pending.onb);
  const hash = new URLSearchParams((SB_INITIAL_HASH || '').replace(/^#/, ''));
  const urlError = hash.get('error') || new URLSearchParams(location.search).get('error');
  history.replaceState(null, '', location.pathname);

  let session = null;
  if (!urlError) {
    try { session = (await sb.auth.getSession()).data.session; } catch (e) {}
  }
  if (!session) { _googleFailed(pending, urlError); return; }

  const user = session.user;
  const isNew = Math.abs(Date.parse(user.last_sign_in_at) - Date.parse(user.created_at)) < 60 * 1000;
  clearAttempts();
  markHasAccount();
  if (isNew) {
    if (isGuest()) saveGuestForAccount(); else saveOnboardingData();
    try { localStorage.setItem('spendly_firstEntryHint', '1'); } catch (_) {}
    const meta = user.user_metadata || {};
    if (!meta.username) {
      const username = String(meta.full_name || meta.name || (user.email || '').split('@')[0] || '').trim().slice(0, 30);
      try { await sb.auth.updateUser({ data: _onb.goal ? { username, goal: _onb.goal } : { username } }); } catch (e) {}
    }
  } else {
    endGuest(); // wie beim Einloggen mit E-Mail
  }
  window.location.replace('index.html');
}
function _googleFailed(pending, urlError) {
  if (pending.from === 'register') {
    if (pending.guestRegister && isGuest()) showGuestRegister(); else showStep('register');
  } else {
    showStep('login');
  }
  const errEl = document.getElementById(pending.from === 'register' ? 'registerError' : 'loginError');
  errEl.textContent = urlError === 'access_denied'
    ? t('Anmeldung mit Google abgebrochen, weil du sie bei Google nicht bestätigt hast. Versuche es nochmals oder melde dich mit E-Mail an.')
    : t('Anmeldung mit Google hat nicht geklappt, weil die Verbindung unterbrochen wurde. Versuche es nochmals oder melde dich mit E-Mail an.');
}

function goLogin() {
  const email = document.getElementById('regEmail').value.trim();
  if (email) document.getElementById('loginIdentifier').value = email;
  showStep('login');
  updateLockoutUI();
  _focusFirstEmpty(['loginIdentifier', 'loginPassword']);
}

function togglePw(inputId, btn) {
  const input = document.getElementById(inputId);
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  btn.innerHTML = `<span class="ico ico-${show ? 'eye_closed' : 'eye_open'}"></span>`;
}

// Passwortvorgaben (gleich wie die Liste unter dem Balken). Gibt zurück, was noch fehlt.
function pwMissing(val) {
  const miss = [];
  if (val.length < 8) miss.push(t('mindestens 8 Zeichen'));
  if (!(/[A-Z]/.test(val) && /[a-z]/.test(val))) miss.push(t('Gross- und Kleinbuchstaben'));
  if (!/[0-9]/.test(val)) miss.push(t('eine Zahl'));
  if (!/[^A-Za-z0-9]/.test(val)) miss.push(t('ein Sonderzeichen'));
  return miss;
}
function pwMissingText(what, miss) {
  return t('{was}, weil dem Passwort noch {fehlt} fehlt. Ergänze es, bis alle Vorgaben grün sind.', { was: t(what), fehlt: miss.length > 1 ? miss.slice(0, -1).join(', ') + ' ' + t('und') + ' ' + miss[miss.length - 1] : miss[0] });
}

function updatePwStrength() { showPwStrength('regPassword', 'pwStrength'); }
// Passwortstärke als Balken aus 4 Teilen, die sich fliessend füllen («Flow Fill»).
// Links die Stärke, rechts der nächste Tipp. Ohne Eingabe bleibt das Feld leer.
function showPwStrength(inputId, outputId) {
  const val = document.getElementById(inputId).value;
  const el = document.getElementById(outputId);
  if (!val) { el.innerHTML = ''; el.className = 'pw-strength'; return; }
  let score = 0;
  if (val.length >= 8) score++;
  if (val.length >= 12) score++;
  const mixed = /[A-Z]/.test(val) && /[a-z]/.test(val);
  const digit = /[0-9]/.test(val);
  const special = /[^A-Za-z0-9]/.test(val);
  if (mixed) score++;
  if (digit) score++;
  if (special) score++;
  const levels = [
    { label: 'Sehr schwach', cls: 'weak', bars: 1 },
    { label: 'Schwach', cls: 'weak', bars: 1 },
    { label: 'Okay', cls: 'medium', bars: 2 },
    { label: 'Gut', cls: 'medium', bars: 3 },
    { label: 'Stark', cls: 'strong', bars: 4 },
    { label: 'Sehr stark', cls: 'strong', bars: 4 },
  ];
  const lvl = levels[Math.min(score, levels.length - 1)];
  const tip = val.length >= 8 && mixed && digit && special && val.length < 12 ? t('Länger ist noch sicherer') : '';
  if (!el.querySelector('.pw-bars')) {
    el.innerHTML = '<div class="pw-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></div>'
      + '<div class="pw-meta"><span class="pw-label"></span><span class="pw-tip"></span></div>'
    + '<ul class="pw-reqs" aria-live="polite"></ul>';
  }
  el.className = 'pw-strength ' + lvl.cls + ' b' + lvl.bars;
  el.querySelectorAll('.pw-bars i').forEach((b, i) => {
    b.classList.toggle('on', i < lvl.bars);
    b.classList.toggle('head', i === lvl.bars - 1);
  });
  el.querySelector('.pw-label').textContent = t(lvl.label);
  el.querySelector('.pw-tip').textContent = tip;
  // Alle Passwortvorgaben als Liste: rot mit ×, solange eine fehlt, grün mit Häkchen, wenn erfüllt
  const reqs = [
    [val.length >= 8, t('Mindestens 8 Zeichen')],
    [mixed, t('Gross- und Kleinbuchstaben')],
    [digit, t('Mindestens eine Zahl')],
    [special, t('Mindestens ein Sonderzeichen')],
  ];
  el.querySelector('.pw-reqs').innerHTML = reqs.map(([ok, text]) =>
    `<li class="pw-req${ok ? ' ok' : ''}"><span class="ico ico-${ok ? 'check' : 'close'}" aria-hidden="true"></span>${text}<span class="sr-only">, ${t(ok ? 'erfüllt' : 'fehlt')}</span></li>`).join('');
}

function updateLockoutUI() {
  const remaining = lockRemainingMs();
  const btn = document.getElementById('loginSubmitBtn');
  const err = document.getElementById('loginError');
  if (remaining > 0) {
    btn.disabled = true;
    err.textContent = t('Zu viele Fehlversuche. Bitte in {s}s erneut versuchen.', { s: Math.ceil(remaining / 1000) }); err.dataset.lockout = '1';
  } else {
    btn.disabled = false;
    if (err.dataset.lockout) { err.textContent = ''; delete err.dataset.lockout; }
  }
}

async function handleLogin(event) {

    event.preventDefault();

    // Vor dem Request prüfen, ob aktuell eine Sperre wegen zu vieler
    // Fehlversuche aktiv ist
    if (lockRemainingMs() > 0) {
        updateLockoutUI();
        return;
    }

    const email = document.getElementById("loginIdentifier").value.trim();
    const password = document.getElementById("loginPassword").value;
    const remember = document.getElementById("loginRemember")
        ? document.getElementById("loginRemember").checked
        : true;
    const errEl = document.getElementById("loginError");
    errEl.textContent = '';

    if (!email.includes('@')) {
        errEl.textContent = t("Bitte mit deiner E-Mail-Adresse anmelden.");
        return;
    }

    // Vor dem Anmelden setzen: bestimmt, wo supabase-js die Sitzung ablegt
    setRememberLogin(remember);

    let result;
    try {
        result = await sb.auth.signInWithPassword({ email, password });
    } catch (e) {
        errEl.textContent = t("Verbindungsfehler. Bitte erneut versuchen.");
        return;
    }

    if (!result.error) {
        clearAttempts();
        markHasAccount();
        endGuest(); // Gast-Stand gehört nicht zum Account, mit dem man sich anmeldet
        window.location.href = "index.html";
    } else if (!result.error.status) {
        // supabase-js meldet Netzwerkfehler als Fehler ohne HTTP-Status
        errEl.textContent = t("Verbindungsfehler. Bitte erneut versuchen.");
    } else if (result.error.code === 'email_not_confirmed') {
        errEl.textContent =
            t("Bitte bestätige zuerst deine E-Mail-Adresse über den Link, den wir dir geschickt haben.");
    } else {
        registerFailedAttempt();
        updateLockoutUI();
        errEl.textContent = t("E-Mail oder Passwort falsch");
    }
}

async function handleRegister(event) {

    event.preventDefault();

    const username = document.getElementById("regUsername").value.trim();
    const email = document.getElementById("regEmail").value.trim();
    const password = document.getElementById("regPassword").value;
    const errEl = document.getElementById("registerError");
    const notice = document.getElementById('registerExistsNotice');
    if (notice) notice.hidden = true;
    errEl.textContent = '';
    const pwMiss = pwMissing(password);
    if (pwMiss.length) { errEl.textContent = pwMissingText('Account nicht erstellt', pwMiss); document.getElementById('regPassword').focus(); return; }

    setRememberLogin(true);

    let result;
    try {
        result = await sb.auth.signUp({
            email,
            password,
            options: {
                // Benutzername nur als Anzeigename, angemeldet wird mit E-Mail
                data: _onb.goal ? { username, goal: _onb.goal } : { username },
                emailRedirectTo: window.location.origin + '/index.html'
            }
        });
    } catch (e) {
        errEl.textContent = t("Verbindungsfehler. Bitte erneut versuchen.");
        return;
    }

    const { data, error } = result;
    if (error) {
        if (error.code === 'user_already_exists') {
            errEl.textContent = t("Diese E-Mail-Adresse ist bereits vergeben.");
            if (notice) notice.hidden = false;
        } else if (error.code === 'weak_password') {
            errEl.textContent = t("Passwort ist zu schwach. Bitte ein längeres Passwort wählen.");
        } else {
            errEl.textContent = error.message || t("Registrierung fehlgeschlagen.");
        }
        return;
    }

    markHasAccount();
    if (isGuest()) saveGuestForAccount(); else saveOnboardingData();
    // Neue Nutzer: auf der Startseite Hinweis zum ersten Eintrag zeigen
    try { localStorage.setItem('spendly_firstEntryHint', '1'); } catch (_) {}
    if (data.session) {
        // E-Mail-Bestätigung ist ausgeschaltet → direkt angemeldet
        window.location.href = "index.html";
        return;
    }

    // E-Mail-Bestätigung ist aktiv. Bei bereits registrierter Adresse liefert
    // Supabase einen Benutzer ohne Identitäten zurück (ohne Fehler).
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        errEl.textContent = t("Diese E-Mail-Adresse ist bereits vergeben.");
        if (notice) notice.hidden = false;
        return;
    }
    errEl.textContent =
        t("Fast geschafft! Wir haben dir eine E-Mail geschickt. Bitte bestätige deine Adresse über den Link und melde dich dann an.");
}

function openResetConfirm() {
  document.getElementById('resetInputStep').hidden = false;
  document.getElementById('resetSentStep').hidden = true;
  document.getElementById('resetEmailInput').value = '';
  document.getElementById('resetEmailError').textContent = '';
  const m = document.getElementById('resetModal');
  _resetReturnFocus = document.activeElement;
  m.classList.add('show');
  m.querySelector('.modal').focus({ preventScroll: true }); // Fokus ins Fenster, damit Tab dort startet
}

function closeResetConfirm() {
  document.getElementById('resetModal').classList.remove('show');
  if (_resetReturnFocus && _resetReturnFocus.focus) _resetReturnFocus.focus({ preventScroll: true });
}
// Tastatur im Fenster "Passwort zurücksetzen" (Login-Seite lädt main.js nicht):
// Escape schliesst, Tab bleibt im Fenster
let _resetReturnFocus = null;
document.addEventListener('keydown', e => {
  const m = document.getElementById('resetModal');
  if (!m || !m.classList.contains('show')) return;
  if (e.key === 'Escape') { closeResetConfirm(); return; }
  if (e.key !== 'Tab') return;
  const items = [...m.querySelectorAll('button, input')].filter(el => !el.disabled && el.offsetParent !== null);
  if (!items.length) return;
  const first = items[0], last = items[items.length - 1];
  if (e.shiftKey && (document.activeElement === first || !m.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (document.activeElement === last || !m.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
});

async function sendResetEmail() {
  const email = document.getElementById('resetEmailInput').value.trim();
  const errEl = document.getElementById('resetEmailError');
  const btn   = document.getElementById('resetSendBtn');

  errEl.textContent = '';

  if (!email || !email.includes('@')) {
    errEl.textContent = t('Bitte eine gültige E-Mail-Adresse eingeben.');
    return;
  }

  btn.disabled    = true;
  btn.textContent = '…';

  try {
    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + '/reset-password.html',
    });
    if (error && error.status === 429) {
      errEl.textContent = t('Zu viele Anfragen. Bitte in ein paar Minuten erneut versuchen.');
      return;
    }
    // Sonst immer Erfolg zeigen (kein User-Enumeration)
    document.getElementById('resetInputStep').hidden = true;
    document.getElementById('resetSentStep').hidden = false;
  } catch (e) {
    errEl.textContent = t('Verbindungsfehler. Bitte erneut versuchen.');
  } finally {
    btn.disabled    = false;
    btn.textContent = t('Link senden');
  }
}

// Profilinfos in den Einstellungen befüllen, falls vorhanden
renderAuthProfile();
initProfilePage();

// Link aus der Mail "Passwort geändert": Fenster "Passwort zurücksetzen" gleich öffnen
if (onLoginPage && new URLSearchParams(location.search).get('reset') === '1') openResetConfirm();
