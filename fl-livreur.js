/* =====================================================================
   ÉCRAN DU LIVREUR — ouvert en flashant le QR de la tournée.
   La tournée reste enregistrée sur le téléphone (utilisable sans réseau).
   En fin de tournée : QR de retour pour mettre à jour la boutique.
   ===================================================================== */
'use strict';

function livTours(){ syncMyTours(); return Object.values(ROOT.livr || {}).filter(L => !L.auto || ROOT.tours[L.p.t.id]?.ok).sort((a, b) => (a.p.t.d + a.p.t.dep).localeCompare(b.p.t.d + b.p.t.dep)); }
/* Tournée validée où « Je suis… » fait partie de l'équipe : elle arrive toute seule sur le téléphone (synchro), sans scanner de QR */
function syncMyTours(){
  ROOT.livr = ROOT.livr || {}; let ch = false;
  const mine = t => t.take ? t.take.dev === DEVID : (!!UI.me && teamOf(t).includes(UI.me));
  Object.values(ROOT.tours).filter(t => t.ok && t.date >= today() && t.stops.length && mine(t)).forEach(t => {
    const L = ROOT.livr[t.id], p = tourPacket(t), sig = JSON.stringify([p.t, p.s]);
    if (!L || (L.auto && L.sig !== sig)) { ROOT.livr[t.id] = { p, st: L?.st || {}, rcv: L?.rcv || now(), route: null, auto: 1, sig }; ch = true; }
  });
  Object.keys(ROOT.livr).forEach(id => { const L = ROOT.livr[id]; if (L.auto && (!ROOT.tours[id] || !mine(ROOT.tours[id]))) { delete ROOT.livr[id]; ch = true; } });
  if (ch) save();
}
/* état d'un arrêt : ce que j'ai noté, ou ce que mon binôme a noté (reçu par la synchro) */
function lvSt(L, id){ const a = L.st[id], o = ROOT.orders[id]?.liv; return (o && (o.at || 0) > (a?.at || 0)) ? { s: o.st || '', at: o.at } : (a || { s: '', at: 0 }); }
function receiveTour(p){
  ROOT.livr = ROOT.livr || {};
  const ex = ROOT.livr[p.t.id];
  ROOT.livr[p.t.id] = { p, st: ex?.st || {}, rcv: now(), route: null };
  flushSave(); return ROOT.livr[p.t.id];
}
const lvStops = L => L.p.s.map(a => ({ id: a[0], n: a[1], eta: a[2], h1: a[3], h2: a[4], nom: a[5], tel: a[6], adr: a[7], ville: a[8], info: a[9], lat: a[10], lng: a[11], it: a[12], cash: a[13] }));

