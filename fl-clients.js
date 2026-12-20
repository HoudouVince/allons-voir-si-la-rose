/* =====================================================================
   SUIVI DES COMMANDES · COMMANDES À DISTANCE · CARTE FIDÉLITÉ · ABONNEMENTS · BON IMPRIMÉ
   ===================================================================== */
'use strict';

/* ---------- Tableau de suivi ---------- */
const COLS = [['afaire', '📥 Reçues'], ['encours', '✂️ En confection'], ['pret', '✅ Prêtes'], ['route', '🚚 En livraison'], ['fin', '🎉 Livrées'], ['absent', '🔔 À repasser']];
const colOf = o => { const s = orderState(o); return s === 'livre' || s === 'retrait' ? 'fin' : s; };
function whoTxt(o){
  const b = [];
  if (o.by) b.push('📝 ' + staffName(o.by));
  if (o.prep?.by && o.prep.st !== 'afaire') b.push('✂️ ' + staffName(o.prep.by));
  const t = o.tour && ROOT.tours[o.tour]; if (t && teamOf(t).length) b.push('🚚 ' + teamNames(t));
  return b.filter(x => x.length > 3).join(' · ');
}
function viewSuivi(){
  const d = UI.date || today(), os = ordersOf(d);
  return `${dayChips()}
    <div class="btn-row" style="margin-bottom:10px"><button class="btn primary" data-action="newOrder">➕ Nouvelle commande</button><button class="btn ghost" data-action="printDay">🖨️ Liste du jour (secours papier)</button></div>
    <div class="board">${COLS.map(([k, l]) => { const list = os.filter(o => colOf(o) === k);
      return `<div class="col col-${k}"><h3>${l} <span class="pill">${list.length}</span></h3>${list.map(o => { const t = o.tour && ROOT.tours[o.tour];
        return `<div class="bcard"><button class="lnk" data-action="editOrder" data-id="${o.id}" style="display:block;width:100%;text-align:left">
          <b>${esc(destName(o) || cliName(o))}</b> ${t ? `<span class="bq-num small">${t.code}·${t.stops.indexOf(o.id) + 1}</span>` : ''}<br>
          <small>🕘 ${slotTxt(o)} · ${itemsTxt(o, true)} ${o.source && o.source !== 'Boutique' ? '· ' + esc(o.source) : ''}</small><br><small class="muted">${esc(whoTxt(o))}</small></button>
          ${['afaire', 'encours', 'pret'].includes(k) ? `<button class="btn small ${k === 'afaire' ? 'orange' : k === 'encours' ? 'green' : 'ghost'}" data-action="cyclePrep" data-id="${o.id}">${{ afaire: '✂️ Je confectionne', encours: '✅ Prête', pret: '↩︎' }[k]}</button>` : ''}</div>`; }).join('') || '<p class="muted small">—</p>'}</div>`; }).join('')}</div>
    <p class="muted small">Touchez une commande pour l'ouvrir. Le nom de la personne (« Je suis… » sur l'accueil) est noté à chaque étape.</p>`;
}

/* ---------- Commandes à distance (Florajet, Rapid'Flore…) ---------- */
const SOURCES = ['Boutique', 'Téléphone', 'Florajet', 'Rapid\'Flore', 'Interflora', 'Aquarelle', 'Site web', 'Abonnement'];
const REMOTE = s => s && !['Boutique', 'Téléphone', 'Abonnement'].includes(s);
function viewRemote(){
  const list = Object.values(ROOT.orders).filter(o => REMOTE(o.source) && o.date >= today()).sort((a, b) => a.date.localeCompare(b.date) || (hm2m(a.h1) ?? 0) - (hm2m(b.h1) ?? 0));
  return `<div class="card strong"><h3>📲 Enregistrer une commande reçue par une plateforme</h3>
      <div class="chips">${SOURCES.filter(REMOTE).map(s => `<button class="chip" data-action="newRemote" data-v="${esc(s)}">➕ ${esc(s)}</button>`).join('')}</div>
      <p class="muted small">Florajet, Rapid'Flore et les autres réseaux ne proposent pas de liaison directe avec une appli extérieure : on saisit la commande ici, avec la <b>photo du bon</b> jointe (gardée sur l'appareil), pour qu'elle entre dans la confection, les tournées et le suivi.
      La lecture automatique des bons (photo ou PDF) sera réglée sur des exemples réels.</p></div>
    <div class="card"><h3>📦 Commandes à distance à venir (${list.length})</h3>${list.map(o => `<div class="st-row"><span class="st-n"><b>${esc(destName(o))}</b> · ${fdayShort(o.date)} ${slotTxt(o)} · <span class="tag">${esc(o.source)}</span> ${o.photo ? '📷' : ''}</span>${stateBadge(o)}<button class="btn small" data-action="editOrder" data-id="${o.id}">Ouvrir</button></div>`).join('') || '<p class="muted">Aucune.</p>'}</div>`;
}

