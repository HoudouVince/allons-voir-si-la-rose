/* =====================================================================
   SÉCURITÉ DES DONNÉES (RGPD : tout reste sur l'appareil)
   - Base IndexedDB + stockage persistant demandé au navigateur
   - Points de restauration automatiques (toutes les 30 min, 60 gardés)
   - Sauvegarde fichier chiffrée par mot de passe (AES-GCM 256, PBKDF2)
   - Journal : qui a fait quoi, quand
   ===================================================================== */
'use strict';

const IDB_NAME = 'fl_' + CFG.id;
let idbP = null;
function idb(){
  if (idbP) return idbP;
  idbP = new Promise((res, rej) => {
    if (!window.indexedDB) return rej(new Error('IndexedDB absent'));
    const r = indexedDB.open(IDB_NAME, 2);
    r.onupgradeneeded = () => { const db = r.result; ['kv', 'snaps', 'files'].forEach(n => { if (!db.objectStoreNames.contains(n)) db.createObjectStore(n); }); };
    r.onsuccess = () => { window.idbOK = true; res(r.result); }; r.onerror = () => rej(r.error);
  });
  return idbP;
}
function idbReq(store, mode, fn){ return idb().then(db => new Promise((res, rej) => { const tx = db.transaction(store, mode), st = tx.objectStore(store), r = fn(st); tx.oncomplete = () => res(r?.result); tx.onerror = () => rej(tx.error); })); }
function idbPutRoot(txt){ idbReq('kv', 'readwrite', st => st.put(txt, 'root')).catch(e => console.warn('IDB', e)); }
const idbGetRoot = () => idbReq('kv', 'readonly', st => st.get('root'));

/* Au démarrage : on reprend la version la plus récente (IndexedDB ou localStorage) */
async function bootData(){
  try { if (navigator.storage?.persist) ROOT.persist = await navigator.storage.persist(); } catch (e) {}
  try {
    const txt = await idbGetRoot();
    if (txt) { const r = JSON.parse(txt); if ((r.savedAt || 0) > (ROOT.savedAt || 0)) { const b = blank(); ROOT = { ...b, ...r, settings: { ...b.settings, ...r.settings, shop: { ...b.settings.shop, ...(r.settings || {}).shop } } }; return true; } }
    else flushSave();
  } catch (e) { console.warn('IDB indisponible', e); }
  return false;
}

/* ---------- Points de restauration ---------- */
async function snapshot(reason = 'auto'){
  try {
    const at = now(); await idbReq('snaps', 'readwrite', st => st.put({ at, reason, n: Object.keys(ROOT.orders).length, txt: JSON.stringify(ROOT) }, at));
    const keys = await idbReq('snaps', 'readonly', st => st.getAllKeys());
    if (keys.length > 60) await idbReq('snaps', 'readwrite', st => { keys.slice(0, keys.length - 60).forEach(k => st.delete(k)); });
    ROOT.lastSnap = at;
  } catch (e) { console.warn('snapshot', e); }
}
const listSnaps = () => idbReq('snaps', 'readonly', st => st.getAll()).then(a => (a || []).map(x => ({ at: x.at, reason: x.reason, n: x.n })).reverse()).catch(() => []);
const getSnap = at => idbReq('snaps', 'readonly', st => st.get(at));
setInterval(() => { if (!ROOT.lastSnap || now() - ROOT.lastSnap > 30 * 60000) snapshot(); }, 60000);

/* ---------- Sauvegarde chiffrée ---------- */
async function deriveKey(pass, salt){
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function encryptJSON(obj, pass){
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const z = await zip(obj), key = await deriveKey(pass, salt);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, z.u8));
  return JSON.stringify({ k: 'ROSEBACKUP', v: 1, app: CFG.id, at: now(), z: z.z, salt: b64u(salt), iv: b64u(iv), data: b64u(ct) });
}
async function decryptJSON(f, pass){
  const key = await deriveKey(pass, unb64u(f.salt));
  let pt; try { pt = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64u(f.iv) }, key, unb64u(f.data))); } catch (e) { throw new Error('Mot de passe incorrect'); }
  return unzip(f.z, pt);
}
async function backupEncrypted(){
  if (!window.crypto?.subtle) { toast('Chiffrement indisponible (page non sécurisée)'); return; }
  let pass = ST().bkPass;
  if (!pass) { const v = await formBox('🔐 Mot de passe des sauvegardes', [{ l: 'Choisissez un mot de passe (à noter en lieu sûr : sans lui, la sauvegarde est illisible)', t: 'password' }, { l: 'Retapez-le', t: 'password' }]);
    if (!v) return; if (v[0].length < 6 || v[0] !== v[1]) return toast('6 caractères minimum, identiques'); pass = ST().bkPass = v[0]; }
  const txt = await encryptJSON({ k: 'FLBACKUP', root: ROOT }, pass);
  download(txt, `sauvegarde-rose-${today()}-${pad(new Date().getHours())}h${pad(new Date().getMinutes())}.rose`, 'application/octet-stream');
  ROOT.lastBackup = now(); logEv('💾 Sauvegarde chiffrée'); flushSave(); toast('💾 Sauvegarde chiffrée enregistrée');
}
async function restoreFile(file){
  const f = JSON.parse(await file.text());
  let p = f;
  if (f.k === 'ROSEBACKUP') { const v = await formBox('🔐 Mot de passe de la sauvegarde', [{ l: 'Mot de passe', t: 'password' }]); if (!v) return; p = await decryptJSON(f, v[0]); }
  if (p.k !== 'FLBACKUP') throw new Error('Ce fichier n\'est pas une sauvegarde de l\'appli');
  if (!await confirmBox('Restaurer la sauvegarde ?', `${Object.keys(p.root.orders || {}).length} commande(s). Les données actuelles sont gardées dans un point de restauration avant d'être remplacées.`, 'Restaurer', true)) return;
  await snapshot('avant restauration'); ROOT = { ...blank(), ...p.root }; logEv('♻️ Sauvegarde restaurée'); flushSave(); toast('✅ Sauvegarde restaurée'); go('home');
}
const backupLate = () => Object.keys(ROOT.orders).length && (!ROOT.lastBackup || now() - ROOT.lastBackup > 12 * 3600e3);

/* ---------- Journal ---------- */
function logEv(what, id){
  ROOT.log = ROOT.log || [];
  ROOT.log.push({ at: now(), who: (typeof UI !== 'undefined' && UI.me) || '', what, id: id || '' });
  if (ROOT.log.length > 3000) ROOT.log.splice(0, ROOT.log.length - 3000);
}
