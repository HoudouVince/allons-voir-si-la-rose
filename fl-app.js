/* =====================================================================
   NAVIGATION, ACCUEIL, ACTIONS, RÉCEPTION DES QR, IMPRESSION, DÉMARRAGE
   ===================================================================== */
'use strict';

const UI = { view: 'home', date: today(), of: 'tout', q: '', o: null, t: null, lv: null, ptab: 'boutique', admin: false, me: localStorage.getItem(KEY + '_me') || '' };

function setTop(main, sub, right = ''){ $('#tb-main').textContent = main; $('#tb-sub').textContent = sub || ''; $('#tb-right').innerHTML = right; }
const backBtn = (view = 'home', label = '← Accueil') => `<button class="btn small" data-action="go" data-view="${view}">${label}</button>`;
function go(view, opts = {}){ Object.assign(UI, opts); UI.view = view; render(); window.scrollTo(0, 0); }

function render(){
  stopScan();
  if (MAP && UI.view !== 'tour' && UI.view !== 'livreur') { try { MAP.remove(); } catch (e) {} MAP = null; }
  const m = $('#main'), v = UI.view; document.body.dataset.view = v;
  if (v === 'home') { setTop(SHOP().nom || CFG.name, CFG.sub); m.innerHTML = viewHome(); }
  else if (v === 'orders') { setTop('📝 Prise de commande', fday(UI.date), backBtn()); m.innerHTML = viewOrders(); }
  else if (v === 'order') { if (UI.o.isSub) setTop(subs()[UI.o.id] ? '🔁 Modifier l\'abonnement' : '🔁 Nouvel abonnement', UI.o.id, backBtn('subs', '← Abonnements'));
    else setTop(ROOT.orders[UI.o.id] ? 'Modifier la commande' : 'Nouvelle commande', UI.o.id + (UI.o.source && UI.o.source !== 'Boutique' ? ' · ' + UI.o.source : ''), backBtn('orders', '← Commandes')); m.innerHTML = viewOrderForm(); }
  else if (v === 'suivi') { setTop('📋 Où en sont les commandes ?', fday(UI.date), backBtn()); m.innerHTML = viewSuivi(); }
  else if (v === 'remote') { setTop('📲 Commandes à distance', 'Florajet, Rapid\'Flore, Interflora…', backBtn()); m.innerHTML = viewRemote(); }
  else if (v === 'fid') { setTop('🎁 Cartes fidélité', Object.keys(clients()).length + ' carte(s)', backBtn()); m.innerHTML = viewFid(); }
  else if (v === 'fact') { setTop('🧾 Facturation', SHOP().nom, backBtn()); m.innerHTML = viewFact(); }
  else if (v === 'subs') { setTop('🔁 Abonnements', Object.values(subs()).filter(s => s.actif).length + ' actif(s)', backBtn()); m.innerHTML = viewSubs(); }
  else if (v === 'tours') { setTop('🧭 Tournées', fday(UI.date), backBtn()); m.innerHTML = viewTours(); }
  else if (v === 'tour') { if (!ROOT.tours[UI.t?.id]) return go('tours'); UI.t = ROOT.tours[UI.t.id]; setTop(`Tournée ${UI.t.code}`, fday(UI.t.date), backBtn('tours', '← Tournées')); m.innerHTML = viewTour(); paintTourMap($('#map'), UI.t); }
  else if (v === 'livreur') { UI.lv = ROOT.livr?.[UI.lv.p.t.id] || UI.lv; setTop(`${modeIco(UI.lv.p.t.m)} Ma tournée ${UI.lv.p.t.c}`, UI.lv.p.sh.n, backBtn()); m.innerHTML = viewLivreur(); paintLivMap(); }
  else if (v === 'params') { if (!UI.admin) return go('home'); setTop('⚙️ Paramètres', SHOP().nom, backBtn()); m.innerHTML = viewParams();
    if (UI.ptab === 'donnees') { showPacket($('#qr-k'), configPacket(), 'K', { caption: 'QR de configuration' }); paintSnaps(); } }
  else if (v === 'install') { setTop('📲 Installer et partager', CFG.name, backBtn()); m.innerHTML = viewInstall(); }
  else if (v === 'scan') { setTop('📷 Scanner un QR', 'Commandes, tournée, retour du livreur, configuration', backBtn()); m.innerHTML = '<div id="scan-zone"></div>'; startScan($('#scan-zone'), p => processPacket(p)); }
  if (UI._focus) { const el = $(UI._focus); if (el) { el.focus(); const n = el.value.length; try { el.setSelectionRange(n, n); } catch (e) {} } UI._focus = null; }
}
const rerender = () => { save(); render(); };

