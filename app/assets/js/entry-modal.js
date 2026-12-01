/* ==========================================================
 * entry-modal.js – Fenster «Eintrag hinzufügen / bearbeiten»
 * Gemeinsam für Home und Analyse. Muss VOR main.js geladen werden:
 * main.js baut beim Laden die Kategorie-Auswahl (select.cat-select) um
 * und hängt Wischen, Fokus und Escape an alle .modal-overlay, darum
 * muss das Fenster dann schon im Dokument stehen.
 * Nach dem Speichern zeichnet pageRender() die jeweilige Seite neu.
 ========================================================== */

// ── MARKUP (wird vor dem Übersetzen bei DOMContentLoaded eingefügt)
document.body.insertAdjacentHTML('beforeend', `
  <!-- ══ MODAL: EINTRAG ══ -->
  <div class="modal-overlay" id="entryModal">
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="entryModalTitle" tabindex="-1">
      <div class="modal-handle"></div>
      <div class="modal-title" id="entryModalTitle">Eintrag hinzufügen</div>
      <div class="type-toggle" id="typeToggle">
        <button class="type-btn expense active" id="typeBtnExpense" onclick="setEntryType('expense')"><span class="ico ico-shoppingcart"></span> Ausgabe</button>
        <button class="type-btn income" id="typeBtnIncome" onclick="setEntryType('income')"><span class="ico ico-coin"></span> Einnahme</button>
        <button class="type-btn transfer" id="typeBtnTransfer" onclick="trySetTransferType()"><span class="ico ico-transfer"></span> Überweisung</button>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label" for="entryAmount">Betrag</label>
          <div class="amount-field">
            <select class="amount-cur" id="entryCurrency" aria-label="Währung" onchange="onFxInput(true)"></select>
            <input class="form-input amount-step" type="text" inputmode="decimal" id="entryAmount" data-required="amount" data-error="Der Betrag fehlt. Gib einen Betrag über 0 ein." maxlength="15" placeholder="0.00" autocomplete="off" oninput="onFxInput(false)">
          </div>
          <div id="fxBox" hidden>
            <div class="fx-line"><span>= <b id="fxTotal">–</b> <span id="fxFeeNote"></span></span><button type="button" class="fx-edit-btn" id="fxEditBtn" onclick="toggleFxRateEdit()">Kurs ändern</button></div>
            <div class="fx-detail" id="fxDetail" aria-live="polite"></div>
            <div class="fx-rate-edit" id="fxRateEdit" hidden>
              <label for="fxRateInput" id="fxRateLabel">1 EUR =</label>
              <input class="form-input" type="text" inputmode="decimal" id="fxRateInput" maxlength="12" autocomplete="off" oninput="onFxRateTyped()">
              <span id="fxRateCur">CHF</span>
            </div>
          </div>
        </div>
        <div class="form-group" id="entryCategoryGroup">
          <label class="form-label" for="entryCategory">Kategorie</label>
          <select class="form-input form-select cat-select" id="entryCategory" data-required="value" data-error="Die Kategorie fehlt. Wähle eine Kategorie aus."></select>
        </div>
      </div>
      <div class="form-group" id="accountSelectGroup">
        <label class="form-label" for="entryAccount">Konto</label>
        <select class="form-input form-select" id="entryAccount" onchange="onFxInput(false)" data-required="value" data-error="Das Konto fehlt. Wähle ein Konto aus.">
          <option value="" disabled selected>Konto auswählen</option>
        </select>
      </div>
      <div class="form-row" id="transferAccountsGroup" hidden>
        <div class="form-group">
          <label class="form-label" for="entryFromAccount">Von Konto</label>
          <select class="form-input form-select" id="entryFromAccount"></select>
        </div>
        <div class="form-group">
          <label class="form-label" for="entryToAccount">Auf Konto</label>
          <select class="form-input form-select" id="entryToAccount"></select>
        </div>
      </div>
      <div class="form-group toggle-row account-only-row" id="accountOnlyGroup" hidden>
        <div>
          <div class="toggle-label">Nur Konto</div>
          <div class="toggle-sub">Nicht vom Budget abziehen</div>
        </div>
        <label class="toggle-switch">
          <input type="checkbox" id="accountOnlyCheck" aria-label="Nur Konto">
          <span class="toggle-track"></span>
        </label>
      </div>
      <div class="form-group" id="entryTagsGroup">
        <label class="form-label" for="entryTagInput">Tags (optional)</label>
        <div class="tag-input" id="entryTagBox">
          <span class="tag-input-chips" id="entryTagChips"></span>
          <input type="text" id="entryTagInput" maxlength="31" placeholder="z.B. #Ferien-Italien" autocomplete="off" autocapitalize="off" spellcheck="false"
                 role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="entryTagSugg">
        </div>
        <div class="tag-sugg" id="entryTagSugg" role="listbox" aria-label="Vorschläge" hidden></div>
      </div>
      <div class="form-group">
        <label class="form-label" for="entryNote">Notiz (optional)</label>
        <input class="form-input" type="text" id="entryNote" maxlength="100" placeholder="z.B. Migros Wocheneinkauf">
      </div>
      <div class="form-group">
        <label class="form-label" for="entryDate">Datum</label>
        <input class="form-input" type="date" id="entryDate" onchange="onFxInput(true)">
      </div>
      <div class="modal-actions">
        <button class="btn-cancel" onclick="closeEntryModal()">Abbrechen</button>
        <button class="btn-save" onclick="saveEntry()">Speichern</button>
      </div>
    </div>
  </div>
`);
// Klick neben das Fenster schliesst es
document.getElementById('entryModal').addEventListener('click', function (e) { if (e.target === this) closeEntryModal(); });

