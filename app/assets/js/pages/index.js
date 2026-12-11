/* ==========================================================
 * pages/index.js – Startseite (Übersicht, Donut, Buchungsliste)
 * Benötigt assets/js/main.js und assets/js/entry-modal.js (Eintrag-Fenster)
 ========================================================== */

// ── HOME
function initHome() {
  const now = new Date();
  // Der Monat steht als grosser Titel über den Karten
  document.getElementById('monthLabel').textContent = fmtDate(now, { month: 'long', year: 'numeric' });
  document.getElementById('entryDate').valueAsDate = now;
  populateCategorySelect('expense');
  render();
  ['budgetModal'].forEach(id => { // Eintrag-Fenster: siehe assets/js/entry-modal.js
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', function(e) { if (e.target === this) this.classList.remove('show'); });
  });
}

// Solange der Ladebildschirm zu sehen ist, nichts zeichnen: main.js ruft
// render() auf, sobald alle Daten da sind (dann rollen auch die Ziffern)
function render() { if (!dataReady) return; renderTopBar(); renderBudgetCard(); renderDonut(); renderTransactions(); maybeStartOnboarding(); updateFirstEntryHint(); }

// ── ONBOARDING: beim ersten Start ohne Konten, Budget und Einträge
// Erst wenn der Server-Stand da ist (serverLoaded), sonst könnte ein leerer
// lokaler Stand fälschlich als "neues Konto" gelten. Pro Gerät nur einmal.
// Hinweis mit Pfeil zu «Eintrag hinzufügen»: nur direkt nach der Registrierung
// (auth.js setzt spendly_firstEntryHint) und solange noch kein Eintrag existiert.
function firstEntryHintWanted() {
  try { return localStorage.getItem('spendly_firstEntryHint') === '1'; } catch (_) { return false; }
}
function placeFirstEntryHint() {
  const hint = document.getElementById('firstEntryHint');
  const fab = document.querySelector('.fab');
  if (!hint || hint.hidden || !fab) return;
  const r = fab.getBoundingClientRect();
  hint.style.left = (r.left + r.width / 2) + 'px';
  hint.style.bottom = (window.innerHeight - r.top + 14) + 'px';
}
function updateFirstEntryHint() {
  const hint = document.getElementById('firstEntryHint');
  if (!hint) return;
  if (state.entries.length) { dismissFirstEntryHint(); return; }
  hint.hidden = !firstEntryHintWanted();
  placeFirstEntryHint();
}
function dismissFirstEntryHint() {
  try { localStorage.removeItem('spendly_firstEntryHint'); } catch (_) {}
  const hint = document.getElementById('firstEntryHint');
  if (hint) hint.hidden = true;
}
window.addEventListener('resize', placeFirstEntryHint);

function maybeStartOnboarding() {
  if (!serverLoaded || maybeStartOnboarding.done) return;
  let seen = false;
  try { seen = !!localStorage.getItem('spendly_onboarded'); } catch (e) {}
  if (seen || state.accounts.length || state.budget || state.entries.length) return;
  maybeStartOnboarding.done = true;
  showOnbStep(1);
  document.getElementById('onboardingModal').classList.add('show');
}
function showOnbStep(n) {
  document.querySelectorAll('#onboardingModal .onb-step').forEach(el => { el.hidden = el.dataset.step !== String(n); });
  const first = document.querySelector(`#onboardingModal .onb-step[data-step="${n}"] input`);
  if (first) setTimeout(() => first.focus({ preventScroll: true }), 50);
}
function onbNext(step, skip = false) {
  // Escape klickt den ersten "Überspringen"-Knopf, auch wenn ein anderer Schritt offen ist: dann schliessen
  const open = document.querySelector('#onboardingModal .onb-step:not([hidden])');
  if (!open || open.dataset.step !== String(step)) { onbFinish(false); return; }
  if (step === 1 && !skip) {
    const name = document.getElementById('onbAccountName').value.trim();
    const raw = document.getElementById('onbAccountBalance').value.trim();
    const balance = raw ? parseAmount(raw) : 0;
    const err = document.getElementById('onbError1');
    if (!name) { err.textContent = t('Gib dem Konto einen Namen oder überspringe den Schritt.'); return; }
    if (isNaN(balance)) { err.textContent = t('Das Guthaben ist keine gültige Zahl, zum Beispiel 1250.50.'); return; }
    err.textContent = '';
    state.accounts.push({ id: uid(), name, balance, visible: true });
    saveState(); renderTopBar();
  }
  if (step === 2 && !skip) {
    const val = parseAmount(document.getElementById('onbBudget').value);
    const err = document.getElementById('onbError2');
    if (isNaN(val) || val <= 0) { err.textContent = t('Gib einen Betrag ein, zum Beispiel 2000, oder überspringe den Schritt.'); return; }
    err.textContent = '';
    state.budget = val;
    saveState(); renderBudgetCard(); renderDonut();
  }
  showOnbStep(step + 1);
}
function onbFinish(addEntry) {
  try { localStorage.setItem('spendly_onboarded', '1'); } catch (e) {}
  document.getElementById('onboardingModal').classList.remove('show');
  if (addEntry) setTimeout(() => openEntryModal(), 250);
}

