/* =====================================================================
   VOLET 2 — CRÉATION DES TOURNÉES, CARTE, QR DU LIVREUR, ÉTIQUETTES
   ===================================================================== */
'use strict';

const toursOf = date => Object.values(ROOT.tours).filter(t => t.date === date).sort((a, b) => (hm2m(a.dep) || 0) - (hm2m(b.dep) || 0) || a.code.localeCompare(b.code));
const tourOrders = t => t.stops.map(id => ROOT.orders[id]).filter(Boolean);
function tourState(t){
  const os = tourOrders(t), done = os.filter(o => ['livre', 'absent'].includes(o.liv?.st)).length;
  if (os.length && done === os.length) return { k: 'fin', n: '🏁 Terminée', c: '#5B6478' };
  if (t.sent) return { k: 'route', n: `🚚 En cours · ${done}/${os.length}`, c: '#0088E8' };
  return { k: 'brouillon', n: '📝 À valider', c: '#F59A1B' };
}

/* ---------- Liste des tournées du jour ---------- */
function viewTours(){
  const d = UI.date || today(), os = ordersOf(d).filter(o => o.mode !== 'retrait'), ts = toursOf(d);
  const inTour = new Set(ts.flatMap(t => t.stops)), waiting = os.filter(o => !inTour.has(o.id) && !['livre'].includes(o.liv?.st));
  const noPos = os.filter(o => !hasPos(o.dest)), notReady = os.filter(o => inTour.has(o.id) && (o.prep?.st || 'afaire') !== 'pret' && !ROOT.tours[o.tour]?.sent);
  return `${dayChips()}
    <div class="card strong"><div class="bil-top">
      <div><div class="big-n">${os.length}</div><small class="muted">livraison(s)</small></div>
      <div><div class="big-n">${os.filter(o => (o.prep?.st) === 'pret').length}</div><small class="muted">prête(s)</small></div>
      <div><div class="big-n">${ts.length}</div><small class="muted">tournée(s)</small></div>
      <div><div class="big-n">${waiting.length}</div><small class="muted">sans tournée</small></div></div>
      ${noPos.length ? `<p class="warn-txt">📍 ${noPos.length} adresse(s) à localiser : ${noPos.map(o => esc(destName(o) || o.id)).join(', ')} <button class="btn small" data-action="geoAll">🔍 Localiser</button></p>` : ''}
      ${notReady.length ? `<p class="muted">✂️ ${notReady.length} commande(s) en tournée pas encore prête(s).</p>` : ''}
      <div class="btn-row"><button class="btn primary" data-action="planDay">🧭 ${ts.some(t => !t.sent) ? 'Recalculer' : 'Créer'} les tournées</button>
        ${ts.length ? `<button class="btn" data-action="printLabels" data-all="1">🏷️ Étiquettes du jour</button><button class="btn ghost" data-action="clearTours">🗑 Effacer les tournées non parties</button>` : ''}</div>
      <p class="muted small">Vélo jusqu'à ${maxRayon('velo')} km, voiture jusqu'à ${maxRayon('voiture')} km · capacité, créneaux et retours à la boutique pris en compte ·
        ${online() ? 'trajets calculés sur les rues réelles (OpenStreetMap)' : 'hors connexion : distances estimées à vol d\'oiseau'}.</p></div>
    ${ts.length ? `<div class="tiles">${ts.map(tourTile).join('')}</div>` : '<div class="card center muted">Aucune tournée. Touchez « Créer les tournées ».</div>'}
    ${waiting.length && ts.length ? `<div class="card"><h3>⏳ Sans tournée (${waiting.length})</h3>${waiting.map(o => `<div class="st-row"><span class="st-n"><b>${esc(destName(o))}</b> · ${slotTxt(o)} · ${esc(o.dest.ville || '')}</span>${zoneBadge(o)}</div>`).join('')}
      <p class="muted small">Ajoutez-les avec « Recalculer », ou depuis une tournée (➕).</p></div>` : ''}`;
}
const maxRayon = m => Math.max(0, ...ROOT.vehicles.filter(v => v.mode === m && v.actif !== false).map(v => +v.rayon || 0));
function tourTile(t){
  const v = vehicle(t.veh) || { nom: modeName(t.mode), cap: '?' }, st = tourState(t);
  return `<button class="tile" data-action="openTour" data-id="${t.id}" style="border-color:${st.c}"><span class="band" style="background:${st.c}"></span>
    <div class="row" style="justify-content:space-between"><span class="tour-code">${modeIco(t.mode)} ${t.code}</span><span class="pill">${t.stops.length} arrêt(s)</span></div>
    <div class="name" style="margin-top:6px">${hmShow(t.dep)} → ${hmShow(t.ret)}</div>
    <div class="meta">${esc(v.nom)} · ${t.load}/${v.cap} empl. · ${fkm(t.km)}${teamOf(t).length ? ' · 👥 ' + esc(teamNames(t)) : ''}</div>
    ${t.late ? `<div class="warn-txt">⚠️ ${t.late} min de retard sur un créneau</div>` : ''}
    <div style="margin-top:6px"><span class="tag" style="color:#fff;background:${st.c};border-color:${st.c}">${st.n}</span></div></button>`;
}

