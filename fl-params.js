/* =====================================================================
   VOLET 3 — PARAMÉTRAGES (protégés par code) + DÉMONSTRATION
   ===================================================================== */
'use strict';

const PTABS = [['boutique', '🏪 Boutique'], ['vehicules', '🚲 Véhicules'], ['produits', '💐 Produits'], ['saisons', '🌸 Saisons'], ['creneaux', '🕘 Créneaux'], ['equipe', '👥 Équipe'], ['fidelite', '🎁 Fidélité & bon'], ['facturation', '🧾 Facturation'], ['sync', '🔄 Synchro'], ['donnees', '🛡️ Données & QR']];
const sin = (path, label, type = 'text', ph = '') => `<label class="field">${label}<input type="${type}" data-s="${path}" value="${esc(get(ROOT, path) ?? '')}" placeholder="${esc(ph)}"></label>`;

function viewParams(){
  const t = UI.ptab || 'boutique';
  return `<div class="filters">${PTABS.map(([k, l]) => `<button class="chip ${t === k ? 'on' : ''}" data-action="ptab" data-v="${k}">${l}</button>`).join('')}</div>${({ boutique: pBoutique, vehicules: pVehicules, produits: pProduits, saisons: pSaisons, creneaux: pCreneaux, equipe: pEquipe, fidelite: fidParamsHTML, facturation: pFacturation, sync: pSync, donnees: pDonnees })[t]()}`;
}
function pBoutique(){
  const s = SHOP();
  return `<div class="card strong"><h3>🏪 La boutique (point de départ des tournées)</h3>
    <div class="grid2">${sin('settings.shop.nom', 'Nom')}${sin('settings.shop.tel', 'Téléphone', 'tel')}</div>
    <label class="field">Adresse<div class="row"><input type="text" id="shop-adr" data-s="settings.shop.adresse" value="${esc(s.adresse)}" style="flex:1"><button class="btn small" data-action="geoShop">🔍 Localiser</button></div></label>
    <div id="geo-res"></div>
    <p class="muted small">📍 ${s.lat.toFixed(5)}, ${s.lng.toFixed(5)} ${s.approx ? '<b class="warn-txt">· position approchée : touchez 🔍 Localiser (connexion nécessaire)</b>' : ''}</p>
    <div class="grid2">${sin('settings.shop.ouverture', 'Ouverture', 'time')}${sin('settings.shop.fermeture', 'Fermeture', 'time')}</div>
    <div class="grid2">${sin('settings.stopMin', 'Temps par livraison (min)', 'number')}${sin('settings.detour', 'Facteur de détour hors connexion', 'number')}</div>
    <div class="form-row"><span>Calcul des itinéraires en ligne (OpenStreetMap)</span><div class="chips">${[['1', 'Oui'], ['0', 'Non (vol d\'oiseau)']].map(([v, l]) => `<button class="chip ${(ST().online !== false) === (v === '1') ? 'on' : ''}" data-action="setOnline" data-v="${v}">${l}</button>`).join('')}</div></div></div>`;
}
function pVehicules(){
  return `${ROOT.vehicles.map((v, i) => `<div class="card ${v.actif === false ? 'off' : 'strong'}"><div class="row" style="justify-content:space-between"><h3>${modeIco(v.mode)} ${esc(v.nom)}</h3>
      <div class="chips"><button class="chip ${v.actif !== false ? 'on' : ''}" data-action="vehToggle" data-i="${i}">${v.actif !== false ? 'Disponible' : 'Indisponible'}</button><button class="btn small red" data-action="vehDel" data-i="${i}">🗑</button></div></div>
    <div class="grid2">${sin(`vehicles.${i}.nom`, 'Nom')}<div class="field">Mode<div class="chips">${['velo', 'voiture'].map(m => `<button class="chip ${v.mode === m ? 'on' : ''}" data-action="vehMode" data-i="${i}" data-v="${m}">${modeIco(m)} ${modeName(m)}</button>`).join('')}</div></div></div>
    <div class="field">Équipe<div class="chips">${[[1, '👤 Seul'], [2, '👥 En binôme']].map(([n, l]) => `<button class="chip ${(+v.equipe || 1) === n ? 'on' : ''}" data-action="vehTeam" data-i="${i}" data-v="${n}">${l}${n === 2 ? (v.mode === 'velo' ? ' (deux vélos)' : ' (un conducteur, un livreur)') : ''}</button>`).join('')}</div></div>
    <div class="grid3">${sin(`vehicles.${i}.cap`, (+v.equipe || 1) > 1 && v.mode === 'velo' ? 'Capacité des deux vélos (emplacements)' : 'Capacité (emplacements)', 'number')}${sin(`vehicles.${i}.rayon`, 'Rayon max (km)', 'number')}${sin(`vehicles.${i}.vitesse`, 'Vitesse moyenne (km/h)', 'number')}</div>
    <div class="field">Itinéraire<div class="chips">${CRITERES[v.mode].map(([c, l]) => `<button class="chip ${v.critere === c ? 'on' : ''}" data-action="vehCrit" data-i="${i}" data-v="${c}">${l}</button>`).join('')}</div></div></div>`).join('')}
    <div class="btn-row"><button class="btn" data-action="vehAdd" data-v="velo">➕ 🚲 Vélo</button><button class="btn" data-action="vehAdd" data-v="voiture">➕ 🚗 Voiture</button></div>
    <p class="muted small">Un « emplacement » = un bouquet rond. L'encombrement de chaque produit se règle dans 💐 Produits. Un véhicule peut faire plusieurs tournées dans la journée (retour à la boutique pour recharger). En binôme, choisissez les deux livreurs dans chaque tournée : l'un surveille vélos ou voiture pendant que l'autre livre.</p>`;
}
function pProduits(){
  return `<div class="card strong"><h3>💐 Catalogue</h3><div class="scroll-x"><table class="tbl"><tr><th>Icône</th><th>Produit</th><th>Emplacements</th><th>Prix TTC (€)</th><th>TVA %</th><th>Saisons</th><th></th></tr>
    ${ROOT.products.map((p, i) => `<tr><td><input class="tg-in" style="width:60px" data-s="products.${i}.ico" value="${esc(p.ico)}"></td><td><input data-s="products.${i}.nom" value="${esc(p.nom)}"></td>
      <td><input class="tg-in" type="number" data-s="products.${i}.place" value="${p.place}"></td><td><input class="tg-in" type="number" step="0.5" data-s="products.${i}.prix" value="${p.prix}"></td><td><input class="tg-in" type="number" step="0.1" data-s="products.${i}.tva" value="${p.tva ?? 10}" style="width:64px"></td>
      <td><div class="chips" style="flex-wrap:nowrap">${SAISONS.map(([z, l]) => `<button class="chip small-chip ${!p.s || !p.s.length || p.s.includes(z) ? 'on' : ''}" data-action="prodSeason" data-i="${i}" data-v="${z}" title="${l}">${l.split(' ')[0]}</button>`).join('')}<button class="chip small-chip ${p.off ? '' : 'on'}" data-action="prodToggle" data-i="${i}">${p.off ? 'Masqué' : 'Proposé'}</button></div></td>
      <td><button class="btn small red" data-action="prodDel" data-i="${i}">🗑</button></td></tr>`).join('')}</table></div>
    <button class="btn" data-action="prodAdd" style="margin-top:10px">➕ Produit</button></div>`;
}
function pSaisons(){
  const cur = ST().saison || 'auto', fl = flora();
  const row = (x, i) => `<div class="form-row ${x.off ? 'off' : ''}"><input data-s="flora.${i}.n" value="${esc(x.n)}" style="flex:1;min-width:140px">
      <div class="chips">${SAISONS.map(([z, l]) => `<button class="chip small-chip ${!x.s || !x.s.length || x.s.includes(z) ? 'on' : ''}" data-action="floraSeason" data-i="${i}" data-v="${z}">${l}</button>`).join('')}
      <button class="chip small-chip ${x.off ? '' : 'on'}" data-action="floraToggle" data-i="${i}">${x.off ? 'Pas en stock' : 'Disponible'}</button></div><button class="btn small red" data-action="floraDel" data-i="${i}">🗑</button></div>`;
  return `<div class="card strong"><h3>🌸 Saison proposée à la prise de commande</h3><div class="chips">${[['auto', '📅 Automatique (selon la date de livraison)'], ...SAISONS].map(([z, l]) => `<button class="chip ${cur === z ? 'on' : ''}" data-action="setSaison" data-v="${z}">${l}</button>`).join('')}</div>
      <p class="muted small">Le formulaire ne propose que les produits, fleurs et feuillages de la saison (bouton « Voir aussi hors saison » si besoin). Saison actuelle : <b>${SAISONS.find(z => z[0] === saisonFor(today()))[1]}</b>. Les types de bouquets se règlent dans 💐 Produits.</p></div>
    <div class="card"><h3>🌼 Fleurs</h3>${fl.map((x, i) => x.t === 'fleur' ? row(x, i) : '').join('')}<button class="btn small" data-action="floraAdd" data-v="fleur" style="margin-top:8px">➕ Fleur</button></div>
    <div class="card"><h3>🌿 Feuillages</h3>${fl.map((x, i) => x.t === 'feuillage' ? row(x, i) : '').join('')}<button class="btn small" data-action="floraAdd" data-v="feuillage" style="margin-top:8px">➕ Feuillage</button></div>
    <button class="btn ghost" data-action="floraReset">↺ Remettre la liste de base</button>`;
}
function pCreneaux(){
  return `<div class="card strong"><h3>🕘 Créneaux de livraison</h3>${ST().slots.map((s, i) => `<div class="grid3" style="align-items:end">${sin(`settings.slots.${i}.n`, 'Nom')}${sin(`settings.slots.${i}.h1`, 'Début', 'time')}<div class="row">${sin(`settings.slots.${i}.h2`, 'Fin', 'time')}<button class="btn small red" data-action="slotDel" data-i="${i}">🗑</button></div></div>`).join('')}
    <button class="btn" data-action="slotAdd" style="margin-top:10px">➕ Créneau</button></div>`;
}
function pEquipe(){
  return `<div class="card strong"><h3>👥 Équipe</h3>${ROOT.staff.map((s, i) => `<div class="form-row"><input data-s="staff.${i}.nom" value="${esc(s.nom)}" style="flex:1;min-width:140px">
      <div class="chips">${ROLES.map(([r, l]) => `<button class="chip small-chip ${hasRole(s, r) ? 'on' : ''}" data-action="staffRole" data-i="${i}" data-v="${r}">${l}</button>`).join('')}</div><button class="btn small red" data-action="staffDel" data-i="${i}">🗑</button></div>`).join('') || '<p class="muted">Personne pour l\'instant.</p>'}
    <button class="btn" data-action="staffAdd" style="margin-top:10px">➕ Personne</button>
    <p class="muted small">Sur chaque appareil, choisissez « Je suis… » sur l'accueil : les commandes prises sont signées et seules les personnes « Livraison » sont proposées pour les tournées (binômes). Une personne peut avoir plusieurs rôles.</p></div>`;
}
function pDonnees(){
  const n = Object.keys(ROOT.orders).length, demo = Object.values(ROOT.orders).some(o => o.demo);
  return `<div class="card strong"><h3>📲 Configurer un autre appareil</h3><p>Sur la tablette ou le téléphone d'un collègue : installer l'appli, puis 📷 scanner ce QR (boutique, véhicules, produits, créneaux, équipe).</p>
      <div id="qr-k"></div></div>
    <div class="card"><h3>🌐 Adresse publique de l'appli</h3>${sin('settings.publicUrl', 'Adresse (GitHub Pages ou La Forge)', 'url', 'https://…/fleuriste/')}<p class="muted small">Utilisée par tous les QR codes (installation, tournées).</p></div>
    <div class="card strong"><h3>🛡️ Sécurité des données</h3>
      <p>${ROOT.persist ? '✅ Stockage protégé par le navigateur' : '⚠️ Stockage non protégé : installez l\'appli sur l\'écran d\'accueil'} · ${isInstalled() ? '✅ appli installée' : '⚠️ appli non installée'} · ${window.idbOK ? '✅ double enregistrement (base + mémoire)' : '⚠️ base indisponible'}</p>
      <p class="muted">${n} commande(s), ${Object.keys(ROOT.tours).length} tournée(s), ${Object.keys(ROOT.clients || {}).length} carte(s) fidélité sur cet appareil. Tout reste sur l'appareil : rien n'est envoyé sur internet.</p>
      <h4>💾 Sauvegarde chiffrée</h4><p class="muted small">${ROOT.lastBackup ? 'Dernière : ' + new Date(ROOT.lastBackup).toLocaleString('fr-FR') : 'Jamais faite'}. Fichier <b>.rose</b> illisible sans le mot de passe : à copier sur une clé USB ou un 2e appareil, au moins chaque soir (et toutes les 2 h en période de fête).</p>
      <div class="btn-row"><button class="btn primary" data-action="backup">💾 Sauvegarder maintenant</button><label class="btn">📂 Restaurer un fichier<input type="file" accept=".rose,.json,application/json,application/octet-stream" hidden data-action-change="restore"></label>
        ${ST().bkPass ? '<button class="btn ghost" data-action="changePass">🔑 Changer le mot de passe</button>' : ''}<button class="btn" data-action="exportCSV">📊 Export tableur (CSV)</button></div>
      <h4>📸 Points de restauration automatiques</h4><p class="muted small">Toutes les 30 min, les 60 derniers sont gardés sur l'appareil. En cas d'erreur (commande effacée, mauvaise manipulation), on revient en arrière.</p>
      <button class="btn small" data-action="snapNow">📸 Créer un point maintenant</button><div id="snaps" style="margin-top:8px"></div></div>
    ${journalHTML()}
    <div class="card"><h3>🎬 Démonstration</h3><p class="muted">16 commandes fictives dans Rennes et alentours (demain et après-demain), une équipe de 5 personnes.</p>
      <div class="btn-row"><button class="btn" data-action="demoLoad">🎬 Charger l'exemple</button><button class="btn" data-action="bikeTest">🚲 8 commandes de test à vélo (Rennes)</button>${demo ? '<button class="btn ghost" data-action="demoClear">🧹 Retirer l\'exemple</button>' : ''}</div></div>
    <div class="card"><h3>🔒 Code et nettoyage</h3><div class="btn-row"><button class="btn" data-action="setPin">🔑 Changer le code</button><button class="btn" data-action="purge">🧹 Supprimer les commandes de plus de 30 jours</button>
      <button class="btn red" data-action="resetAll">⚠️ Tout effacer</button></div></div>`;
}
const configPacket = () => ({ k: 'K', s: { ...ROOT.settings }, v: ROOT.vehicles, p: ROOT.products, e: ROOT.staff, f: flora(), pin: ROOT.pin });

