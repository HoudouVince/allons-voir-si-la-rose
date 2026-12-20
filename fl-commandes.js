/* =====================================================================
   VOLET 1 — PRISE DE COMMANDE ET PRÉPARATION
   ===================================================================== */
'use strict';

const product = id => ROOT.products.find(p => p.id === id);
const staff = id => ROOT.staff.find(s => s.id === id);
const staffName = id => staff(id)?.nom || '';
/* rôles du personnel : plusieurs possibles par personne */
const ROLES = [['confection', '✂️ Confection'], ['vente', '🛍️ Vente'], ['encaissement', '💶 Encaissement'], ['livraison', '🚚 Livraison']];
const rolesOf = s => s.roles || ({ vente: ['vente'], prep: ['confection'], livr: ['livraison'], tout: ['confection', 'vente', 'encaissement', 'livraison'] }[s.role] || []);
const hasRole = (s, r) => rolesOf(s).includes(r);
/* équipe d'une tournée (binôme) : liste d'identifiants */
const teamOf = t => t.team || (t.liv ? [t.liv] : []);
const teamNames = t => teamOf(t).map(staffName).filter(Boolean).join(' & ');
/* saisons : fleurs et feuillages proposés à la prise de commande */
const SAISONS = [['printemps', '🌷 Printemps'], ['ete', '☀️ Été'], ['automne', '🍂 Automne'], ['hiver', '❄️ Hiver']];
const saisonOfDate = iso => { const m = +(iso || today()).slice(5, 7); return m >= 3 && m <= 5 ? 'printemps' : m >= 6 && m <= 8 ? 'ete' : m >= 9 && m <= 11 ? 'automne' : 'hiver'; };
const saisonFor = iso => (ST().saison && ST().saison !== 'auto') ? ST().saison : saisonOfDate(iso);
const inSeason = (x, sz) => !x.off && (!x.s || !x.s.length || x.s.includes(sz));
const flora = () => ROOT.flora || (ROOT.flora = clone(CFG.flora));
const ETATS = {
  afaire: { n: 'Reçue · à confectionner', c: '#E8403B', ico: '✂️' },
  encours: { n: 'En confection', c: '#F59A1B', ico: '🌿' },
  pret: { n: 'Prête', c: '#3A9A1E', ico: '✅' },
  route: { n: 'En livraison', c: '#0088E8', ico: '🚚' },
  livre: { n: 'Livrée', c: '#5B6478', ico: '🎉' },
  absent: { n: 'Absent / à repasser', c: '#8A2BE2', ico: '🔔' },
  retrait: { n: 'Retirée en boutique', c: '#5B6478', ico: '🛍️' },
};
function orderState(o){
  if (o.liv?.st === 'livre') return o.mode === 'retrait' ? 'retrait' : 'livre';
  if (o.liv?.st === 'absent') return 'absent';
  const t = o.tour && ROOT.tours[o.tour]; if (t?.sent) return 'route';
  return o.prep?.st || 'afaire';
}
const stateBadge = o => { const e = ETATS[orderState(o)]; return `<span class="tag" style="color:#fff;background:${e.c};border-color:${e.c}">${e.ico} ${e.n}</span>`; };
function zoneBadge(o){
  if (o.mode === 'retrait') return '<span class="tag ok">🛍️ Retrait en boutique</span>';
  if (!hasPos(o.dest)) return '<span class="tag inap">📍 Adresse à localiser</span>';
  const k = kmFromShop(o.dest), vs = ROOT.vehicles.filter(v => v.actif !== false);
  const velo = vs.some(v => v.mode === 'velo' && k <= +v.rayon), auto = vs.some(v => v.mode === 'voiture' && k <= +v.rayon);
  return `<span class="tag ${velo || auto ? 'ok' : 'abs'}">${velo ? '🚲' : auto ? '🚗' : '⚠️ hors zone'} ${fkm(k)}</span>`;
}
const itemsTxt = (o, short) => (o.items || []).map(it => { const p = product(it.p) || { nom: it.n || '?', ico: '🌼' }; return `${p.ico} ${short ? '' : p.nom + ' '}${(+it.q || 1) > 1 ? '×' + it.q : ''}`.trim(); }).join(' · ');
const slotTxt = o => o.h1 ? `${hmShow(o.h1)}${o.h2 && o.h2 !== o.h1 ? '–' + hmShow(o.h2) : ''}` : 'Journée';
const destName = o => [o.dest?.prenom, o.dest?.nom].filter(Boolean).join(' ');
const cliName = o => [o.cli?.prenom, o.cli?.nom].filter(Boolean).join(' ');
const accessTxt = d => [d.bat && 'Bât. ' + d.bat, d.etage && 'Étage ' + d.etage, d.code && 'Digicode ' + d.code, d.info].filter(Boolean).join(' · ');
const styleTxt = o => [(o.couleurs || []).join(', '), (o.fleurs || []).join(', '), (o.feuillages || []).join(', '), o.desc].filter(Boolean).join(' · ');
const ordersOf = date => Object.values(ROOT.orders).filter(o => o.date === date && !o.cancel).sort((a, b) => (hm2m(a.h1) ?? 0) - (hm2m(b.h1) ?? 0) || (a.cAt - b.cAt));