/* ---------- Détail d'une tournée ---------- */
function viewTour(){
  const t = UI.t, v = vehicle(t.veh) || { nom: modeName(t.mode), cap: '?', critere: '' }, os = tourOrders(t), others = toursOf(t.date).filter(x => x.id !== t.id && !x.sent);
  const r = t.route;
  return `<div class="card strong"><div class="row" style="justify-content:space-between;flex-wrap:wrap">
      <div><span class="tour-code big">${modeIco(t.mode)} ${t.code}</span> <b>${fday(t.date)}</b><div class="muted">${esc(v.nom)} · ${critLabel(t.mode, v.critere)}</div></div>
      <div class="calc-row"><div class="calc-cell"><small>Départ</small><b>${hmShow(t.dep)}</b></div><div class="calc-cell"><small>Retour</small><b>${hmShow(t.ret)}</b></div>
        <div class="calc-cell"><small>Distance</small><b>${fkm(r?.km ?? t.km)}</b></div><div class="calc-cell"><small>Charge</small><b>${t.load}/${v.cap}</b></div></div></div>
      <div class="field" style="margin-top:8px">${(+v.equipe || 1) > 1 ? `Binôme de livraison (${teamOf(t).length}/${v.equipe})${t.mode === 'velo' ? ' · deux vélos, l\'un surveille pendant que l\'autre livre' : ' · l\'un reste au véhicule pendant que l\'autre livre'}` : 'Livreur'}<div class="chips">${ROOT.staff.filter(s => hasRole(s, 'livraison')).map(s => `<button class="chip ${teamOf(t).includes(s.id) ? 'on' : ''}" data-action="setLiv" data-v="${s.id}">${esc(s.nom)}</button>`).join('') || '<span class="muted">Ajoutez l\'équipe dans ⚙️ Paramètres.</span>'}</div></div>
      ${checkHTML(t)}
      ${t.ok ? `<div class="card take"><h3>🚚 Qui part avec cette tournée ?</h3>
        ${t.take ? `<p>➡️ Prise ${t.take.qr ? 'par <b>QR sur un autre téléphone</b>' : t.take.dev === DEVID ? '<b>sur cet appareil</b>' : '<b>sur un autre appareil</b>'}${t.take.by ? ' par <b>' + esc(staffName(t.take.by)) + '</b>' : ''} à ${new Date(t.take.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</p>` : teamOf(t).length ? `<p class="muted small">Prévue pour ${esc(teamNames(t))} : elle apparaît déjà sur leur téléphone synchronisé (accueil → « Ma tournée »). Le premier qui part la prend.</p>` : ''}
        <div class="btn-row"><button class="btn primary" data-action="takeHere">📱 Livrer avec cet appareil (sans QR)</button><button class="btn orange" data-action="tourQR">📲 Livrer avec un autre appareil (QR à flasher)</button></div></div>` : ''}
      <div class="btn-row" style="margin-top:8px">${t.ok ? `<button class="btn" data-action="wazeQR">🚗 QR Waze par arrêt</button>` : ''}<button class="btn" data-action="printRoute">🖨️ Feuille de route</button>
        <button class="btn" data-action="printLabels">🏷️ Étiquettes</button><button class="btn ghost" data-action="reoptTour">🔄 Réordonner</button>
        ${t.sent ? '<button class="btn ghost" data-action="unsend">↩︎ Pas encore partie</button>' : ''}</div></div>
    <div id="map" class="map"></div>
    <p class="muted small" id="route-info">${r ? (r.via === 'valhalla' ? `🗺️ Itinéraire ${modeName(t.mode).toLowerCase()} calculé : ${fkm(r.km)}, ${fmin(r.min)} de trajet (+ ${ST().stopMin} min par arrêt).` : '📏 Tracé à vol d\'oiseau (itinéraire indisponible hors connexion).') : '…'}</p>
    <div class="card"><h3>📦 Chargement</h3><p>Rangez les bouquets <b>dans l'ordre inverse</b> : le n° ${os.length} au fond, le n° 1 à portée de main. Chaque bouquet porte son étiquette <b>${t.code}·n°</b>.</p></div>
    ${os.map((o, i) => stopCard(t, o, i, others)).join('')}
    <div class="btn-row" style="margin:10px 0 40px"><button class="btn ghost" data-action="addStop">➕ Ajouter une commande</button><button class="btn red" data-action="delTour">🗑 Supprimer la tournée</button></div>`;
}
function stopCard(t, o, i, others){
  const st = orderState(o), e = ETATS[st], n = t.stops.length, eta = t.eta?.[o.id];
  const late = eta && o.h2 && hm2m(eta) > hm2m(o.h2);
  return `<div class="card stop" style="border-color:${e.c}"><div class="row" style="align-items:flex-start">
    <div class="bq-big">${i + 1}<small>${t.code}</small></div>
    <div class="grow"><div class="row" style="justify-content:space-between;flex-wrap:wrap"><b style="font-size:20px">${esc(destName(o))}</b><span class="pill ${late ? 'tgt' : 'strong'}">🕘 ${hmShow(eta) || '?'} ${o.h1 ? `<small>(${slotTxt(o)})</small>` : ''}</span></div>
      <div>${esc(o.dest.adr)}, ${esc(o.dest.cp)} ${esc(o.dest.ville)}</div>${accessTxt(o.dest) ? `<div class="muted">ℹ️ ${esc(accessTxt(o.dest))}</div>` : ''}
      <div>📞 <a href="tel:${telLink(o.dest.tel)}">${esc(fmtTel(o.dest.tel)) || '—'}</a> · ${itemsTxt(o)}</div>
      <div class="row" style="flex-wrap:wrap;margin-top:4px">${stateBadge(o)} ${late ? '<span class="tag abs">⚠️ après le créneau</span>' : ''}</div></div></div>
    ${t.sent ? '' : `<div class="btn-row" style="margin-top:8px"><button class="btn small" data-action="moveStop" data-i="${i}" data-d="-1" ${i ? '' : 'disabled'}>⬆</button><button class="btn small" data-action="moveStop" data-i="${i}" data-d="1" ${i < n - 1 ? '' : 'disabled'}>⬇</button>
      ${others.length ? `<select data-action-change="stopTo" data-id="${o.id}" style="min-height:40px"><option value="">Déplacer vers…</option>${others.map(x => `<option value="${x.id}">${modeIco(x.mode)} ${x.code} (${hmShow(x.dep)})</option>`).join('')}</select>` : ''}
      <button class="btn small ghost" data-action="dropStop" data-id="${o.id}">✖ Retirer</button></div>`}</div>`;
}

