/* =====================================================================
   FACTURATION (réforme 2026-2027)
   - Facture immédiate (impression, PDF, envoi par e-mail) ou facture
     récapitulative de fin de mois pour les comptes professionnels.
   - Numérotation continue, sans trou, par série (une série par appareil).
     Une facture émise ne se modifie pas : on l'annule par un avoir.
   - Nouvelles mentions 2026 : SIREN du client, catégorie de l'opération,
     adresse de livraison si différente, option TVA sur les débits.
   - Fichier XML CII (norme EN 16931) et PDF avec XML intégré (type Factur-X)
     pour Chorus Pro (clients publics) et pour la plateforme agréée.
   - Tout reste sur l'appareil.
   ===================================================================== */
'use strict';

const FACT = () => ST().fact || (ST().fact = { raison: '', forme: '', capital: '', siren: '', siret: '', rcs: '', tvaNum: '', email: '', iban: '', bic: '', delai: 30, debits: false, mention: '' });
const invoices = () => ROOT.invoices || (ROOT.invoices = {});
const comptes = () => ROOT.comptes || (ROOT.comptes = {});
const tvaOf = p => (p && p.tva != null && p.tva !== '') ? +p.tva : 10;
const r2 = x => Math.round((+x + Number.EPSILON) * 100) / 100;
const f2 = x => r2(x).toFixed(2);
const monthOf = d => (d || '').slice(0, 7);
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const moisTxt = m => { const [y, mm] = m.split('-'); return MOIS[+mm - 1] + ' ' + y; };
const frDate = d => d ? d.split('-').reverse().join('/') : '';
const addDays = (d, n) => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + n); return isoDay(x); };

/* ---------- Numérotation : F2026A-0001 (série propre à l'appareil, sans trou) ---------- */
function nextNum(type){
  const y = today().slice(0, 4), k = (type === '381' ? 'AV' : 'F') + y + DEVID;
  ROOT.invSeq = ROOT.invSeq || {}; ROOT.invSeq[k] = (ROOT.invSeq[k] || 0) + 1;
  return k + '-' + String(ROOT.invSeq[k]).padStart(4, '0');
}

/* ---------- Lignes d'une commande (prix TTC, ventilé par taux de TVA si besoin) ---------- */
function orderLines(o, withDate){
  const ttc = +o.prix || 0, items = o.items || [], base = items.map(it => ({ it, p: product(it.p), v: (+(product(it.p)?.prix) || 0) * (+it.q || 1) }));
  const lieu = o.mode === 'retrait' ? 'retrait en boutique' : 'livré à ' + [destName(o), o.dest.ville].filter(Boolean).join(', ');
  const head = (withDate ? frDate(o.date) + ' · ' : '') + 'Cde ' + o.id;
  const rates = [...new Set(base.map(b => tvaOf(b.p)))];
  if (rates.length <= 1) return [{ d: `${head} · ${itemsTxt(o).replace(/<[^>]+>/g, '') || 'Création florale'} · ${lieu}`, q: 1, pu: ttc, tva: rates[0] ?? 10 }];
  const tot = base.reduce((s, b) => s + b.v, 0) || 1; let rest = ttc;
  return rates.map((t, i) => { const part = base.filter(b => tvaOf(b.p) === t), v = i === rates.length - 1 ? r2(rest) : r2(ttc * part.reduce((s, b) => s + b.v, 0) / tot); rest -= v;
    return { d: `${head} · ${part.map(b => (b.it.q > 1 ? b.it.q + ' × ' : '') + (b.p?.nom || b.it.p)).join(', ')} · ${lieu}`, q: 1, pu: v, tva: t }; });
}

/* ---------- Calcul des totaux (TTC → HT, TVA par taux, au centime près) ---------- */
function computeInv(inv){
  const by = {};
  inv.lines.forEach(l => { const t = +l.tva; (by[t] = by[t] || { ttc: 0, lines: [] }).ttc += r2(l.q * l.pu); by[t].lines.push(l); });
  const taxes = [];
  Object.entries(by).forEach(([t, g]) => {
    t = +t; const ttc = r2(g.ttc); let ht = r2(ttc / (1 + t / 100)), tva = r2(ht * t / 100);
    for (let k = 0; k < 4 && r2(ht + tva) !== ttc; k++) { ht = r2(ht + (r2(ht + tva) > ttc ? -0.01 : 0.01)); tva = r2(ht * t / 100); }
    let rest = ht; g.lines.forEach((l, i) => { const lt = r2(l.q * l.pu); l.ht = i === g.lines.length - 1 ? r2(rest) : r2(lt / (1 + t / 100)); rest = r2(rest - l.ht); l.puHT = r2(l.ht / (l.q || 1)); });
    taxes.push({ t, ht, tva, ttc: r2(ht + tva) });
  });
  taxes.sort((a, b) => a.t - b.t);
  inv.taxes = taxes; inv.ht = r2(taxes.reduce((s, x) => s + x.ht, 0)); inv.tva = r2(taxes.reduce((s, x) => s + x.tva, 0)); inv.ttc = r2(inv.ht + inv.tva);
  return inv;
}