/* ---------- Accueil : 5 boutons + Paramètres à part ---------- */
function viewHome(){
  const d = today(), os = ordersOf(d), ts = toursOf(d), lv = livTours().filter(L => L.p.t.d >= d), c = k => os.filter(o => colOf(o) === k).length;
  const rem = Object.values(ROOT.orders).filter(o => REMOTE(o.source) && o.date >= d).length, nsub = Object.values(subs()).filter(s => s.actif).length;
  return `<div class="home"><img class="home-logo" src="icons/icon-512.png" alt="Logo">
    ${backupLate() ? `<div class="card warn-card"><b>💾 Pas de sauvegarde depuis plus de 12 h.</b> <button class="btn small orange" data-action="backup">Sauvegarder maintenant</button></div>` : ''}
    ${!isInstalled() && location.protocol === 'https:' ? `<div class="card warn-card small">⚠️ Appli non installée : sur iPhone, Safari peut effacer les données d'un site non installé. <button class="btn small" data-action="go" data-view="install">📲 Installer</button></div>` : ''}
    <button class="home-lesson day-link" data-action="go" data-view="suivi"><div class="big">${fday(d)} · ${os.length} commande(s)</div>
      <div class="day-counts"><span style="--c:${ETATS.afaire.c}">📥 ${c('afaire')} reçue(s)</span><span style="--c:${ETATS.encours.c}">✂️ ${c('encours')} en confection</span><span style="--c:${ETATS.pret.c}">✅ ${c('pret')} prête(s)</span><span style="--c:${ETATS.route.c}">🚚 ${c('route')} en livraison</span><span style="--c:${ETATS.livre.c}">🎉 ${c('fin')} livrée(s)</span>${c('absent') ? `<span style="--c:${ETATS.absent.c}">🔔 ${c('absent')} à repasser</span>` : ''}</div>
      <small>📋 Toucher pour voir le tableau de suivi</small></button>
    ${ROOT.staff.length ? `<div class="filters" style="justify-content:center"><span class="muted">Je suis :</span>${ROOT.staff.map(s => `<button class="chip ${UI.me === s.id ? 'on' : ''}" data-action="setMe" data-v="${s.id}">${esc(s.nom)}</button>`).join('')}</div>` : ''}
    ${lv.length ? `<div class="home-grid two">${lv.map(L => { const n = L.p.s.length, k = L.p.s.filter(a => lvSt(L, a[0]).s).length;
      return `<button class="home-btn send" data-action="openLiv" data-id="${L.p.t.id}"><span class="ico">${modeIco(L.p.t.m)}</span>Ma tournée ${esc(L.p.t.c)}<small>${fdayShort(L.p.t.d)} · ${k}/${n} livrés</small></button>`; }).join('')}</div>` : ''}
    <div class="home-grid six">
      <button class="home-btn h1" data-action="go" data-view="orders"><span class="ico">📝</span>1 · Commandes<small>prise de commande, confection</small></button>
      <button class="home-btn h2" data-action="go" data-view="remote"><span class="ico">📲</span>2 · Commandes à distance<small>${rem ? rem + ' à venir' : 'Florajet, Rapid\'Flore…'}</small></button>
      <button class="home-btn h3" data-action="go" data-view="tours"><span class="ico">🚲</span>3 · Livraison<small>${ts.length} tournée(s) aujourd'hui</small></button>
      <button class="home-btn h4" data-action="go" data-view="fid"><span class="ico">🎁</span>4 · Carte fidélité<small>${Object.keys(clients()).length} carte(s)</small></button>
      <button class="home-btn h5" data-action="go" data-view="subs"><span class="ico">🔁</span>5 · Abonnements<small>${nsub} actif(s)</small></button>
      <button class="home-btn h6" data-action="go" data-view="fact"><span class="ico">🧾</span>6 · Facturation<small>${(() => { const n = Object.values(invoices()).filter(i => i.type === '380' && !i.paye && !i.avoir).length; return n ? n + ' facture(s) à encaisser' : 'factures, fin de mois, Chorus'; })()}</small></button></div>
    <div class="btn-row home-small"><button class="btn" data-action="go" data-view="scan">📷 Scanner un QR</button><button class="btn" data-action="go" data-view="install">📲 Installer l'appli</button>
      <button class="btn ghost params-btn" data-action="params">⚙️ Paramètres</button></div></div>`;
}
function viewInstall(){
  const url = appBase();
  return `<div class="card strong center"><h2>📲 Installer l'appli sur un autre appareil</h2>
    <div class="app-qr" style="justify-content:center;flex-wrap:wrap"><img src="${qrImg(url)}" alt="QR d'installation" style="width:240px;height:240px"><div style="text-align:left;max-width:420px">
      <ol><li>Flashez le QR avec l'appareil photo.</li><li><b>iPhone / iPad</b> : Safari → Partager ⬆ → « Sur l'écran d'accueil ».<br><b>Android</b> : Chrome → ⋮ → « Installer l'application ».</li>
      <li>Ouvrez l'appli depuis son icône, puis ⚙️ → 💾 Données → scannez le <b>QR de configuration</b>.</li></ol><p class="app-url">${esc(url)}</p></div></div>
    <div class="btn-row" style="justify-content:center">${UI.installEvt ? '<button class="btn primary" data-action="install">⬇️ Installer sur cet appareil</button>' : ''}
      <button class="btn" data-action="shareApp">📤 Envoyer le lien</button><button class="btn" data-action="printPoster">🖨️ Affiche A4</button></div>
    ${location.protocol !== 'https:' ? '<p class="warn-txt">L\'appli doit être en ligne en https (GitHub Pages, La Forge) pour s\'installer et utiliser la caméra.</p>' : ''}
    ${isInstalled() ? '<p class="tag ok">✅ Appli installée sur cet appareil</p>' : ''}</div>
    <div class="card"><h3>🔄 Circulation des informations</h3><ul>
      <li><b>Prise de commande → préparateurs</b> : 📝 Commandes → « 📲 Envoyer les commandes » (QR ou lien), à scanner sur l'autre appareil.</li>
      <li><b>Tournées → livreur</b> : 🧭 la tournée → « 📲 QR du livreur » : flashé avec le téléphone, il ouvre la tournée dans l'ordre, avec la carte, les numéros de bouquets, les téléphones et les heures.</li>
      <li><b>Livreur → boutique</b> : en fin de tournée, « 📤 QR de retour » à scanner à la boutique : les commandes passent en « Livrée » ou « Absent ».</li></ul></div>`;
}

/* ---------- Réception des données (QR ou lien) ---------- */
function mergeOrders(list){
  let add = 0, upd = 0;
  list.forEach(inc => {
    const loc = ROOT.orders[inc.id];
    if (!loc) { ROOT.orders[inc.id] = inc; add++; return; }
    let ch = false;
    if ((inc.at || 0) > (loc.at || 0)) { const keep = { prep: loc.prep, liv: loc.liv }; Object.assign(loc, inc, keep); ch = true; }
    ['prep', 'liv'].forEach(k => { if ((inc[k]?.at || 0) > (loc[k]?.at || 0)) { loc[k] = inc[k]; ch = true; } });
    if (ch) upd++;
  });
  return { add, upd };
}
async function processPacket(p, fromLink){
  if (!p || !p.k) throw new Error('Données illisibles');
  if ($('#modal-root').innerHTML) closeModal();
  if (p.k === 'T') { const L = receiveTour(p); clearHash(); toast('🚚 Tournée ' + p.t.c + ' reçue'); return go('livreur', { lv: L }); }
  if (p.k === 'R') { const n = applyReturn(p); logEv(`📥 Retour de la tournée ${p.c} : ${n} mise(s) à jour`); clearHash(); toast(`📥 Retour de la tournée ${p.c} : ${n} commande(s) mise(s) à jour`, 3500); const t = ROOT.tours[p.tid]; return t ? go('tour', { t, date: t.date }) : go('tours'); }
  if (p.k === 'O') {
    if (!await confirmBox('Commandes reçues', `${p.o.length} commande(s)${p.t?.length ? ` et ${p.t.length} tournée(s)` : ''}. Les ajouter sur cet appareil ?`, 'Ajouter')) { clearHash(); return render(); }
    const r = mergeOrders(p.o); (p.t || []).forEach(t => { if ((t.at || 0) > (ROOT.tours[t.id]?.at || 0)) ROOT.tours[t.id] = t; });
    flushSave(); clearHash(); toast(`✅ ${r.add} nouvelle(s), ${r.upd} mise(s) à jour`, 3500); return go('orders', { date: p.o[0]?.date || UI.date });
  }
  if (p.k === 'F') { clearHash(); if (!clients()[p.id]) toast('Carte ' + p.id + ' inconnue sur cet appareil', 3500); return go('fid', { cli: clients()[p.id] ? p.id : null }); }
  if (p.k === 'K') {
    if (!await confirmBox('Configuration reçue', `Boutique « ${esc(p.s.shop?.nom)} », ${p.v.length} véhicule(s), ${p.p.length} produit(s), ${p.e.length} personne(s). Appliquer sur cet appareil ?`, 'Appliquer')) { clearHash(); return render(); }
    ROOT.settings = { ...ROOT.settings, ...p.s }; ROOT.vehicles = p.v; ROOT.products = p.p; ROOT.staff = p.e; if (p.f) ROOT.flora = p.f; if (p.pin) ROOT.pin = p.pin;
    flushSave(); clearHash(); toast('✅ Appareil configuré'); syncStart(); return go('home');
  }
  throw new Error('Type de QR inconnu');
}
function clearHash(){ if (location.hash) history.replaceState(null, '', location.pathname + location.search); }
async function readHash(){
  if (!/[#&]p=[zj]/.test(location.hash)) return false;
  try { await processPacket(await decodeLink(location.hash), true); return true; }
  catch (e) { toast('❌ ' + e.message, 4000); clearHash(); return false; }
}
window.addEventListener('hashchange', readHash);

/* ---------- Géocodage dans le formulaire ---------- */
async function geoUI(q, onPick){
  const box = $('#geo-res'); if (!box) return;
  if (!online()) { box.innerHTML = '<p class="warn-txt">Pas de connexion : l\'adresse sera localisée plus tard (🧭 Tournées → 🔍 Localiser).</p>'; return; }
  box.innerHTML = '<p class="muted">Recherche…</p>';
  try {
    const r = await geocode(q);
    box.innerHTML = r.length ? `<div class="geo-list">${r.map((g, i) => `<button class="btn small ghost" data-g="${i}">📍 ${esc(g.label)} <small>(${fkm(haversine(SHOP(), g))})</small></button>`).join('')}</div>` : '<p class="warn-txt">Adresse introuvable : vérifiez l\'orthographe.</p>';
    box.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { onPick(r[+b.dataset.g]); });
  } catch (e) { box.innerHTML = '<p class="warn-txt">Service d\'adresses injoignable : réessayez plus tard.</p>'; }
}

/* ---------- Actions ---------- */
const A = {
  go(el){ go(el.dataset.view); },
  params(el){ pinPad(() => go('params', el?.dataset.tab ? { ptab: el.dataset.tab } : {})); },
  setMe(el){ UI.me = UI.me === el.dataset.v ? '' : el.dataset.v; localStorage.setItem(KEY + '_me', UI.me); render(); },
  setDate(el){ UI.date = el.dataset.v; render(); },
  orderFilter(el){ UI.of = el.dataset.v; render(); },
  scan(){ go('scan'); },
  /* commandes */
  newOrder(){ UI.o = newOrder(); go('order'); },
  editOrder(el){ UI.o = clone(ROOT.orders[el.dataset.id]); go('order'); },
  oset(el){ setp(UI.o, el.dataset.b, el.dataset.v); if (el.dataset.b === 'paye' && el.dataset.v === 'Oui') UI.o.encBy = UI.me; render(); },
  oslot(el){ const i = +el.dataset.i; if (i < 0) { UI.o.slot = 'precis'; UI.o.h2 = UI.o.h2 || ''; } else { const s = ST().slots[i]; Object.assign(UI.o, { slot: s.n, h1: s.h1, h2: s.h2 }); } render(); },
  otog(el){ const k = el.dataset.b, v = el.dataset.v, a = UI.o[k] = UI.o[k] || []; const i = a.indexOf(v); if (i >= 0) a.splice(i, 1); else a.push(v); render(); },
  obudget(el){ UI.o.budget = +el.dataset.v; render(); },
  itemAdd(el){ const it = UI.o.items.find(x => x.p === el.dataset.p); if (it) it.q = (+it.q || 1) + 1; else UI.o.items.push({ p: el.dataset.p, q: 1 }); render(); },
  itemQ(el){ const it = UI.o.items.find(x => x.p === el.dataset.p); it.q = (+it.q || 1) + +el.dataset.d; if (it.q < 1) UI.o.items = UI.o.items.filter(x => x !== it); render(); },
  geoSearch(){ const d = UI.o.dest; geoUI([d.adr, d.cp, d.ville].filter(Boolean).join(' '), g => { Object.assign(UI.o.dest, { adr: g.adr, cp: g.cp, ville: g.ville, lat: g.lat, lng: g.lng }); render(); }); },
  saveOrder(){
    const o = UI.o;
    if (o.mode !== 'retrait' && !o.dest.nom) return toast('Indiquez le destinataire');
    if (!o.items.length && !styleTxt(o)) return toast('Choisissez le type de bouquet');
    if (!o.prix) o.prix = +o.budget || o.items.reduce((s, it) => s + (+(product(it.p)?.prix) || 0) * (+it.q || 1), 0);
    if (o.mode === 'retrait' && !o.dest.nom) { o.dest.nom = o.cli.nom; o.dest.prenom = o.cli.prenom; }
    if (o.isSub) { o.date = o.debut || today(); if (!o.debut) return toast('Indiquez la date de début'); o.at = now(); subs()[o.id] = o;
      logEv(`🔁 Abonnement enregistré · ${destName(o)}`, o.id); flushSave(); const n = genSubs(); toast(`🔁 Abonnement enregistré${n ? ` · ${n} commande(s) créée(s)` : ''}`); return go('subs'); }
    const old = ROOT.orders[o.id];
    if (old && old.dest.adr !== o.dest.adr && old.dest.lat === o.dest.lat) { delete o.dest.lat; delete o.dest.lng; }
    creditOrder(o); saveOrder(o); logEv(`${old ? '✏️ Commande modifiée' : '📝 Commande enregistrée'} · ${destName(o) || cliName(o)}`, o.id);
    UI.date = o.date; toast('💾 Commande enregistrée'); go('orders');
    if (!old && ST().autoBon) printDoc('bon', o);
    if (o.mode !== 'retrait' && !hasPos(o.dest) && o.dest.adr && online()) geocode([o.dest.adr, o.dest.cp, o.dest.ville].join(' '), 1).then(r => { if (r[0] && r[0].score > 0.5) { Object.assign(ROOT.orders[o.id].dest, { lat: r[0].lat, lng: r[0].lng, cp: o.dest.cp || r[0].cp, ville: o.dest.ville || r[0].ville }); save(); if (UI.view === 'orders') render(); } }).catch(() => {});
  },
  async delOrder(){ if (!await confirmBox('Supprimer cette commande ?', esc(destName(UI.o) || UI.o.id), 'Supprimer', true)) return;
    const t = UI.o.tour && ROOT.tours[UI.o.tour]; if (t) { t.stops = t.stops.filter(x => x !== UI.o.id); t.at = now(); }
    delete ROOT.orders[UI.o.id]; flushSave(); go('orders'); },
  cyclePrep(el){ const o = ROOT.orders[el.dataset.id], n = { afaire: 'encours', encours: 'pret', pret: 'afaire' }[o.prep?.st || 'afaire'];
    o.prep = { st: n, at: now(), by: UI.me }; logEv(`${ETATS[n].ico} ${ETATS[n].n} · ${destName(o) || cliName(o)}`, o.id); rerender(); },
  pickedUp(el){ const o = ROOT.orders[el.dataset.id]; o.liv = { st: 'livre', at: now() }; logEv(`🛍️ Retirée en boutique · ${cliName(o)}`, o.id); rerender(); },
  /* facturation */
  ftab(el){ UI.ftab = el.dataset.v; render(); },
  fmois(el){ UI.fmois = el.dataset.v; render(); },
  invOrder(el){ return invoiceOrders([ROOT.orders[el.dataset.id]]); },
  invFromForm(){ const o = ROOT.orders[UI.o.id]; if (!o) return toast('Enregistrez d\'abord la commande'); return invoiceOrders([o]).then(() => { UI.o = clone(ROOT.orders[o.id]); }); },
  invMonth(el){ const m = UI.fmois || monthOf(today()); return invoiceOrders(ordersToBill(el.dataset.id, m), moisTxt(m)); },
  openInv(el){ invModal(el.dataset.id); },
  newCpt(){ const id = 'P' + rnd(4); comptes()[id] = { id, nom: '', siren: '', siret: '', tvaNum: '', adr: '', cp: '', ville: '', email: '', chorus: false, service: '', engagement: '' }; UI.cpt = id; UI._focus = '[data-k="nom"]'; rerender(); },
  openCpt(el){ UI.cpt = el.dataset.id; render(); window.scrollTo(0, 0); },
  closeCpt(){ UI.cpt = null; rerender(); },
  cptChorus(){ const c = comptes()[UI.cpt]; c.chorus = !c.chorus; rerender(); },
  async delCpt(){ const c = comptes()[UI.cpt]; if (!await confirmBox('Supprimer ce compte ?', esc(c.nom) + ' · les factures déjà émises restent.', 'Supprimer', true)) return; delete comptes()[c.id]; UI.cpt = null; rerender(); },
  exportFact(){ exportFact(); },
  factDebits(){ FACT().debits = !FACT().debits; rerender(); },
  syncToggle(){ const s = SYNC(); if (!s.on && (!s.url || !s.key || !s.code)) return toast('Renseignez l\'adresse, la clé et le code du magasin', 4000);
    s.on = !s.on; flushSave(); if (s.on) { syncStart(); toast('🔄 Synchro activée'); } else syncBadge(); render(); },
  syncNow(){ if (!syncReady()) return toast('Synchro non activée'); syncLoop(); toast('🔄 Synchronisation…'); setTimeout(() => UI.view === 'params' && render(), 2500); },
  syncResend(){ if (!syncReady()) return toast('Synchro non activée'); SS.h = {}; saveSS(); syncAfterSave(); toast(`📤 ${Object.keys(SS.pend).length} élément(s) renvoyé(s)`); },
  async syncCode(){ const s = SYNC(); if (s.code && !await confirmBox('Créer un nouveau code ?', 'Les appareils qui ont l\'ancien code ne recevront plus rien tant qu\'ils n\'auront pas scanné le nouveau QR de configuration.', 'Nouveau code', true)) return;
    s.code = newSyncCode(); flushSave(); render(); },
  copySQL(){ copyText(SYNC_SQL); },
  bikeTest(){ loadBikeTest(); toast('🚲 8 commandes de test créées pour demain', 4000); go('orders', { date: tomorrow() }); },
  printBon(){ printDoc('bon', ROOT.orders[UI.o.id] || UI.o); },
  /* commandes à distance */
  newRemote(el){ UI.o = newOrder(); UI.o.source = el.dataset.v; go('order'); },
  seePhoto(){ showPhoto(UI.o.photo); },
  /* fidélité */
  async cliFromOrder(){ if (!await confirmBox('Créer la carte fidélité ?', `Le client <b>${esc(cliName(UI.o))}</b> accepte que ses nom et téléphone soient gardés dans l'appli du magasin pour sa carte fidélité (il peut demander à les effacer à tout moment).`, 'Il est d\'accord')) return;
    const c = newClient(UI.o.cli); c.consent = now(); clients()[c.id] = c; UI.o.cliId = c.id; logEv('🎁 Carte créée · ' + cName(c), c.id); save(); toast('🎁 Carte ' + c.id + ' créée'); render(); },
  async newCli(){ const v = await formBox('🎁 Nouvelle carte fidélité', [{ l: 'Prénom' }, { l: 'Nom' }, { l: 'Téléphone', t: 'tel' }]); if (!v) return;
    if (normTel(v[2]).length < 9) return toast('Téléphone nécessaire'); const ex = clientByTel(v[2]); if (ex) { toast('Ce client a déjà une carte'); return go('fid', { cli: ex.id }); }
    if (!await confirmBox('Accord du client', 'Le client accepte que ses nom et téléphone soient gardés dans l\'appli du magasin pour sa carte fidélité (effaçables à sa demande).', 'Il est d\'accord')) return;
    const c = newClient({ prenom: v[0], nom: v[1], tel: v[2] }); c.consent = now(); clients()[c.id] = c; logEv('🎁 Carte créée · ' + cName(c), c.id); flushSave(); go('fid', { cli: c.id }); },
  openCli(el){ UI.cli = el.dataset.id; render(); window.scrollTo(0, 0); },
  closeCli(){ UI.cli = null; render(); },
  cliConsent(){ const c = clients()[UI.cli]; c.consent = c.consent ? 0 : now(); logEv(c.consent ? '✅ Accord donné' : '⛔ Accord retiré', c.id); rerender(); },
  cliPts(el){ addPoints(clients()[UI.cli], +el.dataset.v, 'Ajustement en boutique'); rerender(); },
  async cliReward(){ const c = clients()[UI.cli]; if (!await confirmBox('Utiliser la récompense ?', esc(FID().recompense), 'Utiliser')) return; addPoints(c, -(+FID().seuil || 10), 'Récompense : ' + FID().recompense); toast('🎁 Récompense utilisée'); rerender(); },
  cliPrint(){ printDoc('fid', clients()[UI.cli]); },
  cliExport(){ const c = clients()[UI.cli], os = Object.values(ROOT.orders).filter(o => o.cliId === c.id || normTel(o.cli.tel) === normTel(c.tel));
    download(JSON.stringify({ client: c, commandes: os.map(o => ({ id: o.id, date: o.date, articles: itemsTxt(o), prix: o.prix, destinataire: destName(o) })) }, null, 2), `donnees-client-${c.id}.json`); },
  async cliDel(){ const c = clients()[UI.cli]; if (!await confirmBox('Effacer ce client ?', `La carte de ${esc(cName(c))} et ses tampons seront effacés de cet appareil. Les commandes passées restent (obligation comptable), sans lien avec la carte.`, 'Effacer', true)) return;
    Object.values(ROOT.orders).forEach(o => { if (o.cliId === c.id) delete o.cliId; }); delete clients()[c.id]; logEv('🗑 Carte effacée (demande du client)', c.id); UI.cli = null; flushSave(); render(); },
  /* abonnements */
  newSub(){ UI.o = newSub(); go('order'); },
  editSub(el){ UI.o = clone(subs()[el.dataset.id]); go('order'); },
  subActif(){ UI.o.actif = !UI.o.actif; render(); },
  async delSub(){ if (!await confirmBox('Supprimer l\'abonnement ?', 'Les commandes déjà créées restent.', 'Supprimer', true)) return; delete subs()[UI.o.id]; logEv('🗑 Abonnement supprimé', UI.o.id); flushSave(); go('subs'); },
  genSubs(){ const n = genSubs(); toast(n ? `🔁 ${n} commande(s) créée(s)` : 'Tout est déjà prêt pour les 14 prochains jours'); render(); },
  /* sécurité */
  snapNow(){ snapshot('manuel').then(() => { toast('📸 Point de restauration créé'); paintSnaps(); }); },
  async snapRestore(el){ const s = await getSnap(+el.dataset.v); if (!s) return;
    if (!await confirmBox('Revenir à ce point ?', `${new Date(s.at).toLocaleString('fr-FR')} · ${s.n} commande(s). L'état actuel est gardé dans un nouveau point avant.`, 'Revenir', true)) return;
    await snapshot('avant retour en arrière'); ROOT = { ...blank(), ...JSON.parse(s.txt) }; logEv('♻️ Retour au point du ' + new Date(s.at).toLocaleString('fr-FR')); flushSave(); toast('♻️ Données restaurées'); go('home'); },
  autoBon(){ ST().autoBon = !ST().autoBon; rerender(); },
  async changePass(){ delete ST().bkPass; await backupEncrypted(); render(); },
  async shareOrders(){ const d = UI.date, os = ordersOf(d); if (!os.length) return toast('Aucune commande ce jour');
    const m = modal(`<h2>📲 Commandes du ${fday(d)}</h2><p class="muted">${os.length} commande(s) et les tournées du jour. À scanner avec l'appli sur l'appareil des préparateurs ou des collègues.</p><div id="qr-o"></div><div class="btn-row" style="justify-content:flex-end"><button class="btn" data-close>Fermer</button></div>`, true);
    m.querySelector('[data-close]').onclick = closeModal;
    await showPacket(m.querySelector('#qr-o'), { k: 'O', o: os, t: toursOf(d).map(t => { const c = { ...t }; delete c.route; return c; }) }, 'O'); },
  async orderQR(){ const m = modal(`<h2>📲 Commande ${esc(destName(UI.o))}</h2><div id="qr-o"></div><div class="btn-row" style="justify-content:flex-end"><button class="btn" data-close>Fermer</button></div>`);
    m.querySelector('[data-close]').onclick = closeModal; await showPacket(m.querySelector('#qr-o'), { k: 'O', o: [ROOT.orders[UI.o.id]] }, 'O'); },
  printPrep(){ printDoc('prep'); },
  printDay(){ printDoc('day'); },
  /* tournées */
  async planDay(){
    const d = UI.date, old = toursOf(d).filter(t => !t.sent);
    if (old.length && !await confirmBox('Recalculer les tournées ?', `Les ${old.length} tournée(s) pas encore parties seront remplacées. Les tournées parties ne bougent pas.`, 'Recalculer')) return;
    const m = modal('<h2>🧭 Calcul des tournées…</h2><p id="plan-msg" class="muted">Préparation…</p>');
    try {
      const r = await planDay(d, { progress: s => { const e = $('#plan-msg'); if (e) e.textContent = s; } });
      old.forEach(t => { t.stops.forEach(id => { if (ROOT.orders[id]) delete ROOT.orders[id].tour; }); delete ROOT.tours[t.id]; });
      r.tours.forEach(t => { ROOT.tours[t.id] = t; t.stops.forEach(id => { ROOT.orders[id].tour = t.id; }); });
      flushSave(); closeModal();
      toast(`✅ ${r.tours.length} tournée(s) créée(s)${r.noPos.length ? ` · ${r.noPos.length} adresse(s) à localiser` : ''}`, 4000); render();
    } catch (e) { closeModal(); toast('⚠️ ' + e.message, 4000); console.error(e); }
  },
  async geoAll(){
    const list = ordersOf(UI.date).filter(o => o.mode !== 'retrait' && !hasPos(o.dest) && o.dest.adr);
    if (!online()) return toast('Pas de connexion');
    let ok = 0; toast('Recherche des adresses…');
    for (const o of list) { try { const r = await geocode([o.dest.adr, o.dest.cp, o.dest.ville].join(' '), 1); if (r[0] && r[0].score > 0.45) { Object.assign(o.dest, { lat: r[0].lat, lng: r[0].lng, cp: o.dest.cp || r[0].cp, ville: o.dest.ville || r[0].ville }); o.at = now(); ok++; } } catch (e) {} }
    flushSave(); toast(`📍 ${ok}/${list.length} adresse(s) localisée(s)${ok < list.length ? ' · corrigez les autres dans la commande' : ''}`, 4000); render();
  },
  async clearTours(){ if (!await confirmBox('Effacer les tournées non parties ?', 'Les commandes restent, sans tournée.', 'Effacer', true)) return;
    toursOf(UI.date).filter(t => !t.sent).forEach(t => { t.stops.forEach(id => { if (ROOT.orders[id]) delete ROOT.orders[id].tour; }); delete ROOT.tours[t.id]; }); rerender(); },
  openTour(el){ go('tour', { t: ROOT.tours[el.dataset.id] }); },
  setLiv(el){ const t = UI.t, v = vehicle(t.veh) || { equipe: 1 }, n = +v.equipe || 1, id = el.dataset.v; let tm = teamOf(t).slice();
    if (tm.includes(id)) tm = tm.filter(x => x !== id); else { tm.push(id); if (tm.length > n) tm = tm.slice(-n); }
    t.team = tm; delete t.liv; t.at = now(); rerender(); },
  allSeason(){ UI.allSeason = !UI.allSeason; render(); },
  async moveStop(el){ const t = UI.t, i = +el.dataset.i, j = i + +el.dataset.d; [t.stops[i], t.stops[j]] = [t.stops[j], t.stops[i]]; await retime(t); rerender(); },
  async dropStop(el){ const t = UI.t; t.stops = t.stops.filter(x => x !== el.dataset.id); delete ROOT.orders[el.dataset.id].tour; await retime(t); rerender(); },
  async addStop(){
    const t = UI.t, free = ordersOf(t.date).filter(o => o.mode !== 'retrait' && !o.tour && hasPos(o.dest) && o.liv?.st !== 'livre');
    if (!free.length) return toast('Aucune commande libre ce jour');
    const m = modal(`<h2>➕ Ajouter à ${t.code}</h2>${free.map(o => `<button class="btn ghost" style="width:100%;justify-content:flex-start;margin-bottom:6px" data-id="${o.id}">${esc(destName(o))} · ${slotTxt(o)} · ${fkm(kmFromShop(o.dest))}</button>`).join('')}<div class="btn-row" style="justify-content:flex-end"><button class="btn" data-close>Fermer</button></div>`);
    m.querySelector('[data-close]').onclick = closeModal;
    m.querySelectorAll('[data-id]').forEach(b => b.onclick = async () => { closeModal(); t.stops.push(b.dataset.id); ROOT.orders[b.dataset.id].tour = t.id; await retime(t); await reopt(t); rerender(); });
  },
  async reoptTour(){ await reopt(UI.t); toast('🔄 Ordre recalculé'); rerender(); },
  async delTour(){ if (!await confirmBox('Supprimer la tournée ' + UI.t.code + ' ?', 'Les commandes restent, sans tournée.', 'Supprimer', true)) return;
    UI.t.stops.forEach(id => { if (ROOT.orders[id]) delete ROOT.orders[id].tour; }); delete ROOT.tours[UI.t.id]; flushSave(); go('tours'); },
  async validateTour(){
    const t = UI.t, warns = checkTour(t).filter(x => x.lvl === 'warn');
    if (warns.length && !await confirmBox('Valider malgré les points d\'attention ?', warns.map(w => '⚠️ ' + w.txt).join('<br>'), 'Valider')) return;
    t.ok = now(); t.okBy = UI.me; t.at = now(); logEv('✅ Tournée ' + t.code + ' validée', t.id); toast('✅ Tournée ' + t.code + ' validée : QR du livreur et Waze disponibles'); rerender();
  },
  wazeQR(){
    const t = UI.t, os = tourOrders(t).filter(o => hasPos(o.dest));
    const m = modal(`<h2>🚗 Waze · tournée ${t.code}</h2><p class="muted">Chaque QR, flashé avec l'appareil photo, ouvre Waze directement vers l'adresse : rien à retaper. Le plus simple reste le 📲 QR du livreur, qui donne un bouton Waze pour chaque arrêt.</p>
      <div class="wz-grid">${os.map((o, i) => `<div class="wz-cell"><div class="bq-big" style="margin:0 auto 6px">${i + 1}<small>${t.code}</small></div><img src="${qrImg(wazeUrl(o.dest))}" alt=""><b>${esc(destName(o))}</b><small>${esc(o.dest.adr)}</small></div>`).join('')}</div>
      <div class="btn-row" style="justify-content:flex-end"><button class="btn" data-close>Fermer</button></div>`, true);
    m.querySelector('[data-close]').onclick = closeModal;
  },
  async tourQR(){
    const t = UI.t; if (!t.stops.length) return toast('Tournée vide'); if (!t.ok) return toast('Validez d\'abord la tournée');
    const m = modal(`<h2>📲 Tournée ${t.code} · ${hmShow(t.dep)}</h2><p class="muted">Le livreur flashe ce QR avec l'appareil photo de son téléphone : la tournée s'ouvre dans l'ordre, avec la carte, les n° de bouquets, les téléphones et les heures. Elle reste sur le téléphone, même sans réseau.</p>
      <div id="qr-t"></div><div class="btn-row" style="justify-content:flex-end"><button class="btn" data-close>Fermer</button></div>`, true);
    m.querySelector('[data-close]').onclick = () => { closeModal(); render(); };
    await showPacket(m.querySelector('#qr-t'), tourPacket(t), 'T', { caption: `🚚 Tournée ${t.code} : à flasher par le livreur` });
    t.take = { dev: 'QR', qr: 1, by: '', at: now() }; t.at = now();
    if (!t.sent) { t.sent = now(); t.at = now(); logEv('🚚 Tournée ' + t.code + ' partie · ' + teamNames(t), t.id); save(); }
  },
  unsend(){ delete UI.t.sent; UI.t.at = now(); rerender(); },
  printRoute(){ printDoc('route'); },
  printLabels(el){ printDoc(el.dataset.all ? 'labelsDay' : 'labels'); },
  /* livreur */
  lvDepart(){ const t = ROOT.tours[UI.lv.p.t.id]; if (t) { t.sent = now(); t.at = now(); if (!t.take) t.take = { dev: DEVID, by: UI.me, at: now() }; logEv('🚚 Tournée ' + t.code + ' partie · ' + teamNames(t), t.id); } toast('🚀 Bonne tournée !'); rerender(); },
  /* « Qui part avec la tournée ? » : cet appareil (sans QR) ou un autre appareil (QR) */
  async takeHere(){
    const t = UI.t; if (!t.ok) return toast('Validez d\'abord la tournée');
    let me = UI.me;
    if (!me && ROOT.staff.length) { const v = await formBox('📱 Qui livre avec cet appareil ?', [{ l: 'Je suis', opts: ROOT.staff.map(s => [s.id, s.nom]) }]); if (!v) return; me = UI.me = v[0]; localStorage.setItem(KEY + '_me', me); }
    if (t.take && t.take.dev !== DEVID && !await confirmBox('Reprendre la tournée ici ?', `Elle était prise ${t.take.qr ? 'par QR sur un autre téléphone' : 'sur un autre appareil' + (t.take.by ? ' par ' + esc(staffName(t.take.by)) : '')}. Elle passera sur cet appareil.`, 'Reprendre ici')) return;
    t.take = { dev: DEVID, by: me || '', at: now() };
    if (me && !teamOf(t).includes(me)) { const n = +(vehicle(t.veh)?.equipe) || 1; t.team = [...teamOf(t), me].slice(-n); }
    t.at = now(); logEv('📱 Tournée ' + t.code + ' prise sur cet appareil · ' + (staffName(me) || ''), t.id); flushSave();
    syncMyTours(); go('livreur', { lv: ROOT.livr[t.id] });
  },
  openLiv(el){ go('livreur', { lv: ROOT.livr[el.dataset.id] }); },
  lvSet(el){
    UI.lv.st[el.dataset.id] = { s: el.dataset.v, at: now() };
    /* si ce téléphone est synchronisé, la boutique voit tout de suite « Livrée » / « Absent » */
    const o = ROOT.orders[el.dataset.id]; if (o) o.liv = { st: el.dataset.v || '', at: now() };
    const tt = ROOT.tours[UI.lv.p.t.id]; if (tt && el.dataset.v && !tt.sent) { tt.sent = now(); tt.at = now(); if (!tt.take) tt.take = { dev: DEVID, by: UI.me, at: now() }; } if (navigator.vibrate) navigator.vibrate(40); rerender();
    /* option : le GPS s'ouvre tout de suite vers l'arrêt suivant */
    if (el.dataset.v && localStorage.getItem(KEY + '_autogps') === '1') { const nx = lvStops(UI.lv).find(s => !UI.lv.st[s.id]?.s); if (nx) location.href = gpsUrl(nx, UI.lv.p.t.m); }
  },
  lvGps(el){ localStorage.setItem(KEY + '_gps_' + UI.lv.p.t.m, el.dataset.v); render(); },
  lvAuto(){ localStorage.setItem(KEY + '_autogps', localStorage.getItem(KEY + '_autogps') === '1' ? '0' : '1'); render(); },
  async lvReturn(){ const m = modal(`<h2>📤 Retour de la tournée ${esc(UI.lv.p.t.c)}</h2><p class="muted">À scanner avec l'appli de la boutique (📷 Scanner un QR).</p><div id="qr-r"></div><div class="btn-row" style="justify-content:flex-end"><button class="btn" data-close>Fermer</button></div>`);
    m.querySelector('[data-close]').onclick = closeModal; await showPacket(m.querySelector('#qr-r'), returnPacket(UI.lv), 'R', { caption: 'QR de retour' }); },
  /* installation */
  install(){ UI.installEvt?.prompt(); },
  shareApp(){ shareUrl(appBase(), CFG.name); },
  printPoster(){ printDoc('poster'); },
  /* paramètres */
  ptab(el){ UI.ptab = el.dataset.v; render(); },
  geoShop(){ geoUI(SHOP().adresse, g => { Object.assign(SHOP(), { adresse: g.label, lat: g.lat, lng: g.lng }); delete SHOP().approx; rerender(); toast('📍 Boutique localisée'); }); },
  setOnline(el){ ST().online = el.dataset.v === '1'; rerender(); },
  vehToggle(el){ const v = ROOT.vehicles[+el.dataset.i]; v.actif = v.actif === false; rerender(); },
  vehMode(el){ const v = ROOT.vehicles[+el.dataset.i]; v.mode = el.dataset.v; v.critere = v.mode === 'velo' ? 'sur' : 'rapide'; rerender(); },
  vehTeam(el){ ROOT.vehicles[+el.dataset.i].equipe = +el.dataset.v; rerender(); },
  vehCrit(el){ ROOT.vehicles[+el.dataset.i].critere = el.dataset.v; rerender(); },
  vehAdd(el){ const m = el.dataset.v; ROOT.vehicles.push(m === 'velo' ? { id: 'v' + rnd(3), nom: 'Binôme vélos', mode: 'velo', cap: 8, equipe: 2, vitesse: 15, rayon: 5, critere: 'sur', actif: true } : { id: 'c' + rnd(3), nom: 'Voiture', mode: 'voiture', cap: 20, equipe: 2, vitesse: 28, rayon: 15, critere: 'rapide', actif: true }); rerender(); },
  async vehDel(el){ if (await confirmBox('Supprimer ce véhicule ?', esc(ROOT.vehicles[+el.dataset.i].nom), 'Supprimer', true)) { ROOT.vehicles.splice(+el.dataset.i, 1); rerender(); } },
  prodAdd(){ ROOT.products.push({ id: 'p' + rnd(3), nom: 'Nouveau produit', ico: '🌼', place: 1, prix: 20, s: [] }); rerender(); },
  prodDel(el){ ROOT.products.splice(+el.dataset.i, 1); rerender(); },
  slotAdd(){ ST().slots.push({ n: 'Créneau', h1: '10:00', h2: '12:00' }); rerender(); },
  slotDel(el){ ST().slots.splice(+el.dataset.i, 1); rerender(); },
  staffAdd(){ ROOT.staff.push({ id: 'e' + rnd(3), nom: '', roles: [] }); UI._focus = `[data-s="staff.${ROOT.staff.length - 1}.nom"]`; rerender(); },
  staffDel(el){ ROOT.staff.splice(+el.dataset.i, 1); rerender(); },
  staffRole(el){ const s = ROOT.staff[+el.dataset.i], r = rolesOf(s).slice(), i = r.indexOf(el.dataset.v); if (i >= 0) r.splice(i, 1); else r.push(el.dataset.v); s.roles = r; delete s.role; rerender(); },
  setSaison(el){ ST().saison = el.dataset.v; rerender(); },
  floraSeason(el){ const x = flora()[+el.dataset.i], z = el.dataset.v; x.s = x.s && x.s.length ? x.s.slice() : SAISONS.map(a => a[0]); const k = x.s.indexOf(z); if (k >= 0) x.s.splice(k, 1); else x.s.push(z); rerender(); },
  floraToggle(el){ const x = flora()[+el.dataset.i]; x.off = !x.off; rerender(); },
  floraDel(el){ flora().splice(+el.dataset.i, 1); rerender(); },
  floraAdd(el){ flora().push({ n: el.dataset.v === 'feuillage' ? 'Nouveau feuillage' : 'Nouvelle fleur', t: el.dataset.v, s: [SAISONS.find(z => z[0] === saisonFor(today()))[0]] }); UI._focus = `[data-s="flora.${flora().length - 1}.n"]`; rerender(); },
  async floraReset(){ if (await confirmBox('Remettre la liste de base ?', 'Les fleurs et feuillages ajoutés ou modifiés seront remplacés.', 'Remettre')) { ROOT.flora = clone(CFG.flora); rerender(); } },
  prodSeason(el){ const p = ROOT.products[+el.dataset.i], z = el.dataset.v; p.s = p.s && p.s.length ? p.s.slice() : SAISONS.map(a => a[0]); const k = p.s.indexOf(z); if (k >= 0) p.s.splice(k, 1); else p.s.push(z); rerender(); },
  prodToggle(el){ const p = ROOT.products[+el.dataset.i]; p.off = !p.off; rerender(); },
  backup(){ return backupEncrypted(); },
  exportCSV(){ downloadCSV([['N°', 'Date', 'Créneau', 'Mode', 'Destinataire', 'Téléphone', 'Adresse', 'CP', 'Ville', 'Accès', 'Articles', 'Couleurs / fleurs', 'Budget', 'Carte', 'Prix', 'Payée', 'Expéditeur', 'Tél. expéditeur', 'Prise par', 'Préparation', 'Tournée', 'N° bouquet', 'Livraison'],
    ...Object.values(ROOT.orders).sort((a, b) => a.date.localeCompare(b.date)).map(o => { const t = o.tour && ROOT.tours[o.tour];
      return [o.id, o.date, slotTxt(o), o.mode, destName(o), o.dest.tel, o.dest.adr, o.dest.cp, o.dest.ville, accessTxt(o.dest), itemsTxt(o), styleTxt(o), o.budget, o.carte, o.prix, o.paye, cliName(o), o.cli.tel, staffName(o.by), ETATS[o.prep?.st || 'afaire'].n, t?.code || '', t ? t.stops.indexOf(o.id) + 1 : '', ETATS[orderState(o)].n]; })], `commandes-${today()}.csv`); },
  demoLoad(){ loadDemo(); toast('🎬 Exemple chargé : 📝 Commandes puis 🧭 Tournées → Créer les tournées', 4500); go('orders', { date: tomorrow() }); },
  demoClear(){ clearDemo(); toast('🧹 Exemple retiré'); render(); },
  async setPin(){ const v = await formBox('Nouveau code (4 chiffres)', [{ l: 'Code', t: 'tel', v: '' }]); if (v && /^\d{4}$/.test(v[0])) { ROOT.pin = v[0]; flushSave(); toast('🔑 Code changé'); } else if (v) toast('4 chiffres, s\'il vous plaît'); },
  async purge(){ const lim = isoDay(new Date(Date.now() - 30 * 864e5)); const old = Object.values(ROOT.orders).filter(o => o.date < lim);
    if (!await confirmBox('Nettoyer ?', `${old.length} commande(s) antérieures au ${lim} seront supprimées (pensez à sauvegarder avant).`, 'Supprimer', true)) return;
    old.forEach(o => delete ROOT.orders[o.id]); Object.values(ROOT.tours).filter(t => t.date < lim).forEach(t => delete ROOT.tours[t.id]); rerender(); },
  async resetAll(){ if (!await confirmBox('Tout effacer ?', 'Commandes, tournées et réglages de cet appareil seront supprimés.', 'Tout effacer', true)) return; ROOT = blank(); flushSave(); UI.admin = false; go('home'); },
};
async function reopt(t){
  const v = vehicle(t.veh) || { mode: t.mode, vitesse: 15 }, os = tourOrders(t).filter(o => hasPos(o.dest)); if (os.length < 3) return retime(t);
  const open = hm2m(SHOP().ouverture) || 540, close = hm2m(SHOP().fermeture) || 1140, M = await matrix([SHOP(), ...os.map(o => o.dest)], v);
  const wins = [[0, 9999], ...os.map(o => [hm2m(o.h1) ?? open, hm2m(o.h2) ?? close])];
  const avail = t.date === today() ? Math.max(open, new Date().getHours() * 60 + new Date().getMinutes()) : open;
  const r = improve2opt(os.map((_, i) => i + 1), avail, M, wins, +ST().stopMin || 5);
  t.stops = r.seq.map(i => os[i - 1].id); return retime(t);
}