function renderTopBar() {
  const vis = state.accounts.filter(a => a.visible);
  const total = vis.length
    ? vis.reduce((s, a) => s + a.balance, 0)
    : state.balance + state.entries.reduce((s, e) => s + (e.type === 'income' ? e.amount : e.type === 'transfer' ? 0 : -e.amount), 0);
  const hidden = isBalanceHidden();
  const totalEl = document.getElementById('totalBalanceDisplay');
  // Verborgen: die Zahl bleibt (unsichtbar) stehen und wird nur überdeckt, damit das Auge nicht springt
  totalEl.classList.toggle('is-masked', hidden);
  if (!totalEl._init) {
    totalEl._init = true;
    // Rollende Ziffern nur beim Öffnen der Webseite, nicht beim Wechseln der Seiten im Menü
    if (!hidden && shouldRollBalance()) rollNumber(totalEl, total);
    else { totalEl._value = total; totalEl.textContent = formatNum(total); }
  } else if (totalEl._rolling) rollNumber(totalEl, total);
  else animateNumber(totalEl, total);
  const eye = document.getElementById('balanceEye');
  if (eye) { eye.querySelector('.ico').className = 'ico ' + (hidden ? 'ico-eye_closed' : 'ico-eye_open'); eye.setAttribute('aria-label', t(hidden ? 'Guthaben anzeigen' : 'Guthaben verbergen')); }
  const pillsEl = document.getElementById('accountPills');
  if (vis.length) {
    pillsEl.innerHTML = vis.map(a =>
      `<div class="account-pill-item"><span class="pill-name">${esc(a.name)}</span><span class="pill-val">${cur()} ${hidden ? '••••' : formatNum(a.balance)}</span></div>`
    ).join('');
  } else {
    // Noch kein Konto: statt nur "0.00" direkt zeigen, was zu tun ist
    pillsEl.innerHTML = '<button class="account-pill-item account-pill-add" onclick="toggleAppMenu(true)"><span class="ico ico-plus" aria-hidden="true"></span> ' + t('Konto hinzufügen') + '</button>';
  }
}

// Guthaben verbergen (z.B. im Zug): pro Gerät gemerkt
function isBalanceHidden() { try { return localStorage.getItem('spendly_hideBalance') === '1'; } catch (e) { return false; } }
function toggleBalanceHidden() {
  try { localStorage.setItem('spendly_hideBalance', isBalanceHidden() ? '0' : '1'); } catch (e) {}
  renderTopBar();
}