/* ---------- Création ---------- */
function clientFromOrder(o){
  const c = o.compte && comptes()[o.compte];
  if (c) return { nom: c.nom, siren: c.siren, siret: c.siret, tvaNum: c.tvaNum, adr: c.adr, cp: c.cp, ville: c.ville, email: c.email, pro: true, compte: c.id };
  const cl = (o.cliId && clients()[o.cliId]) || clientByTel(o.cli.tel);
  return { nom: cliName(o), adr: '', cp: '', ville: '', email: cl?.email || '', pro: false };
}
function makeInvoice(orders, client, opts = {}){
  const c = client.compte && comptes()[client.compte], multi = orders.length > 1;
  const inv = { num: '', type: '380', date: today(), due: '', client: clone(client), lines: [], orders: orders.map(o => o.id), cat: 'Livraison de biens',
    chorus: c?.chorus ? { siret: c.siret, service: c.service || '', engagement: c.engagement || '' } : null, by: UI.me || '', at: now(), sent: [], periode: opts.periode || '' };
  orders.forEach(o => inv.lines.push(...orderLines(o, multi)));
  /* adresse de livraison si différente (une seule commande livrée) */
  if (!multi && orders[0].mode !== 'retrait') { const d = orders[0].dest; inv.livAdr = [destName(orders[0]), d.adr, [d.cp, d.ville].filter(Boolean).join(' ')].filter(Boolean).join(', '); }
  if (multi) inv.livNote = 'Livraisons à plusieurs adresses : voir le détail des lignes';
  const paid = orders.every(o => o.paye === 'Oui');
  inv.due = paid ? inv.date : addDays(inv.date, +(FACT().delai ?? 30) || 0);
  if (paid) inv.paye = { at: now(), mode: 'à la commande' };
  return computeInv(inv);
}
function issueInvoice(inv){
  inv.num = nextNum(inv.type); invoices()[inv.num] = inv;
  inv.orders.forEach(id => { const o = ROOT.orders[id]; if (o) { o.inv = inv.num; o.at = now(); } });
  logEv(`🧾 ${inv.type === '381' ? 'Avoir' : 'Facture'} ${inv.num} · ${inv.client.nom} · ${eur(inv.ttc)}`, inv.num); flushSave(); snapshot('facture ' + inv.num);
  return inv;
}
function makeAvoir(inv){
  const a = clone(inv); Object.assign(a, { type: '381', date: today(), due: today(), ref: inv.num, at: now(), sent: [], by: UI.me || '' }); delete a.paye; delete a.avoir;
  a.orders = []; computeInv(a); return a;
}
const factMissing = () => { const f = FACT(); return [['raison', 'raison sociale'], ['siren', 'SIREN'], ['siret', 'SIRET'], ['tvaNum', 'n° de TVA']].filter(([k]) => !f[k]).map(x => x[1]); };
const clientMissing = c => [!c.nom && 'nom', !c.adr && 'adresse', c.pro && !c.siren && 'SIREN'].filter(Boolean);

/* ---------- Vue Facturation ---------- */
const FTABS = [['afacturer', '📥 À facturer'], ['factures', '🧾 Factures'], ['comptes', '🏢 Comptes pros'], ['synthese', '📊 Synthèse du mois']];
function viewFact(){
  const t = UI.ftab || 'afacturer', miss = factMissing();
  return `${miss.length ? `<div class="card warn-card">⚠️ Mentions du magasin à compléter : ${miss.join(', ')}. <button class="btn small" data-action="params" data-tab="facturation">⚙️ Compléter</button></div>` : ''}
    <div class="filters">${FTABS.map(([k, l]) => `<button class="chip ${t === k ? 'on' : ''}" data-action="ftab" data-v="${k}">${l}</button>`).join('')}</div>
    ${({ afacturer: fAFacturer, factures: fFactures, comptes: fComptes, synthese: fSynthese })[t]()}`;
}
function monthPick(){ const m = UI.fmois || monthOf(today()), d = new Date(m + '-15T12:00'), prev = new Date(d); prev.setMonth(d.getMonth() - 1); const nx = new Date(d); nx.setMonth(d.getMonth() + 1);
  return `<div class="filters"><button class="chip" data-action="fmois" data-v="${isoDay(prev).slice(0, 7)}">◀</button><b style="font-size:20px">${moisTxt(m)}</b><button class="chip" data-action="fmois" data-v="${isoDay(nx).slice(0, 7)}">▶</button></div>`; }