/* ---------- Démonstration ---------- */
const afterTomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 2); return isoDay(d); };
const PRENOMS = ['Anne', 'Jean', 'Sophie', '', 'Marc', 'Fatou', '', 'Hélène', 'Pierre', 'Morgane', '', 'Nolwenn', 'Thomas', 'Gaëlle', '', 'Lucie'];
const DEMO_PLACES = [
  ['Le Goff', '8 rue Saint-Michel', '35000', 'Rennes', 48.1139, -1.6805], ['Rault', '3 place Hoche', '35000', 'Rennes', 48.1150, -1.6762],
  ['Bernard', '27 boulevard de la Liberté', '35000', 'Rennes', 48.1068, -1.6800], ['Clinique Saint-Laurent (ch. 214)', '320 avenue Général Patton', '35700', 'Rennes', 48.1290, -1.6460],
  ['Hamon', '12 rue de Fougères', '35700', 'Rennes', 48.1205, -1.6640], ['Diallo', '45 avenue Aristide Briand', '35000', 'Rennes', 48.1120, -1.6600],
  ['Cabinet Lemoine', '2 rue de Châtillon', '35000', 'Rennes', 48.0999, -1.6713], ['Pichon', '10 boulevard de Vitré', '35700', 'Rennes', 48.1180, -1.6555],
  ['Tanguy', '6 rue de Lorient', '35000', 'Rennes', 48.1110, -1.7080], ['Morvan', '18 avenue des Pays-Bas', '35200', 'Rennes', 48.0880, -1.6600],
  ['Mairie de Cesson (accueil)', '1 esplanade de l\'Hôtel de Ville', '35510', 'Cesson-Sévigné', 48.1210, -1.6030], ['Gicquel', '5 rue de la Mairie', '35760', 'Saint-Grégoire', 48.1515, -1.6860],
  ['Collin', '14 avenue Alphonse Legault', '35170', 'Bruz', 48.0250, -1.7460], ['Le Bihan', '9 rue de Rennes', '35740', 'Pacé', 48.1480, -1.7740],
  ['Restaurant L\'Hortensia', '22 rue du Mail', '35135', 'Chantepie', 48.0880, -1.6160], ['Renaud', '3 rue de la Pommeraie', '35830', 'Betton', 48.1820, -1.6420],
];
function loadDemo(){
  if (!ROOT.staff.length) ROOT.staff = [{ id: 'e1', nom: 'Camille', roles: ['vente', 'encaissement'] }, { id: 'e2', nom: 'Louis', roles: ['confection'] }, { id: 'e3', nom: 'Inès', roles: ['livraison'] }, { id: 'e4', nom: 'Hugo', roles: ['livraison', 'confection'] }, { id: 'e5', nom: 'Manon', roles: ['livraison', 'vente'] }];
  const prods = ['bq', 'cp', 'ct', 'pl', 'ch', 'bq', 'cp', 'dl'], slots = ST().slots, descs = ['Roses rouges et eucalyptus', 'Tons pastel, pivoines', 'Champêtre, fleurs de saison', 'Orchidée blanche', 'Blanc et vert, sobre', 'Renoncules et anémones', ''];
  DEMO_PLACES.forEach((p, i) => {
    const o = newOrder(), day = i < 11 ? tomorrow() : afterTomorrow(), s = slots[i % slots.length] || slots[0];
    Object.assign(o, { date: day, slot: s.n, h1: s.h1, h2: s.h2, demo: 1, by: 'e1', prix: 0, paye: i % 4 === 3 ? 'À la livraison' : 'Oui',
      dest: { prenom: PRENOMS[i % PRENOMS.length], nom: p[0], tel: '06 00 00 ' + pad(10 + i) + ' ' + pad(20 + i), adr: p[1], cp: p[2], ville: p[3], lat: p[4], lng: p[5],
        bat: i % 4 === 1 ? 'B' : '', etage: i % 3 === 0 ? (i % 5) + 'e' : '', code: i % 3 === 0 ? (1000 + i * 37) + 'A' : '', info: i % 5 === 2 ? 'Sonner chez la gardienne si absent' : '' },
      cli: { prenom: ['Paul', 'Claire', '', 'Yann'][i % 4], nom: ['Martin', 'Durand', 'Ouest Conseil', 'Le Roux'][i % 4], tel: '06 00 00 99 ' + pad(i) },
      items: [{ p: prods[i % prods.length], q: 1 }].concat(i % 5 === 0 ? [{ p: 'rs', q: 3 }] : []), desc: descs[i % descs.length], carte: i % 2 ? 'Joyeux anniversaire !' : '',
      couleurs: [['Rouge'], ['Pastel', 'Rose'], ['Blanc et vert'], ['Vif'], ['Blanc'], ['Rose', 'Violet']][i % 6], fleurs: [['Roses'], ['Renoncules'], ['Amaryllis'], ['Orchidée'], ['Tulipes', 'Anémones'], ['Hellébores']][i % 6], feuillages: [['Eucalyptus'], [], ['Houx'], [], ['Pittosporum'], ['Branches de sapin']][i % 6],
      prep: { st: i % 3 === 0 ? 'pret' : i % 3 === 1 ? 'encours' : 'afaire', at: now() } });
    if (i === 6) { o.slot = 'precis'; o.h1 = '11:30'; o.h2 = '11:45'; }
    o.budget = [40, 50, 60, 35, 80, 30][i % 6]; o.prix = o.budget;
    o.at = now(); ROOT.orders[o.id] = o;
  });
  const r = newOrder(); Object.assign(r, { date: tomorrow(), mode: 'retrait', demo: 1, slot: 'Midi', h1: '12:00', h2: '14:00', cli: { prenom: 'Erwan', nom: 'Lefeuvre', tel: '06 00 00 77 01' }, dest: { prenom: 'Erwan', nom: 'Lefeuvre', tel: '', adr: '', cp: '', ville: '', info: '' }, items: [{ p: 'bq', q: 1 }], couleurs: ['Rouge'], fleurs: ['Roses'], budget: 60, prix: 60, at: now() });
  ROOT.orders[r.id] = r;
  flushSave();
}
function clearDemo(){
  Object.values(ROOT.orders).filter(o => o.demo).forEach(o => delete ROOT.orders[o.id]);
  Object.values(ROOT.tours).forEach(t => { t.stops = t.stops.filter(id => ROOT.orders[id]); if (!t.stops.length) delete ROOT.tours[t.id]; });
  flushSave();
}