function renderBudgetCard() {
  const spent = totalExpenses();
  const display = document.getElementById('budgetDisplay');
  const sub = document.getElementById('budgetSub');
  const cta = document.getElementById('budgetCta');
  const card = document.getElementById('budgetCard');
  const edit = document.getElementById('budgetEdit');
  // Leer: kein "CHF 0.00", sondern ein Satz und ein Knopf zum Festlegen
  display.classList.toggle('is-empty', !state.budget);
  if (cta) cta.hidden = !!state.budget;
  // Mit Budget: nur das Gesamtbudget (was noch verfügbar ist, steht im Donut).
  // Das ganze Kärtchen öffnet dann das Budget-Fenster; ohne Budget macht das der Knopf.
  card.classList.toggle('is-editable', !!state.budget);
  edit.hidden = !state.budget;
  sub.hidden = !!state.budget;
  if (!state.budget) {
    card.removeAttribute('role');
    card.removeAttribute('tabindex');
    card.removeAttribute('aria-label');
    card.onclick = null;
    display.textContent = t('Noch kein Budget');
    sub.textContent = t('Leg fest, wie viel du pro Monat ausgeben willst.');
    return;
  }
  card.setAttribute('role', 'button');
  card.setAttribute('tabindex', '0');
  card.setAttribute('aria-label', t('Budget bearbeiten') + ': ' + money(state.budget));
  card.onclick = openBudgetModal;
  display.textContent = money(state.budget);
}

// Betrag in der Donut-Mitte: passt er nicht ins Loch (max-width in index.css),
// Schrift in 0.5px-Schritten genau so weit verkleinern, dass er passt (nicht kleiner als --fs-note)
function fitDonutCenter() {
  const el = document.getElementById('donutBudget');
  el.style.fontSize = '';
  if (el.scrollWidth <= el.clientWidth) return;
  const size = parseFloat(getComputedStyle(el).fontSize) * el.clientWidth / el.scrollWidth;
  const min = parseFloat(getComputedStyle(document.documentElement).fontSize) * 0.825; // --fs-note
  el.style.fontSize = Math.max(min, Math.floor(size * 2) / 2) + 'px';
}
window.addEventListener('resize', fitDonutCenter); // Donut ist je nach Breite 200–260px gross

