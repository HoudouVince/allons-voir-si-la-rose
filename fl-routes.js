/* =====================================================================
   ADRESSES ET ITINÉRAIRES
   - Géocodage : Base Adresse Nationale (IGN Géoplateforme), gratuit, sans clé.
   - Itinéraires : Valhalla (OpenStreetMap) avec un profil par mode et par critère :
       vélo « sûr »   → pistes et rues calmes privilégiées (use_roads 0, rues partagées)
       vélo « rapide » / « court », voiture « rapide » / « court » / « sûr » (évite les voies rapides)
   - Hors connexion : distances à vol d'oiseau × facteur de détour, vitesse du véhicule.
   - Construction des tournées : capacité de chaque véhicule (emplacements), rayon (5 km vélo,
     15 km voiture), créneaux horaires, retours à la boutique pour recharger.
   ===================================================================== */
'use strict';

const CRITERES = {
  velo: [['sur', '🛡️ Le plus sûr (pistes, rues calmes)'], ['rapide', '⚡ Le plus rapide'], ['court', '📏 Le plus court']],
  voiture: [['rapide', '⚡ Le plus rapide'], ['court', '📏 Le plus court'], ['sur', '🛡️ Le plus sûr (évite rocade et voies rapides)']],
};
const critLabel = (mode, c) => (CRITERES[mode] || []).find(x => x[0] === c)?.[1] || c;
const modeIco = m => m === 'velo' ? '🚲' : '🚗';
const modeName = m => m === 'velo' ? 'Vélo' : 'Voiture';
const vehicle = id => ROOT.vehicles.find(v => v.id === id);

function costing(veh){
  const c = veh.critere || 'rapide';
  if (veh.mode === 'velo') {
    const o = { bicycle_type: 'Hybrid', cycling_speed: +veh.vitesse || 15, use_hills: 0.3, avoid_bad_surfaces: 0.3 };
    if (c === 'sur') Object.assign(o, { use_roads: 0, use_living_streets: 0.9, avoid_bad_surfaces: 0.5 });
    if (c === 'rapide') Object.assign(o, { use_roads: 0.6 });
    if (c === 'court') Object.assign(o, { use_roads: 0.5, shortest: true });
    return { costing: 'bicycle', costing_options: { bicycle: o } };
  }
  const o = {};
  if (c === 'court') o.shortest = true;
  if (c === 'sur') Object.assign(o, { use_highways: 0, use_tolls: 0, use_living_streets: 0.2 });
  return { costing: 'auto', costing_options: { auto: o } };
}
const online = () => navigator.onLine !== false && ST().online !== false;
async function fetchJSON(url, ms = 12000){
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(url, { signal: ctl.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); }
  finally { clearTimeout(t); }
}
const valhalla = (svc, body) => fetchJSON(`${CFG.router}/${svc}?json=${encodeURIComponent(JSON.stringify(body))}`);

/* ---------- Géocodage ---------- */
async function geocode(q, limit = 5){
  if (!q || q.trim().length < 4) return [];
  const s = SHOP();
  const url = `${CFG.geocoder}?q=${encodeURIComponent(q)}&limit=${limit}&index=address&lat=${s.lat}&lon=${s.lng}`;
  const j = await fetchJSON(url, 8000);
  return (j.features || []).map(f => ({ label: f.properties.label, adr: f.properties.name, cp: f.properties.postcode, ville: f.properties.city,
    lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], score: f.properties.score }));
}

/* ---------- Matrice des temps / distances ---------- */
async function matrix(points, veh){
  const n = points.length, sp = +veh.vitesse || (veh.mode === 'velo' ? 15 : 28), det = +ST().detour || 1.35;
  const fallback = () => { const dist = points.map(a => points.map(b => haversine(a, b) * det));
    return { dist, time: dist.map(r => r.map(d => d / sp * 60)), via: 'oiseau' }; };
  if (!online() || n < 2 || n > 50) return fallback();
  try {
    const locs = points.map(p => ({ lat: +p.lat.toFixed(6), lon: +p.lng.toFixed(6) }));
    const j = await valhalla('sources_to_targets', { sources: locs, targets: locs, ...costing(veh), units: 'kilometers' });
    const m = j.sources_to_targets, k = veh.mode === 'voiture' ? 1.2 : 1;   // voiture : +20 % pour la circulation en ville
    const dist = m.map(r => r.map(c => c.distance ?? NaN)), time = m.map(r => r.map(c => (c.time ?? NaN) / 60 * k));
    if (dist.flat().some(isNaN)) { const fb = fallback(); dist.forEach((r, i) => r.forEach((d, j) => { if (isNaN(d)) { dist[i][j] = fb.dist[i][j]; time[i][j] = fb.time[i][j]; } })); }
    return { dist, time, via: 'valhalla' };
  } catch (e) { console.warn('Matrice hors ligne', e); return fallback(); }
}