/* ---------- Événements ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]'); if (!el || el.tagName === 'INPUT' || el.tagName === 'SELECT') return;
  const f = A[el.dataset.action]; if (f) { e.preventDefault(); Promise.resolve(f(el)).catch(err => { console.error(err); toast('⚠️ ' + err.message, 3500); }); }
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.b && UI.o) { setp(UI.o, el.dataset.b, el.value); if (el.dataset.b === 'dest.adr' && UI.o.dest.lat != null) { delete UI.o.dest.lat; delete UI.o.dest.lng; } }
  else if (el.dataset.k && UI.cpt && comptes()[UI.cpt]) { comptes()[UI.cpt][el.dataset.k] = el.value; save(); }
  else if (el.dataset.c && UI.cli && clients()[UI.cli]) { clients()[UI.cli][el.dataset.c] = el.value; save(); }
  else if (el.dataset.s) { setp(ROOT, el.dataset.s, el.type === 'number' ? (el.value === '' ? '' : +el.value) : el.value); save(); }
  else if (el.dataset.input) { UI[el.dataset.input] = el.value; UI._focus = '#' + el.id; render(); }
});
document.addEventListener('change', async e => {
  const el = e.target, a = el.dataset.actionChange;
  if (!a && el.dataset.b === 'cli.tel' && UI.view === 'order') { UI.o.cliId = clientByTel(el.value)?.id; delete UI.o.cliId_; return render(); }
  if (!a) return;
  if (a === 'photo') { const f = el.files[0]; el.value = ''; if (!f) return;
    try { const blob = f.type.startsWith('image/') ? await shrinkImage(f) : f, key = 'bon_' + UI.o.id; await putFile(key, blob); UI.o.photo = key; toast('📷 Bon joint (gardé sur cet appareil)'); render(); } catch (err) { toast('❌ ' + err.message, 4000); } }
  if (a === 'pickDate') { UI.date = el.value || today(); render(); }
  if (a === 'stopTo' && el.value) { const t = UI.t, to = ROOT.tours[el.value], id = el.dataset.id; t.stops = t.stops.filter(x => x !== id); to.stops.push(id); ROOT.orders[id].tour = to.id;
    await retime(t); await reopt(to); toast(`➡️ Déplacée vers ${to.code}`); rerender(); }
  if (a === 'restore') { const f = el.files[0]; el.value = ''; if (!f) return; try { await restoreFile(f); } catch (err) { toast('❌ ' + err.message, 4000); } }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'adr-in') { e.preventDefault(); A.geoSearch(); } });

/* ---------- Impression ---------- */
async function printDoc(w, x){
  const box = $('#print');
  if (w === 'bon') box.innerHTML = bonHTML(x, await linkOf({ k: 'O', o: [x] }));
  else if (w === 'fid') box.innerHTML = fidCardHTML(x, await linkOf({ k: 'F', id: x.id }));
  else if (w === 'facture') box.innerHTML = invHTML(x);
  else if (w === 'day') box.innerHTML = dayListHTML(UI.date);
  else if (w === 'prep') box.innerHTML = prepSheetHTML(UI.date);
  else if (w === 'labels') box.innerHTML = labelsHTML([UI.t]);
  else if (w === 'labelsDay') box.innerHTML = labelsHTML(toursOf(UI.date));
  else if (w === 'poster') box.innerHTML = `<div class="affiche"><img class="aff-logo" src="icons/icon-512.png" alt=""><h1>${esc(SHOP().nom)}</h1><p class="aff-sub">${esc(CFG.name)} · commandes et tournées</p>
    <div class="aff-qr"><img src="${qrImg(appBase())}" alt=""></div><h2>📲 Installez l'appli</h2><ol><li>Flashez le QR code avec l'appareil photo.</li><li><b>iPhone / iPad</b> : Partager ⬆ → « Sur l'écran d'accueil ». <b>Android</b> : ⋮ → « Installer l'application ».</li><li>Ouvrez l'appli et scannez le QR de configuration (⚙️ → 💾 Données).</li></ol><p class="small">${esc(appBase())}</p></div>`;
  else if (w === 'route') {
    box.innerHTML = routeSheetHTML(UI.t);
    $('#print-qr').innerHTML = `<img src="${qrImg(await linkOf(tourPacket(UI.t)))}" alt=""><div class="small center">Tournée ${UI.t.code} sur le téléphone</div>`;
  }
  document.body.classList.add('printing');
  if (w === 'route') { const el = $('#print-map'); await paintTourMap(el, UI.t); await new Promise(r => setTimeout(r, 1800)); }
  setTimeout(() => { window.print(); }, 150);
}
window.addEventListener('afterprint', () => { document.body.classList.remove('printing'); $('#print').innerHTML = ''; if (UI.view === 'tour') render(); });
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); UI.installEvt = e; if (UI.view === 'install') render(); });
window.addEventListener('appinstalled', () => { UI.installEvt = null; toast('✅ Appli installée'); });
window.addEventListener('online', () => { if (['tours', 'tour'].includes(UI.view)) render(); });

/* ---------- Démarrage ---------- */
document.documentElement.style.setProperty('--navy', CFG.color);
document.documentElement.style.setProperty('--orange', CFG.accent);
$('#signature').textContent = 'Conception : ' + CFG.author;
syncBadge();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
(async () => {
  try { await bootData(); } catch (e) { console.warn(e); }
  try { genSubs(); } catch (e) { console.warn('abonnements', e); }
  if (!await readHash()) render();
  syncStart();
})();
/* adresse de la boutique : coordonnées précisées au premier lancement connecté */
if (SHOP().approx && online()) geocode(SHOP().adresse, 1).then(r => { if (r[0] && r[0].score > 0.6) { Object.assign(SHOP(), { lat: r[0].lat, lng: r[0].lng }); delete SHOP().approx; flushSave(); } }).catch(() => {});
