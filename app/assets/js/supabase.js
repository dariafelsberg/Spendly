// ══════════════════════════════════════════════════════════
//  SUPABASE — Verbindung zu Anmeldung (Supabase Auth) und
//  Datenbank (Tabelle public.user_data, siehe supabase/schema.sql).
//  Muss NACH der supabase-js-Bibliothek und VOR auth.js / main.js
//  geladen werden.
// ══════════════════════════════════════════════════════════

// Werte aus Supabase-Dashboard → Project Settings → API.
// Der anon-Key ist öffentlich (steckt in jeder Web-App), der Schutz
// der Daten läuft über Row Level Security in der Datenbank.
const SUPABASE_URL      = 'https://pniabxirdrrfxyymzynh.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBuaWFieGlyZHJyZnh5eW16eW5oIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTIwNDI4NTcsImV4cCI6MjEwNzYxODg1N30.28oVu_462OuTnKUOTBPXuf4o6DdQmWAC_w-CZXkPpAM';

// ── SPEICHER FÜR DIE SITZUNG ────────────────────────────────
// "Angemeldet bleiben" an → localStorage (bleibt nach Browser-Neustart),
// sonst sessionStorage (Tab/Browser zu = ausgeloggt).
const REMEMBER_KEY   = 'spendly_remember';
const SB_STORAGE_KEY = 'spendly_auth';

function setRememberLogin(remember) {
  try { localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0'); } catch (e) {}
}
function _rememberLogin() {
  try { return localStorage.getItem(REMEMBER_KEY) !== '0'; } catch (e) { return true; }
}

const _authStorage = {
  getItem(key) {
    try { return sessionStorage.getItem(key) ?? localStorage.getItem(key); }
    catch (e) { return null; }
  },
  setItem(key, value) {
    try {
      if (_rememberLogin()) { localStorage.setItem(key, value); sessionStorage.removeItem(key); }
      else                  { sessionStorage.setItem(key, value); localStorage.removeItem(key); }
    } catch (e) {}
  },
  removeItem(key) {
    try { localStorage.removeItem(key); sessionStorage.removeItem(key); } catch (e) {}
  },
};

// URL-Fragment vor dem Einlesen durch supabase-js merken (z.B. type=recovery
// beim Passwort-Reset-Link), weil die Bibliothek es danach aus der URL entfernt.
const SB_INITIAL_HASH = window.location.hash;

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: _authStorage,
    storageKey: SB_STORAGE_KEY,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

// Aktuelles Access-Token zwischenspeichern, damit main.js beim Speichern
// synchron (fetch mit keepalive) darauf zugreifen kann.
let sbAccessToken = null;
let sbUserId      = null;
sb.auth.onAuthStateChange((event, session) => {
  sbAccessToken = session ? session.access_token : null;
  sbUserId      = session ? session.user.id      : null;
});

// ── GASTMODUS ───────────────────────────────────────────────
// Spendly ohne Account ausprobieren. Im Gastmodus geht nichts an den Server:
// Der Stand liegt nur im localStorage dieses Browsers (gleiches Format wie
// budgetApp_v2, aber eigener Schlüssel) und bleibt wie ein Warenkorb erhalten,
// auch wenn der Tab zugeht. Weg ist er erst, wenn man den Gastmodus beendet,
// einen Account erstellt (dann kommt er mit, siehe saveGuestForAccount in
// auth.js) oder die Browserdaten löscht. Daria, 2026-12-08.
const GUEST_KEY      = 'spendly_guest';      // '1' = Gastmodus aktiv
const GUEST_DATA_KEY = 'spendly_guestData';  // Stand des Gasts
const GUEST_SEEN_KEY = 'spendly_guestSeen';  // Hinweise, die in diesem Tab schon kamen (sessionStorage)
function isGuest() {
  try { return localStorage.getItem(GUEST_KEY) === '1'; } catch (e) { return false; }
}
function startGuest(data) {
  try {
    localStorage.setItem(GUEST_KEY, '1');
    sessionStorage.removeItem(GUEST_SEEN_KEY);
    if (data) localStorage.setItem(GUEST_DATA_KEY, JSON.stringify(data));
    else localStorage.removeItem(GUEST_DATA_KEY);
  } catch (e) {}
}
function endGuest() {
  try {
    localStorage.removeItem(GUEST_KEY);
    localStorage.removeItem(GUEST_DATA_KEY);
    sessionStorage.removeItem(GUEST_SEEN_KEY);
  } catch (e) {}
}
function guestData() {
  try { return JSON.parse(localStorage.getItem(GUEST_DATA_KEY)) || null; } catch (e) { return null; }
}
// Merkt sich pro Tab, welcher Hinweis schon kam (damit er nicht bei jedem Seitenwechsel erscheint)
function guestSeen(what, mark) {
  try {
    const list = (sessionStorage.getItem(GUEST_SEEN_KEY) || '').split(',');
    if (mark && !list.includes(what)) sessionStorage.setItem(GUEST_SEEN_KEY, list.concat(what).filter(Boolean).join(','));
    return list.includes(what);
  } catch (e) { return true; }
}
const GUEST = isGuest();
if (GUEST) document.documentElement.classList.add('is-guest');

// Leitet auf login.html um, wenn keine gültige Sitzung besteht (immer die
// ganze Seite, auch aus den eingebetteten Einstellungen).
// Gibt die Sitzung zurück (oder null). Im Gastmodus bleibt man in der App;
// nur «Account bearbeiten» gibt es ohne Account nicht.
function requireLogin() {
  if (GUEST) {
    if (/account\.html$/.test(location.pathname)) window.top.location.replace('settings.html');
    return Promise.resolve(null);
  }
  return sb.auth.getSession()
    .then(({ data }) => {
      if (!data.session) { window.top.location.replace('login.html'); return null; }
      return data.session;
    })
    .catch(() => { window.top.location.replace('login.html'); return null; });
}