function viewLivreur(){
  const L = UI.lv, T = L.p.t, sh = L.p.sh, stops = lvStops(L), st = id => lvSt(L, id).s;
  const done = stops.filter(s => st(s.id)).length, next = stops.find(s => !st(s.id));
  const pts = [{ lat: sh.la, lng: sh.lo }, ...stops.map(s => s)];
  return `<div class="card strong"><div class="row" style="justify-content:space-between;flex-wrap:wrap">
      <div><span class="tour-code big">${modeIco(T.m)} ${esc(T.c)}</span> <b>${fday(T.d)}</b><div class="muted">${esc(T.vn)}${T.l ? ' · 👥 ' + esc(T.l) : ''} · départ ${hmShow(T.dep)} · retour ${hmShow(T.ret)}</div></div>
      <div class="calc-row"><div class="calc-cell"><small>Livrés</small><b>${done}/${stops.length}</b></div><div class="calc-cell"><small>Distance</small><b>${fkm(T.km)}</b></div></div></div>
      <div class="btn-row" style="margin-top:8px"><a class="btn orange" href="${navAllUrl([...pts, { lat: sh.la, lng: sh.lo }], T.m)}" target="_blank" rel="noopener">🧭 Toute la tournée dans le GPS</a>
        ${sh.te ? `<a class="btn ghost" href="tel:${telLink(sh.te)}">📞 Boutique</a>` : ''}</div>
      ${T.m === 'velo' ? '<p class="muted small">🚲 Itinéraire « sûr » : pistes cyclables et rues calmes privilégiées. Casque, gilet, et pied à terre sur les trottoirs.</p>' : ''}</div>
    <div id="map" class="map"></div><p class="muted small" id="route-info"></p>
    <div class="card"><div class="field">Mon GPS<div class="chips">${Object.entries(GPS).map(([k, l]) => `<button class="chip ${gpsOf(T.m) === k ? 'on' : ''}" data-action="lvGps" data-v="${k}">${l}</button>`).join('')}
      <button class="chip ${localStorage.getItem(KEY + '_autogps') === '1' ? 'on' : ''}" data-action="lvAuto">⚡ Ouvrir le GPS vers l'arrêt suivant après « Livré »</button></div></div>
      ${T.m === 'velo' && gpsOf(T.m) === 'waze' ? '<p class="warn-txt small">Waze calcule des trajets en voiture : à vélo, Google Maps ou Plans proposent des itinéraires cyclables.</p>' : ''}</div>
    ${ROOT.tours[T.id] && !ROOT.tours[T.id].sent ? '<button class="btn orange" style="width:100%;font-size:20px;margin-bottom:10px" data-action="lvDepart">🚀 On part ! (la boutique voit la tournée « En livraison »)</button>' : ''}
    ${next ? `<div class="card next"><b>➡️ Prochain : bouquet n° ${next.n}</b> · ${esc(next.nom)} · ${hmShow(next.eta)}
      <a class="btn orange" style="width:100%;margin-top:8px;font-size:20px" href="${gpsUrl(next, T.m, next.n > 1 ? stops[next.n - 2] : { lat: sh.la, lng: sh.lo })}" target="_blank" rel="noopener">${GPS[gpsOf(T.m)]} → n° ${next.n} ${esc(next.nom)}</a></div>` : '<div class="card next done">🏁 Tournée terminée ! Montrez le QR de retour à la boutique.</div>'}
    ${stops.map(s => { const v = st(s.id), prev = s.n > 1 ? stops[s.n - 2] : { lat: sh.la, lng: sh.lo };
      return `<div class="card stop ${v ? 'done-' + v : ''} ${next && next.id === s.id ? 'is-next' : ''}"><div class="row" style="align-items:flex-start">
        <div class="bq-big">${s.n}<small>${esc(T.c)}</small></div>
        <div class="grow"><div class="row" style="justify-content:space-between;flex-wrap:wrap"><b style="font-size:21px">${esc(s.nom)}</b><span class="pill strong">🕘 ${hmShow(s.eta)} ${s.h1 ? `<small>(${hmShow(s.h1)}–${hmShow(s.h2)})</small>` : ''}</span></div>
          <div>${esc(s.adr)}, ${esc(s.ville)}</div>${s.info ? `<div class="muted">ℹ️ ${esc(s.info)}</div>` : ''}
          <div>${esc(s.it)}${s.cash ? ` · <b class="warn-txt">💶 À encaisser : ${eur(s.cash)}</b>` : ''}</div>
          <div class="btn-row" style="margin-top:8px">${s.tel ? `<a class="btn small" href="tel:${telLink(s.tel)}">📞 ${esc(fmtTel(s.tel))}</a>` : ''}
            <a class="btn small" href="${wazeUrl(s)}" target="_blank" rel="noopener">🚗 Waze</a><a class="btn small ghost" href="${navUrl(s, T.m, prev)}" target="_blank" rel="noopener">🗺️ Maps</a></div>
          <div class="btn-row" style="margin-top:8px">${v ? `<span class="tag ${v === 'livre' ? 'ok' : 'abs'}" style="font-size:16px">${v === 'livre' ? '✅ Livré' : '🔔 Absent'} à ${m2hm(new Date(lvSt(L, s.id).at).getHours() * 60 + new Date(lvSt(L, s.id).at).getMinutes())}</span><button class="btn small ghost" data-action="lvSet" data-id="${s.id}" data-v="">↩︎ Annuler</button>`
            : `<button class="btn green" data-action="lvSet" data-id="${s.id}" data-v="livre">✅ Livré</button><button class="btn" data-action="lvSet" data-id="${s.id}" data-v="absent">🔔 Absent</button>`}</div></div></div></div>`; }).join('')}
    <div class="btn-row" style="margin:12px 0 40px"><button class="btn primary" data-action="lvReturn">📤 QR de retour pour la boutique</button></div>`;
}
async function paintLivMap(){
  const L = UI.lv, T = L.p.t, sh = L.p.sh, stops = lvStops(L), el = $('#map'); if (!el) return;
  const pts = [{ lat: sh.la, lng: sh.lo }, ...stops, { lat: sh.la, lng: sh.lo }], veh = { mode: T.m, critere: T.cr, vitesse: T.m === 'velo' ? 15 : 28 };
  let r = L.route;
  if (!r && online()) { try { r = await fetchRoute(pts, veh); L.route = r; save(); } catch (e) { console.warn(e); } }
  if (!r) r = straightRoute(pts, veh);
  if (UI.view !== 'livreur') return;
  drawMap(el, stops.map(s => ({ lat: s.lat, lng: s.lng, n: s.n, done: !!lvSt(L, s.id).s, pop: `<b>${s.n}. ${esc(s.nom)}</b><br>${hmShow(s.eta)}` })), r.legs.map(legLine), T.m);
  const info = $('#route-info'); if (info) info.textContent = r.via === 'valhalla' ? `Itinéraire : ${fkm(r.km)}, ${fmin(r.min)} de trajet.` : 'Tracé à vol d\'oiseau (pas de réseau) : utilisez « Y aller » pour le GPS.';
}
const returnPacket = L => ({ k: 'R', tid: L.p.t.id, c: L.p.t.c, st: Object.fromEntries(Object.entries(L.st).filter(([, v]) => v.s).map(([id, v]) => [id, [v.s, v.at]])) });

/* Côté boutique : application du QR de retour */
function applyReturn(p){
  let n = 0;
  Object.entries(p.st || {}).forEach(([id, [s, at]]) => { const o = ROOT.orders[id]; if (!o) return; if ((o.liv?.at || 0) < at) { o.liv = { st: s, at }; o.at = Math.max(o.at || 0, at); n++; } });
  flushSave(); return n;
}