/* ---------- Jeu de test : 8 livraisons à vélo dans Rennes (moins de 5 km) ---------- */
const BIKE_TEST = [
  ['Gare de Rennes (accueil)', '19 place de la Gare', '35000', 48.1036, -1.6724, 'Matin', 'bq'],
  ['Les Champs Libres (accueil)', '10 cours des Alliés', '35000', 48.1057, -1.6747, 'Matin', 'ch'],
  ['Hôtel de Ville (accueil)', 'Place de la Mairie', '35000', 48.1115, -1.6797, 'Matin', 'cp'],
  ['Halles des Lices', 'Place des Lices', '35000', 48.1124, -1.6827, 'Midi', 'rs'],
  ['Parc du Thabor (entrée Saint-Melaine)', 'Place Saint-Melaine', '35000', 48.1146, -1.6728, 'Après-midi', 'bq'],
  ['Hôpital Sud (accueil)', '16 boulevard de Bulgarie', '35200', 48.0846, -1.6748, 'Après-midi', 'pl'],
  ['Le Triangle (accueil)', 'Boulevard de Yougoslavie', '35200', 48.0862, -1.6590, 'Après-midi', 'ch'],
  ['Centre commercial Alma (accueil)', '5 rue du Bosphore', '35200', 48.0833, -1.6800, 'Fin de journée', 'bq'],
];
function loadBikeTest(){
  BIKE_TEST.forEach((b, i) => {
    const o = newOrder(), s = ST().slots.find(x => x.n === b[5]) || ST().slots[0];
    Object.assign(o, { date: tomorrow(), slot: s.n, h1: s.h1, h2: s.h2, demo: 1, by: UI.me || '', paye: 'Oui',
      dest: { prenom: 'Test', nom: `${i + 1} · ${b[0]}`, tel: '06 00 00 00 ' + pad(i + 1), adr: b[1], cp: b[2], ville: 'Rennes', lat: b[3], lng: b[4], bat: '', etage: '', code: '', info: 'Commande de test : ne pas livrer' },
      cli: { prenom: 'Client', nom: 'Test ' + (i + 1), tel: '06 00 00 01 ' + pad(i + 1) }, items: [{ p: b[6], q: b[6] === 'rs' ? 5 : 1 }], couleurs: ['Rouge'], fleurs: [], feuillages: [], desc: 'Test vélo', carte: '', budget: '', at: now() });
    o.prix = o.items.reduce((t, it) => t + (+(product(it.p)?.prix) || 0) * it.q, 0); ROOT.orders[o.id] = o;
  });
  logEv('🚲 8 commandes de test à vélo'); flushSave();
}
