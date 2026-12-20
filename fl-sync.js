/* =====================================================================
   SYNCHRONISATION AUTOMATIQUE CHIFFRÉE ENTRE LES APPAREILS
   - Chaque commande, tournée, carte, abonnement, compte pro, facture est
     chiffrée SUR L'APPAREIL (AES-GCM 256) avant de partir.
   - Le relais (base Supabase gratuite, hébergée en Europe) ne stocke que
     des données illisibles ; la clé (le « code du magasin ») ne quitte
     jamais les appareils : elle passe d'un appareil à l'autre par le QR
     de configuration.
   - Le relais garde le dernier état de chaque élément : un nouvel appareil
     reçoit tout d'un coup.
   - Entre onglets d'un même appareil : mise à jour instantanée.
   ===================================================================== */
'use strict';

const SYNC = () => ST().sync || (ST().sync = { on: false, url: '', key: '', code: '' });
const SKEY = KEY + '_sync';
let SS = (() => { try { return JSON.parse(localStorage.getItem(SKEY)) || null; } catch (e) { return null; } })() || { h: {}, at: {}, pend: {}, seq: 0, grp: '' };
const saveSS = () => { try { localStorage.setItem(SKEY, JSON.stringify(SS)); } catch (e) {} };
const SYNC_ST = { ok: 0, err: '', busy: false, last: 0, recv: 0 };
let syncCK = null, syncGrp = '', pushT = null, pollT = null, applying = false;

const syncReady = () => { const s = SYNC(); return s.on && s.url && s.key && s.code && window.crypto?.subtle; };
const fnv = str => { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36) + str.length.toString(36); };
const newSyncCode = () => { const u = crypto.getRandomValues(new Uint8Array(20)); return Array.from(u, b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('').replace(/(.{5})(?=.)/g, '$1-'); };

/* clé de chiffrement et identifiant de groupe, tirés du code du magasin */
async function syncKeys(){
  const code = SYNC().code.replace(/[\s-]/g, '').toUpperCase();
  if (syncCK && syncCK.code === code) return syncCK;
  const enc = new TextEncoder(), base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: enc.encode('allons-voir-si-la-rose/sync/v1'), iterations: 200000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const g = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('groupe:' + code)));
  syncGrp = Array.from(g.slice(0, 16), b => b.toString(16).padStart(2, '0')).join('');
  if (SS.grp !== syncGrp) { SS = { h: {}, at: {}, pend: {}, seq: 0, grp: syncGrp }; saveSS(); }
  return (syncCK = { code, key });
}
async function sealRow(k, obj){
  const { key } = await syncKeys(), z = await zip(obj), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(syncGrp + '|' + k) }, key, z.u8));
  return (z.z ? 'z' : 'j') + b64u(iv) + '.' + b64u(ct);
}
async function openRow(k, v){
  const { key } = await syncKeys(), [a, b] = v.slice(1).split('.');
  const pt = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64u(a), additionalData: new TextEncoder().encode(syncGrp + '|' + k) }, key, unb64u(b)));
  return unzip(v[0] === 'z', pt);
}

/* ---------- Ce qui se synchronise ---------- */
function syncEntities(){
  const m = {};
  Object.values(ROOT.orders).forEach(o => { m['o:' + o.id] = o; });
  Object.values(ROOT.tours).forEach(t => { const c = { ...t }; delete c.route; m['t:' + t.id] = c; });
  Object.values(ROOT.clients || {}).forEach(c => { m['c:' + c.id] = c; });
  Object.values(ROOT.subs || {}).forEach(s => { m['s:' + s.id] = s; });
  Object.values(ROOT.comptes || {}).forEach(c => { m['p:' + c.id] = c; });
  Object.values(ROOT.invoices || {}).forEach(i => { m['i:' + i.num] = i; });
  const S = ST(); m['cfg'] = { vehicles: ROOT.vehicles, products: ROOT.products, staff: ROOT.staff, flora: ROOT.flora, pin: ROOT.pin,
    s: { shop: S.shop, slots: S.slots, fid: S.fid, fact: S.fact, stopMin: S.stopMin, detour: S.detour, saison: S.saison, autoBon: S.autoBon, publicUrl: S.publicUrl } };
  return m;
}
/* après chaque enregistrement : repérer ce qui a changé */
function syncAfterSave(){
  try { bc?.postMessage({ t: 'saved', dev: DEVID }); } catch (e) {}
  if (applying || !syncReady() || !SS.grp) return;
  const m = syncEntities(), t = now(); let n = 0;
  for (const k in m) { const h = fnv(JSON.stringify(m[k])); if (SS.h[k] !== h) { SS.h[k] = h; SS.at[k] = t; SS.pend[k] = 1; n++; } }
  for (const k in SS.h) if (!(k in m) && SS.h[k] !== 'DEL') { SS.h[k] = 'DEL'; SS.at[k] = t; SS.pend[k] = 1; n++; }
  if (n) { saveSS(); clearTimeout(pushT); pushT = setTimeout(syncPush, 700); }
}