function fAFacturer(){
  const m = UI.fmois || monthOf(today()), os = Object.values(ROOT.orders).filter(o => monthOf(o.date) === m && !o.cancel && !o.inv && !o.demo_inv);
  const pro = os.filter(o => o.compte && comptes()[o.compte]), part = os.filter(o => !o.compte && +o.prix > 0).sort((a, b) => b.date.localeCompare(a.date));
  const groups = {}; pro.forEach(o => (groups[o.compte] = groups[o.compte] || []).push(o));
  return `${monthPick()}
    <div class="card strong"><h3>🏢 Facturation de fin de mois (comptes pros)</h3>${Object.entries(groups).map(([id, l]) => { const c = comptes()[id], tot = l.reduce((s, o) => s + (+o.prix || 0), 0);
      return `<div class="st-row"><span class="st-n"><b>${esc(c.nom)}</b> ${c.chorus ? '<span class="tag">Chorus Pro</span>' : ''} · ${l.length} commande(s) · <b>${eur(tot)}</b><br><small class="muted">${l.map(o => frDate(o.date)).join(', ')}</small></span>
        <button class="btn small primary" data-action="invMonth" data-id="${id}">🧾 Facturer ${moisTxt(m)}</button></div>`; }).join('') || '<p class="muted">Aucune commande de compte pro à facturer ce mois-ci.</p>'}
      <p class="muted small">Une seule facture par compte, avec une ligne par commande (date, articles, lieu de livraison). Pour rattacher une commande à un compte : dans la commande, « Facturer à ».</p></div>
    <div class="card"><h3>🧍 Particuliers (facture sur demande)</h3>${part.slice(0, 60).map(o => `<div class="st-row"><span class="st-n">${frDate(o.date)} · <b>${esc(cliName(o) || destName(o))}</b> · ${eur(o.prix)} ${o.paye === 'Oui' ? '' : '<span class="tag">non payée</span>'}</span><button class="btn small" data-action="invOrder" data-id="${o.id}">🧾 Faire la facture</button></div>`).join('') || '<p class="muted">Rien.</p>'}
      <p class="muted small">Les ventes aux particuliers n'exigent une facture que si le client la demande. Elles sont déclarées en total (« e-reporting ») : voir 📊 Synthèse du mois.</p></div>`;
}
function fFactures(){
  const q = (UI.fq2 || '').toLowerCase(), l = Object.values(invoices()).filter(i => !q || [i.num, i.client.nom].join(' ').toLowerCase().includes(q)).sort((a, b) => b.at - a.at);
  const late = i => i.type === '380' && !i.paye && !i.avoir && i.due < today();
  return `<div class="filters"><input type="search" id="fq2-in" data-input="fq2" value="${esc(UI.fq2 || '')}" placeholder="🔎 N° ou client" style="flex:1;min-height:44px"></div>
    <div class="card"><table class="tbl"><tr><th>N°</th><th>Date</th><th>Client</th><th>TTC</th><th>État</th><th></th></tr>
    ${l.map(i => `<tr class="${i.avoir ? 'off' : ''}"><td><b>${i.num}</b></td><td>${frDate(i.date)}</td><td class="nm">${esc(i.client.nom)} ${i.chorus ? '<span class="tag">Chorus</span>' : ''}</td><td>${i.type === '381' ? '−' : ''}${eur(i.ttc)}</td>
      <td>${i.type === '381' ? `<span class="tag">Avoir de ${i.ref}</span>` : i.avoir ? `<span class="tag">Annulée (${i.avoir})</span>` : i.paye ? '<span class="tag ok">Payée</span>' : late(i) ? '<span class="tag" style="background:#E8403B;color:#fff">En retard</span>' : `<span class="tag">À payer le ${frDate(i.due)}</span>`}</td>
      <td><button class="btn small" data-action="openInv" data-id="${i.num}">Ouvrir</button></td></tr>`).join('') || '<tr><td colspan="6" class="muted">Aucune facture.</td></tr>'}</table></div>`;
}
function fComptes(){
  const l = Object.values(comptes()).sort((a, b) => a.nom.localeCompare(b.nom)), c = UI.cpt && comptes()[UI.cpt];
  const ci = (k, l, ph = '', t = 'text') => `<label class="field">${l}<input type="${t}" data-k="${k}" value="${esc(c[k] ?? '')}" placeholder="${esc(ph)}"></label>`;
  return `<div class="btn-row" style="margin-bottom:10px"><button class="btn primary" data-action="newCpt">➕ Nouveau compte pro</button></div>
    ${c ? `<div class="card strong"><h3>🏢 ${esc(c.nom || 'Nouveau compte')}</h3>
      <div class="grid2">${ci('nom', 'Raison sociale', 'Hôtel du Parc')}${ci('email', 'E-mail de facturation', 'compta@…', 'email')}</div>
      <div class="grid3">${ci('siren', 'SIREN (9 chiffres)', '123456789')}${ci('siret', 'SIRET (14 chiffres)', '12345678900012')}${ci('tvaNum', 'N° TVA intracom.', 'FR…')}</div>
      ${ci('adr', 'Adresse de facturation')}<div class="grid2">${ci('cp', 'Code postal')}${ci('ville', 'Ville')}</div>
      <div class="filters"><button class="chip ${c.chorus ? 'on' : ''}" data-action="cptChorus">${c.chorus ? '✅' : '☐'} Client public (mairie, hôpital, école…) : facture via Chorus Pro</button></div>
      ${c.chorus ? `<div class="grid2">${ci('service', 'Code service (si demandé)')}${ci('engagement', 'N° d\'engagement / bon de commande')}</div><p class="muted small">Ces informations figurent sur le bon de commande de l'organisme public. Le SIRET ci-dessus est celui du destinataire dans Chorus Pro.</p>` : ''}
      <div class="btn-row"><button class="btn ghost" data-action="closeCpt">Fermer</button><button class="btn small red" data-action="delCpt">🗑 Supprimer</button></div></div>` : ''}
    <div class="tiles">${l.map(c => `<button class="tile" data-action="openCpt" data-id="${c.id}"><div class="name">${esc(c.nom || '—')}</div><div class="meta">SIREN ${esc(c.siren || '?')} · ${esc(c.ville || '')}</div><div class="target">${c.chorus ? '🏛️ Chorus Pro' : '🏢 Fin de mois'}</div></button>`).join('') || '<p class="muted">Aucun compte pro (entreprises, hôtels, restaurants, mairies…).</p>'}</div>`;
}
/* Synthèse du mois : CA par taux, professionnels / particuliers (pour le comptable et l'e-reporting) */
function monthStats(m){
  const os = Object.values(ROOT.orders).filter(o => monthOf(o.date) === m && !o.cancel && +o.prix > 0 && !o.demo);
  const acc = { b2b: {}, b2c: {} };
  os.forEach(o => { const g = o.compte ? acc.b2b : acc.b2c; orderLines(o).forEach(l => { (g[l.tva] = g[l.tva] || 0); g[l.tva] += +l.pu; }); });
  const rows = []; ['b2c', 'b2b'].forEach(k => Object.entries(acc[k]).forEach(([t, ttc]) => { const inv = computeInv({ lines: [{ q: 1, pu: r2(ttc), tva: +t }] }); rows.push({ k, t: +t, ht: inv.ht, tva: inv.tva, ttc: inv.ttc }); }));
  return { n: os.length, rows };
}
function fSynthese(){
  const m = UI.fmois || monthOf(today()), s = monthStats(m), inv = Object.values(invoices()).filter(i => monthOf(i.date) === m);
  const sum = k => r2(s.rows.reduce((a, r) => a + r[k], 0));
  return `${monthPick()}<div class="card strong"><h3>📊 Ventes de ${moisTxt(m)} (${s.n} commandes)</h3>
    <table class="tbl"><tr><th>Clients</th><th>TVA</th><th>HT</th><th>TVA</th><th>TTC</th></tr>${s.rows.map(r => `<tr><td>${r.k === 'b2c' ? '🧍 Particuliers' : '🏢 Professionnels'}</td><td>${r.t} %</td><td>${eur(r.ht)}</td><td>${eur(r.tva)}</td><td>${eur(r.ttc)}</td></tr>`).join('')}
    <tr><th colspan="2">Total</th><th>${eur(sum('ht'))}</th><th>${eur(sum('tva'))}</th><th>${eur(sum('ttc'))}</th></tr></table>
    <p class="muted small">${inv.length} facture(s) et avoir(s) émis ce mois-ci. À partir de septembre 2027, les ventes aux particuliers seront déclarées en total par la plateforme agréée du magasin (« e-reporting ») : ce tableau en donne les montants.</p>
    <div class="btn-row"><button class="btn" data-action="exportFact">📊 Export pour le comptable (CSV)</button></div></div>`;
}