// Zuletzt verwendetes Konto und Kategorie pro Typ merken (pro Gerät), für die Vorauswahl
function lastEntryPrefs() { try { return JSON.parse(localStorage.getItem('spendly_lastEntry')) || {}; } catch (e) { return {}; } }
function rememberEntryPrefs(type, category, accountId) {
  const p = lastEntryPrefs(); p.cat = p.cat || {}; p.cat[type] = category; if (accountId) p.accountId = accountId;
  try { localStorage.setItem('spendly_lastEntry', JSON.stringify(p)); } catch (e) {}
}
// Vorausgewähltes Konto: zuletzt verwendetes, sonst das erste sichtbare, sonst das erste
function defaultAccountId() {
  const last = lastEntryPrefs().accountId;
  if (last && state.accounts.some(a => a.id === last)) return last;
  const vis = state.accounts.find(a => a.visible);
  return vis ? vis.id : (state.accounts[0] ? state.accounts[0].id : '');
}

// ── ENTRY MODAL
function setEntryType(type) {
  state.entryType = type;
  moveTypeIndicator(type);
  document.getElementById('typeBtnExpense').classList.toggle('active', type === 'expense');
  document.getElementById('typeBtnIncome').classList.toggle('active', type === 'income');
  document.getElementById('typeBtnTransfer').classList.toggle('active', type === 'transfer');
  // Checkbox nur bei Ausgabe anzeigen
  const aoGroup = document.getElementById('accountOnlyGroup');
  if (aoGroup) aoGroup.hidden = type !== 'expense';
  // Checkbox zurücksetzen wenn nicht Ausgabe
  const aoCheck = document.getElementById('accountOnlyCheck');
  if (aoCheck && type !== 'expense') aoCheck.checked = false;
  const catGroup = document.getElementById('entryCategoryGroup');
  const accGroup = document.getElementById('accountSelectGroup');
  const transferGroup = document.getElementById('transferAccountsGroup');
  const tagsGroup = document.getElementById('entryTagsGroup');
  if (tagsGroup) tagsGroup.hidden = type === 'transfer';
  // Überweisungen zwischen eigenen Konten immer in der Hauptwährung
  const curSel = document.getElementById('entryCurrency');
  if (curSel) { curSel.hidden = type === 'transfer'; if (type === 'transfer') { curSel.value = cur(); onFxInput(true); } }
  if (type === 'transfer') {
    if (catGroup) catGroup.hidden = true;
    if (accGroup) accGroup.hidden = true;
    if (transferGroup) transferGroup.hidden = false;
    populateTransferAccountSelects();
  } else {
    if (catGroup) catGroup.hidden = false;
    if (transferGroup) transferGroup.hidden = true;
    // "Nur Konto" verwendet Ausgaben-Kategorien (bleibt eine Abbuchung, zählt nur nicht ins Budget)
    populateCategorySelect(type === 'income' ? 'income' : 'expense');
    // Neuer Eintrag: keine Kategorie vorauswählen, es steht "Kategorie auswählen" (Daria)
    populateAccountSelect(document.getElementById('entryAccount')?.value || '');
  }
}
// Weissen Hintergrund im Umschalter hinter den gewählten Knopf schieben
function moveTypeIndicator(type) {
  const toggle = document.getElementById('typeToggle');
  const btn = { expense: 'typeBtnExpense', income: 'typeBtnIncome', transfer: 'typeBtnTransfer' }[type];
  if (!toggle || !btn) return;
  const el = document.getElementById(btn);
  toggle.style.setProperty('--ind-x', el.offsetLeft + 'px');
  toggle.style.setProperty('--ind-w', el.offsetWidth + 'px');
}
function populateCategorySelect(type) {
  const sel = document.getElementById('entryCategory');
  if (!sel) return;
  sel.innerHTML = `<option value="" selected disabled>${t('Kategorie auswählen')}</option>` +
    (type === 'income' ? allIncomeCats() : allExpenseCats())
    .map(c => `<option value="${esc(c.name)}">${catOptionLabel(c)}</option>`).join('');
}
function populateAccountSelect(selectedId = '') {
  const sel = document.getElementById('entryAccount');
  if (!sel) return;
  // Konto ist Pflicht, sobald es Konten gibt: statt "Kein Konto" steht "Konto auswählen"
  sel.innerHTML = `<option value="" disabled ${!selectedId ? 'selected' : ''}>${t('Konto auswählen')}</option>` +
    state.accounts.map(a => `<option value="${esc(a.id)}" ${a.id === selectedId ? 'selected' : ''}>${esc(a.name)} (${money(a.balance)})</option>`).join('');
  const grp = document.getElementById('accountSelectGroup');
  if (grp) grp.hidden = !state.accounts.length;
}
function populateTransferAccountSelects(fromId = '', toId = '') {
  const fromSel = document.getElementById('entryFromAccount');
  const toSel   = document.getElementById('entryToAccount');
  if (!fromSel || !toSel) return;
  const opts = state.accounts.map(a => `<option value="${esc(a.id)}">${esc(a.name)} (${money(a.balance)})</option>`).join('');
  fromSel.innerHTML = opts;
  toSel.innerHTML = opts;
  if (fromId) fromSel.value = fromId; else if (state.accounts.length) fromSel.selectedIndex = 0;
  if (toId) toSel.value = toId; else if (state.accounts.length > 1) toSel.selectedIndex = 1;
}
// Der "Überweisung"-Typ braucht mindestens 2 Konten
function trySetTransferType() {
  if (state.accounts.length < 2) {
    showToast('Überweisung nicht möglich', { type: 'error', text: 'Du hast erst ein Konto. Für eine Überweisung brauchst du zwei.', action: { label: 'Konto anlegen', onClick: () => { closeEntryModal(); toggleAppMenu(true); } } });
    return;
  }
  setEntryType('transfer');
}
function openEntryModal(editId = null) {
  if (!editId && typeof dismissFirstEntryHint === 'function') dismissFirstEntryHint(); // nur auf Home
  state.editId = editId;
  document.getElementById('entryModalTitle').textContent = t(editId ? 'Eintrag bearbeiten' : 'Eintrag hinzufügen');
  if (editId) {
    const e = state.entries.find(x => x.id === editId);
    setEntryType(e.type || 'expense');
    document.getElementById('entryAmount').value = e.amount;
    document.getElementById('entryNote').value   = e.note || '';
    document.getElementById('entryDate').value   = e.date;
    setEntryTags(e.tags || []);
    fillCurrencySelect(e.fx ? e.fx.cur : cur());
    if (e.fx) {
      document.getElementById('entryAmount').value = e.fx.amt;
      fx = { rate: e.fx.rate, date: e.fx.rateDate, manual: true, stale: false, loading: false };
    }
    onFxInput(false);
    document.getElementById('typeToggle').hidden = true;
    if (e.type === 'transfer') {
      populateTransferAccountSelects(e.fromAccountId, e.toAccountId);
    } else {
      setTimeout(() => { document.getElementById('entryCategory').value = e.category; }, 0);
      const aoCheck = document.getElementById('accountOnlyCheck');
      const aoGroup = document.getElementById('accountOnlyGroup');
      if (aoCheck) aoCheck.checked = (e.type === 'account-only');
      if (aoGroup) aoGroup.hidden = e.type !== 'expense' && e.type !== 'account-only';
      populateAccountSelect(e.accountId || '');
    }
  } else {
    setEntryType('expense');
    document.getElementById('entryAmount').value = '';
    document.getElementById('entryNote').value   = '';
    document.getElementById('entryDate').valueAsDate = new Date();
    setEntryTags([]);
    fillCurrencySelect(cur());
    onFxInput(true);
    document.getElementById('typeToggle').hidden = false;
    populateAccountSelect(defaultAccountId());
  }
  const modal = document.getElementById('entryModal');
  const sheet = modal.querySelector('.modal');
  sheet.style.minHeight = '';
  modal.classList.add('show');
  // Höhe einfrieren, damit das Fenster beim Wechsel Ausgabe/Einnahme/Überweisung nicht springt
  // (Ausgabe ist die höchste Variante: Kategorie, Konto und "Nur Konto")
  if (!editId) sheet.style.minHeight = sheet.offsetHeight + 'px';
}
function closeEntryModal() { document.getElementById('entryModal').classList.remove('show'); state.editId = null; }
function saveEntry() {
  const amount = parseAmount(document.getElementById('entryAmount').value);
  const note   = document.getElementById('entryNote').value.trim();
  const date   = document.getElementById('entryDate').value;

  if (state.entryType === 'transfer') {
    const fromAccountId = document.getElementById('entryFromAccount').value;
    const toAccountId   = document.getElementById('entryToAccount').value;
    if (isNaN(amount) || amount <= 0) { showError('Nicht gespeichert', 'Der Betrag fehlt. Gib einen Betrag über 0 ein.', 'entryAmount'); return; }
    if (!fromAccountId || !toAccountId) { showError('Nicht gespeichert', 'Ein Konto fehlt. Wähle bei «Von Konto» und «Auf Konto» je ein Konto.', !fromAccountId ? 'entryFromAccount' : 'entryToAccount'); return; }
    if (fromAccountId === toAccountId) { showError('Nicht gespeichert', 'Du hast zweimal dasselbe Konto gewählt. Wähle zwei verschiedene Konten.', 'entryToAccount'); return; }
    if (state.editId) {
      const e = state.entries.find(x => x.id === state.editId);
      if (e) {
        applyTransferDelta(e.fromAccountId, e.toAccountId, -e.amount); // alten Transfer umkehren
        Object.assign(e, { amount, note, date, fromAccountId, toAccountId });
        applyTransferDelta(fromAccountId, toAccountId, amount);
      }
    } else {
      state.entries.push({ id: uid(), type: 'transfer', amount, category: 'Interne Überweisung', note, date, fromAccountId, toAccountId });
      applyTransferDelta(fromAccountId, toAccountId, amount);
    }
    saveState(); pageRender(); closeEntryModal(); showToast('Gespeichert');
    return;
  }

  const category  = document.getElementById('entryCategory').value;
  const accountId = document.getElementById('entryAccount').value;
  commitTagInput();
  const tags = entryTags.slice();
  if (isNaN(amount) || amount <= 0) { showError('Nicht gespeichert', 'Der Betrag fehlt. Gib einen Betrag über 0 ein.', 'entryAmount'); return; }
  // Fremdwährung: gespeichert wird der genaue Betrag in der Hauptwährung (inkl. Auslandsgebühr des Kontos)
  const fxCur = document.getElementById('entryCurrency').value || cur();
  let fxData = null, mainAmount = amount;
  if (fxCur !== cur()) {
    if (!(fx.rate > 0)) { showError('Nicht gespeichert', 'Der Kurs fehlt. Trag den Kurs bei «Kurs ändern» selbst ein.', 'fxRateInput'); document.getElementById('fxRateEdit').hidden = false; return; }
    const calc = fxCalc(amount, fx.rate, accountId);
    mainAmount = calc.total;
    fxData = { cur: fxCur, amt: round2(amount), rate: fx.rate, rateDate: fx.date || date, fee: calc.fee, feePct: calc.pct };
  }
  if (!category) { showError('Nicht gespeichert', 'Die Kategorie fehlt. Wähle eine Kategorie aus.', 'entryCategory'); return; }
  if (!accountId && state.accounts.length > 0) { showError('Nicht gespeichert', 'Das Konto fehlt. Wähle ein Konto aus.', 'entryAccount'); return; }
  if (state.editId) {
    const e = state.entries.find(x => x.id === state.editId);
    if (e) {
      // alten Delta umkehren: income → 'expense'-Richtung; expense/account-only → 'income'-Richtung
      const reverseType = (e.type === 'income') ? 'expense' : 'income';
      applyAccountDelta(e.accountId, e.amount, reverseType);
      // Schalter "Nur Konto" auch beim Bearbeiten übernehmen (Ausgabe ↔ Nur Konto)
      let type = e.type;
      if (type === 'expense' || type === 'account-only') {
        type = document.getElementById('accountOnlyCheck')?.checked ? 'account-only' : 'expense';
      }
      Object.assign(e, { type, amount: mainAmount, category, note, date, accountId });
      if (tags.length) e.tags = tags; else delete e.tags;
      if (fxData) e.fx = fxData; else delete e.fx;
      delete e.base; // bearbeitet = jetzt in der aktuellen Hauptwährung
      applyAccountDelta(accountId, mainAmount, e.type);
    }
  } else {
    const aoChecked = document.getElementById('accountOnlyCheck')?.checked;
    const finalType = (state.entryType === 'expense' && aoChecked) ? 'account-only' : state.entryType;
    state.entries.push({ id: uid(), type: finalType, amount: mainAmount, category, note, date, accountId, ...(tags.length ? { tags } : {}), ...(fxData ? { fx: fxData } : {}) });
    rememberEntryPrefs(state.entryType === 'income' ? 'income' : 'expense', category, accountId);
    applyAccountDelta(accountId, mainAmount, finalType);
  }
  saveState(); pageRender(); closeEntryModal(); showToast('Gespeichert');
}

