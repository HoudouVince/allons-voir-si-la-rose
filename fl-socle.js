/* =====================================================================
   SOCLE — stockage local, outils d'affichage, QR codes (lien unique ou
   série défilante), scanner (détecteur natif, ZXing, jsQR), fusion.
   Repris de l'architecture des applis N'EPS / Atelier vélo.
   ===================================================================== */
'use strict';
const CFG = window.APP_CONFIG;
const KEY = 'fl_' + CFG.id;
/* identifiant propre à l'appareil (3 caractères) : évite que deux appareils donnent le même n° de commande, de tournée ou de facture */
const DEVID = localStorage.getItem(KEY + '_devid') || (() => { const d = Array.from({ length: 3 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join(''); localStorage.setItem(KEY + '_devid', d); return d; })();
const now = () => Date.now();
const rnd = n => Array.from({ length: n }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
const clone = o => JSON.parse(JSON.stringify(o));
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const get = (o, path) => path.split('.').reduce((a, k) => a == null ? a : a[k], o);
function setp(o, path, v){ const ks = path.split('.'), last = ks.pop(); ks.reduce((a, k) => a[k] = a[k] ?? {}, o)[last] = v; }

/* ---------- Données ---------- */
function blank(){
  return { v: 1, dev: rnd(1), seq: 0, tseq: 0, pin: CFG.pin,
    settings: { shop: clone(CFG.shop), stopMin: CFG.stopMin, detour: CFG.detour, publicUrl: '', slots: clone(CFG.slots), online: true },
    vehicles: clone(CFG.vehicles), products: clone(CFG.products), staff: [], orders: {}, tours: {} };
}
function load(){
  try { const r = JSON.parse(localStorage.getItem(KEY)); if (r && r.v) { const b = blank();
    return { ...b, ...r, settings: { ...b.settings, ...r.settings, shop: { ...b.settings.shop, ...(r.settings || {}).shop } } }; } } catch (e) {}
  return blank();
}
let ROOT = load();
let saveT = null;
function save(){ clearTimeout(saveT); saveT = setTimeout(flushSave, 150); }
/* Double enregistrement : localStorage (immédiat) + IndexedDB (base de l'appareil, plus sûre, voir fl-donnees.js) */
function flushSave(){
  clearTimeout(saveT); ROOT.savedAt = now();
  const txt = JSON.stringify(ROOT);
  try { localStorage.setItem(KEY, txt); } catch (e) { if (!window.idbOK) alert('Mémoire de l\'appareil pleine : faites une sauvegarde puis supprimez d\'anciennes commandes.'); }
  if (window.idbPutRoot) idbPutRoot(txt);
  if (window.syncAfterSave) syncAfterSave();
}
window.addEventListener('pagehide', flushSave);
const ST = () => ROOT.settings;
const SHOP = () => ROOT.settings.shop;

/* ---------- Dates et heures ---------- */
const pad = n => String(n).padStart(2, '0');
const isoDay = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => isoDay();
const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return isoDay(d); };
const hm2m = s => { if (!s) return null; const [h, m] = String(s).split(':').map(Number); return h * 60 + (m || 0); };
const m2hm = m => m == null ? '' : `${pad(Math.floor(m / 60) % 24)}:${pad(Math.round(m % 60))}`;
const hmShow = s => s ? s.replace(':', 'h') : '';
const fday = iso => { if (!iso) return ''; const d = new Date(iso + 'T12:00'); return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); };
const fdayShort = iso => { if (!iso) return ''; const d = new Date(iso + 'T12:00'); return d.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit' }); };
const eur = v => (Math.round((+v || 0) * 100) / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
const telLink = t => (t || '').replace(/[^\d+]/g, '');
const fmtTel = t => { const d = (t || '').replace(/\D/g, ''); return d.length === 10 ? d.replace(/(\d\d)(?=\d)/g, '$1 ') : (t || ''); };

/* ---------- Distances ---------- */
function haversine(a, b){
  const R = 6371, toR = x => x * Math.PI / 180;
  const dLat = toR(b.lat - a.lat), dLng = toR(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const hasPos = o => o && o.lat != null && o.lng != null && !isNaN(o.lat);
const kmFromShop = p => hasPos(p) ? haversine(SHOP(), p) : null;
const fkm = k => k == null ? '?' : (k < 10 ? k.toFixed(1).replace('.', ',') : Math.round(k)) + ' km';
const fmin = m => m >= 60 ? `${Math.floor(m / 60)} h ${pad(Math.round(m % 60))}` : `${Math.round(m)} min`;

/* ---------- Petits éléments d'interface ---------- */
function toast(msg, ms = 2600){ const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms); }
function modal(html, wide){ $('#modal-root').innerHTML = `<div class="modal-bg"><div class="modal ${wide ? 'wide' : ''}">${html}</div></div>`; return $('#modal-root .modal'); }
function closeModal(){ stopScan(); clearInterval(qrTimer); $('#modal-root').innerHTML = ''; }
function confirmBox(title, text, ok = 'Valider', danger){
  return new Promise(res => { const m = modal(`<h2>${title}</h2><p>${text}</p><div class="btn-row" style="justify-content:flex-end"><button class="btn ghost" data-r="0">Annuler</button><button class="btn ${danger ? 'red' : 'primary'}" data-r="1">${ok}</button></div>`);
    m.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { closeModal(); res(b.dataset.r === '1'); }); });
}
function formBox(title, fields){
  return new Promise(res => {
    const m = modal(`<h2>${title}</h2>${fields.map((f, i) => f.opts
      ? `<label class="field">${f.l}<select id="fb${i}">${f.opts.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(f.v) ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select></label>`
      : `<label class="field">${f.l}<input id="fb${i}" type="${f.t || 'text'}" value="${esc(f.v ?? '')}" placeholder="${esc(f.ph || '')}"></label>`).join('')}
      <div class="btn-row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" data-r="0">Annuler</button><button class="btn primary" data-r="1">Valider</button></div>`);
    setTimeout(() => m.querySelector('#fb0')?.focus(), 50);
    m.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { const v = fields.map((f, i) => m.querySelector('#fb' + i).value); closeModal(); res(b.dataset.r === '1' ? v : null); });
  });
}
/* Code d'accès aux Paramètres (comme le code enseignant des applis EPS) */
function pinPad(then){
  if (UI.admin) return then();
  let v = '';
  const len = String(ROOT.pin).length;
  const dots = () => `<div class="pin-dots">${Array.from({ length: len }, (_, i) => `<span class="${i < v.length ? 'f' : ''}"></span>`).join('')}</div>`;
  const m = modal(`<h2 class="center">🔒 Code des paramètres</h2><div id="pin-d">${dots()}</div><p class="center muted" id="pin-msg">Code par défaut : 1234</p>
    <div class="pin-pad">${[1,2,3,4,5,6,7,8,9,'⌫',0,'✖'].map(k => `<button data-k="${k}">${k}</button>`).join('')}</div>`);
  m.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
    const k = b.dataset.k;
    if (k === '✖') return closeModal();
    if (k === '⌫') v = v.slice(0, -1); else v = (v + k).slice(0, len);
    $('#pin-d').innerHTML = dots();
    if (v.length === len) {
      if (v === String(ROOT.pin)) { UI.admin = true; closeModal(); then(); }
      else { v = ''; setTimeout(() => { $('#pin-d').innerHTML = dots(); $('#pin-msg').textContent = '✖ Code faux'; }, 150); }
    }
  });
}
function download(text, name, type = 'application/json'){
  const blob = new Blob([text], { type });
  const file = new File([blob], name, { type });
  if (navigator.canShare?.({ files: [file] }) && /iPad|iPhone|Android/.test(navigator.userAgent)) { navigator.share({ files: [file], title: name }).catch(() => {}); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function downloadCSV(rows, name){ download('﻿' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n'), name, 'text/csv'); }
function shareUrl(url, title){ if (navigator.share) navigator.share({ title, url }).catch(() => {}); else copyText(url); }
function copyText(t){ (navigator.clipboard?.writeText(t) || Promise.reject()).then(() => toast('📋 Lien copié'), () => { prompt('Copiez ce lien :', t); }); }

/* =====================================================================
   QR CODES
   - Lien unique « adresse-de-l-appli#p=… » : flashé avec l'appareil photo
     du téléphone, il ouvre l'appli directement sur la tournée / la commande.
   - Série défilante « FL:type:id:i:n:… » (base45) pour les gros volumes,
     lue par le scanner de l'appli (comme le QR de la leçon N'EPS).
   Les données restent dans la partie # de l'adresse : jamais envoyées au serveur.
   ===================================================================== */
const QR_PFX = 'FL', QR_CHUNK = 900, QR_LINK_MAX = 2300;
const b64u = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const B45 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
function b45enc(u8){ let s = '';
  for (let i = 0; i < u8.length; i += 2) {
    if (i + 1 < u8.length) { let x = u8[i] * 256 + u8[i + 1]; const c = x % 45; x = (x - c) / 45; const d = x % 45; const e = (x - d) / 45; s += B45[c] + B45[d] + B45[e]; }
    else { const x = u8[i], c = x % 45, d = (x - c) / 45; s += B45[c] + B45[d]; }
  } return s; }
function b45dec(s){ const out = [];
  for (let i = 0; i < s.length; i += 3) {
    const c = B45.indexOf(s[i]), d = B45.indexOf(s[i + 1]);
    if (i + 2 < s.length) { const x = c + d * 45 + B45.indexOf(s[i + 2]) * 2025; out.push(x >> 8, x & 255); }
    else out.push(c + d * 45);
  } return new Uint8Array(out); }
async function streamBytes(u8, ts){ const st = new Blob([u8]).stream().pipeThrough(ts); return new Uint8Array(await new Response(st).arrayBuffer()); }
async function zip(obj){
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  if (window.CompressionStream) { try { return { z: 1, u8: await streamBytes(raw, new CompressionStream('deflate-raw')) }; } catch (e) {} }
  return { z: 0, u8: raw };
}
async function unzip(z, u8){
  if (z) { if (!window.DecompressionStream) throw new Error('Appareil trop ancien pour décompresser'); u8 = await streamBytes(u8, new DecompressionStream('deflate-raw')); }
  return JSON.parse(new TextDecoder().decode(u8));
}
const appBase = () => { const u = (ST().publicUrl || '').trim(); return u ? u.split('#')[0] : location.href.split('#')[0].split('?')[0]; };
const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
async function linkOf(obj){ const r = await zip(obj); return appBase() + '#p=' + (r.z ? 'z' : 'j') + b64u(r.u8); }
async function seriesOf(obj, type){
  const r = await zip(obj), payload = (r.z ? 'Z' : 'J') + b45enc(r.u8);
  const id = rnd(3), n = Math.max(1, Math.ceil(payload.length / QR_CHUNK)), per = Math.ceil(payload.length / n), parts = [];
  for (let i = 0; i < n; i++) parts.push(`${QR_PFX}:${type}:${id}:${i + 1}:${n}:` + payload.slice(i * per, (i + 1) * per));
  return parts;
}
function parsePart(txt){
  if (!txt || !txt.startsWith(QR_PFX + ':')) return null;
  const f = txt.split(':'); if (f.length < 6) return null;
  return { type: f[1], id: f[2], i: +f[3], n: +f[4], data: f.slice(5).join(':') };
}
async function decodeSeries(payload){ return unzip(payload[0] === 'Z', b45dec(payload.slice(1))); }
async function decodeLink(txt){
  const m = String(txt).match(/[#&]p=([zj])([A-Za-z0-9_-]+)/);
  if (!m) return null;
  return unzip(m[1] === 'z', unb64u(m[2]));
}
function qrImg(text, alpha){
  const qr = qrcode(0, 'L'); qr.addData(text, alpha ? 'Alphanumeric' : 'Byte'); qr.make();
  return qr.createDataURL(8, 32);
}
function qrSvg(text){ const qr = qrcode(0, 'M'); qr.addData(text); qr.make(); return qr.createSvgTag({ cellSize: 4, margin: 4, scalable: true }); }

/* Affiche un paquet : un seul QR-lien s'il tient, sinon une série défilante.
   opts.link = true : toujours proposer le lien (partage par SMS, mail, WhatsApp…) */
let qrTimer = null;
async function showPacket(container, obj, type, opts = {}){
  const url = await linkOf(obj);
  if (url.length <= QR_LINK_MAX) {
    container.innerHTML = `<div class="qr-box">${opts.title ? `<h2 class="center">${opts.title}</h2>` : ''}<img src="${qrImg(url)}" alt="QR code">
      <div class="qr-part">${opts.caption || 'À flasher avec l\'appareil photo ou le scanner de l\'appli'}</div>
      <div class="btn-row" style="justify-content:center"><button class="btn small" data-share>📤 Envoyer le lien</button><button class="btn small ghost" data-copy>📋 Copier</button></div></div>`;
  } else {
    showQRSeries(await seriesOf(obj, type), container, opts.title);
    container.insertAdjacentHTML('beforeend', `<p class="center muted small">Trop de données pour un seul QR : laissez défiler la série devant le 📷 scanner de l'appli, ou envoyez le lien.</p>
      <div class="btn-row" style="justify-content:center"><button class="btn small" data-share>📤 Envoyer le lien</button></div>`);
  }
  container.querySelector('[data-share]').onclick = () => shareUrl(url, opts.title || CFG.name);
  container.querySelector('[data-copy]')?.addEventListener('click', () => copyText(url));
  return url;
}
function showQRSeries(parts, container, title){
  let i = 0, auto = parts.length > 1;
  const imgs = parts.map(p => qrImg(p, true));
  const draw = () => {
    container.innerHTML = `<div class="qr-box">${title ? `<h2 class="center">${title}</h2>` : ''}
      <img src="${imgs[i]}" alt="QR code ${i + 1}/${parts.length}">
      <div class="qr-part">${parts.length > 1 ? `QR ${i + 1} / ${parts.length}` : 'QR unique'}</div>
      ${parts.length > 1 ? `<div class="btn-row"><button class="btn small" data-q="prev">←</button><button class="btn small ${auto ? 'orange' : ''}" data-q="auto">${auto ? '⏸ Pause' : '▶ Défilement'}</button><button class="btn small" data-q="next">→</button></div>` : ''}</div>`;
    container.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { const q = b.dataset.q;
      if (q === 'auto') auto = !auto; else if (q === 'prev') { auto = false; i = (i - 1 + parts.length) % parts.length; } else { auto = false; i = (i + 1) % parts.length; } draw(); });
  };
  clearInterval(qrTimer);
  qrTimer = setInterval(() => { if (!document.body.contains(container)) return clearInterval(qrTimer); if (auto) { i = (i + 1) % parts.length; const img = container.querySelector('img'), lab = container.querySelector('.qr-part'); if (img) { img.src = imgs[i]; lab.textContent = `QR ${i + 1} / ${parts.length}`; } } }, 1000);
  draw();
}

/* ---------- Scanner (repris du socle N'EPS : natif → ZXing → jsQR, + photo du QR) ---------- */
let scan = null;
function stopScan(){ if (!scan) return; scan.stopped = true; clearTimeout(scan.timer); if (scan.stream) scan.stream.getTracks().forEach(t => t.stop()); scan = null; }
let nativeDetector;
async function getNativeDetector(){
  if (nativeDetector !== undefined) return nativeDetector;
  nativeDetector = null;
  try { if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) nativeDetector = new BarcodeDetector({ formats: ['qr_code'] }); } catch (e) {}
  return nativeDetector;
}
let zxReady = false;
try {
  if (window.ZXingWASM) ZXingWASM.prepareZXingModule({ overrides: { locateFile: (path, prefix) => path.endsWith('.wasm') ? new URL('lib/' + path, document.baseURI).href : prefix + path }, fireImmediately: true })
    .then(() => { zxReady = true; }).catch(e => console.warn('ZXing', e));
} catch (e) {}
async function zxRead(imgData, hard = true){
  if (!zxReady) return null;
  try { const r = await ZXingWASM.readBarcodes(imgData, { formats: ['QRCode'], tryHarder: hard, maxNumberOfSymbols: 1 }); const ok = r.find(x => x.isValid && x.text); return ok ? ok.text : null; } catch (e) { return null; }
}
async function decodeImageSource(src, sw, sh, cv, ctx, frame, all = false){
  const det = await getNativeDetector();
  if (det) { try { const r = await det.detect(src); if (r && r.length) return r.map(x => x.rawValue); } catch (e) {} }
  const side = Math.min(sw, sh) * 0.92, sx = (sw - side) / 2, sy = (sh - side) / 2;
  if (zxReady) {
    const k = Math.min(1, (all ? 1000 : 800) / side), w = Math.round(side * k);
    cv.width = w; cv.height = w; ctx.drawImage(src, sx, sy, side, side, 0, 0, w, w);
    let t = await zxRead(ctx.getImageData(0, 0, w, w), all || frame % 3 !== 1); if (t) return [t];
    if (all || frame % 3 === 2) { const k2 = Math.min(1, 1280 / Math.max(sw, sh)), w2 = Math.round(sw * k2), h2 = Math.round(sh * k2);
      cv.width = w2; cv.height = h2; ctx.drawImage(src, 0, 0, sw, sh, 0, 0, w2, h2); t = await zxRead(ctx.getImageData(0, 0, w2, h2)); if (t) return [t]; }
    if (!all && frame % 2 === 0) return [];
  }
  if (window.jsQR) {
    const k = Math.min(1, 900 / side), w = Math.round(side * k);
    cv.width = w; cv.height = w; ctx.drawImage(src, sx, sy, side, side, 0, 0, w, w);
    const img = ctx.getImageData(0, 0, w, w), c = jsQR(img.data, w, w, { inversionAttempts: all ? 'attemptBoth' : 'dontInvert' });
    if (c && c.data) return [c.data];
  }
  return [];
}
/* onDone(objet) reçoit les données décodées (lien #p= ou série FL:) */
async function startScan(container, onDone){
  stopScan();
  container.innerHTML = `<div class="scan-wrap"><video playsinline webkit-playsinline muted autoplay></video><div class="scan-frame"></div></div>
    <div style="max-width:560px;margin:12px auto"><div class="scan-parts"></div>
      <p class="center" style="font-weight:900;font-size:20px" id="scan-msg">Démarrage de la caméra…</p>
      <div class="btn-row" style="justify-content:center"><label class="btn orange">📷 Photo du QR<input type="file" accept="image/*" capture="environment" hidden class="scan-photo"></label>
      <button class="btn ghost" data-paste>🔗 Coller un lien</button></div></div>`;
  const video = container.querySelector('video'), msg = container.querySelector('#scan-msg'), partsEl = container.querySelector('.scan-parts');
  const me = scan = { stopped: false, parts: {}, id: null, n: 0, frame: 0 };
  const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
  let finished = false;
  const finish = async obj => { finished = true; stopScan(); try { await onDone(obj); } catch (e) { console.warn(e); toast('⚠️ ' + e.message, 3500); } };
  const handle = async texts => {
    for (const txt of texts) {
      if (/[#&]p=[zj]/.test(txt)) { if (navigator.vibrate) navigator.vibrate(60); return finish(await decodeLink(txt)); }
      const pt = parsePart(txt);
      if (!pt) { msg.textContent = 'QR non reconnu (il ne vient pas de cette appli).'; continue; }
      if (me.id !== pt.id) { me.id = pt.id; me.parts = {}; me.n = pt.n; }
      if (!me.parts[pt.i]) { me.parts[pt.i] = pt.data; if (navigator.vibrate) navigator.vibrate(40); }
      const got = Object.keys(me.parts).length, pc = Math.round(got / me.n * 100);
      partsEl.innerHTML = me.n > 1 ? `<div class="scan-prog"><div class="scan-bar" style="width:${pc}%"></div><span>${pc} %</span></div>` : '';
      msg.textContent = got < me.n ? `Import : ${pc} % · laissez défiler les QR devant la caméra` : 'QR reçu !';
      if (got === me.n && !finished) return finish(await decodeSeries(Array.from({ length: me.n }, (_, k) => me.parts[k + 1]).join('')));
    }
  };
  container.querySelector('.scan-photo').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    msg.textContent = 'Lecture de la photo…';
    try { const bmp = await createImageBitmap(f); const pcv = document.createElement('canvas'), pctx = pcv.getContext('2d', { willReadFrequently: true });
      const r = await decodeImageSource(bmp, bmp.width, bmp.height, pcv, pctx, 0, true);
      if (r.length) await handle(r); else msg.textContent = '⚠️ QR non trouvé sur la photo : recadrez le QR bien net, en entier.';
    } catch (err) { msg.textContent = '⚠️ Photo illisible'; }
  });
  container.querySelector('[data-paste]').onclick = async () => { const v = await formBox('Coller le lien reçu', [{ l: 'Lien', ph: 'https://…#p=…' }]); if (v && v[0]) handle([v[0]]); };
  if (!navigator.mediaDevices?.getUserMedia) { msg.textContent = '⚠️ Caméra indisponible : utilisez 📷 Photo du QR.'; return; }
  for (const vc of [{ facingMode: 'environment' }, { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, true]) {
    try { me.stream = await navigator.mediaDevices.getUserMedia({ video: vc, audio: false }); break; } catch (e) { me.err = e; }
  }
  if (!me.stream) { msg.textContent = me.err?.name === 'NotAllowedError' ? '⚠️ Caméra refusée : autorisez-la dans les réglages, ou utilisez 📷 Photo du QR.' : '⚠️ Caméra impossible à ouvrir (page en https ?) : utilisez 📷 Photo du QR.'; return; }
  if (me.stopped) { me.stream.getTracks().forEach(t => t.stop()); return; }
  try { await me.stream.getVideoTracks()[0].applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch (e) {}
  video.muted = true; video.srcObject = me.stream; video.play().catch(() => {});
  msg.textContent = 'Visez le QR code…';
  const tick = async () => {
    if (me.stopped || finished) return;
    if (video.readyState >= 2 && video.videoWidth) { me.frame++; const r = await decodeImageSource(video, video.videoWidth, video.videoHeight, cv, ctx, me.frame); if (r.length) await handle(r); }
    if (!me.stopped && !finished) me.timer = setTimeout(tick, 120);
  };
  tick();
}

/* ---------- Sauvegarde fichier ---------- */