function renderDonut() {
  const spent = totalExpenses();
  // In der Mitte: was diesen Monat noch übrig ist (ohne Budget: was ausgegeben wurde)
  const centerEl = document.getElementById('donutBudget');
  const centerSub = document.getElementById('donutSpent');
  const centerLabel = document.getElementById('donutLabel');
  const rest = state.budget - spent;
  // Diesen Monat noch nichts ausgegeben: Hinweis statt 15 Kategorien mit 0.00
  const isEmpty = spent === 0;
  document.getElementById('donutEmptyHint').hidden = !isEmpty;
  document.getElementById('categoriesGrid').hidden = isEmpty;
  centerEl.classList.toggle('is-empty', isEmpty && !state.budget);
  if (isEmpty && !state.budget) {
    centerEl.textContent = t('Noch keine');
    centerLabel.textContent = t('Ausgaben im {monat}', { monat: fmtDate(new Date(), { month: 'long' }) });
    centerSub.textContent = '';
  } else if (!state.budget) {
    centerEl.textContent = money(spent);
    centerLabel.textContent = 'ausgegeben';
    centerSub.textContent = '';
  } else {
    centerEl.textContent = (rest < 0 ? '−' : '') + money(Math.abs(rest));
    centerLabel.textContent = t(rest < 0 ? 'über dem Budget' : 'noch verfügbar');
    centerSub.textContent = ''; // Gesamtbudget steht im Budget-Kärtchen
  }
  centerEl.classList.toggle('over', state.budget > 0 && rest < 0);
  fitDonutCenter();
  const nowKey = monthKey(new Date());
  const catTotals = {};
  state.entries.filter(e => e.type === 'expense' && e.date.slice(0, 7) === nowKey).forEach(e => { catTotals[e.category] = (catTotals[e.category] || 0) + e.amount; });
  const activeCats = allExpenseCats().filter(c => catTotals[c.name] > 0);
  // Bögen pro Kategorie wiederverwenden statt neu zu zeichnen, damit die
  // CSS-Transitions greifen und Änderungen weich animiert werden.
  const r = 72, circ = 2 * Math.PI * r;
  const arcsEl = document.getElementById('donutArcs');
  const labelsEl = document.getElementById('donutLabels');
  const existing = {}, existingLabels = {};
  arcsEl.querySelectorAll('circle[data-cat]').forEach(el => { existing[el.dataset.cat] = el; });
  labelsEl.querySelectorAll('.donut-label').forEach(el => { existingLabels[el.dataset.cat] = el; });
  let offset = 0;
  const labelItems = [];
  (spent > 0 ? activeCats : []).forEach(c => {
    const frac = catTotals[c.name] / Math.max(spent, state.budget, 0.01);
    const dLen = Math.min(frac, 1) * circ;
    const dashOffset = (-offset * circ).toFixed(2);
    let el = existing[c.name];
    delete existing[c.name];
    if (!el) {
      el = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      el.dataset.cat = c.name;
      el.setAttribute('class', 'donut-arc');
      ['cx', 'cy'].forEach(a => el.setAttribute(a, '100'));
      el.setAttribute('r', r);
      el.setAttribute('fill', 'none');
      el.setAttribute('stroke-width', '28');
      // Neuer Bogen startet mit Länge 0 an seiner Position und wächst dann.
      el.style.strokeDasharray = `0 ${circ.toFixed(2)}`;
      el.style.strokeDashoffset = dashOffset;
      arcsEl.appendChild(el);
      el.getBoundingClientRect(); // Reflow erzwingen, damit die Transition startet
    }
    el.setAttribute('stroke', c.color);
    el.style.setProperty('--c', c.color); // Dunkelmodus mischt die Farbe weicher (index.css)
    el.style.strokeDasharray = `${dLen.toFixed(2)} ${(circ - dLen).toFixed(2)}`;
    el.style.strokeDashoffset = dashOffset;

    // Label aussen auf Höhe der Bogenmitte. Winkel im Uhrzeigersinn ab 12 Uhr
    // (das SVG ist um −90° gedreht).
    const theta = (offset + Math.min(frac, 1) / 2) * 2 * Math.PI;
    let lbl = existingLabels[c.name];
    delete existingLabels[c.name];
    if (!lbl) {
      lbl = document.createElement('div');
      lbl.className = 'donut-label';
      lbl.dataset.cat = c.name;
      const name = document.createElement('span');
      name.className = 'donut-label-name';
      name.textContent = catName(c.name);
      lbl.append(name);
      labelsEl.appendChild(lbl);
    }
    lbl.style.setProperty('--c', c.color);
    labelItems.push({ lbl, theta });
    offset += frac;
  });
  placeDonutLabels(labelItems, labelsEl);
  // Nicht mehr aktive Kategorien zusammenschrumpfen lassen und dann entfernen.
  Object.values(existing).forEach(el => {
    el.style.strokeDasharray = `0 ${circ.toFixed(2)}`;
    setTimeout(() => el.remove(), 600);
  });
  Object.values(existingLabels).forEach(el => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 600);
  });
  // Nur Kategorien mit Ausgaben in diesem Monat, die grösste zuerst
  document.getElementById('categoriesGrid').innerHTML = activeCats
    .slice()
    .sort((a, b) => catTotals[b.name] - catTotals[a.name])
    .map(c => {
      const amt = catTotals[c.name];
      return `<div class="cat-chip used" data-cat="${esc(c.name)}" style="--cat-color:${esc(c.color)}">
      <div class="cat-dot" style="background:${esc(c.color)}"></div>
      <span class="cat-name">${catIcon(c)} ${esc(catName(c.name))}</span>
      <span class="cat-amount expense">−${formatNum(amt)}</span>
    </div>`;
    }).join('');
}

// Leerer Touch-Listener: sonst zeigt Safari auf dem iPhone den gedrückten Zustand (:active) nicht an
document.getElementById('categoriesGrid').addEventListener('touchstart', () => {}, { passive: true });

// Klick auf eine Kategorie lässt ihren Bogen im Donut pulsieren.
document.getElementById('categoriesGrid').addEventListener('click', e => {
  const chip = e.target.closest('.cat-chip');
  if (!chip) return;
  const arc = [...document.querySelectorAll('#donutArcs circle[data-cat]')].find(el => el.dataset.cat === chip.dataset.cat);
  if (!arc) return; // Kategorie ohne Ausgaben hat keinen Bogen
  arc.classList.remove('donut-arc-pulse');
  arc.getBoundingClientRect(); // Animation bei erneutem Klick neu starten
  arc.classList.add('donut-arc-pulse');
  arc.addEventListener('animationend', () => arc.classList.remove('donut-arc-pulse'), { once: true });
});