/* ---------- Photos jointes (bons des plateformes), gardées dans la base de l'appareil ---------- */
async function shrinkImage(file, max = 1400){
  const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.75));
}
const putFile = (key, blob) => idbReq('files', 'readwrite', st => st.put(blob, key));
const getFile = key => idbReq('files', 'readonly', st => st.get(key));
async function showPhoto(key){ const b = await getFile(key).catch(() => null); if (!b) return toast('Photo introuvable sur cet appareil');
  const url = URL.createObjectURL(b); if (b.type === 'application/pdf') { window.open(url, '_blank'); return; } const m = modal(`<img src="${url}" style="width:100%;border-radius:12px"><div class="btn-row" style="justify-content:flex-end;margin-top:8px"><button class="btn" data-close>Fermer</button></div>`, true);
  m.querySelector('[data-close]').onclick = () => { URL.revokeObjectURL(url); closeModal(); }; }

/* ---------- Carte fidélité ---------- */
const FID = () => ST().fid || (ST().fid = { euros: 10, seuil: 10, recompense: 'Un bouquet de 25 € offert' });
const clients = () => ROOT.clients || (ROOT.clients = {});
const normTel = t => (t || '').replace(/\D/g, '').replace(/^33/, '0');
const clientByTel = t => { const n = normTel(t); return n.length >= 9 ? Object.values(clients()).find(c => normTel(c.tel) === n) : null; };
const cName = c => [c.prenom, c.nom].filter(Boolean).join(' ');
function newClient(src = {}){ const id = 'F' + String(Object.keys(clients()).length + 1).padStart(4, '0') + rnd(2);
  return { id, prenom: src.prenom || '', nom: src.nom || '', tel: src.tel || '', email: '', consent: 0, points: 0, hist: [], created: now() }; }
function addPoints(c, pts, note, oid){ c.points = Math.max(0, (c.points || 0) + pts); c.hist.push({ at: now(), pts, note, oid: oid || '' }); logEv(`🎁 ${pts > 0 ? '+' : ''}${pts} tampon(s) · ${cName(c)}`, c.id); }
/* une commande payée crédite la carte de l'expéditeur (une seule fois) */
function creditOrder(o){
  if (o.fidOk || o.paye !== 'Oui' || !+o.prix) return;
  const c = (o.cliId && clients()[o.cliId]) || clientByTel(o.cli.tel); if (!c) return;
  const pts = Math.floor(+o.prix / (+FID().euros || 10)); if (pts <= 0) return;
  addPoints(c, pts, `Commande ${o.id} (${eur(o.prix)})`, o.id); o.fidOk = 1; o.cliId = c.id;
  if (c.points >= +FID().seuil) toast(`🎁 ${cName(c)} a droit à sa récompense : ${FID().recompense}`, 5000);
}
function stamps(c){ const n = +FID().seuil || 10, p = c.points || 0;
  return `<div class="stamps">${Array.from({ length: n }, (_, i) => `<span class="${i < p ? 'on' : ''}">${i < p ? '🌹' : ''}</span>`).join('')}</div>${p >= n ? `<p class="tag ok" style="font-size:16px">🎁 Récompense disponible : ${esc(FID().recompense)}</p>` : `<p class="muted">${p}/${n} tampons · encore ${n - p} avant : ${esc(FID().recompense)}</p>`}`; }