/* ---------- Itinéraire détaillé d'une tournée (tracé + instructions) ---------- */
function decodePolyline(str, prec = 6){
  let idx = 0, lat = 0, lng = 0; const out = [], f = Math.pow(10, prec);
  while (idx < str.length) {
    let b, shift = 0, res = 0; do { b = str.charCodeAt(idx++) - 63; res |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20); lat += (res & 1) ? ~(res >> 1) : (res >> 1);
    shift = 0; res = 0; do { b = str.charCodeAt(idx++) - 63; res |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20); lng += (res & 1) ? ~(res >> 1) : (res >> 1);
    out.push([lat / f, lng / f]);
  }
  return out;
}
async function fetchRoute(pts, veh){
  const locs = pts.map(p => ({ lat: +p.lat.toFixed(6), lon: +p.lng.toFixed(6), type: 'break' }));
  const j = await valhalla('route', { locations: locs, ...costing(veh), directions_options: { language: 'fr-FR', units: 'kilometers' } });
  const k = veh.mode === 'voiture' ? 1.2 : 1;
  return { via: 'valhalla', km: j.trip.summary.length, min: j.trip.summary.time / 60 * k,
    legs: j.trip.legs.map(l => ({ shape: l.shape, km: l.summary.length, min: l.summary.time / 60 * k,
      steps: (l.maneuvers || []).map(m => [m.instruction, m.length]).filter(s => s[0]) })) };
}
function straightRoute(pts, veh){
  const det = +ST().detour || 1.35, sp = +veh.vitesse || 15;
  const legs = pts.slice(1).map((p, i) => { const km = haversine(pts[i], p) * det; return { km, min: km / sp * 60, line: [[pts[i].lat, pts[i].lng], [p.lat, p.lng]] }; });
  return { via: 'oiseau', km: legs.reduce((s, l) => s + l.km, 0), min: legs.reduce((s, l) => s + l.min, 0), legs };
}
const legLine = l => l.line || (l.shape ? decodePolyline(l.shape) : []);

/* Liens de navigation GPS (application du téléphone du livreur) */
function navUrl(p, mode, from){
  const tm = mode === 'velo' ? 'bicycling' : 'driving';
  return `https://www.google.com/maps/dir/?api=1${from ? `&origin=${from.lat},${from.lng}` : ''}&destination=${p.lat},${p.lng}&travelmode=${tm}`;
}
function navAllUrl(pts, mode){
  const tm = mode === 'velo' ? 'bicycling' : 'driving', a = pts[0], b = pts[pts.length - 1], mid = pts.slice(1, -1).slice(0, 9);
  return `https://www.google.com/maps/dir/?api=1&origin=${a.lat},${a.lng}&destination=${b.lat},${b.lng}${mid.length ? '&waypoints=' + mid.map(p => `${p.lat},${p.lng}`).join('%7C') : ''}&travelmode=${tm}`;
}
const wazeUrl = p => `https://waze.com/ul?ll=${(+p.lat).toFixed(6)},${(+p.lng).toFixed(6)}&navigate=yes&zoom=17`;
const appleUrl = (p, mode) => `https://maps.apple.com/?daddr=${p.lat},${p.lng}&dirflg=${mode === 'velo' ? 'c' : 'd'}`;
/* GPS choisi par le livreur sur son téléphone (Waze par défaut en voiture) */
const GPS = { waze: '🚗 Waze', google: '🗺️ Google Maps', apple: '🍎 Plans' };
const gpsOf = mode => localStorage.getItem(KEY + '_gps_' + mode) || (mode === 'velo' ? 'google' : 'waze');
function gpsUrl(p, mode, from){ const g = gpsOf(mode); return g === 'waze' ? wazeUrl(p) : g === 'apple' ? appleUrl(p, mode) : navUrl(p, mode, from); }

/* =====================================================================
   CONSTRUCTION DES TOURNÉES
   ===================================================================== */
const orderLoad = o => (o.items || []).reduce((s, it) => s + (+(product(it.p)?.place ?? 1)) * (+it.q || 1), 0) || 1;
function eligible(o, veh){ const k = kmFromShop(o.dest); return k != null && k <= (+veh.rayon || 99) + 0.05; }