/* ---------- Échanges avec le relais (API REST de Supabase) ---------- */
/* deux fonctions côté relais : rose_push (déposer) et rose_pull (relever) ; sans le n° de groupe, tiré du code, on ne peut rien lire */
async function relay(fn, body){
  const s = SYNC(), k = s.key.trim(), h = { apikey: k, 'Content-Type': 'application/json' }; if (/^eyJ/.test(k)) h.Authorization = 'Bearer ' + k;
  const r = await fetch(s.url.trim().replace(/\/+$/, '') + '/rest/v1/rpc/' + fn, { method: 'POST', headers: h, body: JSON.stringify(body) });
  if (!r.ok) throw new Error('Relais : ' + r.status + ' ' + (await r.text()).slice(0, 120));
  return r.status === 204 ? null : r.json();
}
async function syncPush(){
  if (!syncReady() || !navigator.onLine) return;
  await syncKeys(); const keys = Object.keys(SS.pend).slice(0, 40); if (!keys.length) return;
  const m = syncEntities(), rows = [];
  for (const k of keys) rows.push({ k, v: await sealRow(k, { d: k in m ? m[k] : null, at: SS.at[k] || now(), dev: DEVID }), dev: DEVID });
  try {
    await relay('rose_push', { g: syncGrp, rows });
    keys.forEach(k => delete SS.pend[k]); saveSS(); SYNC_ST.ok = now(); SYNC_ST.err = '';
    if (Object.keys(SS.pend).length) setTimeout(syncPush, 300);
  } catch (e) { SYNC_ST.err = e.message; console.warn('sync push', e); }
  syncBadge();
}
async function syncPull(){
  if (!syncReady() || !navigator.onLine || SYNC_ST.busy) return;
  SYNC_ST.busy = true;
  try {
    await syncKeys(); let got = 0, changed = 0, more = true;
    while (more) {
      const rows = (await relay('rose_pull', { g: syncGrp, after: SS.seq || 0 })) || []; got += rows.length; more = rows.length === 300;
      for (const row of rows) {
        SS.seq = Math.max(SS.seq || 0, +row.seq);
        if (row.dev === DEVID && SS.h[row.k]) continue;
        try { const p = await openRow(row.k, row.v); if (applyRemote(row.k, p)) changed++; } catch (e) { console.warn('sync: élément illisible', row.k, e); }
      }
    }
    saveSS(); SYNC_ST.ok = now(); SYNC_ST.err = '';
    if (changed) { applying = true; try { flushSave(); } finally { applying = false; } refreshSynced(changed); syncAfterSave(); }
  } catch (e) { SYNC_ST.err = e.message; console.warn('sync pull', e); }
  SYNC_ST.busy = false; syncBadge();
}