/* ---------- Fiche facture ---------- */
function invHTML(i){
  const f = FACT(), s = SHOP(), c = i.client, av = i.type === '381';
  return `<div class="facture"><div class="fa-head"><div><img src="icons/icon-192.png" alt=""><b>${esc(f.raison || s.nom)}</b><br>${esc(s.adresse)}<br>${esc(s.tel)} ${f.email ? '· ' + esc(f.email) : ''}<br>
      <small>${[f.forme, f.capital && 'capital ' + f.capital, f.siren && 'SIREN ' + f.siren, f.siret && 'SIRET ' + f.siret, f.rcs && 'RCS ' + f.rcs, f.tvaNum && 'TVA ' + f.tvaNum].filter(Boolean).map(esc).join(' · ')}</small></div>
    <div class="fa-client"><small>${av ? 'Avoir pour' : 'Facturé à'}</small><br><b>${esc(c.nom)}</b><br>${esc(c.adr)}<br>${esc([c.cp, c.ville].filter(Boolean).join(' '))}${c.siren ? '<br>SIREN ' + esc(c.siren) : ''}${c.tvaNum ? '<br>TVA ' + esc(c.tvaNum) : ''}</div></div>
    <h2>${av ? 'AVOIR' : 'FACTURE'} N° ${i.num}</h2>
    <p>Date : <b>${frDate(i.date)}</b>${av ? ` · annule la facture ${i.ref}` : ` · échéance : <b>${frDate(i.due)}</b>`}${i.periode ? ' · période : ' + esc(i.periode) : ''} · Opération : ${esc(i.cat)}${f.debits ? ' · TVA acquittée sur les débits' : ''}</p>
    ${i.chorus ? `<p>Numéro d'engagement : <b>${esc(i.chorus.engagement || '—')}</b> · Code service : <b>${esc(i.chorus.service || '—')}</b> · SIRET destinataire : ${esc(i.chorus.siret || c.siret || '')}</p>` : ''}
    ${i.livAdr && i.livAdr !== [c.nom, c.adr].join(', ') ? `<p>Adresse de livraison : ${esc(i.livAdr)}</p>` : i.livNote ? `<p>${esc(i.livNote)}</p>` : ''}
    <table class="tbl doc-tbl"><tr><th>Désignation</th><th>Qté</th><th>PU HT</th><th>TVA</th><th>Total HT</th></tr>
      ${i.lines.map(l => `<tr><td class="nm">${esc(l.d)}</td><td>${l.q}</td><td>${f2(l.puHT)}</td><td>${l.tva} %</td><td>${f2(l.ht)}</td></tr>`).join('')}</table>
    <table class="tbl doc-tbl fa-tot">${i.taxes.map(t => `<tr><td>Base HT ${t.t} %</td><td>${f2(t.ht)} €</td><td>TVA ${t.t} %</td><td>${f2(t.tva)} €</td></tr>`).join('')}
      <tr><th colspan="2">Total HT : ${f2(i.ht)} €</th><th>TVA : ${f2(i.tva)} €</th><th>${av ? 'Montant de l\'avoir' : 'Total TTC'} : ${f2(i.ttc)} €</th></tr></table>
    <p class="small">${i.paye ? `Payée le ${new Date(i.paye.at).toLocaleDateString('fr-FR')} (${esc(i.paye.mode)}).` : `À régler avant le ${frDate(i.due)}${f.iban ? ` par virement : IBAN ${esc(f.iban)}${f.bic ? ' · BIC ' + esc(f.bic) : ''}` : ''}.`}
      Pas d'escompte pour paiement anticipé. ${c.pro ? 'En cas de retard : pénalités au taux de 3 fois le taux d\'intérêt légal et indemnité forfaitaire pour frais de recouvrement de 40 €.' : ''} ${esc(f.mention || '')}</p></div>`;
}
function invModal(num){
  const i = invoices()[num]; if (!i) return;
  const m = modal(`${invHTML(i)}
    ${i.chorus ? `<div class="card chorus"><h3>🏛️ Déposer sur Chorus Pro</h3><ol class="small"><li>Le magasin (ou son comptable, avec un accès au compte Chorus Pro du magasin) se connecte sur <b>portail.chorus-pro.gouv.fr</b>.</li>
      <li>Facturation → Factures émises → Déposer. Cadre <b>A1</b> (facture à payer) ou <b>A2</b> (déjà payée).</li><li>SIRET destinataire <b>${esc(i.chorus.siret || i.client.siret || '?')}</b>${i.chorus.service ? `, code service <b>${esc(i.chorus.service)}</b>` : ''}, n° d'engagement <b>${esc(i.chorus.engagement || '?')}</b>.</li>
      <li>Joindre le <b>PDF</b> ci-dessous (XML intégré) ou le fichier <b>XML</b>.</li></ol></div>` : ''}
    <div class="btn-row" style="justify-content:flex-end;flex-wrap:wrap;margin-top:10px">
      <button class="btn" data-a="print">🖨️ Imprimer</button><button class="btn" data-a="pdf">📄 PDF</button><button class="btn primary" data-a="send">📧 Envoyer</button><button class="btn ghost" data-a="xml">🗂 XML (Chorus / plateforme)</button>
      ${i.type === '380' && !i.paye && !i.avoir ? '<button class="btn green" data-a="paid">✅ Payée</button>' : ''}${i.type === '380' && !i.avoir ? '<button class="btn red" data-a="avoir">↩︎ Annuler par un avoir</button>' : ''}<button class="btn ghost" data-a="close">Fermer</button></div>`, true);
  m.querySelectorAll('[data-a]').forEach(b => b.onclick = () => Promise.resolve(INV_ACT[b.dataset.a](i)).catch(e => { console.error(e); toast('⚠️ ' + e.message, 4000); }));
}
const INV_ACT = {
  close(){ closeModal(); render(); },
  print(i){ closeModal(); printDoc('facture', i); },
  async pdf(i){ const b = await invPDF(i); downloadBlob(b, i.num + '.pdf'); },
  async xml(i){ downloadBlob(new Blob([invXML(i)], { type: 'application/xml' }), i.num + '.xml'); },
  async send(i){
    const blob = await invPDF(i), file = new File([blob], i.num + '.pdf', { type: 'application/pdf' }), subj = `${i.type === '381' ? 'Avoir' : 'Facture'} ${i.num} - ${FACT().raison || SHOP().nom}`;
    const body = `Bonjour,\n\nVeuillez trouver ci-joint ${i.type === '381' ? 'l\'avoir' : 'la facture'} ${i.num} d'un montant de ${f2(i.ttc)} € TTC.\n\nBien cordialement,\n${SHOP().nom}\n${SHOP().tel}`;
    i.sent.push({ at: now(), how: 'e-mail' }); logEv('📧 Envoi ' + i.num, i.num); save();
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: subj, text: body }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    downloadBlob(blob, file.name); toast('📎 PDF enregistré : joignez-le au message qui s\'ouvre', 5000);
    setTimeout(() => { location.href = `mailto:${encodeURIComponent(i.client.email || '')}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`; }, 600);
  },
  async paid(i){ const v = await formBox('✅ Paiement reçu', [{ l: 'Mode', opts: ['Virement', 'Carte', 'Chèque', 'Espèces', 'Mandat administratif'], v: i.chorus ? 'Mandat administratif' : 'Virement' }]); if (!v) return;
    i.paye = { at: now(), mode: v[0] }; i.orders.forEach(id => { if (ROOT.orders[id]) ROOT.orders[id].paye = 'Oui'; }); logEv('✅ Paiement ' + i.num, i.num); flushSave(); invModal(i.num); },
  async avoir(i){ if (!await confirmBox('Annuler la facture par un avoir ?', `Une facture émise ne peut pas être supprimée. Un avoir ${eur(i.ttc)} sera créé ; les commandes redeviennent « à facturer ».`, 'Créer l\'avoir', true)) return;
    const a = issueInvoice(makeAvoir(i)); i.avoir = a.num; i.orders.forEach(id => { if (ROOT.orders[id]) delete ROOT.orders[id].inv; }); flushSave(); invModal(a.num); },
};
function downloadBlob(blob, name){ const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }

/* ---------- XML CII (UN/CEFACT D16B, norme EN 16931 : base de Factur-X, accepté par Chorus Pro) ---------- */
const xe = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const d8 = d => d.replace(/-/g, '');
const digits = s => String(s || '').replace(/\D/g, '');
function invXML(i){
  const f = FACT(), s = SHOP(), c = i.client, cp = (SHOP().adresse.match(/\b\d{5}\b/) || [''])[0];
  const party = (tag, nom, siret, siren, tva, adr, pc, ville, email) => `<ram:${tag}><ram:Name>${xe(nom)}</ram:Name>${siren ? `<ram:SpecifiedLegalOrganization><ram:ID schemeID="0002">${digits(siren)}</ram:ID></ram:SpecifiedLegalOrganization>` : ''}
      <ram:PostalTradeAddress>${pc ? `<ram:PostcodeCode>${xe(pc)}</ram:PostcodeCode>` : ''}<ram:LineOne>${xe(adr)}</ram:LineOne>${ville ? `<ram:CityName>${xe(ville)}</ram:CityName>` : ''}<ram:CountryID>FR</ram:CountryID></ram:PostalTradeAddress>
      ${email ? `<ram:URIUniversalCommunication><ram:URIID schemeID="EM">${xe(email)}</ram:URIID></ram:URIUniversalCommunication>` : ''}${tva ? `<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">${xe(tva.replace(/\s/g, ''))}</ram:ID></ram:SpecifiedTaxRegistration>` : ''}</ram:${tag}>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:qdt="urn:un:unece:uncefact:data:standard:QualifiedDataType:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">
  <rsm:ExchangedDocumentContext><ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>urn:cen.eu:en16931:2017</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter></rsm:ExchangedDocumentContext>
  <rsm:ExchangedDocument><ram:ID>${xe(i.num)}</ram:ID><ram:TypeCode>${i.type}</ram:TypeCode><ram:IssueDateTime><udt:DateTimeString format="102">${d8(i.date)}</udt:DateTimeString></ram:IssueDateTime>
    <ram:IncludedNote><ram:Content>Opération : ${xe(i.cat)}${f.debits ? ' - TVA sur les débits' : ''}</ram:Content></ram:IncludedNote>
    ${c.pro ? '<ram:IncludedNote><ram:Content>Pénalités de retard : 3 fois le taux d\'intérêt légal. Indemnité forfaitaire pour frais de recouvrement : 40 euros. Pas d\'escompte.</ram:Content><ram:SubjectCode>PMT</ram:SubjectCode></ram:IncludedNote>' : ''}</rsm:ExchangedDocument>
  <rsm:SupplyChainTradeTransaction>
${i.lines.map((l, k) => `    <ram:IncludedSupplyChainTradeLineItem><ram:AssociatedDocumentLineDocument><ram:LineID>${k + 1}</ram:LineID></ram:AssociatedDocumentLineDocument>
      <ram:SpecifiedTradeProduct><ram:Name>${xe(l.d)}</ram:Name></ram:SpecifiedTradeProduct>
      <ram:SpecifiedLineTradeAgreement><ram:NetPriceProductTradePrice><ram:ChargeAmount>${f2(l.puHT)}</ram:ChargeAmount></ram:NetPriceProductTradePrice></ram:SpecifiedLineTradeAgreement>
      <ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="C62">${l.q}</ram:BilledQuantity></ram:SpecifiedLineTradeDelivery>
      <ram:SpecifiedLineTradeSettlement><ram:ApplicableTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>S</ram:CategoryCode><ram:RateApplicablePercent>${l.tva}</ram:RateApplicablePercent></ram:ApplicableTradeTax>
        <ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>${f2(l.ht)}</ram:LineTotalAmount></ram:SpecifiedTradeSettlementLineMonetarySummation></ram:SpecifiedLineTradeSettlement></ram:IncludedSupplyChainTradeLineItem>`).join('\n')}
    <ram:ApplicableHeaderTradeAgreement>${i.chorus?.service ? `<ram:BuyerReference>${xe(i.chorus.service)}</ram:BuyerReference>` : ''}
      ${party('SellerTradeParty', f.raison || s.nom, f.siret, f.siren, f.tvaNum, s.adresse.replace(/,?\s*\d{5}.*$/, ''), cp, (s.adresse.match(/\d{5}\s+(.+)$/) || [, 'Rennes'])[1], f.email)}
      ${party('BuyerTradeParty', c.nom, c.siret, c.siren || (c.siret || '').replace(/\D/g, '').slice(0, 9), c.tvaNum, c.adr, c.cp, c.ville, c.email)}
      ${i.chorus?.engagement ? `<ram:BuyerOrderReferencedDocument><ram:IssuerAssignedID>${xe(i.chorus.engagement)}</ram:IssuerAssignedID></ram:BuyerOrderReferencedDocument>` : ''}</ram:ApplicableHeaderTradeAgreement>
    <ram:ApplicableHeaderTradeDelivery>${i.livAdr ? `<ram:ShipToTradeParty><ram:Name>${xe(i.livAdr.split(',')[0])}</ram:Name><ram:PostalTradeAddress><ram:LineOne>${xe(i.livAdr)}</ram:LineOne><ram:CountryID>FR</ram:CountryID></ram:PostalTradeAddress></ram:ShipToTradeParty>` : ''}</ram:ApplicableHeaderTradeDelivery>
    <ram:ApplicableHeaderTradeSettlement><ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>
      ${f.iban && i.type === '380' ? `<ram:SpecifiedTradeSettlementPaymentMeans><ram:TypeCode>58</ram:TypeCode><ram:PayeePartyCreditorFinancialAccount><ram:IBANID>${xe(f.iban.replace(/\s/g, ''))}</ram:IBANID></ram:PayeePartyCreditorFinancialAccount></ram:SpecifiedTradeSettlementPaymentMeans>` : ''}
${i.taxes.map(t => `      <ram:ApplicableTradeTax><ram:CalculatedAmount>${f2(t.tva)}</ram:CalculatedAmount><ram:TypeCode>VAT</ram:TypeCode><ram:BasisAmount>${f2(t.ht)}</ram:BasisAmount><ram:CategoryCode>S</ram:CategoryCode>${f.debits ? '<ram:DueDateTypeCode>5</ram:DueDateTypeCode>' : ''}<ram:RateApplicablePercent>${t.t}</ram:RateApplicablePercent></ram:ApplicableTradeTax>`).join('\n')}
      <ram:SpecifiedTradePaymentTerms><ram:DueDateDateTime><udt:DateTimeString format="102">${d8(i.due || i.date)}</udt:DateTimeString></ram:DueDateDateTime></ram:SpecifiedTradePaymentTerms>
      <ram:SpecifiedTradeSettlementHeaderMonetarySummation><ram:LineTotalAmount>${f2(i.ht)}</ram:LineTotalAmount><ram:TaxBasisTotalAmount>${f2(i.ht)}</ram:TaxBasisTotalAmount><ram:TaxTotalAmount currencyID="EUR">${f2(i.tva)}</ram:TaxTotalAmount><ram:GrandTotalAmount>${f2(i.ttc)}</ram:GrandTotalAmount>${i.paye && i.type === '380' ? `<ram:TotalPrepaidAmount>${f2(i.ttc)}</ram:TotalPrepaidAmount>` : ''}<ram:DuePayableAmount>${f2(i.paye && i.type === '380' ? 0 : i.ttc)}</ram:DuePayableAmount></ram:SpecifiedTradeSettlementHeaderMonetarySummation>
      ${i.ref ? `<ram:InvoiceReferencedDocument><ram:IssuerAssignedID>${xe(i.ref)}</ram:IssuerAssignedID></ram:InvoiceReferencedDocument>` : ''}
    </ram:ApplicableHeaderTradeSettlement>
  </rsm:SupplyChainTradeTransaction>
</rsm:CrossIndustryInvoice>`;
}

/* ---------- PDF (texte) avec le XML joint, à la manière de Factur-X ---------- */
function loadPdfLib(){ return window.PDFLib ? Promise.resolve() : new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'lib/pdf-lib.min.js'; s.onload = res; s.onerror = () => rej(new Error('Module PDF indisponible')); document.head.appendChild(s); }); }
async function invPDF(i){
  await loadPdfLib(); const { PDFDocument, StandardFonts, rgb, AFRelationship } = PDFLib;
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  doc.setTitle((i.type === '381' ? 'Avoir ' : 'Facture ') + i.num); doc.setAuthor(FACT().raison || SHOP().nom); doc.setCreator(CFG.name); doc.setProducer(CFG.name + ' ' + CFG.version);
  const clean = t => String(t ?? '').replace(/[’]/g, "'").replace(/[^\x20-\x7E\u00A0-\u00FF€œŒ—–…«»]/g, '');
  let page = doc.addPage([595, 842]), y = 800; const L = 40, W = 515, teal = rgb(0.11, 0.28, 0.27);
  const txt = (t, x, sz = 10, f = font, color = rgb(0, 0, 0)) => page.drawText(clean(t), { x, y, size: sz, font: f, color });
  const wrap = (t, w, sz = 10, f = font) => { const out = []; let cur = ''; clean(t).split(' ').forEach(wd => { const n = cur ? cur + ' ' + wd : wd; if (f.widthOfTextAtSize(n, sz) > w && cur) { out.push(cur); cur = wd; } else cur = n; }); if (cur) out.push(cur); return out; };
  const nl = (h = 14) => { y -= h; if (y < 60) { page = doc.addPage([595, 842]); y = 800; } };
  const f = FACT(), s = SHOP(), c = i.client, av = i.type === '381';
  try { const png = await (await fetch('icons/icon-192.png')).arrayBuffer(), im = await doc.embedPng(png); page.drawImage(im, { x: L, y: y - 52, width: 60, height: 60 }); } catch (e) {}
  const X = L + 72; txt(f.raison || s.nom, X, 13, bold, teal); nl(); txt(s.adresse, X); nl(12); txt([s.tel, f.email].filter(Boolean).join(' · '), X); nl(12);
  wrap([f.forme, f.capital && 'capital ' + f.capital, f.siren && 'SIREN ' + f.siren, f.siret && 'SIRET ' + f.siret, f.rcs && 'RCS ' + f.rcs, f.tvaNum && 'TVA ' + f.tvaNum].filter(Boolean).join(' · '), 260, 8).forEach(l => { txt(l, X, 8); nl(10); });
  let yc = 800; const CX = 350; [[av ? 'Avoir pour' : 'Facturé à', 8, font], [c.nom, 11, bold], [c.adr, 10, font], [[c.cp, c.ville].filter(Boolean).join(' '), 10, font], [c.siren ? 'SIREN ' + c.siren : '', 9, font], [c.tvaNum ? 'TVA ' + c.tvaNum : '', 9, font]].forEach(([t, sz, fo]) => { if (!t) return; page.drawText(clean(t), { x: CX, y: yc, size: sz, font: fo }); yc -= sz + 4; });
  y = Math.min(y, yc) - 20; txt(`${av ? 'AVOIR' : 'FACTURE'} N° ${i.num}`, L, 16, bold, teal); nl(20);
  wrap(`Date : ${frDate(i.date)}${av ? ' · annule la facture ' + i.ref : ' · échéance : ' + frDate(i.due)}${i.periode ? ' · période : ' + i.periode : ''} · Opération : ${i.cat}${f.debits ? ' · TVA acquittée sur les débits' : ''}`, W).forEach(l => { txt(l, L); nl(); });
  if (i.chorus) { txt(`Numéro d'engagement : ${i.chorus.engagement || '-'}   Code service : ${i.chorus.service || '-'}   SIRET destinataire : ${i.chorus.siret || c.siret || ''}`, L, 9, bold); nl(); }
  if (i.livAdr) { wrap('Adresse de livraison : ' + i.livAdr, W, 9).forEach(l => { txt(l, L, 9); nl(12); }); } else if (i.livNote) { txt(i.livNote, L, 9); nl(); }
  nl(6); const cols = [L, 330, 370, 440, 480]; page.drawRectangle({ x: L - 4, y: y - 4, width: W + 8, height: 16, color: rgb(0.93, 0.95, 0.94) });
  ['Désignation', 'Qté', 'PU HT', 'TVA', 'Total HT'].forEach((h, k) => txt(h, cols[k], 9, bold)); nl(16);
  i.lines.forEach(l => { const ls = wrap(l.d, 280, 9); ls.forEach((t, k) => { txt(t, L, 9); if (!k) { txt(String(l.q), cols[1], 9); txt(f2(l.puHT), cols[2], 9); txt(l.tva + ' %', cols[3], 9); txt(f2(l.ht) + ' €', cols[4], 9); } nl(12); }); nl(3); });
  nl(6); i.taxes.forEach(t => { txt(`Base HT ${t.t} % : ${f2(t.ht)} €    TVA ${t.t} % : ${f2(t.tva)} €`, 300, 9); nl(13); });
  txt(`Total HT : ${f2(i.ht)} €    TVA : ${f2(i.tva)} €`, 300, 10, bold); nl(16); txt(`${av ? 'Montant de l\'avoir' : 'Total TTC'} : ${f2(i.ttc)} €`, 300, 13, bold, teal); nl(24);
  const foot = `${i.paye ? `Payée le ${new Date(i.paye.at).toLocaleDateString('fr-FR')} (${i.paye.mode}).` : `À régler avant le ${frDate(i.due)}${f.iban ? ' par virement : IBAN ' + f.iban + (f.bic ? ' · BIC ' + f.bic : '') : ''}.`} Pas d'escompte pour paiement anticipé. ${c.pro ? 'En cas de retard : pénalités au taux de 3 fois le taux d\'intérêt légal et indemnité forfaitaire pour frais de recouvrement de 40 €.' : ''} ${f.mention || ''}`;
  wrap(foot, W, 8).forEach(l => { txt(l, L, 8); nl(10); });
  const xml = new TextEncoder().encode(invXML(i));
  await doc.attach(xml, 'factur-x.xml', { mimeType: 'text/xml', description: 'Facture au format CII (EN 16931)', creationDate: new Date(), modificationDate: new Date(), afRelationship: AFRelationship.Data });
  return new Blob([await doc.save()], { type: 'application/pdf' });
}

