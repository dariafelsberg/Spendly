/* ==========================================================
 * main.js – gemeinsamer Code für alle Seiten
 * Konstanten, State, Speichern/Laden (localStorage + Server), Wiederkehrende
 * Buchungen, App-Menü, Budget-Modal, Eintragszeile und Helper.
 * Muss VOR der seitenspezifischen Datei in assets/js/pages/ geladen werden.
 ========================================================== */

// ── CONSTANTS
const EXPENSE_CATEGORIES = [
  { name: 'Rechnungen',      icon: 'bill', color: '#e8533a' },
  { name: 'Auto',            icon: 'car', color: '#4e8cf5' },
  { name: 'Telefon',         icon: 'phone', color: '#a78bfa' },
  { name: 'Restaurants',     icon: 'restaurant', color: '#f59e42' },
  { name: 'Lebensmittel',    icon: 'shoppingbasket', color: '#34d399' },
  { name: 'Geschenke',       icon: 'gift', color: '#f472b6' },
  { name: 'Gesundheit',      icon: 'pill', color: '#0e7490' },
  { name: 'Wohnen',          icon: 'house', color: '#fb923c' },
  { name: 'Online Shopping', icon: 'package', color: '#c084fc' },
  { name: 'Haustiere',       icon: 'paw', color: '#4ade80' },
  { name: 'Sport',           icon: 'sport', color: '#38bdf8' },
  { name: 'ÖV',              icon: 'oev', color: '#f87171' },
  { name: 'Hygieneartikel',  icon: 'hygiene', color: '#a3e635' },
  { name: 'Shopping',         icon: 'shoppingbag', color: '#7c3aed' },
  { name: 'Abos',             icon: 'subscription', color: '#6366f1' },
  { name: 'Schulden',         icon: 'bank', color: '#9f1239' },   // Raten aus «Planen»
];
const INCOME_CATEGORIES = [
  { name: 'Lohn',      icon: 'wallet', color: '#16a34a' },
  { name: 'Sackgeld',  icon: 'coin', color: '#84cc16' },
  { name: 'Sonstiges', icon: 'tag', color: '#4ade80' },
  { name: 'Rückzahlung', icon: 'refund', color: '#0d9488' },   // geliehenes Geld zurück («Planen»)
];
// Eigene Kategorien, die gleich heissen wie eine fixe (z.B. ein früher selbst erstelltes «Abos»), nicht doppelt zeigen
function withoutBuiltInNames(list, builtIn) {
  const names = builtIn.map(c => c.name.toLowerCase());
  return (list || []).filter(c => !names.includes(String(c.name).toLowerCase()));
}
// Alle Kategorien: feste und eigene
function allExpenseCats() { return [...EXPENSE_CATEGORIES, ...withoutBuiltInNames(state.customExpenseCats, EXPENSE_CATEGORIES)]; }
function allIncomeCats()  { return [...INCOME_CATEGORIES,  ...withoutBuiltInNames(state.customIncomeCats,  INCOME_CATEGORIES)]; }
function allCats()        { return [...allExpenseCats(), ...allIncomeCats()]; }
// Kategorie zu einem gespeicherten Namen; unbekannt (z.B. gelöscht): graue Ersatz-Kategorie
function catByName(name) { return allCats().find(c => c.name === name) || { color: '#ccc', emoji: '?' }; }

// Icon einer Kategorie: Standard-Kategorien und neue eigene Kategorien haben ein SVG-Icon (assets/icons/ui).
// Ältere eigene Kategorien haben noch ein Emoji, das weiterhin angezeigt wird.
function iconHtml(name, color) {
  return `<span class="ico ico-${esc(name)}"${color ? ` style="--c:${esc(color)}"` : ''}></span>`;
}
function catIcon(cat) {
  return cat.icon ? iconHtml(cat.icon, cat.color) : esc(cat.emoji || '');
}
// Für <option>-Texte (dort ist kein HTML möglich): nur eigene Kategorien zeigen ihr Emoji.
function catOptionLabel(cat) {
  return esc(cat.icon ? catName(cat.name) : `${cat.emoji} ${cat.name}`);
}
// Name einer Kategorie in der gewählten Sprache. Gespeichert wird immer der deutsche Name,
// eigene Kategorien bleiben, wie man sie benannt hat (nicht im Wörterbuch).
function catName(name) { return t(name); }
// «1 Eintrag» / «5 Einträge»
function nEntries(n) { return n === 1 ? t('1 Eintrag') : t('{n} Einträge', { n }); }

// ── SICHERHEIT: eigene Texte (Namen, Notizen …) nie als HTML einfügen
// esc() macht aus < > & " ' harmlose Zeichen, damit eingegebener Text nicht
// als Code ausgeführt wird. jsArg() für Werte in onclick="…('…')".
function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}
function jsArg(v) { return esc(JSON.stringify(String(v))); }

// ── STATE
let state = {
  balance: 0, budget: 0,
  entries: [], accounts: [],
  recurringIncome: [], recurringExpense: [], recurringTransfers: [],
  appliedRecurringMonths: [],
  customExpenseCats: [], customIncomeCats: [],
  goals: [], debts: [],
  currency: cur(), lang: null,   // Hauptwährung (neu: Vorschlag nach Land, siehe i18n.js) und Sprache (mit dem Account synchronisiert)
  entryType: 'expense', editId: null,
  accountEditId: null, recurringEditId: null, recurringType: 'income',
  customCatEditId: null, customCatType: 'expense',
};

function sanitizeState() {
  if (!Array.isArray(state.entries))          state.entries = [];
  if (!Array.isArray(state.accounts))         state.accounts = [];
  if (!Array.isArray(state.recurringIncome))  state.recurringIncome = [];
  if (!Array.isArray(state.recurringExpense)) state.recurringExpense = [];
  if (!Array.isArray(state.recurringTransfers)) state.recurringTransfers = [];
  if (!Array.isArray(state.appliedRecurringMonths)) state.appliedRecurringMonths = [];
  if (!Array.isArray(state.customExpenseCats))  state.customExpenseCats = [];
  if (!Array.isArray(state.customIncomeCats))   state.customIncomeCats = [];
  if (!Array.isArray(state.goals))              state.goals = [];
  if (!Array.isArray(state.debts))              state.debts = [];
  state.debts.forEach(d => { if (!Array.isArray(d.payments)) d.payments = []; });
  if (!I18N.currencies.includes(state.currency)) state.currency = 'CHF';
  if (!I18N.langs.includes(state.lang)) state.lang = null;
  state.entries = state.entries.filter(e => e && typeof e.date === 'string' && typeof e.amount === 'number');
  // Migration: alte globale Monats-Markierung (appliedRecurringMonths) auf das
  // neue Pro-Regel-Tracking (lastAppliedMonth) übertragen, damit Regeln aus
  // der alten Version nicht plötzlich für längst vergangene Monate erneut
  // Buchungen anlegen. Läuft nur einmal, solange eine Regel noch kein
  // lastAppliedMonth hat.
  if (state.appliedRecurringMonths.length) {
    const lastGlobal = state.appliedRecurringMonths.slice().sort().pop();
    [...state.recurringIncome, ...state.recurringExpense, ...state.recurringTransfers].forEach(r => {
      if (!r.lastAppliedMonth) r.lastAppliedMonth = lastGlobal;
    });
  }
}