/* ---------- Contrôle de cohérence avant validation ---------- */
function checkTour(t){
  const v = vehicle(t.veh) || { cap: 99, rayon: 99, mode: t.mode }, os = tourOrders(t), out = [];
  const add = (lvl, txt) => out.push({ lvl, txt });
  if (!os.length) add('stop', 'Tournée vide');
  if (t.load > (+v.cap || 99)) add('stop', `Trop chargée : ${t.load} emplacements pour ${v.cap}`); else add('ok', `Charge : ${t.load}/${v.cap} emplacements`);
  const noPos = os.filter(o => !hasPos(o.dest)); if (noPos.length) add('stop', `Adresse non localisée : ${noPos.map(o => esc(destName(o))).join(', ')}`); else add('ok', 'Toutes les adresses sont localisées (prêtes pour Waze)');
  const far = os.filter(o => kmFromShop(o.dest) > (+v.rayon || 99) + 0.05); if (far.length) add('warn', `Au-delà du rayon ${modeName(t.mode).toLowerCase()} (${v.rayon} km) : ${far.map(o => esc(destName(o))).join(', ')}`);
  const late = os.filter(o => t.eta?.[o.id] && o.h2 && hm2m(t.eta[o.id]) > hm2m(o.h2)); if (late.length) add('warn', `Arrivée après le créneau : ${late.map(o => esc(destName(o))).join(', ')}`); else add('ok', 'Créneaux respectés');
  const notReady = os.filter(o => (o.prep?.st || 'afaire') !== 'pret'); if (notReady.length) add('warn', `${notReady.length} bouquet(s) pas encore prêt(s)`); else add('ok', 'Tous les bouquets sont prêts');
  const noTel = os.filter(o => !o.dest.tel); if (noTel.length) add('warn', `Sans téléphone : ${noTel.map(o => esc(destName(o))).join(', ')}`);
  const need = +v.equipe || 1, have = teamOf(t).length;
  if (!have) add('warn', need > 1 ? 'Aucun binôme choisi' : 'Aucun livreur choisi'); else if (have < need) add('warn', `Binôme incomplet (${have}/${need})`); else add('ok', `Équipe : ${esc(teamNames(t))}`);
  return out;
}
function checkHTML(t){
  const c = checkTour(t), stop = c.some(x => x.lvl === 'stop');
  if (t.ok) return `<p class="tag ok" style="font-size:16px;margin-top:8px">✅ Tournée validée${t.okBy ? ' par ' + esc(staffName(t.okBy)) : ''} à ${new Date(t.ok).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</p>`;
  return `<div class="check"><b>Contrôle avant validation</b>${c.map(x => `<div class="ck ${x.lvl}">${x.lvl === 'ok' ? '✅' : x.lvl === 'warn' ? '⚠️' : '⛔'} ${x.txt}</div>`).join('')}
    <button class="btn green" data-action="validateTour" ${stop ? 'disabled' : ''}>✅ Valider la tournée</button></div>`;
}