/* ---------- Export comptable ---------- */
function exportFact(){
  const m = UI.fmois || monthOf(today()), rows = [['Type', 'N°', 'Date', 'Échéance', 'Client', 'SIREN client', 'Taux TVA', 'Base HT', 'TVA', 'TTC', 'Payée', 'Annule / annulée par']];
  Object.values(invoices()).filter(i => monthOf(i.date) === m).sort((a, b) => a.num.localeCompare(b.num)).forEach(i => i.taxes.forEach(t => rows.push([i.type === '381' ? 'Avoir' : 'Facture', i.num, i.date, i.due, i.client.nom, i.client.siren || '', t.t, f2(t.ht).replace('.', ','), f2(t.tva).replace('.', ','), f2(t.ttc).replace('.', ','), i.paye ? 'Oui' : 'Non', i.ref || i.avoir || ''])));
  rows.push([]); rows.push(['Synthèse des ventes du mois', '', '', '', 'Clients', '', 'Taux TVA', 'HT', 'TVA', 'TTC']);
  monthStats(m).rows.forEach(r => rows.push(['', '', '', '', r.k === 'b2c' ? 'Particuliers' : 'Professionnels', '', r.t, f2(r.ht).replace('.', ','), f2(r.tva).replace('.', ','), f2(r.ttc).replace('.', ',')]));
  downloadCSV(rows, `facturation-${m}.csv`);
}