/* Horaires d'une tournée : départ, heure d'arrivée chez chaque destinataire, retour */
function schedule(seq, dep, M, wins, stopMin){
  let t = dep, prev = 0, late = 0, wait = 0; const eta = [];
  for (const i of seq) {
    t += M.time[prev][i];
    if (t < wins[i][0]) { wait += wins[i][0] - t; t = wins[i][0]; }
    eta.push(t); if (t > wins[i][1]) late += t - wins[i][1];
    t += stopMin; prev = i;
  }
  const ret = t + M.time[prev][0];
  let km = 0, p = 0; for (const i of seq) { km += M.dist[p][i]; p = i; } km += M.dist[p][0];
  return { eta, ret, late, wait, km };
}
/* Heure de départ conseillée : arriver au début du créneau du premier arrêt, sans partir avant « dispo » */
function bestDep(seq, avail, M, wins, stopMin){
  let dep = Math.max(avail, wins[seq[0]][0] - M.time[0][seq[0]]);
  /* on recule le départ si cela évite d'attendre devant une porte plus loin dans la tournée sans retard */
  const s = schedule(seq, dep, M, wins, stopMin);
  return { dep, ...s };
}
const cost = s => s.ret - s.dep + s.late * 20 + s.wait * 0.5 + s.km * 0.01;

function improve2opt(seq, avail, M, wins, stopMin){
  let best = bestDep(seq, avail, M, wins, stopMin), improved = true, loops = 0;
  while (improved && loops++ < 60) {
    improved = false;
    for (let i = 0; i < seq.length - 1; i++) for (let k = i + 1; k < seq.length; k++) {
      const cand = [...seq.slice(0, i), ...seq.slice(i, k + 1).reverse(), ...seq.slice(k + 1)];
      const s = bestDep(cand, avail, M, wins, stopMin);
      if (cost(s) < cost(best) - 0.01) { seq = cand; best = s; improved = true; }
    }
  }
  return { seq, s: best };
}