// ── FREMDWÄHRUNG IM EINTRAG
// fx: aktueller Kurs im Fenster. manual = von Hand geändert (wird nicht mehr überschrieben).
let fx = { rate: 0, date: '', manual: false, stale: false, loading: false };
let _fxReq = 0;
function fillCurrencySelect(selected) {
  const sel = document.getElementById('entryCurrency');
  if (!sel) return;
  const main = cur();
  const top = [main, ...['EUR', 'USD', 'GBP', 'CHF'].filter(c => c !== main)];
  const rest = I18N.currencies.filter(c => !top.includes(c)).sort();
  sel.innerHTML = [...top, ...rest].map(c => `<option value="${c}" title="${esc(I18N.currencyName(c))}">${c}</option>`).join('');
  sel.value = selected && I18N.currencies.includes(selected) ? selected : main;
  fx = { rate: 0, date: '', manual: false, stale: false, loading: false };
}
// Gebühr des gewählten Kontos (Prozent) und genaue Rechnung, auf Rappen gerundet
function fxCalc(amount, rate, accountId) {
  const acc = state.accounts.find(a => a.id === accountId);
  const pct = acc && acc.fee > 0 ? acc.fee : 0;
  const base = amount * rate;
  const fee = round2(base * pct / 100);
  return { base: round2(base), fee, pct, total: round2(round2(base) + fee) };
}
// refetch: Währung oder Datum geändert → Kurs neu holen (ausser er wurde von Hand gesetzt und nur der Betrag ändert sich)
function onFxInput(refetch) {
  const sel = document.getElementById('entryCurrency');
  const box = document.getElementById('fxBox');
  if (!sel || !box) return;
  const c = sel.value || cur();
  const foreign = c !== cur() && state.entryType !== 'transfer';
  box.hidden = !foreign;
  if (!foreign) { fx.rate = 0; return; }
  if (refetch) {
    fx = { rate: 0, date: '', manual: false, stale: false, loading: true };
    document.getElementById('fxRateEdit').hidden = true;
    const req = ++_fxReq;
    const date = document.getElementById('entryDate').value || dateKey(new Date());
    renderFx();
    fxRate(c, cur(), date).then(r => {
      if (req !== _fxReq || fx.manual) return;
      fx = r ? { rate: r.rate, date: r.date, manual: false, stale: r.stale, loading: false }
             : { rate: 0, date: '', manual: false, stale: false, loading: false };
      if (!r) document.getElementById('fxRateEdit').hidden = false;
      renderFx();
    });
  }
  renderFx();
}
function renderFx() {
  const c = document.getElementById('entryCurrency').value;
  const main = cur();
  const amount = parseAmount(document.getElementById('entryAmount').value);
  const accountId = document.getElementById('entryAccount').value;
  const totalEl = document.getElementById('fxTotal'), noteEl = document.getElementById('fxFeeNote'), detail = document.getElementById('fxDetail');
  document.getElementById('fxRateLabel').textContent = `1 ${c} =`;
  document.getElementById('fxRateCur').textContent = main;
  const rateInput = document.getElementById('fxRateInput');
  if (document.activeElement !== rateInput) rateInput.value = fx.rate > 0 ? fx.rate : '';
  detail.classList.remove('is-stale', 'is-missing');
  if (fx.loading) { totalEl.textContent = '…'; noteEl.textContent = ''; detail.textContent = t('Kurs wird geladen …'); return; }
  if (!(fx.rate > 0)) {
    totalEl.textContent = '–'; noteEl.textContent = '';
    detail.textContent = t('Kein Kurs verfügbar. Trag den Kurs selbst ein.');
    detail.classList.add('is-missing');
    return;
  }
  const calc = fxCalc(isNaN(amount) ? 0 : amount, fx.rate, accountId);
  totalEl.textContent = `${formatNum(calc.total)} ${main}`;
  noteEl.textContent = calc.pct ? t('inkl. Gebühr') : '';
  const rateTxt = fx.rate.toLocaleString(I18N.locale, { maximumFractionDigits: 6 });
  const when = fx.manual ? t('Eigener Kurs') : t('Kurs vom {datum}', { datum: fmtDate(fx.date, { day: 'numeric', month: 'numeric' }) });
  let txt = `${when}: 1 ${c} = ${rateTxt} ${main}`;
  if (calc.pct) txt += ', ' + t('Gebühr {pct} % = {betrag}', { pct: calc.pct.toLocaleString(I18N.locale), betrag: `${formatNum(calc.fee)} ${main}` });
  if (fx.stale) { txt += '. ' + t('Offline: letzter bekannter Kurs.'); detail.classList.add('is-stale'); }
  detail.textContent = txt;
}
function toggleFxRateEdit() {
  const box = document.getElementById('fxRateEdit');
  box.hidden = !box.hidden;
  if (!box.hidden) document.getElementById('fxRateInput').focus();
}
function onFxRateTyped() {
  const v = parseAmount(document.getElementById('fxRateInput').value);
  if (!isNaN(v) && v > 0) { fx = { ...fx, rate: v, manual: true, stale: false, loading: false }; _fxReq++; }
  renderFx();
}