/* ---------- Paramètres : mentions du magasin ---------- */
function pFacturation(){
  FACT(); const fi = (k, l, ph = '', t = 'text') => sin('settings.fact.' + k, l, t, ph);
  return `<div class="card strong"><h3>🧾 Mentions obligatoires du magasin</h3>
    <div class="grid2">${fi('raison', 'Raison sociale', 'SARL Allons voir si la rose')}${fi('forme', 'Forme juridique', 'SARL, EI, SAS…')}</div>
    <div class="grid3">${fi('siren', 'SIREN', '9 chiffres')}${fi('siret', 'SIRET', '14 chiffres')}${fi('tvaNum', 'N° TVA intracommunautaire', 'FR…')}</div>
    <div class="grid3">${fi('rcs', 'RCS (ville)', 'Rennes')}${fi('capital', 'Capital', '5 000 €')}${fi('email', 'E-mail', 'contact@…', 'email')}</div>
    <div class="grid3">${fi('iban', 'IBAN (virements)')}${fi('bic', 'BIC')}${fi('delai', 'Délai de paiement (jours)', '30', 'number')}</div>
    <div class="filters"><button class="chip ${FACT().debits ? 'on' : ''}" data-action="factDebits">${FACT().debits ? '✅' : '☐'} Option pour le paiement de la TVA d'après les débits</button></div>
    ${fi('mention', 'Mention libre en bas de facture', 'Membre d\'une association agréée…')}
    <p class="muted small">Taux de TVA par produit : onglet 💐 Produits (fleurs et plantes 10 %, contenant de valeur, fleurs stabilisées ou décoration 20 %). À valider avec votre comptable.</p></div>`;
}