function newOrder(){
  ROOT.seq = (ROOT.seq || 0) + 1;
  const d = new Date(), ym = String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1);
  const sl = ST().slots[0] || {};
  return { id: `C${ym}-${pad(ROOT.seq).padStart(3, '0')}${DEVID}`, cAt: now(), at: 0, date: UI.date || today(), mode: 'livraison', slot: '', h1: '', h2: '',
    dest: { prenom: '', nom: '', tel: '', adr: '', bat: '', etage: '', code: '', cp: '', ville: '', info: '' }, cli: { prenom: '', nom: '', tel: '' }, items: [], couleurs: [], fleurs: [], feuillages: [], desc: '', budget: '', carte: '', prix: '', paye: 'Non', by: UI.me || '',
    prep: { st: 'afaire', at: 0 }, liv: { st: '', at: 0 } };
}
function saveOrder(o){ o.at = now(); ROOT.orders[o.id] = o; save(); }

/* ---------- Liste des commandes ---------- */
function dayChips(){
  const d = UI.date || today(), t = today(), tm = tomorrow();
  return `<div class="filters"><button class="chip ${d === t ? 'on' : ''}" data-action="setDate" data-v="${t}">Aujourd'hui</button>
    <button class="chip ${d === tm ? 'on' : ''}" data-action="setDate" data-v="${tm}">Demain</button>
    <input type="date" value="${d}" data-action-change="pickDate" style="min-height:44px">
    <span class="muted">${fday(d)}</span></div>`;
}
function viewOrders(){
  const d = UI.date || today(), all = ordersOf(d), f = UI.of || 'tout', q = (UI.q || '').toLowerCase();
  const cnt = k => all.filter(o => orderState(o) === k).length;
  let list = all.filter(o => f === 'tout' || orderState(o) === f || (f === 'prep' && ['afaire', 'encours'].includes(orderState(o))));
  if (q) list = list.filter(o => [destName(o), o.dest.adr, o.dest.ville, cliName(o), o.id, styleTxt(o)].join(' ').toLowerCase().includes(q));
  const tot = all.reduce((s, o) => s + (+o.prix || 0), 0);
  return `${dayChips()}
    <div class="btn-row" style="margin-bottom:12px"><button class="btn primary" data-action="newOrder">➕ Nouvelle commande</button>
      <button class="btn" data-action="shareOrders">📲 Envoyer les commandes</button><button class="btn" data-action="scan">📷 Recevoir</button>
      <button class="btn ghost" data-action="printPrep">🖨️ Fiche de préparation</button><button class="btn ghost" data-action="printDay">🖨️ Liste du jour</button><button class="btn ghost" data-action="go" data-view="suivi">📋 Suivi</button></div>
    <div class="filters">${[['tout', 'Toutes', all.length], ['prep', '✂️ À préparer', cnt('afaire') + cnt('encours')], ['pret', '✅ Prêtes', cnt('pret')], ['route', '🚚 En livraison', cnt('route')], ['livre', '🎉 Livrées', cnt('livre') + cnt('retrait')], ['absent', '🔔 Absents', cnt('absent')]]
      .map(([k, l, n]) => `<button class="chip ${f === k ? 'on' : ''}" data-action="orderFilter" data-v="${k}">${l} <b>${n}</b></button>`).join('')}
      <input type="search" placeholder="🔎 Chercher" value="${esc(UI.q || '')}" data-input="q" id="q-in" style="min-height:44px;flex:1;min-width:160px"></div>
    ${list.length ? `<div class="tiles">${list.map(orderTile).join('')}</div>` : `<div class="card center muted">Aucune commande ${f !== 'tout' ? 'dans ce filtre ' : ''}pour ${fday(d)}.</div>`}
    <p class="muted small">${all.length} commande(s) · ${eur(tot)} · ${all.reduce((s, o) => s + (o.mode === 'retrait' ? 0 : orderLoad(o)), 0)} emplacement(s) à livrer</p>`;
}
function orderTile(o){
  const st = orderState(o), e = ETATS[st], t = o.tour && ROOT.tours[o.tour];
  const next = { afaire: '🌿 Commencer', encours: '✅ Prête', pret: '↩︎ À refaire' }[o.prep?.st || 'afaire'];
  return `<div class="tile order" style="border-color:${e.c}"><span class="band" style="background:${e.c}"></span>
    <button class="lnk grow" data-action="editOrder" data-id="${o.id}" style="display:block;width:100%">
      <div class="row" style="justify-content:space-between"><span class="pill strong">🕘 ${slotTxt(o)}</span>${t ? `<span class="bq-num">${t.code}·${t.stops.indexOf(o.id) + 1}</span>` : ''}</div>
      <div class="name" style="margin-top:6px">${esc(destName(o) || cliName(o) || 'Sans nom')}</div>
      <div class="meta">${esc([o.dest.adr, o.dest.ville].filter(Boolean).join(', ')) || (o.mode === 'retrait' ? 'Retrait en boutique' : '—')}</div>
      <div class="target" style="margin:4px 0">${itemsTxt(o) || '<span class="muted">Aucun article</span>'}</div>
      ${styleTxt(o) ? `<div class="meta">🎨 ${esc(styleTxt(o))}${o.budget ? ' · ' + eur(o.budget) : ''}</div>` : ''}
      <div class="row" style="flex-wrap:wrap;margin-top:6px">${stateBadge(o)} ${zoneBadge(o)}</div></button>
    ${['afaire', 'encours', 'pret'].includes(st) ? `<button class="btn small ${st === 'encours' ? 'green' : st === 'pret' ? 'ghost' : 'orange'}" style="margin-top:8px;width:100%" data-action="cyclePrep" data-id="${o.id}">${next}</button>` : ''}
    ${o.mode === 'retrait' && st === 'pret' ? `<button class="btn small green" style="margin-top:6px;width:100%" data-action="pickedUp" data-id="${o.id}">🛍️ Retirée par le client</button>` : ''}</div>`;
}