// ── TAGS IM EINTRAG: Chips + Vorschläge aus den schon benutzten Tags
let entryTags = [];
let tagActive = -1;
function setEntryTags(list) {
  entryTags = (list || []).slice();
  const inp = document.getElementById('entryTagInput');
  if (inp) inp.value = '';
  renderEntryTags(); hideTagSugg();
}
function renderEntryTags() {
  const el = document.getElementById('entryTagChips');
  if (!el) return;
  el.innerHTML = entryTags.map((tag, i) =>
    `<span class="tag-chip tag-chip-lg">#${esc(tag)}<button type="button" class="tag-chip-x" onclick="removeEntryTag(${i})" aria-label="${esc(t('Tag {tag} entfernen', { tag }))}"><span class="ico ico-close"></span></button></span>`).join('');
}
function addEntryTag(raw) {
  let t = normTag(raw);
  if (!t) return;
  // Gleicher Tag in anderer Schreibweise → bestehende Schreibweise übernehmen
  const known = allTags().find(x => x.name.toLowerCase() === t.toLowerCase());
  if (known) t = known.name;
  if (!entryTags.some(x => x.toLowerCase() === t.toLowerCase())) entryTags.push(t);
  renderEntryTags();
}
function removeEntryTag(i) { entryTags.splice(i, 1); renderEntryTags(); document.getElementById('entryTagInput').focus(); showTagSugg(); }
function commitTagInput() {
  const inp = document.getElementById('entryTagInput');
  if (inp && normTag(inp.value)) { addEntryTag(inp.value); inp.value = ''; }
}
function tagSuggestions(q) {
  const taken = entryTags.map(t => t.toLowerCase());
  const all = allTags().filter(t => !taken.includes(t.name.toLowerCase()));
  if (!q) return all.slice(0, 5);
  const ql = q.toLowerCase();
  const starts = all.filter(t => t.name.toLowerCase().startsWith(ql));
  const inside = all.filter(t => !t.name.toLowerCase().startsWith(ql) && t.name.toLowerCase().includes(ql));
  return [...starts, ...inside].slice(0, 5);
}
function showTagSugg() {
  const inp = document.getElementById('entryTagInput');
  const box = document.getElementById('entryTagSugg');
  const q = normTag(inp.value);
  const list = tagSuggestions(q);
  const exact = q && allTags().some(t => t.name.toLowerCase() === q.toLowerCase());
  const items = list.map(tg => {
    const i = tg.name.toLowerCase().indexOf(q.toLowerCase());
    const name = q && i >= 0 ? esc(tg.name.slice(0, i)) + '<mark>' + esc(tg.name.slice(i, i + q.length)) + '</mark>' + esc(tg.name.slice(i + q.length)) : esc(tg.name);
    return { value: tg.name, html: `<span>#${name}</span><span class="tag-sugg-n">${nEntries(tg.n)}</span>` };
  });
  if (q && !exact && !entryTags.some(t => t.toLowerCase() === q.toLowerCase())) items.push({ value: q, html: `<span>${esc(t('Neuer Tag «#{tag}»', { tag: q }))}</span><span class="ico ico-plus" aria-hidden="true"></span>`, isNew: true });
  if (!items.length) { hideTagSugg(); return; }
  box.innerHTML = (!q ? `<div class="tag-sugg-head">${t('Zuletzt verwendet')}</div>` : '') + items.map((it, i) =>
    `<div class="tag-sugg-item${it.isNew ? ' is-new' : ''}" role="option" id="entryTagOpt${i}" data-value="${esc(it.value)}">${it.html}</div>`).join('');
  box.hidden = false;
  inp.setAttribute('aria-expanded', 'true');
  tagActive = q ? 0 : -1;
  markTagActive();
}
function hideTagSugg() {
  const box = document.getElementById('entryTagSugg');
  if (box) box.hidden = true;
  document.getElementById('entryTagInput')?.setAttribute('aria-expanded', 'false');
  tagActive = -1;
}
function markTagActive() {
  const items = [...document.querySelectorAll('#entryTagSugg .tag-sugg-item')];
  items.forEach((el, i) => el.classList.toggle('active', i === tagActive));
  const inp = document.getElementById('entryTagInput');
  if (items[tagActive]) inp.setAttribute('aria-activedescendant', items[tagActive].id); else inp.removeAttribute('aria-activedescendant');
}
function initTagInput() {
  const inp = document.getElementById('entryTagInput');
  const box = document.getElementById('entryTagSugg');
  if (!inp) return;
  document.getElementById('entryTagBox').addEventListener('click', e => { if (!e.target.closest('.tag-chip-x')) inp.focus(); });
  inp.addEventListener('focus', showTagSugg);
  inp.addEventListener('input', () => {
    // Komma oder Leerzeichen am Ende schliesst den Tag ab
    if (/[,;]$/.test(inp.value)) { addEntryTag(inp.value.slice(0, -1)); inp.value = ''; }
    showTagSugg();
  });
  inp.addEventListener('keydown', e => {
    const items = [...box.querySelectorAll('.tag-sugg-item')];
    if (e.key === 'ArrowDown' && !box.hidden) { e.preventDefault(); tagActive = Math.min(items.length - 1, tagActive + 1); markTagActive(); }
    else if (e.key === 'ArrowUp' && !box.hidden) { e.preventDefault(); tagActive = Math.max(0, tagActive - 1); markTagActive(); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      const it = items[tagActive];
      if (it && !box.hidden) addEntryTag(it.dataset.value); else commitTagInput();
      inp.value = ''; showTagSugg();
    }
    else if (e.key === 'Backspace' && !inp.value && entryTags.length) { entryTags.pop(); renderEntryTags(); showTagSugg(); }
    else if (e.key === 'Escape' && !box.hidden) { e.stopPropagation(); hideTagSugg(); }
  });
  inp.addEventListener('blur', () => { commitTagInput(); hideTagSugg(); });
  box.addEventListener('mousedown', e => e.preventDefault()); // Fokus bleibt im Feld
  box.addEventListener('click', e => {
    const it = e.target.closest('.tag-sugg-item');
    if (!it) return;
    addEntryTag(it.dataset.value); inp.value = ''; inp.focus(); showTagSugg();
  });
}
initTagInput();