// Positioniert die Donut-Labels aussen am Ring. Überlagert ein Label ein
// bereits platziertes, wird es im Uhrzeigersinn entlang des Rings
// weitergeschoben, bis es frei ist (Labels kommen in Bogen-Reihenfolge).
function placeDonutLabels(items, labelsEl) {
  const W = labelsEl.clientWidth, H = labelsEl.clientHeight;
  const R = 0.51, GAP = 2, STEP = Math.PI / 180, MAX_STEPS = 120;
  // Box eines Labels bei Winkel theta. Die Verschiebung richtet den Text je
  // nach Seite so aus, dass er vom Ring weg zeigt.
  const boxAt = (theta, w, h) => {
    const sin = Math.sin(theta), cos = Math.cos(theta);
    const x = W * (0.5 + R * sin) + w * (-0.5 + 0.5 * sin);
    const y = H * (0.5 - R * cos) + h * (-0.5 - 0.5 * cos);
    return { x, y, w, h };
  };
  const overlaps = (a, b) =>
    a.x < b.x + b.w + GAP && b.x < a.x + a.w + GAP &&
    a.y < b.y + b.h + GAP && b.y < a.y + a.h + GAP;
  const placed = [];
  items.forEach(({ lbl, theta }) => {
    const w = lbl.offsetWidth, h = lbl.offsetHeight;
    let t = theta, box = boxAt(t, w, h);
    for (let i = 0; i < MAX_STEPS && placed.some(p => overlaps(box, p)); i++) {
      t += STEP;
      box = boxAt(t, w, h);
    }
    placed.push(box);
    const sin = Math.sin(t), cos = Math.cos(t);
    // Umgebrochene Zeilen zum Ring hin ausrichten (rechts: linksbündig, links: rechtsbündig)
    lbl.style.textAlign = sin > 0.3 ? 'left' : sin < -0.3 ? 'right' : 'center';
    lbl.style.left = `${(50 + R * 100 * sin).toFixed(2)}%`;
    lbl.style.top  = `${(50 - R * 100 * cos).toFixed(2)}%`;
    lbl.style.transform = `translate(${(-50 + 50 * sin).toFixed(1)}%, ${(-50 - 50 * cos).toFixed(1)}%)`;
    lbl.getBoundingClientRect(); // Reflow, damit neue Labels einblenden
    lbl.classList.add('show');
  });
}

function renderTransactions() {
  const nowKey = monthKey(new Date());
  const entries = state.entries
    .filter(e => e.date.slice(0, 7) === nowKey)
    .sort((a, b) => new Date(b.date) - new Date(a.date));
  document.getElementById('txCount').textContent = entries.length;
  const listEl = document.getElementById('txListInner');
  const emptyEl = document.getElementById('txEmpty');
  listEl.querySelectorAll('.tx-item').forEach(el => el.remove());
  emptyEl.hidden = entries.length > 0;
  if (!entries.length) return;
  entries.forEach(e => {
    const item = document.createElement('div');
    item.className = 'tx-item';
    item.innerHTML = entryRowInner(e);
    listEl.appendChild(item);
  });
}


function toggleTxList() {
  const inner = document.getElementById('txListInner');
  if (document.getElementById('txList').classList.contains('open')) {
    // Zuklappen: den Teil unterhalb des Bildschirms sofort abschneiden, damit die Animation
    // nur den sichtbaren Teil schliesst und so schnell wirkt wie das Aufklappen
    const r = inner.getBoundingClientRect();
    inner.style.maxHeight = Math.max(0, Math.min(r.bottom, window.innerHeight) - r.top) + 'px';
    setTimeout(() => { inner.style.maxHeight = ''; }, 260);
  }
  ['txList','txHeader','txChevron'].forEach(id => document.getElementById(id).classList.toggle('open'));
  document.getElementById('txHeader').setAttribute('aria-expanded', document.getElementById('txList').classList.contains('open'));
  // Beim Aufklappen so scrollen, dass die Einträge-Karte höchstens 70% des Bildschirms belegt:
  // lange Liste → Kartenoberkante bei 30%; kurze Liste → nur so weit, bis die Karte ganz über
  // der Navigation sichtbar ist. Erst nach der Aufklapp-Animation (.25s),
  // sonst ist die Seite noch zu kurz und es gibt nichts zu scrollen.
  const list = document.getElementById('txList');
  if (list.classList.contains('open')) {
    setTimeout(() => {
      const rect = list.closest('.transactions-section').getBoundingClientRect();
      const navH = document.querySelector('.bottom-nav')?.offsetHeight || 0;
      const targetTop = Math.max(window.innerHeight * 0.3, window.innerHeight - navH - rect.height - 16);
      const delta = rect.top - targetTop;
      if (delta > 0) window.scrollBy({ top: delta, behavior: 'smooth' });
    }, 260);
  }
}