/* ---------- Fusion de ce qui arrive ---------- */
function applyRemote(k, p){
  const [type, ...rest] = k.split(':'), id = rest.join(':'), d = p.d, at = +p.at || 0;
  const localNewer = () => SS.at[k] && SS.at[k] > at && SS.pend[k];
  let done = false;
  if (type === 'o') {
    const loc = ROOT.orders[id];
    if (!d) { if (loc && !((loc.at || 0) > at)) { delete ROOT.orders[id]; done = true; } }
    else if (!loc) { ROOT.orders[id] = d; done = true; }
    else { const before = JSON.stringify(loc); mergeOrders([d]); done = JSON.stringify(ROOT.orders[id]) !== before; }
  } else if (type === 't') {
    const loc = ROOT.tours[id];
    if (!d) { if (loc && !((loc.at || 0) > at)) { delete ROOT.tours[id]; done = true; } }
    else if (!loc || (d.at || 0) > (loc.at || 0)) { const route = loc && JSON.stringify(loc.stops) === JSON.stringify(d.stops) ? loc.route : undefined; ROOT.tours[id] = { ...d, ...(route ? { route } : {}) }; done = true; }
  } else if (localNewer()) return false;
  else if (type === 'cfg') { if (d) { Object.assign(ROOT, { vehicles: d.vehicles, products: d.products, staff: d.staff, flora: d.flora || ROOT.flora, pin: d.pin || ROOT.pin }); Object.entries(d.s || {}).forEach(([a, v]) => { if (v !== undefined) ST()[a] = v; }); done = true; } }
  else { const coll = { c: clients(), s: subs(), p: comptes(), i: invoices() }[type]; if (!coll) return false;
    if (!d) { if (coll[id]) { delete coll[id]; done = true; } } else { coll[id] = d; done = true; } }
  if (done) { SS.at[k] = Math.max(SS.at[k] || 0, at); const m = syncEntities(); SS.h[k] = k in m ? fnv(JSON.stringify(m[k])) : 'DEL'; delete SS.pend[k]; }
  return done;
}
/* l'écran se met à jour, sauf si quelqu'un est en train de remplir un formulaire */
function refreshSynced(n){
  SYNC_ST.recv += n;
  if ($('#modal-root').innerHTML || ['order', 'scan'].includes(UI.view) || document.activeElement?.matches?.('input,textarea')) { toast(`🔄 ${n} mise(s) à jour reçue(s)`); return; }
  if (UI.view === 'tour' && UI.t && !ROOT.tours[UI.t.id]) return go('tours');
  const y = window.scrollY; render(); window.scrollTo(0, y);
}

/* ---------- Rythme : toutes les 5 s quand l'appli est affichée, 60 s sinon ---------- */
function syncLoop(){ clearTimeout(pollT); if (!syncReady()) return syncBadge();
  syncPull().finally(() => { if (Object.keys(SS.pend).length) syncPush(); pollT = setTimeout(syncLoop, document.hidden ? 60000 : 5000); }); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncLoop(); });
window.addEventListener('online', () => syncLoop());
async function syncStart(){ if (!syncReady()) return syncBadge(); await syncKeys();
  /* appareil qui rejoint le groupe : on relève d'abord tout, pour ne pas écraser les réglages des autres avec ceux d'un appareil neuf */
  if (!SS.seq) { applying = true; try { await syncPull(); } finally { applying = false; } }
  syncAfterSave(); syncLoop(); }

/* ---------- Plusieurs onglets ouverts sur le même appareil ---------- */
const bc = window.BroadcastChannel ? new BroadcastChannel(KEY) : null;
if (bc) bc.onmessage = e => { if (e.data?.t !== 'saved') return; const r = load(); if ((r.savedAt || 0) <= (ROOT.savedAt || 0)) return; ROOT = r; refreshSynced(1); };

/* ---------- Pastille d'état (bas de l'écran) ---------- */
function syncBadge(){
  const el = $('#app-version'); if (!el) return;
  const s = SYNC(), pend = Object.keys(SS.pend).length;
  const st = !s.on ? 'données sur cet appareil' : !navigator.onLine ? `🟠 hors ligne${pend ? ' · ' + pend + ' en attente' : ''}` : SYNC_ST.err ? '🔴 synchro en erreur' : SYNC_ST.ok ? `🟢 synchro ${new Date(SYNC_ST.ok).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}${pend ? ' · ' + pend + ' en attente' : ''}` : '🟠 synchro…';
  el.textContent = 'v' + CFG.version + ' · ' + st;
  const p = $('#sync-state'); if (p) p.innerHTML = syncStateHTML();
}
const syncStateHTML = () => { const s = SYNC(); return !s.on ? '⚪ Synchro arrêtée' : SYNC_ST.err ? `🔴 ${esc(SYNC_ST.err)}` : SYNC_ST.ok ? `🟢 Dernier échange : ${new Date(SYNC_ST.ok).toLocaleTimeString('fr-FR')} · ${Object.keys(SS.pend).length} en attente · ${SYNC_ST.recv} mise(s) à jour reçue(s) · appareil ${DEVID}` : '🟠 Connexion au relais…'; };