/* ---------- Carte (Leaflet + OpenStreetMap ; hors connexion : points et tracé sur fond vide) ---------- */
let MAP = null;
function drawMap(el, stops, lines, mode){
  if (!window.L || !el) return null;
  if (MAP) { try { MAP.remove(); } catch (e) {} MAP = null; }
  const m = L.map(el, { zoomControl: true, attributionControl: true });
  L.tileLayer(CFG.tiles, { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
  const sh = SHOP();
  L.marker([sh.lat, sh.lng], { icon: L.divIcon({ className: 'mk-shop', html: '🌷', iconSize: [36, 36], iconAnchor: [18, 18] }) }).addTo(m).bindPopup(esc(sh.nom));
  const col = mode === 'velo' ? '#1C4844' : '#C4623A';
  lines.forEach(l => L.polyline(l, { color: col, weight: 5, opacity: .8 }).addTo(m));
  stops.forEach(s => L.marker([s.lat, s.lng], { icon: L.divIcon({ className: 'mk-num' + (s.done ? ' done' : ''), html: s.n, iconSize: [34, 34], iconAnchor: [17, 17] }) }).addTo(m).bindPopup(s.pop || ''));
  /* zone de 5 km (vélo) / 15 km (voiture) */
  const rr = maxRayon(mode); if (rr) L.circle([sh.lat, sh.lng], { radius: rr * 1000, color: col, weight: 1, fill: false, dashArray: '6 6' }).addTo(m);
  const b = L.latLngBounds([[sh.lat, sh.lng], ...stops.map(s => [s.lat, s.lng])]);
  m.fitBounds(b.pad(0.15));
  MAP = m; return m;
}
async function ensureRoute(t, force){
  const os = tourOrders(t).filter(o => hasPos(o.dest)), v = vehicle(t.veh) || { mode: t.mode, vitesse: 15 };
  const pts = [SHOP(), ...os.map(o => o.dest), SHOP()];
  if (t.route && !force && t.route.n === os.map(o => o.id).join()) return t.route;
  let r;
  if (online()) { try { r = await fetchRoute(pts, v); } catch (e) { console.warn('Itinéraire', e); } }
  if (!r) r = straightRoute(pts, v);
  r.n = os.map(o => o.id).join();
  if (r.via === 'valhalla') { t.route = r; save(); }
  return r;
}
async function paintTourMap(el, t){
  const os = tourOrders(t), r = await ensureRoute(t);
  if (UI.view !== 'tour' && !el.closest('#print')) return;
  const stops = os.filter(o => hasPos(o.dest)).map(o => ({ lat: o.dest.lat, lng: o.dest.lng, n: t.stops.indexOf(o.id) + 1, done: o.liv?.st === 'livre',
    pop: `<b>${t.stops.indexOf(o.id) + 1}. ${esc(destName(o))}</b><br>${hmShow(t.eta?.[o.id])} · ${esc(fmtTel(o.dest.tel))}` }));
  drawMap(el, stops, r.legs.map(legLine), t.mode);
  const info = $('#route-info');
  if (info) info.innerHTML = r.via === 'valhalla' ? `🗺️ Itinéraire ${modeName(t.mode).toLowerCase()} « ${critLabel(t.mode, (vehicle(t.veh) || {}).critere)} » : ${fkm(r.km)}, ${fmin(r.min)} de trajet (+ ${ST().stopMin} min par arrêt).`
    : '📏 Tracé à vol d\'oiseau : itinéraire détaillé indisponible (hors connexion). Les distances sont estimées.';
  return r;
}

/* ---------- Paquet du livreur (QR) ---------- */
function tourPacket(t){
  const v = vehicle(t.veh) || {}, sh = SHOP();
  return { k: 'T', t: { id: t.id, c: t.code, d: t.date, dep: t.dep, ret: t.ret, m: t.mode, vn: v.nom || '', cr: v.critere || '', l: teamNames(t), km: Math.round((t.route?.km ?? t.km) * 10) / 10 },
    sh: { n: sh.nom, a: sh.adresse, la: +sh.lat.toFixed(5), lo: +sh.lng.toFixed(5), te: sh.tel || '' },
    s: tourOrders(t).map((o, i) => [o.id, i + 1, t.eta?.[o.id] || '', o.h1 || '', o.h2 || '', destName(o), o.dest.tel, o.dest.adr, `${o.dest.cp} ${o.dest.ville}`.trim(), accessTxt(o.dest),
      +(+o.dest.lat).toFixed(5), +(+o.dest.lng).toFixed(5), itemsTxt(o), o.paye === 'À la livraison' ? (+o.prix || 0) : 0]) };
}

/* ---------- Impressions ---------- */
function labelsHTML(ts){
  return `<div class="labels">${ts.flatMap(t => tourOrders(t).map((o, i) => `<div class="label"><div class="lb-num">${t.code}·${i + 1}</div>
    <div><b>${esc(destName(o))}</b><br>${esc(o.dest.adr)}<br>${esc(o.dest.cp)} ${esc(o.dest.ville)}<br>📞 ${esc(fmtTel(o.dest.tel))}<br>🕘 ${hmShow(t.eta?.[o.id])} (${slotTxt(o)})<br><small>${itemsTxt(o)}${styleTxt(o) ? ' · ' + esc(styleTxt(o)) : ''}</small></div></div>`)).join('')}</div>`;
}
function routeSheetHTML(t){
  const v = vehicle(t.veh) || { nom: modeName(t.mode) };
  return `<div class="doc"><h1>${modeIco(t.mode)} Tournée ${t.code} · ${fday(t.date)}</h1>
    <p><b>${esc(v.nom)}</b> · départ ${hmShow(t.dep)} · retour ${hmShow(t.ret)} · ${fkm(t.route?.km ?? t.km)}${teamOf(t).length ? ' · équipe : ' + esc(teamNames(t)) : ''} · ${esc(SHOP().nom)} ${esc(SHOP().tel || '')}</p>
    <div class="print-map-row"><div id="print-map" class="print-map"></div><div class="print-qr" id="print-qr"></div></div>
    <table class="tbl doc-tbl"><tr><th>N° bouquet</th><th>Heure</th><th>Destinataire</th><th>Adresse</th><th>Téléphone</th><th>Articles</th><th>Waze</th><th>✓</th></tr>
    ${tourOrders(t).map((o, i) => `<tr><td class="note"><b>${t.code}·${i + 1}</b></td><td>${hmShow(t.eta?.[o.id])}<br><small>${slotTxt(o)}</small></td><td class="nm">${esc(destName(o))}</td>
      <td class="nm">${esc(o.dest.adr)}, ${esc(o.dest.ville)}${accessTxt(o.dest) ? `<br><small>${esc(accessTxt(o.dest))}</small>` : ''}</td><td><b>${esc(fmtTel(o.dest.tel))}</b></td><td class="nm">${itemsTxt(o)}${o.paye === 'À la livraison' ? `<br><b>À encaisser : ${eur(o.prix)}</b>` : ''}</td><td>${hasPos(o.dest) ? `<img class="wz-qr" src="${qrImg(wazeUrl(o.dest))}" alt="">` : ''}</td><td>☐</td></tr>`).join('')}</table>
    <p class="small">Chargement : n° ${t.stops.length} au fond, n° 1 à portée de main. Flashez le grand QR pour la tournée sur votre téléphone (carte, appels, GPS), ou le petit QR de chaque ligne pour lancer Waze directement vers ce destinataire.</p></div>`;
}