// ── RECURRING ENGINE ────────────────────────────────────────
// Wandelt wiederkehrende Einnahmen/Ausgaben in echte Buchungen
// (state.entries) um — jeweils am Tag des Monats, der beim Anlegen
// der Regel als Startdatum gewählt wurde (z.B. 15. für Lohn ab dem
// 15.). Existiert dieser Tag in einem kürzeren Monat nicht (z.B. 31.
// in einem 30-Tage-Monat), wird auf den letzten Tag des Monats
// geklemmt (day-clamping).
// Pro Regel merkt sich `lastAppliedMonth`, bis wohin bereits gebucht
// wurde. So werden auch neu angelegte Regeln mit einem in der
// Vergangenheit liegenden Startdatum rückwirkend nachgetragen (bis
// max. 24 Monate zurück), statt nur ab dem aktuellen Monat zu greifen.
function monthKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function addMonths(mKey, n) {
  const [y, m] = mKey.split('-').map(Number);
  return monthKey(new Date(y, m - 1 + n, 1));
}
// Tag des Monats, an dem eine Regel fällig ist (aus dem Startdatum),
// geklemmt auf die tatsächliche Anzahl Tage im jeweiligen Monat.
function recurringDayFor(r, year, month1based) {
  const startDay = r.createdAt ? new Date(r.createdAt + 'T00:00:00').getDate() : 1;
  const daysInMonth = new Date(year, month1based, 0).getDate();
  return Math.min(startDay, daysInMonth);
}
function applyRuleRecurring(r, type) {
  const today    = new Date();
  const todayKey = dateKey(today);
  const nowKey   = monthKey(today);
  const startDate = r.createdAt || todayKey;
  const startKey  = r.createdAt ? monthKey(new Date(r.createdAt + 'T00:00:00')) : nowKey;
  let cursor = r.lastAppliedMonth ? addMonths(r.lastAppliedMonth, 1) : startKey;
  // Nachholen auf max. 24 Monate begrenzen, damit das nicht ausufert
  const earliest = addMonths(nowKey, -23);
  if (cursor < earliest) cursor = earliest;
  let changed = false;
  while (cursor <= nowKey) {
    const [y, m] = cursor.split('-').map(Number);
    const day = recurringDayFor(r, y, m);
    let dateStr = `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    // Im Startmonat erst buchen, wenn das gewählte Startdatum tatsächlich
    // erreicht ist (z.B. Startdatum "morgen" -> heute noch nicht buchen).
    if (cursor === startKey && startDate > todayKey) break;
    // Im aktuellen Monat erst buchen, sobald der fällige Tag wirklich
    // erreicht ist — sonst würde z.B. der Lohn vom 15. schon am 1.
    // des Monats als bereits erhalten erscheinen.
    if (cursor === nowKey && dateStr > todayKey) break;
    // Nachhol-Buchungen für bereits vergangene Monate behalten ihr
    // tatsächliches Datum (dateStr wurde oben bereits mit cursors
    // Jahr/Monat berechnet), damit sie im jeweiligen vergangenen Monat
    // vom Budget abgezogen werden statt immer im aktuellen Monat.
    if (type === 'transfer') {
      state.entries.push({
        id: uid(), type: 'transfer', amount: r.amount, category: 'Interne Überweisung',
        note: r.name, date: dateStr, fromAccountId: r.fromAccountId, toAccountId: r.toAccountId, recurringId: r.id,
      });
      applyTransferDelta(r.fromAccountId, r.toAccountId, r.amount);
    } else {
      // Bei Ausgaben-Regeln mit "Nur Konto" wird die Buchung nicht ins Budget gerechnet.
      const entryType = (type === 'expense' && r.accountOnly) ? 'account-only' : type;
      state.entries.push({
        id: uid(), type: entryType, amount: r.amount, category: r.category,
        note: r.name, date: dateStr, accountId: r.accountId || '', recurringId: r.id,
      });
      applyAccountDelta(r.accountId || '', r.amount, entryType);
    }
    r.lastAppliedMonth = cursor;
    changed = true;
    cursor = addMonths(cursor, 1);
  }
  return changed;
}
// Korrigiert bereits gebuchte Einträge, die noch mit der alten Logik
// (immer auf den 1. des Monats) angelegt wurden, auf den korrekten
// Tag der jeweiligen Regel. Läuft einmalig beim Laden.
function correctRecurringEntryDates() {
  const rulesById = {};
  [...state.recurringIncome, ...state.recurringExpense, ...state.recurringTransfers].forEach(r => { rulesById[r.id] = r; });
  let changed = false;
  state.entries.forEach(e => {
    if (!e.recurringId) return;
    const r = rulesById[e.recurringId];
    if (!r || !r.createdAt) return;
    const [y, m, d] = e.date.split('-').map(Number);
    const correctDay = recurringDayFor(r, y, m);
    if (d !== correctDay) {
      e.date = `${y}-${String(m).padStart(2, '0')}-${String(correctDay).padStart(2, '0')}`;
      changed = true;
    }
  });
  // Hinweis: Die frühere Neuverteilung der Buchungen auf fortlaufende Monate
  // (inkl. Zurücksetzen von lastAppliedMonth) wurde entfernt. Sie machte manuell
  // gelöschte automatische Buchungen beim nächsten Laden wieder rückgängig.
  return changed;
}
// Prüft alle Regeln auf fällige Monate (und holt verpasste Monate nach,
// falls die App länger nicht geöffnet wurde oder eine Regel neu mit
// vergangenem Startdatum angelegt wurde) und speichert bei Änderungen.
function applyDueRecurring() {
  let changed = correctRecurringEntryDates();
  if (state.recurringIncome.length || state.recurringExpense.length || state.recurringTransfers.length) {
    state.recurringIncome.forEach(r    => { if (applyRuleRecurring(r, 'income'))    changed = true; });
    state.recurringExpense.forEach(r   => { if (applyRuleRecurring(r, 'expense'))   changed = true; });
    state.recurringTransfers.forEach(r => { if (applyRuleRecurring(r, 'transfer'))  changed = true; });
  }
  // Vor dem Server-Abgleich nicht speichern: sonst würde der (evtl. veraltete)
  // localStorage-Stand zum Server geschickt und neuere Server-Daten überschreiben.
  if (changed && serverLoaded) saveState();
  return changed;
}

// ── SEITEN-HOOK ──────────────────────────────────────────────
// Jede Seite registriert hier, wie sie sich neu zeichnet. main.js ruft das
// auf, wenn die Server-Daten eingetroffen sind oder ein Eintrag gelöscht wurde.
let pageRender = () => {};
function registerPageRender(fn) { pageRender = fn; }

// true, sobald alle Daten da sind (Server-Abgleich fertig, fehlgeschlagen oder
// nach spätestens 6 s, z.B. bei sehr langsamem Netz). Erst dann verschwindet
// der Ladebildschirm (Skeleton, Klasse is-loading auf <html>) und die Seite
// wird gezeichnet.
let dataReady = false;
function _finishLoad() {
  if (dataReady) return;
  dataReady = true;
  document.documentElement.classList.remove('is-loading');
  pageRender();
}
setTimeout(_finishLoad, 6000);

// Sofort aus localStorage laden (damit die UI nicht leer flackert)
// Danach asynchron vom Server nachladen und überschreiben
function loadState() {
  if (GUEST) { _loadGuestState(); return; }
  try {
    const s = localStorage.getItem('budgetApp_v2');
    if (s) Object.assign(state, JSON.parse(s));
  } catch(e) {}
  sanitizeState();
  applyDueRecurring();

  // Server-Daten aus Supabase nachladen (überschreibt localStorage, ausser es
  // gibt lokale Änderungen, die der Server noch nicht bestätigt hat)
  sb.auth.getSession()
    .then(({ data: { session } }) => {
      if (!session) { _finishLoad(); return { error: true }; }
      sbAccessToken = session.access_token;
      _claimLocalData(session.user.id);
      // Einmalig: Daten vom alten PHP-Server übernehmen, falls für diese
      // E-Mail-Adresse welche importiert wurden (siehe supabase/schema.sql)
      return sb.rpc('claim_legacy_data')
        .then(({ data: claimed }) => {
          // Übernommene Server-Daten gehen vor ungesendeten lokalen Änderungen
          if (claimed) { try { localStorage.removeItem(UNSYNCED_KEY); } catch(e) {} }
        }, () => {})
        .then(() => sb.from('user_data').select('payload').maybeSingle());
    })
    .then(({ data: row, error }) => {
      serverLoaded = true;
      if (error) { _finishLoad(); return; }
      if (!row) {
        // Noch kein Datensatz (neues Konto oder Umzug vom alten Server):
        // vorhandene lokale Daten als ersten Stand hochladen
        _synced = {};
        _pushToServer();
        _finishLoad();
        return;
      }
      const res = { data: row.payload || {} };
      if (_hasUnsynced()) {
        // Letztes Speichern kam nicht beim Server an (z.B. Seite zu schnell
        // gewechselt oder offline) → lokalen Stand behalten und nur das
        // nachsenden, was sich vom Server-Stand unterscheidet.
        _markSynced(res.data);
        _pushToServer();
        _finishLoad();
        return;
      }
      // Auch leere Serverdaten ({}) übernehmen, damit ein frisches Gerät
      // nicht mit veralteten localStorage-Daten hängen bleibt
      Object.assign(state, res.data);
      sanitizeState();
      _markSynced(_payload());
      if (_syncLocalePrefs()) return; // andere Sprache/Währung im Account: Seite lädt neu
      applyDueRecurring();
      // localStorage als Cache aktualisieren
      _persistLocal();
      // UI neu rendern mit Server-Daten: jede Seite meldet ihre Render-Funktion
      // per registerPageRender() an (siehe assets/js/pages/*.js)
      if (dataReady) pageRender(); else _finishLoad();
    })
    .catch(() => { // Offline? localStorage-Daten behalten
      serverLoaded = true; _finishLoad();
      if (!navigator.onLine) showToast('Du bist offline', { type: 'offline', text: 'Du siehst den zuletzt gespeicherten Stand. Neue Einträge werden übertragen, sobald du wieder online bist.', duration: 8000 });
    });
}

// Sprache und Hauptwährung aus dem Account auf dieses Gerät übernehmen (localStorage,
// weil i18n.js sie schon im <head> braucht). Weicht etwas ab, lädt die Seite neu.
function _syncLocalePrefs() {
  let reload = false;
  if (state.currency && state.currency !== cur()) { I18N.setCur(state.currency); reload = true; }
  if (state.lang && state.lang !== I18N.lang) { I18N.setLang(state.lang); reload = true; }
  if (reload) { _persistLocal(); location.reload(); }
  return reload;
}

// true, sobald der erste Server-Abgleich in loadState() durch ist.
let serverLoaded = false;
// Unsichtbare Markierung (nur im localStorage) für lokale Änderungen,
// die der Server noch nicht bestätigt hat.
const UNSYNCED_KEY = 'budgetApp_unsynced';
let _saveSeq = 0;
function _hasUnsynced() {
  try { return !!localStorage.getItem(UNSYNCED_KEY); } catch(e) { return false; }
}

// Merkt sich, welchem Konto die lokale Kopie gehört. Meldet sich auf dem
// Gerät ein anderes Konto an, wird die fremde lokale Kopie verworfen, damit
// sie nicht in dessen Konto hochgeladen wird.
const OWNER_KEY = 'budgetApp_owner';
function _claimLocalData(userId) {
  let owner = null;
  try { owner = localStorage.getItem(OWNER_KEY); } catch(e) {}
  if (owner && owner !== userId) {
    Object.assign(state, { currency: I18N.defaultCur, lang: null,
      balance: 0, budget: 0, entries: [], accounts: [],
      recurringIncome: [], recurringExpense: [], recurringTransfers: [],
      appliedRecurringMonths: [], customExpenseCats: [], customIncomeCats: [],
      goals: [], debts: [],
    });
    try {
      localStorage.removeItem('budgetApp_v2');
      localStorage.removeItem(UNSYNCED_KEY);
    } catch(e) {}
    pageRender();
  }
  try { localStorage.setItem(OWNER_KEY, userId); } catch(e) {}
}

function _payload() {
  const { balance, budget, entries, accounts, recurringIncome, recurringExpense, recurringTransfers, appliedRecurringMonths, customExpenseCats, customIncomeCats, goals, debts, currency, lang } = state;
  return { balance, budget, entries, accounts, recurringIncome, recurringExpense, recurringTransfers, appliedRecurringMonths, customExpenseCats, customIncomeCats, goals, debts, currency, lang };
}

function _persistLocal() {
  if (GUEST) { try { localStorage.setItem(GUEST_DATA_KEY, JSON.stringify(_payload())); } catch (e) {} return; }
  localStorage.setItem('budgetApp_v2', JSON.stringify(_payload()));
}

// Zuletzt vom Server bestätigter Stand, pro Bereich (budget, accounts, …) als
// JSON-String. Daran wird erkannt, welche Bereiche sich geändert haben.
let _synced = {};
function _markSynced(data) {
  Object.keys(_payload()).forEach(k => { _synced[k] = JSON.stringify(data[k]); });
}

function saveState() {
  _persistLocal();
  if (GUEST) return; // Gast: nur auf diesem Gerät, nichts an den Server
  try { localStorage.setItem(UNSYNCED_KEY, '1'); } catch(e) {}
  // Vor dem ersten Server-Abgleich ist unbekannt, was sich geändert hat;
  // loadState() sendet die Änderungen dann nach (Markierung ist gesetzt).
  if (serverLoaded) _pushToServer();
}

// Sendet nur die Bereiche, die sich seit dem letzten bestätigten Stand
// geändert haben — asynchron, kein await, UI bleibt reaktiv.
function _pushToServer() {
  const current = _payload();
  const changed = {}, sentJson = {};
  Object.keys(current).forEach(k => {
    const json = JSON.stringify(current[k]);
    if (json !== _synced[k]) { changed[k] = current[k]; sentJson[k] = json; }
  });
  const seq = ++_saveSeq;
  if (!Object.keys(changed).length) {
    try { localStorage.removeItem(UNSYNCED_KEY); } catch(e) {}
    if (_syncNoticeShown) { _syncNoticeShown = false; showToast('Wieder verbunden', { text: 'Alle Änderungen sind übertragen.', key: 'sync' }); }
    return;
  }
  // Ohne Token (abgemeldet/abgelaufen) bleibt die Markierung gesetzt und
  // wird beim nächsten Laden nachgesendet
  if (!sbAccessToken) return;
  const body = JSON.stringify({ patch: changed });
  // Direkt per fetch statt supabase-js, damit keepalive möglich ist:
  // Request läuft weiter, auch wenn direkt die Seite gewechselt wird
  // (Browser erlauben das nur bis ca. 64 KB)
  fetch(SUPABASE_URL + '/rest/v1/rpc/save_user_data', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': SUPABASE_ANON_KEY,
      'Authorization': 'Bearer ' + sbAccessToken
    },
    keepalive: body.length < 60000,
    body
  })
    .then(r => {
      if (!r.ok) { _notifySyncProblem('Nicht auf dem Server gespeichert', 'Der Server hat nicht geantwortet. Deine Änderung ist auf diesem Gerät gesichert.', 'error'); return; }
      Object.assign(_synced, sentJson);
      if (_syncNoticeShown) { _syncNoticeShown = false; showToast('Wieder verbunden', { text: 'Alle Änderungen sind übertragen.', key: 'sync' }); }
      // Nur der zuletzt gesendete Stand darf die Markierung entfernen
      if (seq === _saveSeq) {
        try { localStorage.removeItem(UNSYNCED_KEY); } catch(e) {}
      }
    })
    .catch(() => _notifySyncProblem('Du bist offline', 'Deine Änderung ist auf diesem Gerät gespeichert und wird übertragen, sobald du wieder online bist.', 'offline')); // bleibt markiert und wird beim nächsten Laden nachgesendet
}
// Hinweis bleibt stehen, bis man ihn schliesst oder "Erneut versuchen" klappt
let _syncNoticeShown = false;
function _notifySyncProblem(title, text, type) {
  const firstTime = !_syncNoticeShown;
  _syncNoticeShown = true;
  // key 'sync': dieselbe Meldung wird an ihrem Platz aktualisiert; "Erneut versuchen" lässt sie stehen,
  // bis das Ergebnis da ist ("Wieder verbunden" oder nochmals dieser Hinweis)
  setTimeout(() => showToast(title, { type, text, sticky: true, key: 'sync',
    action: { label: 'Erneut versuchen', replace: true, onClick: _pushToServer } }), firstTime ? 1700 : 0); // erst nach "Gespeichert"
}

// ── GASTMODUS (siehe supabase.js) ─────────────────────────────
// Stand nur aus dem eigenen Gast-Schlüssel, nie aus budgetApp_v2: Dort kann
// die Kopie eines Accounts liegen, die den Gast nichts angeht.
function _loadGuestState() {
  const data = guestData();
  if (data) Object.assign(state, data);
  sanitizeState();
  serverLoaded = true; // es gibt keinen Server-Abgleich, auf den gewartet werden muss
  applyDueRecurring();
  document.addEventListener('DOMContentLoaded', _finishLoad);
}
function goRegisterFromGuest() { window.top.location.href = 'login.html?gast=account'; }
// Gast beenden: alles im Tab löschen und zurück zum Start. Erst nach dem
// zweiten Tippen (Knopf in der Meldung), weil es sich nicht rückgängig machen lässt.
function endGuestMode() {
  showToast('Gastmodus beenden?', { type: 'deleted', sticky: true, key: 'guest',
    text: 'Alles, was du als Gast eingetragen hast, wird gelöscht. Erstelle vorher einen Account, wenn du es behalten willst.',
    action: { label: 'Beenden und löschen', onClick: () => { endGuest(); window.top.location.href = 'login.html'; } } });
}
// Kurzer Satz für Meldungen nach dem Speichern
const _GUEST_SAVED = 'Auf diesem Gerät gespeichert';
function _guestBar() {
  const bar = document.createElement('div');
  bar.className = 'guest-bar';
  bar.setAttribute('role', 'note');
  bar.innerHTML = `
    <span class="guest-bar-ico" aria-hidden="true"><span class="ico ico-clock"></span></span>
    <p class="guest-bar-text"><b></b> <span></span> <span class="guest-bar-more"></span></p>
    <button type="button" class="guest-bar-btn"></button>`;
  bar.querySelector('b').textContent = t('Gastmodus.');
  // Auf dem Handy nur der erste Satz, damit die Leiste schmal bleibt
  bar.querySelector('.guest-bar-text span').textContent = t('Nur auf diesem Gerät gespeichert.');
  bar.querySelector('.guest-bar-more').textContent = t('Mit einem Account sind deine Einträge gesichert und auf allen Geräten da.');
  const btn = bar.querySelector('.guest-bar-btn');
  btn.textContent = t('Account erstellen');
  btn.onclick = goRegisterFromGuest;
  return bar;
}
document.addEventListener('DOMContentLoaded', () => {
  if (!GUEST || window.top !== window) return; // Leiste und Hinweise nicht im Menü-Fenster (iframe)
  // Vor .app-shell, nicht darin: Ab 768px ist die Shell ein Raster mit festen Zeilen
  const shell = document.querySelector('.app-shell');
  document.body.insertBefore(_guestBar(), shell && shell.parentNode === document.body ? shell : document.body.firstChild);
  // Einmal pro Tab ausführlich erklären, was Gastmodus heisst
  if (!guestSeen('welcome', true)) {
    setTimeout(() => showToast('Du nutzt Spendly als Gast', { type: 'guest', sticky: true, key: 'guest',
      text: 'Deine Einträge bleiben nur in diesem Browser auf diesem Gerät. Löschst du die Browserdaten, sind sie weg. Mit einem Account sind sie gesichert.',
      action: { label: 'Account erstellen', onClick: goRegisterFromGuest } }), 400);
  }
});

// ── APP MENU (Header-Icon-Overlay) ────────────────────────────
let _appMenuCloseTimer = null;
function toggleAppMenu(forceState) {
  const el = document.getElementById('appMenuOverlay');
  if (!el) return;
  const open = typeof forceState === 'boolean' ? forceState : !el.classList.contains('show');
  clearTimeout(_appMenuCloseTimer);
  if (open) {
    el.classList.add('open');        // im Layout einblenden (noch unsichtbar, Panel unten ausserhalb)
    void el.offsetWidth;             // Reflow erzwingen, damit die Transition vom Startzustand aus läuft
    el.classList.add('show');        // Panel fährt hoch, Hintergrund blendet ein
  } else {
    el.classList.remove('show');     // Panel fährt runter, Hintergrund blendet aus
    _appMenuCloseTimer = setTimeout(() => el.classList.remove('open'), 320); // erst nach der Animation ausblenden
  }
}
function closeAppMenu() { toggleAppMenu(false); }

// ── BUDGET-FENSTER (nur auf Home; in den Einstellungen wird das Budget direkt im Feld geändert)
const IS_HOME = !!document.getElementById('donutSvg');
function openBudgetModal() { document.getElementById('budgetInput').value = state.budget || ''; document.getElementById('budgetModal').classList.add('show'); }
function closeBudgetModal() { document.getElementById('budgetModal').classList.remove('show'); }
function saveBudget() {
  const val = parseAmount(document.getElementById('budgetInput').value);
  if (!isNaN(val) && val >= 0) {
    state.budget = val; saveState();
    if (IS_HOME) { renderBudgetCard(); renderDonut(); }
  }
  closeBudgetModal();
}

// ── EINTRÄGE: inneres Markup einer Eintragszeile, gemeinsam für die Home-Liste und die
// Monatsliste bei «Analyse» (der Kalender hat eine eigene, kürzere Zeile ohne Knöpfe).
function entryRowInner(e) {
  if (e.type === 'transfer') {
    const fromAcc = state.accounts.find(a => a.id === e.fromAccountId);
    const toAcc   = state.accounts.find(a => a.id === e.toAccountId);
    return `
        <div class="tx-cat-dot" style="background:#7c93ff"></div>
        <div class="tx-info">
          <div class="tx-cat-label">${iconHtml('transfer', '#7c93ff')} ${t('Interne Überweisung')}</div>
          <div class="tx-note">${formatRelDate(e.date)} · ${e.note ? esc(e.note) + ' · ' : ''}${fromAcc ? esc(fromAcc.name) : '?'} → ${toAcc ? esc(toAcc.name) : '?'}</div>
        </div>
        <div class="tx-amount" style="color:var(--transfer-text)">${formatNum(e.amount)}${baseCurHtml(e)}</div>
        <div class="tx-actions">
          <button class="tx-btn" onclick="editEntry(${jsArg(e.id)})" aria-label="${t('Bearbeiten')}"><span class="ico ico-pencil"></span></button>
          <button class="tx-btn delete" onclick="deleteEntry(${jsArg(e.id)})" aria-label="${t('Löschen')}"><span class="ico ico-trash"></span></button>
        </div>`;
  }
  const cat = catByName(e.category);
  const isInc = e.type === 'income';
  const isAccOnly = e.type === 'account-only';
  const acc = e.accountId ? state.accounts.find(a => a.id === e.accountId) : null;
  const accTag = acc ? `<span class="tx-account-tag">${iconHtml('bank')} ${esc(acc.name)}</span>` : '';
  const accOnlyBadge = isAccOnly ? `<span class="tx-account-tag tx-acconly-tag">${t('nur Konto')}</span>` : '';
  return `
      <div class="tx-cat-dot" style="background:${cat.color}"></div>
      <div class="tx-info">
        <div class="tx-cat-label">${catIcon(cat)} ${esc(catName(e.category))}</div>
        <div class="tx-note">${formatRelDate(e.date)}${(e.note || accTag || accOnlyBadge) ? ' · ' : ''}${e.note ? esc(e.note) + (accTag || accOnlyBadge ? ' · ' : '') : ''}${accTag}${accOnlyBadge}</div>
        ${tagChipsHtml(e.tags)}
      </div>
      <div class="tx-amount ${isInc ? 'income' : 'expense'}">${isInc ? '+' : '−'}${formatNum(e.amount)}${baseCurHtml(e)}${e.fx ? `<span class="tx-fx">${formatNum(e.fx.amt)} ${esc(e.fx.cur)}</span>` : ''}</div>
      <div class="tx-actions">
        <button class="tx-btn" onclick="editEntry(${jsArg(e.id)})" aria-label="${t('Bearbeiten')}"><span class="ico ico-pencil"></span></button>
        <button class="tx-btn delete" onclick="deleteEntry(${jsArg(e.id)})" aria-label="${t('Löschen')}"><span class="ico ico-trash"></span></button>
      </div>`;
}

// Einträge von vor einem Wechsel der Hauptwährung behalten ihre alte Währung (e.base)
function baseCurHtml(e) { return e.base && e.base !== cur() ? ' ' + esc(e.base) : ''; }

// ── FREMDWÄHRUNG: Kurse der Europäischen Zentralbank über unsere Funktion api/rates.js
// (keine fremde Adresse im Browser, CSP bleibt 'self'). Kurse werden pro Tag im Gerät gemerkt,
// damit es auch offline mit dem letzten bekannten Kurs geht.
const FX_CACHE_KEY = 'spendly_fx';
function _fxCache() { try { return JSON.parse(localStorage.getItem(FX_CACHE_KEY)) || {}; } catch (e) { return {}; } }
function _fxRemember(key, val) {
  try {
    const c = _fxCache(); c[key] = val;
    const keys = Object.keys(c); if (keys.length > 200) keys.slice(0, keys.length - 200).forEach(k => delete c[k]);
    localStorage.setItem(FX_CACHE_KEY, JSON.stringify(c));
  } catch (e) {}
}
// Kurs from→to für ein Datum (YYYY-MM-DD). Ergebnis { rate, date, stale } oder null.
// stale: Kurs eines anderen Tages aus dem Gerät, weil der Server nicht erreichbar war.
function fxRate(from, to, date) {
  if (from === to) return Promise.resolve({ rate: 1, date, stale: false });
  const today = dateKey(new Date());
  const day = !date || date > today ? today : date;
  const key = `${from}-${to}-${day}`;
  const hit = _fxCache()[key];
  if (hit && day < today) return Promise.resolve({ ...hit, stale: false });
  return fetch(`/api/rates?from=${from}&to=${to}&date=${day}`)
    .then(r => r.ok ? r.json() : Promise.reject())
    .then(d => {
      if (!d || !(d.rate > 0)) return Promise.reject();
      const val = { rate: d.rate, date: d.date || day };
      _fxRemember(key, val);
      return { ...val, stale: false };
    })
    .catch(() => {
      if (hit) return { ...hit, stale: false };
      // Letzter bekannter Kurs dieses Paars (nächstes Datum davor, sonst irgendeiner)
      const c = _fxCache();
      const same = Object.keys(c).filter(k => k.startsWith(`${from}-${to}-`)).sort();
      const before = same.filter(k => k.slice(-10) <= day);
      const k = before.pop() || same.pop();
      return k ? { ...c[k], stale: true } : null;
    });
}

// Kontoart: 'saving' = Sparkonto (unter Planen mit Sparzielen verknüpfbar), sonst Alltagskonto
function isSavingAccount(a) { return !!a && a.kind === 'saving'; }

// ── TAGS: quer zu den Kategorien, z.B. «Ferien-Italien». Gespeichert ohne «#» in entry.tags.
function normTag(t) { return String(t || '').trim().replace(/^#+/, '').replace(/\s+/g, '-').slice(0, 30); }
// Alle bisher benutzten Tags, häufigste zuerst (gleiche Schreibweise unabhängig von Gross/Klein)
function allTags() {
  const count = new Map();
  state.entries.forEach(e => (e.tags || []).forEach(t => {
    const key = t.toLowerCase();
    const cur = count.get(key) || { name: t, n: 0, last: '' };
    cur.n++; if (e.date > cur.last) cur.last = e.date;
    count.set(key, cur);
  }));
  return [...count.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'de'));
}
function tagChipsHtml(tags) {
  return (tags || []).length ? `<span class="tx-tags">${tags.map(t => `<span class="tag-chip">#${esc(t)}</span>`).join('')}</span>` : '';
}

function applyAccountDelta(accountId, amount, type) {
  if (!accountId) return;
  const acc = state.accounts.find(a => a.id === accountId);
  if (acc) acc.balance += (type === 'income' ? amount : -amount);
  // 'account-only' wird wie eine Ausgabe behandelt (Abbuchung vom Konto)
}
// Interne Überweisung: Betrag vom Ursprungskonto abziehen, dem Zielkonto gutschreiben.
// Wirkt sich nicht auf Budget/Ausgaben-Summen aus, da kein 'expense'/'income'.
function applyTransferDelta(fromAccountId, toAccountId, amount) {
  if (!fromAccountId || !toAccountId) return;
  const fromAcc = state.accounts.find(a => a.id === fromAccountId);
  const toAcc   = state.accounts.find(a => a.id === toAccountId);
  if (fromAcc) fromAcc.balance -= amount;
  if (toAcc)   toAcc.balance += amount;
}

function editEntry(id) { openEntryModal(id); }
function deleteEntry(id) {
  deleteWithUndo(() => {
    const e = state.entries.find(x => x.id === id);
    if (e) {
      if (e.type === 'transfer') {
        applyTransferDelta(e.fromAccountId, e.toAccountId, -e.amount);
      } else {
        const reverseType = (e.type === 'income') ? 'expense' : 'income';
        applyAccountDelta(e.accountId, e.amount, reverseType);
      }
    }
    state.entries = state.entries.filter(e => e.id !== id);
  }, 'Eintrag gelöscht');
}

// ── FENSTER NACH UNTEN WISCHEN (Touch-Geräte)
// Das Fenster folgt dem Finger; weit genug oder schnell genug nach unten gezogen schliesst es.
function initModalSwipe() {
  document.querySelectorAll('.modal-overlay:not(.modal-center) .modal').forEach(sheet => {
    const overlay = sheet.closest('.modal-overlay');
    let startY = 0, startT = 0, dy = 0, dragging = false;
    sheet.addEventListener('touchstart', e => {
      if (e.touches.length !== 1 || sheet.scrollTop > 0) return;
      startY = e.touches[0].clientY; startT = performance.now(); dy = 0; dragging = true;
    }, { passive: true });
    sheet.addEventListener('touchmove', e => {
      if (!dragging) return;
      dy = e.touches[0].clientY - startY;
      if (dy <= 0) { sheet.style.transform = ''; sheet.style.transition = ''; return; }
      if (e.cancelable) e.preventDefault();
      sheet.style.transition = 'none';
      sheet.style.transform = `translateY(${dy}px)`;
    }, { passive: false });
    const end = () => {
      if (!dragging) return; dragging = false;
      const fast = dy > 40 && dy / (performance.now() - startT) > 0.5;
      sheet.style.transition = '';
      sheet.style.transform = '';
      if (dy > 110 || fast) {
        if (overlay.id === 'entryModal' && typeof closeEntryModal === 'function') closeEntryModal();
        else overlay.classList.remove('show');
      }
      dy = 0;
    };
    sheet.addEventListener('touchend', end);
    sheet.addEventListener('touchcancel', end);
  });
}
document.addEventListener('DOMContentLoaded', initModalSwipe);

// ── HINTERGRUND SPERREN, solange ein Fenster (Modal oder Menü) offen ist
// position: fixed statt nur overflow: hidden, weil Safari auf dem iPhone
// sonst trotzdem scrollt. Die Scrollposition wird gemerkt und zurückgesetzt.
let _scrollLockY = null;
// Zurück an die alte Stelle springen, ohne Animation. html hat scroll-behavior: smooth,
// sonst würde die Seite nach dem Schliessen sichtbar von oben herunterscrollen.
function _scrollBackInstant(y) {
  const root = document.documentElement;
  root.style.scrollBehavior = 'auto';
  window.scrollTo(0, y);
  root.style.scrollBehavior = '';
}
function _updateScrollLock() {
  const frame = document.documentElement.classList.contains('embed-mode') ? window.frameElement : null;
  if (frame) { _updateEmbedModal(frame); return; }
  const open = !!document.querySelector('.modal-overlay.show, .app-menu-overlay.show');
  const b = document.body;
  if (open && _scrollLockY === null) {
    _scrollLockY = window.scrollY;
    Object.assign(b.style, { position: 'fixed', top: -_scrollLockY + 'px', left: '0', right: '0', width: '100%' });
  } else if (!open && _scrollLockY !== null) {
    Object.assign(b.style, { position: '', top: '', left: '', right: '', width: '' });
    _scrollBackInstant(_scrollLockY);
    _scrollLockY = null;
  }
}
// Einstellungen im Menü-Fenster (iframe): Damit ein Fenster über allem liegt, wird der
// iframe so lange bildschirmfüllend. Die Einstellungen bleiben dabei genau an ihrer Stelle.
let _embedModalTimer = null;
function _updateEmbedModal(frame) {
  const open = !!document.querySelector('.modal-overlay.show');
  const root = document.documentElement, b = document.body, shell = document.querySelector('.app-shell');
  const menu = frame.closest('.app-menu-overlay');
  clearTimeout(_embedModalTimer);
  if (open && _scrollLockY === null) {
    const rect = frame.getBoundingClientRect();
    _scrollLockY = window.scrollY;
    Object.assign(b.style, { position: 'fixed', left: rect.left + 'px', top: rect.top + 'px', width: root.clientWidth + 'px', height: rect.height + 'px', minHeight: '0' });
    shell.style.marginTop = -_scrollLockY + 'px';
    root.classList.add('embed-modal-open');
    menu.classList.add('frame-modal-open');
  } else if (!open && _scrollLockY !== null) {
    // Erst nach dem Ausblenden zurück, sonst wird das Fenster abgeschnitten
    _embedModalTimer = setTimeout(() => {
      menu.classList.remove('frame-modal-open');
      root.classList.remove('embed-modal-open');
      Object.assign(b.style, { position: '', left: '', top: '', width: '', height: '', minHeight: '' });
      shell.style.marginTop = '';
      _scrollBackInstant(_scrollLockY);
      _scrollLockY = null;
    }, 220);
  }
}
document.addEventListener('DOMContentLoaded', () => {
  const obs = new MutationObserver(_updateScrollLock);
  document.querySelectorAll('.modal-overlay, .app-menu-overlay').forEach(el => obs.observe(el, { attributes: true, attributeFilter: ['class'] }));
});

// ── TASTATUR: Fenster bedienbar ohne Maus/Finger
// Beim Öffnen springt der Fokus ins Fenster, beim Schliessen zurück zum auslösenden Button.
// Tab bleibt im offenen Fenster, Escape schliesst es (wie "Abbrechen").
const _FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
function _openModal() {
  const list = document.querySelectorAll('.modal-overlay.show');
  return list.length ? list[list.length - 1] : null;
}
document.addEventListener('DOMContentLoaded', () => {
  const obs = new MutationObserver(records => records.forEach(r => {
    const overlay = r.target, sheet = overlay.querySelector('.modal');
    const isOpen = overlay.classList.contains('show');
    if (isOpen && !overlay._wasOpen) {
      overlay._returnFocus = document.activeElement;
      if (sheet && !sheet.contains(document.activeElement)) sheet.focus({ preventScroll: true });
    } else if (!isOpen && overlay._wasOpen) {
      const back = overlay._returnFocus;
      if (back && document.contains(back) && typeof back.focus === 'function') back.focus({ preventScroll: true });
    }
    overlay._wasOpen = isOpen;
  }));
  document.querySelectorAll('.modal-overlay').forEach(el => obs.observe(el, { attributes: true, attributeFilter: ['class'] }));
});
document.addEventListener('keydown', e => {
  // Elemente mit role="button" (z. B. Kalendertage, "Einträge") wie echte Buttons mit Enter/Leertaste auslösen
  if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute && e.target.getAttribute('role') === 'button' && e.target.tagName !== 'BUTTON') {
    e.preventDefault();
    e.target.click();
    return;
  }
  const overlay = _openModal();
  if (e.key === 'Escape') {
    if (overlay) {
      const cancel = overlay.querySelector('.btn-cancel');
      if (cancel) cancel.click(); else overlay.classList.remove('show');
    } else if (document.querySelector('.app-menu-overlay.show')) {
      closeAppMenu();
    } else if (window.parent !== window && typeof window.parent.closeAppMenu === 'function') {
      window.parent.closeAppMenu(); // Einstellungen im Menü-Fenster (iframe)
    }
    return;
  }
  if (e.key === 'Tab' && overlay) {
    const items = [...overlay.querySelectorAll(_FOCUSABLE)].filter(el => !el.disabled && el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || !overlay.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !overlay.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
  }
});

// ── HELPERS
// Meldung oben am Bildschirm (ersetzt alert/confirm des Browsers).
// Aufbau nach der Regel: Was ist passiert (title). Warum (text). Was jetzt (action-Button).
// type: 'success' (Häkchen), 'error' (rot), 'offline' (WLAN aus), 'deleted' (Abfalleimer)
// Bestätigungen ohne Button verschwinden nach 1.6 s; Fehler und Meldungen mit Button
// bleiben länger stehen bzw. bis man sie schliesst (sticky).
// Mehrere Meldungen stapeln sich untereinander (höchstens 3). Fliegt eine weg,
// rutschen die darunter nach oben nach. Mit key wird eine bestehende Meldung
// an ihrem Platz ersetzt statt eine neue angehängt (z. B. derselbe Fehler zweimal).
const _TOAST_ICON = { success: 'ico-check', error: 'ico-banned', offline: 'ico-wifi-off', deleted: 'ico-trash', guest: 'ico-clock' };
const _TOAST_MAX = 3;
function _toastStack() {
  let stack = document.getElementById('toastStack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'toastStack';
    stack.className = 'toast-stack';
    document.body.appendChild(stack);
  }
  return stack;
}
// Meldung, die erst nach dem Neuladen erscheint (z.B. nach dem Wechsel von Sprache oder Währung).
// Titel und Text werden erst dann übersetzt, also schon in der neuen Sprache.
function toastAfterReload(title, text, vars) {
  try { sessionStorage.setItem('spendly_toast', JSON.stringify({ title, text, vars })); } catch (e) {}
}
document.addEventListener('DOMContentLoaded', () => {
  if (window.top !== window) return; // nur im obersten Fenster, nicht im Menü-Fenster (iframe)
  let m = null;
  try { m = JSON.parse(sessionStorage.getItem('spendly_toast')); sessionStorage.removeItem('spendly_toast'); } catch (e) {}
  if (m && m.title) showToast(m.title, { text: m.text ? t(m.text, m.vars || {}) : '' });
});

function showToast(title, { text = '', type = 'success', action = null, duration, sticky = false, key = null } = {}) {
  // Gast: «Gespeichert» wäre falsch. Beim ersten Mal erklären, danach kurz bestätigen.
  if (GUEST && title === 'Gespeichert') {
    title = _GUEST_SAVED;
    type = 'guest';
    if (!guestSeen('saved', true)) {
      text = 'Nur in diesem Browser. Mit einem Account ist es gesichert und auf allen Geräten da.';
      action = { label: 'Account erstellen', onClick: goRegisterFromGuest };
    }
  }
  const stack = _toastStack();
  let item = key ? [...stack.children].find(x => x.dataset.key === key && !x.classList.contains('leaving')) : null;
  const isNew = !item;
  if (isNew) {
    item = document.createElement('div');
    item.className = 'toast-item';
    if (key) item.dataset.key = key;
    item.innerHTML = '<div class="toast"></div>';
    stack.appendChild(item);
    // Zu viele Meldungen: die älteste fliegt weg
    const visible = [...stack.children].filter(x => !x.classList.contains('leaving'));
    if (visible.length > _TOAST_MAX) removeToast(visible[0]);
  }
  const el = item.querySelector('.toast');
  const simple = !text && !action && !sticky; // kurze Bestätigung: nur Titel, kein X
  el.className = 'toast toast-' + type + (simple ? ' toast-simple' : '') + (isNew ? '' : ' show');
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.innerHTML = `
    <span class="toast-icon" aria-hidden="true"><span class="ico ${_TOAST_ICON[type] || _TOAST_ICON.success}"></span></span>
    <div class="toast-body">
      <div class="toast-title"></div>
      ${text ? '<div class="toast-text"></div>' : ''}
      ${action ? '<button type="button" class="toast-action"></button>' : ''}
    </div>
    ${simple ? '' : `<button type="button" class="toast-close" aria-label="${t('Meldung schliessen')}"><span class="ico ico-close"></span></button>`}
    ${action && !sticky ? '<span class="toast-timer" aria-hidden="true"></span>' : ''}`;
  // Texte laufen durch t(): fertige deutsche Sätze werden hier übersetzt (Sätze mit Werten übersetzt der Aufrufer)
  el.querySelector('.toast-title').textContent = t(title);
  if (text) el.querySelector('.toast-text').textContent = t(text);
  if (action) {
    const btn = el.querySelector('.toast-action');
    btn.textContent = t(action.label);
    // replace: die Meldung bleibt stehen, onClick zeigt mit demselben key die Folgemeldung an ihrem Platz
    btn.onclick = () => { if (!action.replace) removeToast(item); action.onClick(); };
  }
  if (!simple) el.querySelector('.toast-close').onclick = () => removeToast(item);
  clearTimeout(item._timer);
  if (isNew) {
    void el.offsetWidth; // Startposition oberhalb festlegen, damit das Einfliegen animiert wird
    el.classList.add('show');
  }
  if (!sticky) {
    const ms = duration || (simple ? 1600 : action ? 6000 : 5000);
    item._timer = setTimeout(() => removeToast(item), ms);
    // Zeitbalken: zeigt, wie lange "Rückgängig" noch möglich ist (läuft genau so lange wie die Meldung)
    const bar = el.querySelector('.toast-timer');
    if (bar) bar.style.animationDuration = ms + 'ms';
  }
  return item;
}
// Meldung nach oben ausfliegen lassen; danach rutschen die übrigen weich an ihren neuen Platz
function removeToast(item) {
  if (!item || item.classList.contains('leaving')) return;
  item.classList.add('leaving');
  clearTimeout(item._timer);
  item.querySelector('.toast').classList.remove('show');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  setTimeout(() => {
    const stack = item.parentNode;
    if (!stack) return;
    const others = [...stack.children].filter(x => x !== item);
    const before = others.map(o => o.getBoundingClientRect().top);
    item.remove();
    if (reduce) return;
    others.forEach((o, i) => {
      const dy = before[i] - o.getBoundingClientRect().top;
      if (dy) o.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }],
                        { duration: 320, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    });
  }, reduce ? 0 : 280); // so lange dauert das Ausfliegen (siehe .toast in main.css)
}
// Fehler beim Speichern: Meldung zeigen und den Cursor ins betroffene Feld setzen
function showError(title, text, focusId) {
  showToast(title, { text, type: 'error', key: 'error' }); // derselbe Fehler nochmals: ersetzen statt stapeln
  if (focusId) {
    const el = document.getElementById(focusId);
    if (el && text) setFieldError(el, text);
    // Versteckte Kategorie-Auswahl: den sichtbaren Knopf fokussieren
    (el && el._catSelect ? document.getElementById(focusId + 'Btn') : el)?.focus();
  }
}
// Sofort löschen und "Rückgängig" anbieten (statt vorher nachzufragen).
// doDelete ändert state; Rückgängig setzt den ganzen Stand von vorher wieder ein.
function deleteWithUndo(doDelete, title, text = 'Du kannst es noch ein paar Sekunden rückgängig machen.') {
  const before = JSON.stringify(state);
  doDelete();
  saveState(); pageRender();
  const key = 'undo-' + Date.now(); // "Wiederhergestellt" erscheint am Platz dieser Meldung
  showToast(title, { text, type: 'deleted', key, action: { label: 'Rückgängig', replace: true, onClick: () => {
    Object.assign(state, JSON.parse(before));
    saveState(); pageRender();
    showToast('Wiederhergestellt', { key });
  } } });
}
function dateKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function formatNum(n) { return Number(n).toLocaleString(I18N.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
// Betrag mit Hauptwährung, z.B. «CHF 12.50»
function money(n) { return cur() + ' ' + formatNum(n); }
// Datum als Text in der gewählten Sprache, z.B. fmtDate(d, { month: 'long', year: 'numeric' })
function fmtDate(d, opts) { return (d instanceof Date ? d : new Date(String(d).length === 10 ? d + 'T00:00:00' : d)).toLocaleDateString(I18N.locale, opts); }
function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
// Relatives Datum für Listen: "Heute", "Gestern", sonst "Mo, 12.10." (anderes Jahr: "Mo, 12.10.2025")
function formatRelDate(d) {
  if (!d) return '';
  const [y, m, day] = d.split('-').map(Number);
  const date = new Date(y, m - 1, day);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((today - date) / 86400000);
  if (diff === 0) return t('Heute');
  if (diff === 1) return t('Gestern');
  if (diff === -1) return t('Morgen');
  const wd = date.toLocaleDateString(I18N.locale, { weekday: 'short' }).replace('.', '');
  const dm = date.toLocaleDateString(I18N.locale, y !== today.getFullYear() ? { day: 'numeric', month: 'numeric', year: 'numeric' } : { day: 'numeric', month: 'numeric' });
  return `${wd}, ${dm}`;
}
// Betrag aus einem Eingabefeld lesen: akzeptiert "12,50", "12.50" und "1'200.50"
// Auch «1.250,50» (Niederländisch) und «1 250.50» (Französisch): das letzte Komma oder der letzte Punkt ist der Dezimaltrenner
function parseAmount(v) {
  let x = String(v).trim().replace(/[\s'’]/g, '');
  const dec = Math.max(x.lastIndexOf(','), x.lastIndexOf('.'));
  if (dec >= 0 && x.length - dec - 1 !== 3 || (x.match(/[.,]/g) || []).length > 1) {
    x = dec >= 0 ? x.slice(0, dec).replace(/[.,]/g, '') + '.' + x.slice(dec + 1) : x;
  } else if (dec >= 0 && x[dec] === ',') {
    x = x.replace(',', '.');
  }
  return parseFloat(x);
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2); }

// ── START: Seite übersetzen, Daten laden (die Seitendatei folgt danach)
translatePage();
loadState();

// ── KATEGORIE-AUSWAHL MIT SYMBOLEN
// Ein <select> kann keine SVG-Symbole zeigen. Darum wird jedes <select class="cat-select">
// durch einen Knopf mit aufklappbarer Liste ersetzt. Das <select> bleibt versteckt im Formular
// und hält den Wert, damit der übrige Code (sel.value, innerHTML mit <option>) gleich bleibt.
function enhanceCatSelect(sel) {
  if (!sel || sel._catSelect) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'form-input form-select cat-select-btn';
  btn.id = sel.id + 'Btn';
  btn.setAttribute('aria-haspopup', 'listbox');
  btn.setAttribute('aria-expanded', 'false');
  const label = document.querySelector(`label[for="${sel.id}"]`);
  if (label) { label.htmlFor = btn.id; label.id = label.id || sel.id + 'Label'; btn.setAttribute('aria-labelledby', label.id + ' ' + btn.id); }
  const list = document.createElement('div');
  list.className = 'cat-select-list';
  list.id = sel.id + 'List';
  list.setAttribute('role', 'listbox');
  list.hidden = true;
  btn.setAttribute('aria-controls', list.id);
  sel.hidden = true;
  sel.after(btn);
  (sel.closest('.modal-overlay') || document.body).appendChild(list);
  let active = -1;

  const catFor = name => allCats().find(c => c.name === name) || null;
  // Symbole hier ohne Kategoriefarbe (Daria); Emojis bleiben, wie sie sind
  const look = name => { const c = catFor(name); return !c ? '' : c.icon ? iconHtml(c.icon) : esc(c.emoji || ''); };
  // Andere Auswahlfelder (Konto, Kontoart, Darstellung): <option data-icon="bank" data-sub="…">Text</option>
  const optHtml = (o, withSub) => {
    const generic = 'icon' in o.dataset;
    const ico = generic ? (o.dataset.icon ? iconHtml(o.dataset.icon) : '') : look(o.value);
    const name = generic ? o.textContent : catName(o.value);
    const sub = withSub && o.dataset.sub ? `<span class="cat-select-sub">${esc(o.dataset.sub)}</span>` : '';
    return (ico ? `<span class="cat-select-ico">${ico}</span>` : '') +
      (sub ? `<span class="cat-select-text"><span class="cat-select-name">${esc(name)}</span>${sub}</span>` : `<span class="cat-select-name">${esc(name)}</span>`);
  };
  const renderBtn = () => {
    const opt = sel.options[sel.selectedIndex];
    btn.classList.toggle('is-empty', !opt || !opt.value);
    btn.innerHTML = opt && opt.value ? optHtml(opt, false) : `<span class="cat-select-name">${esc(t(sel.dataset.placeholder || 'Kategorie auswählen'))}</span>`;
  };
  const renderList = () => {
    // Platzhalter ("Kategorie auswählen", value="") nicht in der Liste zeigen
    list.innerHTML = [...sel.options].map((o, i) => !o.value ? '' :
      `<div class="cat-select-item${o.selected ? ' selected' : ''}" role="option" id="${sel.id}Opt${i}" data-i="${i}" aria-selected="${o.selected}">` +
      optHtml(o, true) + '</div>').join('');
  };
  const setActive = i => {
    const items = list.children;
    if (!items.length) return;
    active = Math.max(0, Math.min(items.length - 1, i));
    [...items].forEach((el, j) => el.classList.toggle('active', j === active));
    // active zählt die sichtbaren Einträge; data-i ist der Index im <select>
    btn.setAttribute('aria-activedescendant', items[active].id);
    items[active].scrollIntoView({ block: 'nearest' });
  };
  const place = () => {
    const r = btn.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 12, above = r.top - 12;
    const up = below < 220 && above > below;
    const max = Math.min(320, up ? above : below);
    // data-list-width: Liste breiter als der Knopf, rechtsbündig darunter (z.B. Sprache/Währung)
    const w = Math.min(Math.max(r.width, +sel.dataset.listWidth || 0), window.innerWidth - 24);
    list.style.left = Math.max(12, w > r.width ? r.right - w : r.left) + 'px';
    list.style.width = w + 'px';
    list.style.maxHeight = max + 'px';
    list.style.top = up ? (r.top - 4 - Math.min(max, list.scrollHeight)) + 'px' : (r.bottom + 4) + 'px';
  };
  const open = () => {
    renderList();
    list.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    place();
    const cur = [...list.children].findIndex(el => +el.dataset.i === sel.selectedIndex);
    setActive(cur < 0 ? 0 : cur);
  };
  const close = () => {
    if (list.hidden) return;
    list.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    btn.removeAttribute('aria-activedescendant');
  };
  const choose = i => {
    if (i < 0 || i >= sel.options.length) return;
    sel.selectedIndex = i;
    renderBtn();
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    close();
  };
  btn.addEventListener('click', () => (list.hidden ? open() : close()));
  btn.addEventListener('keydown', e => {
    if (list.hidden) {
      if (['ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); open(); }
      return;
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
    else if (e.key === 'End') { e.preventDefault(); setActive(list.children.length - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); const it = list.children[active]; if (it) choose(+it.dataset.i); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Tab') close();
  });
  list.addEventListener('mousedown', e => e.preventDefault()); // Fokus bleibt auf dem Knopf
  list.addEventListener('click', e => {
    const item = e.target.closest('.cat-select-item');
    if (item) choose(+item.dataset.i);
  });
  document.addEventListener('pointerdown', e => {
    if (!list.hidden && !list.contains(e.target) && !btn.contains(e.target)) close();
  }, true);
  window.addEventListener('resize', close);
  const modal = sel.closest('.modal');
  if (modal) modal.addEventListener('scroll', close, { passive: true });
  const overlay = sel.closest('.modal-overlay');
  if (overlay) new MutationObserver(() => { if (!overlay.classList.contains('show')) close(); })
    .observe(overlay, { attributes: true, attributeFilter: ['class'] });

  // Neue Optionen (innerHTML) oder ein per Code gesetzter Wert (sel.value = …) → Knopf aktualisieren
  new MutationObserver(renderBtn).observe(sel, { childList: true });
  const desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  Object.defineProperty(sel, 'value', {
    get() { return desc.get.call(this); },
    set(v) { desc.set.call(this, v); renderBtn(); },
  });
  sel.addEventListener('change', renderBtn);
  sel._catSelect = { refresh: renderBtn };
  renderBtn();
}
document.querySelectorAll('select.cat-select').forEach(enhanceCatSelect);

// ── BETRAG MIT PFEILTASTEN: Pfeil hoch/runter ändert den Betrag um 50 Rappen
document.addEventListener('keydown', e => {
  const inp = e.target;
  if (!inp.classList || !inp.classList.contains('amount-step')) return;
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  const cur = parseAmount(inp.value);
  if (isNaN(cur)) { inp.value = '0.00'; inp.dispatchEvent(new Event('input', { bubbles: true })); return; } // leeres Feld startet bei 0.00
  const next = Math.max(0, cur + (e.key === 'ArrowUp' ? 0.5 : -0.5));
  inp.value = (Math.round(next * 100) / 100).toFixed(2);
  inp.dispatchEvent(new Event('input', { bubbles: true }));
});

// ── PFLICHTFELDER: Meldung direkt unter dem Feld, sobald man es auslässt
// Felder mit data-required ("value", "amount" oder "name") und data-error (Text der Meldung).
// Springt man zu einem späteren Feld im selben Fenster, werden leere Pflichtfelder davor markiert.
// Die Meldung verschwindet, sobald das Feld gültig ist.
function _fieldControl(el) { return el._catSelect ? document.getElementById(el.id + 'Btn') : el; }
function _fieldValid(el) {
  const v = String(el.value || '').trim();
  if (el.dataset.required === 'amount') { const n = parseAmount(v); return !isNaN(n) && n > 0; }
  if (el.dataset.required === 'name') return v.length >= 2;
  return v !== '';
}
function setFieldError(el, msg) {
  const ctrl = _fieldControl(el);
  if (!ctrl) return;
  const id = el.id + 'Error';
  let box = document.getElementById(id);
  if (!box) {
    box = document.createElement('div');
    box.className = 'field-error';
    box.id = id;
    box.setAttribute('role', 'alert');
    (ctrl.closest('.amount-field') || ctrl).after(box);
  }
  box.textContent = t(msg);
  ctrl.classList.add('is-invalid');
  ctrl.setAttribute('aria-invalid', 'true');
  ctrl.setAttribute('aria-describedby', id);
}
function clearFieldError(el) {
  const ctrl = _fieldControl(el);
  document.getElementById(el.id + 'Error')?.remove();
  if (ctrl) { ctrl.classList.remove('is-invalid'); ctrl.removeAttribute('aria-invalid'); ctrl.removeAttribute('aria-describedby'); }
}
function clearFieldErrors(scope) {
  (scope || document).querySelectorAll('[data-required]').forEach(clearFieldError);
}
function _checkSkipped(target) {
  const modal = target.closest && target.closest('.modal');
  if (!modal || target.classList.contains('btn-cancel')) return;
  modal.querySelectorAll('[data-required]').forEach(el => {
    const ctrl = _fieldControl(el);
    if (!ctrl || ctrl === target || ctrl.offsetParent === null) return; // versteckte Felder (z.B. Kategorie bei Überweisung) auslassen
    const before = ctrl.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING;
    if (before && !_fieldValid(el)) setFieldError(el, el.dataset.error);
  });
}
document.addEventListener('focusin', e => _checkSkipped(e.target));
document.addEventListener('pointerdown', e => {
  // Klick auf "Speichern" usw. fokussiert nicht auf allen Geräten → hier auch prüfen
  const t = e.target.closest && e.target.closest('.modal button, .modal input, .modal select, .modal label');
  if (t) _checkSkipped(t);
}, true);
['input', 'change'].forEach(type => document.addEventListener(type, e => {
  const el = e.target;
  if (!el.id || !document.getElementById(el.id + 'Error')) return;
  const ok = el.dataset.required ? _fieldValid(el) : String(el.value || '').trim() !== '';
  if (ok) clearFieldError(el);
}));
// Fenster neu geöffnet → alte Meldungen weg
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.modal-overlay').forEach(ov => new MutationObserver(() => {
    if (ov.classList.contains('show') && !ov._fieldsCleared) { clearFieldErrors(ov); ov._fieldsCleared = true; }
    if (!ov.classList.contains('show')) ov._fieldsCleared = false;
  }).observe(ov, { attributes: true, attributeFilter: ['class'] }));
});