/* ---------- Émission ---------- */
async function invoiceOrders(os, periode){
  if (!os.length) return toast('Rien à facturer');
  const miss = factMissing(); if (miss.length && !await confirmBox('Mentions du magasin incomplètes', `Il manque : ${miss.join(', ')} (⚙️ Paramètres → 🧾 Facturation). Une facture sans ces mentions n'est pas conforme.`, 'Continuer quand même')) return;
  const cl = clientFromOrder(os[0]);
  if (cl.pro && clientMissing(cl).length) { toast('Complétez le compte pro : ' + clientMissing(cl).join(', '), 4500); return go('fact', { ftab: 'comptes', cpt: cl.compte }); }
  if (!cl.pro) { const v = await formBox('🧾 Client de la facture', [{ l: 'Nom', v: cl.nom }, { l: 'Adresse', v: cl.adr }, { l: 'Code postal', v: cl.cp }, { l: 'Ville', v: cl.ville }, { l: 'E-mail (pour l\'envoi, facultatif)', v: cl.email, t: 'email' }]); if (!v) return;
    Object.assign(cl, { nom: v[0].trim(), adr: v[1].trim(), cp: v[2].trim(), ville: v[3].trim(), email: v[4].trim() }); if (clientMissing(cl).length) return toast('Nom et adresse du client obligatoires'); }
  const inv = makeInvoice(os, cl, { periode });
  if (!await confirmBox('Émettre la facture ?', `<b>${esc(cl.nom)}</b> · ${os.length} commande(s) · <b>${eur(inv.ttc)} TTC</b> (dont TVA ${eur(inv.tva)}).<br>Une fois émise, elle ne se modifie plus : on l'annule par un avoir.`, 'Émettre')) return;
  issueInvoice(inv); invModal(inv.num);
}
function ordersToBill(compteId, m){ return Object.values(ROOT.orders).filter(o => o.compte === compteId && monthOf(o.date) === m && !o.cancel && !o.inv).sort((a, b) => a.date.localeCompare(b.date)); }
function billingHTML(o){
  const cs = Object.values(comptes()).sort((a, b) => a.nom.localeCompare(b.nom)), saved = ROOT.orders[o.id];
  return `<div class="field">Facturer à<div class="chips"><button class="chip small-chip ${!o.compte ? 'on' : ''}" data-action="oset" data-b="compte" data-v="">🧍 Particulier</button>
      ${cs.map(c => `<button class="chip small-chip ${o.compte === c.id ? 'on' : ''}" data-action="oset" data-b="compte" data-v="${c.id}">🏢 ${esc(c.nom)}${c.chorus ? ' (Chorus)' : ''}</button>`).join('')}</div></div>
    ${o.compte ? '<p class="muted small">Ira sur la facture de fin de mois de ce compte (6 · Facturation).</p>' : ''}
    ${o.inv ? `<p class="tag ok">🧾 Facturée : ${esc(o.inv)} <button class="btn small ghost" data-action="openInv" data-id="${esc(o.inv)}">Voir</button></p>` : saved && !o.compte ? '<button class="btn small" data-action="invFromForm">🧾 Faire la facture maintenant</button>' : ''}`;
}