/* ---------- Formulaire de commande ---------- */
const oin = (path, label, ph = '', type = 'text', cls = '') => `<label class="field ${cls}">${label}<input type="${type}" data-b="${path}" value="${esc(get(UI.o, path) ?? '')}" placeholder="${esc(ph)}"></label>`;
function viewOrderForm(){
  const o = UI.o, isNew = !ROOT.orders[o.id], sum = (o.items || []).reduce((s, it) => s + (+(product(it.p)?.prix) || 0) * (+it.q || 1), 0);
  return `<div class="card strong"><h3>🚚 Livraison</h3>
      <div class="filters">${[['livraison', '🚚 Livraison'], ['retrait', '🛍️ Retrait en boutique']].map(([v, l]) => `<button class="chip ${o.mode === v ? 'on' : ''}" data-action="oset" data-b="mode" data-v="${v}">${l}</button>`).join('')}</div>
      <div class="grid2">${o.isSub ? '' : oin('date', 'Date', '', 'date')}
        <div class="field">Créneau<div class="chips">${ST().slots.map((s, i) => `<button class="chip ${o.slot === s.n ? 'on' : ''}" data-action="oslot" data-i="${i}">${esc(s.n)} <small>${hmShow(s.h1)}–${hmShow(s.h2)}</small></button>`).join('')}
          <button class="chip ${o.slot === 'precis' ? 'on' : ''}" data-action="oslot" data-i="-1">⏰ Heure précise</button></div></div></div>
      <div class="grid2">${oin('h1', o.slot === 'precis' ? 'À partir de' : 'Début du créneau', '', 'time')}${oin('h2', o.slot === 'precis' ? 'Au plus tard' : 'Fin du créneau', '', 'time')}</div>
      ${o.isSub ? '' : sourceHTML(o)}</div>
    ${o.isSub ? subCardHTML(o) : ''}

    <div class="card strong ${o.mode === 'retrait' ? 'off' : ''}"><h3>🏠 Destinataire</h3>
      <div class="grid3">${oin('dest.prenom', 'Prénom', 'Anne')}${oin('dest.nom', 'Nom', 'Le Goff')}${oin('dest.tel', 'Téléphone', '06 …', 'tel')}</div>
      <label class="field">Adresse<div class="row"><input type="text" id="adr-in" data-b="dest.adr" value="${esc(o.dest.adr)}" placeholder="12 rue de la Monnaie" autocomplete="off" style="flex:1">
        <button class="btn small" data-action="geoSearch">🔍 Localiser</button></div></label>
      <div id="geo-res"></div>
      <div class="grid2">${oin('dest.cp', 'Code postal', '35000')}${oin('dest.ville', 'Ville', 'Rennes')}</div>
      <div class="grid3">${oin('dest.bat', 'Bâtiment', 'B')}${oin('dest.etage', 'Étage', '3e gauche')}${oin('dest.code', 'Digicode', '1234A')}</div>
      ${oin('dest.info', 'Consignes de livraison', 'Sonner chez la voisine si absente…')}
      <div class="row" style="flex-wrap:wrap">${zoneBadge(o)} ${hasPos(o.dest) ? `<span class="muted small">📍 ${o.dest.lat.toFixed(5)}, ${o.dest.lng.toFixed(5)}</span>` : ''}</div></div>

    <div class="card strong"><h3>💐 Commande</h3>
      <div class="prod-grid">${ROOT.products.filter(p => inSeason(p, saisonFor(o.date)) || o.items.some(x => x.p === p.id) || UI.allSeason).map(p => { const it = o.items.find(x => x.p === p.id), q = it ? +it.q || 1 : 0;
        return `<div class="prod ${q ? 'on' : ''}"><button class="lnk" data-action="itemAdd" data-p="${p.id}" style="flex-direction:column;align-items:center;width:100%"><span style="font-size:34px">${p.ico}</span><b>${esc(p.nom)}</b><small class="muted">${eur(p.prix)} · ${p.place} empl.</small></button>
          ${q ? `<div class="stepper"><button class="cbtn" data-action="itemQ" data-p="${p.id}" data-d="-1">−</button><b>${q}</b><button class="cbtn" data-action="itemQ" data-p="${p.id}" data-d="1">+</button></div>` : ''}</div>`; }).join('')}</div>
      <div class="field">Couleurs<div class="chips">${CFG.couleurs.map(c => `<button class="chip small-chip ${(o.couleurs || []).includes(c) ? 'on' : ''}" data-action="otog" data-b="couleurs" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div></div>
      ${(() => { const sz = saisonFor(o.date), fl = flora(), show = t => fl.filter(x => x.t === t && (inSeason(x, sz) || UI.allSeason || (o[t === 'fleur' ? 'fleurs' : 'feuillages'] || []).includes(x.n)));
        const chipsOf = (t, key) => show(t).map(x => `<button class="chip small-chip ${(o[key] || []).includes(x.n) ? 'on' : ''}" data-action="otog" data-b="${key}" data-v="${esc(x.n)}">${esc(x.n)}${inSeason(x, sz) ? '' : ' <small>hors saison</small>'}</button>`).join('');
        return `<div class="field">Fleurs <small class="muted">(${SAISONS.find(z => z[0] === sz)[1]})</small><div class="chips">${chipsOf('fleur', 'fleurs')}</div></div>
          <div class="field">Feuillages<div class="chips">${chipsOf('feuillage', 'feuillages')}</div></div>
          <button class="btn small ghost" data-action="allSeason">${UI.allSeason ? 'Voir seulement la saison' : 'Voir aussi hors saison'}</button>`; })()}
      ${oin('desc', 'Précisions', 'Avec eucalyptus, style champêtre, sans lys…')}
      <div class="field">Budget<div class="row" style="flex-wrap:wrap"><div class="chips">${CFG.budgets.map(b => `<button class="chip small-chip ${+o.budget === b ? 'on' : ''}" data-action="obudget" data-v="${b}">${b} €</button>`).join('')}</div>
        <input type="number" step="1" data-b="budget" value="${esc(o.budget)}" placeholder="€" style="width:110px;min-height:44px"></div></div>
      <label class="field">Message de la carte<textarea data-b="carte" rows="2" placeholder="Joyeux anniversaire !">${esc(o.carte)}</textarea></label>
      <div class="grid2"><label class="field">Prix facturé (€)<div class="row"><input type="number" step="0.5" data-b="prix" value="${esc(o.prix)}" placeholder="${o.budget || sum || ''}" style="flex:1">${sum ? `<button class="btn small ghost" data-action="oset" data-b="prix" data-v="${sum}">= ${eur(sum)}</button>` : ''}</div></label>
        <div class="field">Payée ?<div class="chips">${['Oui', 'Non', 'À la livraison'].map(v => `<button class="chip ${o.paye === v ? 'on' : ''}" data-action="oset" data-b="paye" data-v="${v}">${v}</button>`).join('')}</div></div></div>
      <p class="muted small">Encombrement : <b>${orderLoad(o)}</b> emplacement(s) dans le vélo ou la voiture.</p></div>

    <div class="card strong"><h3>✉️ Expéditeur (qui commande)</h3>
      <div class="grid3">${oin('cli.prenom', 'Prénom', 'Paul')}${oin('cli.nom', 'Nom', 'Martin')}${oin('cli.tel', 'Téléphone', '06 …', 'tel')}</div>
      ${fidLineHTML(o)}
      ${o.isSub ? '' : billingHTML(o)}
      <p class="muted small">🏪 Magasin : <b>${esc(SHOP().nom)}</b> · ${esc(SHOP().adresse)}</p>
      ${ROOT.staff.length ? `<div class="field">Commande prise par<div class="chips">${ROOT.staff.map(s => `<button class="chip ${o.by === s.id ? 'on' : ''}" data-action="oset" data-b="by" data-v="${s.id}">${esc(s.nom)}</button>`).join('')}</div></div>` : ''}</div>

    <div class="btn-row spread" style="margin:10px 0 40px">
      <div class="btn-row">${o.isSub ? (ROOT.subs?.[o.id] ? '<button class="btn red" data-action="delSub">🗑 Supprimer l\'abonnement</button>' : '') : !isNew ? `<button class="btn red" data-action="delOrder">🗑 Supprimer</button><button class="btn" data-action="orderQR">📲 QR de la commande</button><button class="btn" data-action="printBon">🖨️ Bon</button>` : ''}</div>
      <div class="btn-row"><button class="btn ghost" data-action="go" data-view="${o.isSub ? 'subs' : 'orders'}">Annuler</button><button class="btn primary" data-action="saveOrder">💾 Enregistrer</button></div></div>`;
}

/* Fiche de préparation imprimable (préparateurs) */
function prepSheetHTML(date){
  const list = ordersOf(date);
  return `<div class="doc"><h1>✂️ Préparation du ${fday(date)}</h1><p>${esc(SHOP().nom)} · ${list.length} commande(s)</p>
    <table class="tbl doc-tbl"><tr><th>Heure</th><th>N°</th><th>Destinataire</th><th>Articles</th><th>Description / carte</th><th>Prête</th></tr>
    ${list.map(o => { const t = o.tour && ROOT.tours[o.tour]; return `<tr><td>${slotTxt(o)}</td><td><b>${t ? t.code + '·' + (t.stops.indexOf(o.id) + 1) : o.mode === 'retrait' ? 'Retrait' : '—'}</b></td>
      <td class="nm">${esc(destName(o) || cliName(o))}<br><small>${esc(o.dest.ville || '')}</small></td><td class="nm">${itemsTxt(o)}</td><td class="nm">${esc(styleTxt(o))}${o.budget ? ` · budget ${eur(o.budget)}` : ''}${o.carte ? `<br><i>Carte : ${esc(o.carte)}</i>` : ''}</td><td>☐</td></tr>`; }).join('')}</table></div>`;
}