function viewFid(){
  const q = (UI.fq || '').toLowerCase(), list = Object.values(clients()).filter(c => !q || [cName(c), c.tel, c.id].join(' ').toLowerCase().includes(q)).sort((a, b) => cName(a).localeCompare(cName(b)));
  const c = UI.cli && clients()[UI.cli];
  return `<div class="card strong"><div class="btn-row"><input type="search" id="fq-in" data-input="fq" value="${esc(UI.fq || '')}" placeholder="🔎 Nom ou téléphone" style="flex:1;min-height:48px">
      <button class="btn primary" data-action="newCli">➕ Nouvelle carte</button><button class="btn" data-action="go" data-view="scan">📷 Scanner une carte</button></div>
      <p class="muted small">Règle : 1 tampon par tranche de ${FID().euros} € payés · ${FID().seuil} tampons = ${esc(FID().recompense)} (réglable dans ⚙️ Paramètres).</p></div>
    ${c ? cliCard(c) : ''}
    <div class="tiles">${list.map(c => `<button class="tile" data-action="openCli" data-id="${c.id}"><div class="name">${esc(cName(c))}</div><div class="meta">${esc(fmtTel(c.tel))} · carte ${c.id}</div><div class="target">🌹 ${c.points || 0}/${FID().seuil}</div></button>`).join('') || '<p class="muted">Aucune carte.</p>'}</div>`;
}
function cliCard(c){
  const n = +FID().seuil || 10;
  return `<div class="card strong fid-card"><div class="row" style="justify-content:space-between;flex-wrap:wrap"><h2>🎁 ${esc(cName(c))}</h2><span class="pill strong">Carte ${c.id}</span></div>
    <div class="grid3">${['prenom', 'nom', 'tel'].map((k, i) => `<label class="field">${['Prénom', 'Nom', 'Téléphone'][i]}<input data-c="${k}" value="${esc(c[k])}"></label>`).join('')}</div>
    <label class="field">E-mail (facultatif)<input data-c="email" value="${esc(c.email)}"></label>
    <p class="${c.consent ? 'muted' : 'warn-txt'} small">${c.consent ? `✅ Accord du client pour conserver ses coordonnées (${new Date(c.consent).toLocaleDateString('fr-FR')})` : '⚠️ Accord du client à recueillir'} <button class="btn small ghost" data-action="cliConsent">${c.consent ? 'Retirer l\'accord' : 'Le client est d\'accord'}</button></p>
    ${stamps(c)}
    <div class="btn-row"><button class="btn green" data-action="cliPts" data-v="1">+1 tampon</button><button class="btn ghost" data-action="cliPts" data-v="-1">−1</button>
      <button class="btn orange" data-action="cliReward" ${(c.points || 0) >= n ? '' : 'disabled'}>🎁 Utiliser la récompense</button><button class="btn" data-action="cliPrint">🖨️ Imprimer la carte</button></div>
    <details><summary>Historique (${c.hist.length})</summary>${c.hist.slice().reverse().map(h => `<div class="small">${new Date(h.at).toLocaleDateString('fr-FR')} · ${h.pts > 0 ? '+' : ''}${h.pts} · ${esc(h.note)}</div>`).join('')}</details>
    <div class="btn-row" style="margin-top:8px"><button class="btn small ghost" data-action="cliExport">📄 Données du client (droit d'accès)</button><button class="btn small red" data-action="cliDel">🗑 Effacer le client (droit à l'effacement)</button><button class="btn small ghost" data-action="closeCli">Fermer</button></div></div>`;
}
function fidCardHTML(c, url){
  return `<div class="fid-print"><img src="icons/icon-192.png" alt=""><div><h2>${esc(SHOP().nom)}</h2><p><b>${esc(cName(c))}</b><br>Carte n° ${c.id}</p>
    <div class="stamps small">${Array.from({ length: +FID().seuil || 10 }, () => '<span></span>').join('')}</div><p class="small">${FID().seuil} tampons = ${esc(FID().recompense)}</p></div><img class="fid-qr" src="${qrImg(url)}" alt=""></div>`;
}

