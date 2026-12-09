/* pages/konto-loeschen.js – öffentliche Seite «Account löschen» (konto-loeschen.html)
 * Google Play verlangt einen Link, über den man den Account auch ohne App löschen
 * kann. Ablauf: anmelden (E-Mail oder Google) → «LÖSCHEN» eintippen → löschen.
 * Das Löschen selbst macht deleteMyAccount() in auth.js (gleich wie in den
 * Einstellungen). Wer nicht mehr hineinkommt, schreibt eine E-Mail. */

const DEL_STEPS = ['delStepLogin', 'delStepConfirm', 'delStepDone'];
function delShow(step) {
  DEL_STEPS.forEach(id => { document.getElementById(id).hidden = id !== step; });
  // Nach dem Löschen braucht es den E-Mail-Weg nicht mehr
  document.getElementById('delMail').hidden = step === 'delStepDone';
}

// Betreff der E-Mail in der Sprache der Seite
document.getElementById('delMailLink').href =
  'mailto:spendly.help@outlook.com?subject=' + encodeURIComponent(t('Account löschen'));

// Aktuelle Sprache in der Sprachwahl markieren
document.querySelectorAll('.del-langs a').forEach(a => {
  if (a.getAttribute('hreflang') === document.documentElement.lang) a.setAttribute('aria-current', 'true');
});

function delShowConfirm(user) {
  document.getElementById('delWho').textContent = user.email || '';
  document.getElementById('delConfirmInput').value = '';
  document.getElementById('delConfirmError').textContent = '';
  delUpdateBtn();
  delShow('delStepConfirm');
}

// ── 1. Anmelden mit E-Mail
document.getElementById('delLoginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const email = document.getElementById('delEmail').value.trim().toLowerCase();
  const password = document.getElementById('delPassword').value;
  const errEl = document.getElementById('delLoginError');
  const btn = document.getElementById('delLoginBtn');
  errEl.textContent = '';
  const wait = lockRemainingMs();
  if (wait > 0) {
    errEl.textContent = t('Zu viele Fehlversuche. Bitte in {s}s erneut versuchen.', { s: Math.ceil(wait / 1000) });
    return;
  }
  if (!email || !password) {
    errEl.textContent = t('Gib die E-Mail-Adresse und das Passwort deines Accounts ein.');
    return;
  }
  btn.disabled = true;
  try {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) {
      if (error.status === 400) {
        registerFailedAttempt();
        errEl.textContent = t('E-Mail oder Passwort stimmt nicht. Prüfe beides oder beantrage das Löschen per E-Mail (unten).');
      } else {
        errEl.textContent = t('Verbindungsfehler. Bitte erneut versuchen.');
      }
      return;
    }
    clearAttempts();
    document.getElementById('delPassword').value = '';
    delShowConfirm(data.user);
    document.getElementById('delConfirmInput').focus();
  } catch (err) {
    errEl.textContent = t('Verbindungsfehler. Bitte erneut versuchen.');
  } finally {
    btn.disabled = false;
  }
});

// ── 1b. Anmelden mit Google: kommt auf diese Seite zurück.
// Die Adresse muss in Supabase unter Authentication → URL Configuration
// → Redirect URLs stehen (https://app.spendly.ch/konto-loeschen.html).
async function delSignInWithGoogle() {
  const errEl = document.getElementById('delLoginError');
  const btn = document.getElementById('delGoogleBtn');
  errEl.textContent = '';
  btn.disabled = true;
  let res;
  try {
    res = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin + '/konto-loeschen.html',
        skipBrowserRedirect: true,
        queryParams: { prompt: 'select_account' },
      },
    });
  } catch (e) { res = { error: e }; }
  if (res.error || !res.data || !res.data.url) {
    errEl.textContent = t('Anmeldung mit Google hat nicht geklappt, weil die Verbindung unterbrochen wurde. Versuche es nochmals oder melde dich mit E-Mail an.');
    btn.disabled = false;
    return;
  }
  window.location.href = res.data.url;
}

// ── 2. Bestätigen und löschen
const delInput = document.getElementById('delConfirmInput');
function delUpdateBtn() {
  document.getElementById('delConfirmBtn').disabled = delInput.value.trim().toUpperCase() !== t('LÖSCHEN');
}
delInput.addEventListener('input', delUpdateBtn);
delInput.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !document.getElementById('delConfirmBtn').disabled) delConfirm();
});

function delConfirm() {
  const btn = document.getElementById('delConfirmBtn');
  const errEl = document.getElementById('delConfirmError');
  btn.disabled = true;
  errEl.textContent = '';
  deleteMyAccount()
    .then(() => {
      delShow('delStepDone');
      document.getElementById('delStepDone').focus();
    })
    .catch(() => {
      errEl.textContent = t('Der Account konnte nicht gelöscht werden. Bitte prüfe deine Verbindung und versuche es erneut.');
      btn.disabled = false;
    });
}

function delSwitchAccount() {
  sb.auth.signOut().catch(() => {}).finally(() => {
    _authStorage.removeItem(SB_STORAGE_KEY);
    delShow('delStepLogin');
    document.getElementById('delEmail').focus();
  });
}

// ── Start: schon angemeldet (auch nach der Rückkehr von Google)?
const delOauthError = /error_description=/.test(location.hash + location.search);
sb.auth.getSession()
  .then(({ data }) => {
    const user = data.session && data.session.user;
    if (user) delShowConfirm(user);
    else {
      delShow('delStepLogin');
      if (delOauthError) {
        document.getElementById('delLoginError').textContent = t('Anmeldung mit Google abgebrochen, weil du sie bei Google nicht bestätigt hast. Versuche es nochmals oder melde dich mit E-Mail an.');
      }
    }
  })
  .catch(() => delShow('delStepLogin'));