/* ---------- Paramètres ---------- */
const SYNC_SQL = `-- À coller une seule fois dans Supabase → SQL Editor → Run
create table if not exists public.rose_sync (
  grp text not null, k text not null, v text not null, dev text, seq bigint,
  primary key (grp, k));
create sequence if not exists public.rose_seq;
create index if not exists rose_sync_seq on public.rose_sync (grp, seq);
create or replace function public.rose_touch() returns trigger language plpgsql as $$
begin new.seq := nextval('public.rose_seq'); return new; end $$;
drop trigger if exists rose_touch on public.rose_sync;
create trigger rose_touch before insert or update on public.rose_sync
  for each row execute function public.rose_touch();
-- personne ne lit la table directement : seulement via les 2 fonctions, avec le n° de groupe
alter table public.rose_sync enable row level security;
revoke all on table public.rose_sync from anon, authenticated;
create or replace function public.rose_pull(g text, after bigint)
returns table (k text, v text, dev text, seq bigint)
language sql security definer set search_path = public as $$
  select k, v, dev, seq from rose_sync where grp = g and seq > after order by seq limit 300 $$;
create or replace function public.rose_push(g text, rows jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if g !~ '^[0-9a-f]{32}$' or jsonb_array_length(rows) > 50 then raise exception 'refusé'; end if;
  insert into rose_sync (grp, k, v, dev)
    select g, r->>'k', r->>'v', r->>'dev' from jsonb_array_elements(rows) r
    where length(r->>'v') < 200000
  on conflict (grp, k) do update set v = excluded.v, dev = excluded.dev;
end $$;
revoke all on function public.rose_pull(text, bigint), public.rose_push(text, jsonb) from public;
grant execute on function public.rose_pull(text, bigint), public.rose_push(text, jsonb) to anon;`;
function pSync(){
  const s = SYNC();
  return `<div class="card strong"><h3>🔄 Synchronisation automatique chiffrée</h3>
    <p>Les commandes, leur état (en confection, prête, livrée…), les tournées, les cartes fidélité, les abonnements et les factures passent d'un appareil à l'autre en quelques secondes.
      Tout est <b>chiffré sur l'appareil</b> avec le code du magasin : le relais ne voit que des données illisibles, et le code ne part jamais sur internet.</p>
    <p id="sync-state" class="small">${syncStateHTML()}</p>
    <div class="filters"><button class="chip ${s.on ? 'on' : ''}" data-action="syncToggle">${s.on ? '✅ Synchro activée' : '☐ Activer la synchro'}</button>
      <button class="btn small" data-action="syncNow">🔄 Synchroniser maintenant</button><button class="btn small ghost" data-action="syncResend">📤 Tout renvoyer</button></div>
    ${sin('settings.sync.url', 'Adresse du relais (Project URL)', 'url', 'https://xxxx.supabase.co')}
    ${sin('settings.sync.key', 'Clé publique (Publishable key)', 'text', 'sb_publishable_…')}
    <label class="field">Code du magasin (clé de chiffrement)<div class="row"><input data-s="settings.sync.code" value="${esc(s.code)}" style="flex:1;font-family:monospace" placeholder="à créer sur le premier appareil">
      <button class="btn small" data-action="syncCode">🎲 Créer</button></div></label>
    <p class="muted small">Les autres appareils reçoivent l'adresse, la clé et le code en scannant le <b>QR de configuration</b> (onglet 🛡️ Données). Gardez ce QR pour vous : il donne accès aux données. Changer le code coupe les appareils qui ne l'ont pas.</p></div>
    <div class="card"><h3>🛠 Mise en place (une seule fois, gratuit)</h3><ol>
      <li>Créez un compte gratuit sur <b>supabase.com</b> (possible avec le compte GitHub), puis un projet « allons-voir-si-la-rose » dans la région <b>Paris (eu-west-3)</b>. Notez le mot de passe de la base, qui ne sert pas dans l'appli.</li>
      <li>Menu <b>SQL Editor</b> → collez le script ci-dessous → <b>Run</b>.</li>
      <li>Menu <b>Project Settings → API Keys</b> (ou bouton Connect) : copiez la <b>Project URL</b> et la <b>Publishable key</b> dans les champs ci-dessus. N'utilisez jamais la clé « secret ».</li>
      <li>Touchez 🎲 Créer pour le code du magasin, puis ✅ Activer.</li>
      <li>Sur chaque autre appareil : 📷 scanner le QR de configuration, puis vérifiez la pastille 🟢 en bas de l'écran.</li></ol>
      <textarea readonly rows="8" style="width:100%;font-family:monospace;font-size:12px">${esc(SYNC_SQL)}</textarea>
      <button class="btn small" data-action="copySQL">📋 Copier le script</button>
      <p class="muted small">Formule gratuite : largement suffisante pour le magasin. Un projet gratuit inutilisé pendant 7 jours est mis en pause : il se relance depuis supabase.com, et rien n'est perdu puisque chaque appareil garde toutes ses données.</p></div>`;
}