/* ---------- Abonnements (livraisons récurrentes) ---------- */
const subs = () => ROOT.subs || (ROOT.subs = {});
const FREQ = [['hebdo', 'Chaque semaine'], ['2sem', 'Toutes les 2 semaines'], ['mois', 'Chaque mois']];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
function newSub(){ const o = newOrder(); ROOT.seq--; o.id = 'AB' + rnd(5); Object.assign(o, { isSub: 1, actif: true, freq: 'hebdo', jour: 5, debut: tomorrow(), date: tomorrow(), fin: '', gen: [], source: 'Abonnement', paye: 'Abonnement' }); return o; }
function subDates(s, from, to){
  const out = [], d0 = new Date((s.debut || from) + 'T12:00'), end = s.fin ? new Date(s.fin + 'T12:00') : null, a = new Date(from + 'T12:00'), b = new Date(to + 'T12:00');
  if (s.freq === 'mois') { const day = +s.jour || 1; for (let m = new Date(a.getFullYear(), a.getMonth(), 1, 12); m <= b; m.setMonth(m.getMonth() + 1)) { const x = new Date(m.getFullYear(), m.getMonth(), Math.min(day, 28), 12); if (x >= a && x <= b && x >= d0 && (!end || x <= end)) out.push(isoDay(x)); } return out; }
  const step = s.freq === '2sem' ? 14 : 7, x = new Date(d0); while (x.getDay() !== +s.jour) x.setDate(x.getDate() + 1);
  for (; x <= b; x.setDate(x.getDate() + step)) if (x >= a && (!end || x <= end)) out.push(isoDay(x));
  return out;
}
/* crée les commandes des abonnements pour les 14 prochains jours (une seule fois par date) */
function genSubs(days = 14){
  const to = new Date(); to.setDate(to.getDate() + days); let n = 0;
  Object.values(subs()).filter(s => s.actif).forEach(s => subDates(s, today(), isoDay(to)).forEach(d => {
    if ((s.gen || []).includes(d)) return;
    const o = newOrder(), c = clone(s); ['id', 'isSub', 'actif', 'freq', 'jour', 'debut', 'fin', 'gen', 'cAt', 'at', 'prep', 'liv', 'tour'].forEach(k => delete c[k]);
    Object.assign(o, c, { date: d, sub: s.id, source: 'Abonnement', at: now() }); ROOT.orders[o.id] = o; (s.gen = s.gen || []).push(d); n++;
  }));
  if (n) { logEv(`🔁 ${n} commande(s) d'abonnement créée(s)`); flushSave(); }
  return n;
}
const subTxt = s => `${FREQ.find(f => f[0] === s.freq)?.[1] || ''}${s.freq === 'mois' ? ', le ' + s.jour : ', le ' + JOURS[+s.jour]}`;
function viewSubs(){
  const list = Object.values(subs()).sort((a, b) => (b.actif - a.actif) || destName(a).localeCompare(destName(b)));
  return `<div class="btn-row" style="margin-bottom:12px"><button class="btn primary" data-action="newSub">➕ Nouvel abonnement</button><button class="btn" data-action="genSubs">🔁 Préparer les 14 prochains jours</button></div>
    <p class="muted small">Les commandes des abonnements actifs sont créées automatiquement pour les 14 jours à venir : elles entrent dans la confection, les tournées et le suivi.</p>
    <div class="tiles">${list.map(s => { const nx = subDates(s, today(), isoDay(new Date(Date.now() + 60 * 864e5)))[0];
      return `<button class="tile ${s.actif ? '' : 'off'}" data-action="editSub" data-id="${s.id}"><div class="name">${esc(destName(s))}</div><div class="meta">${esc(s.dest.adr)}, ${esc(s.dest.ville)}</div>
        <div class="target">🔁 ${subTxt(s)} · ${slotTxt(s)}</div><div class="meta">${itemsTxt(s)} · ${eur(s.prix || s.budget)}</div><div class="meta">${s.actif ? (nx ? 'Prochaine : ' + fdayShort(nx) : 'Terminé') : '⏸ En pause'} · payé par ${esc(cliName(s) || '—')}</div></button>`; }).join('') || '<p class="muted">Aucun abonnement.</p>'}</div>`;
}