// Rollende Ziffern ("numeric text") beim ersten Anzeigen in dieser Sitzung.
// sessionStorage überlebt das Wechseln zwischen Home/Kalender/Analyse, nicht aber ein neues Öffnen.
function shouldRollBalance() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  try {
    if (sessionStorage.getItem('spendly_balanceRolled')) return false;
    sessionStorage.setItem('spendly_balanceRolled', '1');
  } catch (e) {}
  return true;
}
function rollNumber(el, value) {
  const str = formatNum(value);
  el._value = value;
  const cols = el._rollCols;
  // Läuft die Animation noch und hat der neue Wert gleich viele Zeichen: Ziffern nur neu ansteuern
  if (el._rolling && el._rollStr && el._rollStr.length === str.length) {
    [...str].forEach((ch, i) => { if (cols[i]) cols[i].style.transform = `translateY(-${Number(ch)}em)`; });
    el._rollStr = str;
    return;
  }
  clearTimeout(el._rollTimer);
  // Breite jedes Zeichens im fertigen Text messen: die rollenden Spalten bekommen genau diese Breite,
  // so steht die Zahl (und das Auge daneben) während und nach dem Rollen am selben Platz
  el.textContent = str;
  const range = document.createRange(); const widths = [];
  for (let i = 0; i < str.length; i++) { range.setStart(el.firstChild, i); range.setEnd(el.firstChild, i + 1); widths.push(range.getBoundingClientRect().width); }
  el.textContent = '';
  el._rollCols = [];
  [...str].forEach((ch, i) => {
    if (/\d/.test(ch)) {
      const col = document.createElement('span'); col.className = 'roll-col'; col.style.width = widths[i] + 'px';
      const strip = document.createElement('span'); strip.className = 'roll-strip';
      strip.textContent = '0123456789'.split('').join('\n');
      col.appendChild(strip); el.appendChild(col); el._rollCols.push(strip);
    } else {
      const s = document.createElement('span'); s.textContent = ch; el.appendChild(s); el._rollCols.push(null);
    }
  });
  el._rolling = true; el._rollStr = str;
  el.getBoundingClientRect(); // Startzustand (alle Ziffern auf 0) festhalten
  [...str].forEach((ch, i) => { const strip = el._rollCols[i]; if (strip) { strip.style.transitionDelay = (i * 15) + 'ms'; strip.style.transform = `translateY(-${Number(ch)}em)`; } });
  el._rollTimer = setTimeout(() => { el._rolling = false; el._rollCols = null; el.textContent = formatNum(el._value); }, 400 + str.length * 15);
}

// Zahl vom zuletzt angezeigten Wert zum neuen Wert hochzählen lassen (beim ersten Anzeigen direkt setzen)
function animateNumber(el, to) {
  const from = el._value;
  el._value = to;
  cancelAnimationFrame(el._raf);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (from === undefined || from === to || reduce) { el.textContent = formatNum(to); return; }
  const start = performance.now(), dur = 400;
  const step = now => {
    const t = Math.min((now - start) / dur, 1);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = formatNum(from + (to - from) * eased);
    if (t < 1) el._raf = requestAnimationFrame(step);
  };
  el._raf = requestAnimationFrame(step);
}

// ── HELPERS (nur Home)
// ── HELPERS
function totalExpenses() {
  const nowKey = monthKey(new Date());
  return state.entries.filter(e => e.type==='expense' && e.date.slice(0, 7) === nowKey).reduce((s,e) => s+e.amount, 0);
}

// ── START
registerPageRender(render);
initHome();