/* Construit les tournées d'une journée. opts.keep : tournées déjà parties (non modifiées) */
async function planDay(date, opts = {}){
  const stopMin = +ST().stopMin || 5, open = hm2m(SHOP().ouverture) || 540, close = hm2m(SHOP().fermeture) || 1140;
  const kept = Object.values(ROOT.tours).filter(t => t.date === date && t.sent);
  const keptIds = new Set(kept.flatMap(t => t.stops));
  const list = Object.values(ROOT.orders).filter(o => o.date === date && o.mode !== 'retrait' && !o.cancel && !keptIds.has(o.id) && !['livre'].includes(o.liv?.st));
  const noPos = list.filter(o => !hasPos(o.dest)), orders = list.filter(o => hasPos(o.dest));
  const vehs = ROOT.vehicles.filter(v => v.actif !== false);
  if (!vehs.length) throw new Error('Aucun véhicule actif : réglez-les dans ⚙️ Paramètres.');
  const startMin = date === today() ? Math.max(open, new Date().getHours() * 60 + new Date().getMinutes() + 10) : open;
  /* points : 0 = boutique, puis commandes */
  const pts = [SHOP(), ...orders.map(o => o.dest)];
  /* créneau déjà passé (commande en retard) : à livrer au plus vite, sans bloquer le regroupement */
  const endDay = Math.max(close, startMin + 120);
  const wins = [[0, 9999], ...orders.map(o => { let a = hm2m(o.h1) ?? open, b = hm2m(o.h2) ?? close; if (b < startMin + 15) { a = startMin; b = endDay; } return [a, b]; })];
  const loads = [0, ...orders.map(orderLoad)];
  const mats = {};
  for (const v of vehs) { const key = v.mode + '|' + v.critere + '|' + v.vitesse; if (!mats[key]) { opts.progress?.(`Calcul des trajets ${modeIco(v.mode)}…`); mats[key] = await matrix(pts, v); } v._M = mats[key]; }
  const avail = Object.fromEntries(vehs.map(v => [v.id, startMin]));
  /* commande hors de tous les rayons : confiée au véhicule qui va le plus loin, signalée */
  const far = vehs.reduce((a, b) => (+b.rayon > +a.rayon ? b : a));
  const elig = (i, v) => eligible(orders[i - 1], v) || (v === far && !vehs.some(w => eligible(orders[i - 1], w)));
  const U = new Set(orders.map((_, i) => i + 1));
  const tours = [];
  let guard = 0;
  while (U.size && guard++ < 200) {
    /* graine : le créneau qui finit le plus tôt, puis le plus loin */
    const seed = [...U].sort((a, b) => wins[a][1] - wins[b][1] || haversine(SHOP(), pts[b]) - haversine(SHOP(), pts[a]))[0];
    /* véhicule : le vélo d'abord s'il peut (plus sûr en ville, pas de stationnement), sinon celui qui arrive le plus tôt */
    const cands = vehs.filter(v => elig(seed, v) && (+v.cap || 1) >= Math.min(loads[seed], +v.cap || 1));
    if (!cands.length) { U.delete(seed); continue; }
    const arr = v => Math.max(avail[v.id], wins[seed][0] - v._M.time[0][seed]) + v._M.time[0][seed];
    cands.sort((a, b) => { const la = arr(a) > wins[seed][1], lb = arr(b) > wins[seed][1]; if (la !== lb) return la ? 1 : -1;
      if (a.mode !== b.mode && opts.pref !== 'voiture') return a.mode === 'velo' ? -1 : 1; return arr(a) - arr(b); });
    const v = cands[0], M = v._M, cap = +v.cap || 1;
    let seq = [seed], load = loads[seed]; U.delete(seed);
    /* insertion la moins coûteuse, tant que la capacité et les créneaux le permettent */
    for (;;) {
      let best = null;
      for (const c of U) {
        if (!elig(c, v) || load + loads[c] > cap) continue;
        const base = bestDep(seq, avail[v.id], M, wins, stopMin);
        for (let pos = 0; pos <= seq.length; pos++) {
          const cand = [...seq.slice(0, pos), c, ...seq.slice(pos)];
          const s = bestDep(cand, avail[v.id], M, wins, stopMin);
          if (s.late > base.late + 0.5 || s.wait > 30) continue;
          const add = cost(s) - cost(base);
          if (add > 35) continue;                           // trop de détour : ce sera une autre tournée
          if (!best || add < best.add) best = { c, cand, add };
        }
      }
      if (!best) break;
      seq = best.cand; load += loads[best.c]; U.delete(best.c);
    }
    const r = improve2opt(seq, avail[v.id], M, wins, stopMin);
    seq = r.seq; const s = r.s;
    avail[v.id] = s.ret + 10;                               // 10 min pour recharger
    tours.push({ veh: v.id, mode: v.mode, seq, s, load, via: M.via });
  }
  vehs.forEach(v => delete v._M);
  /* numérotation : V1, V2… pour les vélos, A1, A2… pour les voitures (dans l'ordre des départs) */
  tours.sort((a, b) => a.s.dep - b.s.dep);
  const cnt = { velo: kept.filter(t => t.mode === 'velo').length, voiture: kept.filter(t => t.mode === 'voiture').length };
  return { noPos, tours: tours.map(t => {
    const code = (t.mode === 'velo' ? 'V' : 'A') + (++cnt[t.mode]);
    return { id: 'T' + date.replace(/-/g, '').slice(2) + '-' + code + DEVID, code, date, veh: t.veh, mode: t.mode, at: now(),
      dep: m2hm(t.s.dep), ret: m2hm(t.s.ret), km: t.s.km, load: t.load, via: t.via, late: Math.round(t.s.late),
      stops: t.seq.map(i => orders[i - 1].id), eta: Object.fromEntries(t.seq.map((i, k) => [orders[i - 1].id, m2hm(t.s.eta[k])])) };
  }) };
}

/* Recalcule les horaires d'une tournée modifiée à la main (ordre changé, arrêt déplacé) */
async function retime(t){
  const v = vehicle(t.veh) || { mode: t.mode, vitesse: 15 }, stopMin = +ST().stopMin || 5, open = hm2m(SHOP().ouverture) || 540, close = hm2m(SHOP().fermeture) || 1140;
  const os = t.stops.map(id => ROOT.orders[id]).filter(o => o && hasPos(o.dest));
  t.stops = os.map(o => o.id);
  if (!os.length) return t;
  const pts = [SHOP(), ...os.map(o => o.dest)], M = await matrix(pts, v);
  const wins = [[0, 9999], ...os.map(o => [hm2m(o.h1) ?? open, hm2m(o.h2) ?? close])];
  const seq = os.map((_, i) => i + 1), avail = t.date === today() ? Math.max(open, new Date().getHours() * 60 + new Date().getMinutes()) : open;
  const dep = t.depFixed ? hm2m(t.dep) : bestDep(seq, avail, M, wins, stopMin).dep;
  const s = schedule(seq, dep, M, wins, stopMin);
  Object.assign(t, { dep: m2hm(dep), ret: m2hm(s.ret), km: s.km, late: Math.round(s.late), via: M.via, at: now(), load: os.reduce((a, o) => a + orderLoad(o), 0),
    eta: Object.fromEntries(os.map((o, k) => [o.id, m2hm(s.eta[k])])) });
  delete t.route; delete t.ok;
  return t;
}