/* ---------- Bon de commande imprimé ---------- */
function bonHTML(o, url){
  return `<div class="bon"><div class="bon-head"><img src="icons/icon-192.png" alt=""><div><b>${esc(SHOP().nom)}</b><br><small>${esc(SHOP().adresse)} · ${esc(SHOP().tel)}</small></div><img class="bon-qr" src="${qrImg(url)}" alt=""></div>
    <h2>Commande ${o.id}</h2><p><b>${o.mode === 'retrait' ? '🛍️ Retrait' : '🚚 Livraison'} ${fday(o.date)} · ${slotTxt(o)}</b>${o.source ? ' · ' + esc(o.source) : ''}</p>
    <table class="tbl doc-tbl"><tr><td class="nm">Destinataire</td><td class="nm"><b>${esc(destName(o))}</b> · ${esc(fmtTel(o.dest.tel))}<br>${esc(o.dest.adr)} ${esc(o.dest.cp)} ${esc(o.dest.ville)}<br>${esc(accessTxt(o.dest))}</td></tr>
      <tr><td class="nm">Commande</td><td class="nm">${itemsTxt(o)}<br>${esc(styleTxt(o))}${o.budget ? ` · budget ${eur(o.budget)}` : ''}</td></tr>
      ${o.carte ? `<tr><td class="nm">Carte</td><td class="nm"><i>${esc(o.carte)}</i></td></tr>` : ''}
      <tr><td class="nm">Expéditeur</td><td class="nm">${esc(cliName(o))} · ${esc(fmtTel(o.cli.tel))}</td></tr>
      <tr><td class="nm">Prix</td><td class="nm">${eur(o.prix)} · payé : ${esc(o.paye)}</td></tr>
      <tr><td class="nm">Suivi</td><td class="nm">Prise : ${esc(staffName(o.by)) || '—'} ☐ Confection : ______ ☐ Prête ☐ Livrée</td></tr></table></div>`;
}

/* ---------- Morceaux du formulaire de commande ---------- */
function sourceHTML(o){
  return `<div class="field">Commande reçue par<div class="chips">${SOURCES.filter(s => s !== 'Abonnement' || o.source === 'Abonnement').map(s => `<button class="chip small-chip ${(o.source || 'Boutique') === s ? 'on' : ''}" data-action="oset" data-b="source" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>
    ${REMOTE(o.source) ? `<div class="row" style="flex-wrap:wrap;gap:8px">${oin('ref', 'N° de commande ' + esc(o.source), '', 'text', 'grow')}
      <label class="btn">📷 ${o.photo ? 'Remplacer' : 'Joindre'} la photo / le PDF du bon<input type="file" accept="image/*,application/pdf" capture="environment" hidden data-action-change="photo"></label>
      ${o.photo ? '<button class="btn ghost" data-action="seePhoto">👁 Voir le bon</button>' : ''}</div>` : ''}`;
}
function fidLineHTML(o){
  const c = (o.cliId && clients()[o.cliId]) || clientByTel(o.cli.tel);
  if (c) return `<p class="tag ok">🎁 Carte fidélité ${c.id} · ${c.points || 0}/${FID().seuil} tampons${(c.points || 0) >= +FID().seuil ? ' · <b>récompense disponible !</b>' : ''}</p>`;
  return normTel(o.cli.tel).length >= 9 ? `<button class="btn small ghost" data-action="cliFromOrder">🎁 Créer sa carte fidélité</button>` : `<p class="muted small">Le téléphone de l'expéditeur retrouve sa carte fidélité.</p>`;
}
function subCardHTML(o){
  return `<div class="card strong"><h3>🔁 Abonnement</h3>
    <div class="filters">${FREQ.map(([k, l]) => `<button class="chip ${o.freq === k ? 'on' : ''}" data-action="oset" data-b="freq" data-v="${k}">${l}</button>`).join('')}</div>
    ${o.freq === 'mois' ? oin('jour', 'Jour du mois (1 à 28)', '5', 'number') : `<div class="field">Jour de livraison<div class="chips">${[1, 2, 3, 4, 5, 6].map(j => `<button class="chip small-chip ${+o.jour === j ? 'on' : ''}" data-action="oset" data-b="jour" data-v="${j}">${JOURS[j]}</button>`).join('')}</div></div>`}
    <div class="grid2">${oin('debut', 'Début', '', 'date')}${oin('fin', 'Fin (facultatif)', '', 'date')}</div>
    <div class="filters"><button class="chip ${o.actif ? 'on' : ''}" data-action="subActif">${o.actif ? '▶️ Actif' : '⏸ En pause'}</button></div>
    <p class="muted small">Les commandes sont créées automatiquement 14 jours à l'avance. Une modification s'applique aux commandes qui ne sont pas encore créées.</p></div>`;
}

/* ---------- Sécurité : points de restauration et journal ---------- */
async function paintSnaps(){
  const box = $('#snaps'); if (!box) return; const l = await listSnaps();
  box.innerHTML = l.length ? l.slice(0, 20).map(s => `<div class="st-row"><span class="st-n">${new Date(s.at).toLocaleString('fr-FR')} · ${s.n} commande(s) <small class="muted">${esc(s.reason)}</small></span><button class="btn small ghost" data-action="snapRestore" data-v="${s.at}">♻️ Revenir à ce point</button></div>`).join('') : '<p class="muted">Aucun point pour l\'instant (un toutes les 30 min).</p>';
}
function journalHTML(){
  const l = (ROOT.log || []).slice(-150).reverse();
  return `<div class="card"><h3>📜 Journal (qui a fait quoi)</h3><div class="journal">${l.map(e => `<div><small class="muted">${new Date(e.at).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</small> ${e.who ? '<b>' + esc(staffName(e.who)) + '</b> · ' : ''}${esc(e.what)} ${e.id ? '<small class="muted">' + esc(e.id) + '</small>' : ''}</div>`).join('') || '<p class="muted">Vide.</p>'}</div></div>`;
}
function fidParamsHTML(){
  FID(); return `<div class="card strong"><h3>🎁 Carte fidélité</h3><div class="grid3">${sin('settings.fid.euros', '1 tampon tous les … € payés', 'number')}${sin('settings.fid.seuil', 'Tampons pour la récompense', 'number')}${sin('settings.fid.recompense', 'Récompense')}</div>
    <p class="muted small">Les tampons sont ajoutés quand une commande payée est enregistrée et que le téléphone de l'expéditeur correspond à une carte. Les cartes ne sont créées qu'avec l'accord du client (RGPD) et peuvent être effacées à sa demande.</p></div>
    <div class="card"><h3>🖨️ Bon de commande</h3><div class="filters"><button class="chip ${ST().autoBon ? 'on' : ''}" data-action="autoBon">${ST().autoBon ? '✅' : '☐'} Imprimer le bon à chaque nouvelle commande</button></div>
    <p class="muted small">Le bon papier (avec QR) sert de secours : si un appareil tombe en panne en pleine fête, rien n'est perdu.</p></div>`;
}

/* ---------- Liste papier du jour (secours en cas de panne) ---------- */
function dayListHTML(date){
  const list = ordersOf(date);
  return `<div class="doc"><h1>📋 Commandes du ${fday(date)}</h1><p>${esc(SHOP().nom)} · ${list.length} commande(s) · imprimée le ${new Date().toLocaleString('fr-FR')}</p>
    <table class="tbl doc-tbl"><tr><th>Heure</th><th>N°</th><th>Destinataire · adresse · tél.</th><th>Commande</th><th>Expéditeur</th><th>Source</th><th>État</th><th>☐</th></tr>
    ${list.map(o => { const t = o.tour && ROOT.tours[o.tour]; return `<tr><td>${slotTxt(o)}</td><td><b>${t ? t.code + '·' + (t.stops.indexOf(o.id) + 1) : o.mode === 'retrait' ? 'Retrait' : '—'}</b><br><small>${o.id}</small></td>
      <td class="nm"><b>${esc(destName(o))}</b> ${esc(fmtTel(o.dest.tel))}<br><small>${esc([o.dest.adr, o.dest.cp, o.dest.ville].filter(Boolean).join(' '))} ${esc(accessTxt(o.dest))}</small></td>
      <td class="nm">${itemsTxt(o)}<br><small>${esc(styleTxt(o))}${o.carte ? ' · carte : « ' + esc(o.carte) + ' »' : ''}</small></td><td class="nm">${esc(cliName(o))}<br><small>${esc(fmtTel(o.cli.tel))}</small></td>
      <td>${esc(o.source || 'Boutique')}${o.ref ? '<br><small>' + esc(o.ref) + '</small>' : ''}</td><td>${ETATS[orderState(o)].n}</td><td>☐</td></tr>`; }).join('')}</table></div>`;
}
