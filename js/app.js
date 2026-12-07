// app.js — controlador de la interfaz d'«A la recerca del Tió»
import * as G from './game.js';
import { haversine, bearing, destination, GpsFilter, averageReadings } from './geo.js';
import * as A from './audio.js';
import * as S from './store.js';
import * as Art from './art.js';

const VERSION = '1.2.2';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const L = window.L;

// ---------- Estat ----------
let data = S.load();               // dades reals
let demo = null;                   // dades del mode de prova (emmagatzematge separat)
const st = {
  map: null, base: null, layerKey: null, posMarker: null, accCircle: null, targetLayer: null, guide: null,
  pos: null, rawAcc: null, lastFixAt: 0, zone: null, btn: false, follow: true, heading: null, headingAt: 0,
  watchId: null, filter: new GpsFilter(), demoPos: null, demoTimer: null, lastCounted: null, tileErr: 0, tileOk: 0,
  wake: null, overlay: false, rawListeners: new Set(), gpsError: null, saveTimer: 0, editId: null, amap: null, aLayer: null, aPos: null, picking: null
};
const D = () => (demo ? demo : data);
const saveD = () => S.save(D(), !!demo);
const saveReal = () => S.save(data, false);
const cfg = () => data.settings;
const adv = () => D().adventures.find(a => a.id === D().activeId) || null;
const prog = () => adv()?.progress;
const names = () => G.joinNames(data.explorers.map(e => e.name.trim()).filter(Boolean));
const groupWord = () => data.explorers.every(e => e.kind !== 'nen') ? 'exploradores' : 'exploradors';

// ---------- Utilitats d'interfície ----------
function show(id) { $$('.screen').forEach(s => s.classList.toggle('active', s.id === id)); if (id === 's-map' && st.map) setTimeout(() => st.map.invalidateSize(), 50); }
let toastT;
function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), ms); }
function dialog(title, bodyHTML, buttons) {
  return new Promise(res => {
    $('#dlg-title').textContent = title; $('#dlg-body').innerHTML = bodyHTML;
    const box = $('#dlg-btns'); box.innerHTML = '';
    buttons.forEach(b => { const e = document.createElement('button'); e.className = 'btn ' + (b.cls || 'ghost'); e.textContent = b.label; e.onclick = () => { $('#ov-dialog').hidden = true; res(b.value ?? b.label); }; box.appendChild(e); });
    $('#ov-dialog').hidden = false;
  });
}
const confirmDlg = (t, b, yes = 'Sí', cls = 'primary') => dialog(t, `<p>${b}</p>`, [{ label: 'Cancel·lar', value: false }, { label: yes, value: true, cls }]);
// Diàleg amb camps de text
function ask(title, fields) {
  return new Promise(res => {
    $('#dlg-title').textContent = title;
    $('#dlg-body').innerHTML = fields.map((f, i) => `<label class="field">${esc(f.label)}<input data-i="${i}" type="${f.type || 'text'}" ${f.step ? `step="${f.step}"` : ''} inputmode="${f.inputmode || ''}" value="${esc(f.value ?? '')}" maxlength="${f.max || 120}"></label>`).join('');
    const box = $('#dlg-btns'); box.innerHTML = '';
    const mk = (label, cls, fn) => { const e = document.createElement('button'); e.className = 'btn ' + cls; e.textContent = label; e.onclick = fn; box.appendChild(e); };
    mk('Cancel·lar', 'ghost', () => { $('#ov-dialog').hidden = true; res(null); });
    mk('D’acord', 'primary', () => { const v = $$('#dlg-body input').map(i => i.value); $('#ov-dialog').hidden = true; res(v); });
    $('#ov-dialog').hidden = false; setTimeout(() => $('#dlg-body input')?.focus(), 50);
  });
}
$$('[data-close]').forEach(b => b.onclick = () => b.closest('.overlay').hidden = true);

// ---------- PIN ----------
function askPin(title = 'PIN d’adults') {
  return new Promise(res => {
    let v = ''; $('#pin-title').textContent = title; $('#pin-err').textContent = '';
    const dots = () => { $('#pin-dots').innerHTML = Array.from({ length: Math.max(4, cfg().pin.length) }, (_, i) => `<i class="${i < v.length ? 'f' : ''}"></i>`).join(''); };
    const pad = $('#pin-pad'); pad.innerHTML = '';
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK'].forEach(k => {
      const b = document.createElement('button'); b.textContent = k; b.setAttribute('aria-label', k === '⌫' ? 'Esborrar' : k);
      b.onclick = () => {
        if (k === '⌫') v = v.slice(0, -1);
        else if (k === 'OK') { check(); return; }
        else if (v.length < 8) v += k;
        dots(); if (v.length === cfg().pin.length) check();
      };
      pad.appendChild(b);
    });
    const close = ok => { $('#ov-pin').hidden = true; $('#ov-pin [data-close]').onclick = null; res(ok); };
    const check = () => { if (v === cfg().pin) close(true); else { $('#pin-err').textContent = 'PIN incorrecte'; v = ''; dots(); navigator.vibrate?.(120); } };
    $('#ov-pin [data-close]').onclick = () => close(false);
    dots(); $('#ov-pin').hidden = false;
  });
}

// ---------- Mapes ----------
const ICGC = l => `https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/${l}/MON3857NW/{z}/{x}/{y}.png`;
const ICGC_ATTR = '© <a href="https://www.icgc.cat" target="_blank" rel="noopener">ICGC</a> CC BY 4.0';
export const LAYERS = {
  estandard: { name: 'Mapa', desc: 'Mapa estàndard de l’ICGC (Catalunya)', url: ICGC('estandard'), attr: ICGC_ATTR + ' · fora de Catalunya © OpenMapTiles © OpenStreetMap', max: 20, offline: true },
  orto: { name: 'Satèl·lit', desc: 'Ortofoto de l’ICGC: es veuen arbres i clarianes', url: ICGC('orto'), attr: ICGC_ATTR + ' · fora de Catalunya © Esri', max: 20, offline: true },
  topografic: { name: 'Topogràfic', desc: 'Camins, corriols i corbes de nivell (ICGC)', url: ICGC('topografic'), attr: ICGC_ATTR, max: 20, offline: true },
  osm: { name: 'OpenStreetMap', desc: 'Alternativa general (recomanada fora de Catalunya)', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attr: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">col·laboradors d’OpenStreetMap</a>', max: 19, offline: false }
};
function makeTiles(key) {
  const l = LAYERS[key] || LAYERS.estandard;
  const t = L.tileLayer(l.url, { maxNativeZoom: l.max, maxZoom: 21, attribution: l.attr, crossOrigin: true, keepBuffer: 3 });
  t.on('tileerror', () => { st.tileErr++; updateOfflineNote(); });
  t.on('tileload', () => { st.tileOk++; updateOfflineNote(); });
  return t;
}
function setLayer(key) {
  if (!st.map) return;
  if (st.base) st.map.removeLayer(st.base);
  st.tileErr = 0; st.tileOk = 0; st.layerKey = key;
  st.base = makeTiles(key).addTo(st.map);
  if (st.amap) { if (st.aBase) st.amap.removeLayer(st.aBase); st.aBase = makeTiles(key).addTo(st.amap); }
}
function updateOfflineNote() {
  const n = $('#offline-note');
  if (!navigator.onLine) { n.textContent = 'Sense connexió a Internet. El joc, el GPS i les dades continuen funcionant; el mapa pot quedar en blanc on no s’hagi desat.'; n.hidden = false; return; }
  if (st.tileErr >= 6 && st.tileOk === 0) { n.textContent = 'No es pot carregar el mapa ara mateix. El joc, el GPS i els cascavells continuen funcionant.'; n.hidden = false; return; }
  n.hidden = true;
}
addEventListener('online', updateOfflineNote); addEventListener('offline', () => { updateOfflineNote(); toast('S’ha perdut la connexió. Les dades estan desades al mòbil.'); });

function initMap() {
  if (st.map) return;
  st.map = L.map('map', { zoomControl: false, maxZoom: 21, zoomSnap: 0.5, attributionControl: true });
  st.map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
  st.map.setView([41.6, 1.8], 8);
  setLayer(cfg().mapType);
  st.targetLayer = L.layerGroup().addTo(st.map);
  st.map.on('dragstart', () => { st.follow = false; });
  st.map.on('click', e => { if (demo) { st.demoPos = { lat: e.latlng.lat, lng: e.latlng.lng }; st.filter.reset(); demoEmit(); } });
  // botons de zoom propis
  const side = $('.map-side');
  ['+', '−'].forEach((s, i) => { const b = document.createElement('button'); b.className = 'icon-btn round'; b.textContent = s; b.setAttribute('aria-label', i ? 'Allunyar' : 'Apropar'); b.onclick = () => st.map[i ? 'zoomOut' : 'zoomIn'](); side.appendChild(b); });
}

// ---------- Marcador de les exploradores ----------
function groupIcon() {
  const ex = data.explorers.slice(0, 4);
  const w = ex.length * 40 + 16, h = 78;
  const html = `<div class="group-ic"><div class="heading-cone" hidden></div>${ex.map(e => `<div class="kid">${Art.avatar(e, { w: 40 })}<span>${esc(e.name || '?')}</span></div>`).join('')}</div>`;
  return L.divIcon({ className: '', html, iconSize: [w, h], iconAnchor: [w / 2, h - 14] });
}
function refreshGroupIcon() { if (st.posMarker) st.posMarker.setIcon(groupIcon()); }

// ---------- Font de posició (GPS real o simulat) ----------
function startPosition() {
  stopPosition();
  st.filter.reset(); st.pos = null; st.rawAcc = null; st.gpsError = null;
  if (demo) {
    $('#s-map').classList.add('demo'); $('#demo-banner').hidden = false; $('#demo-pad').hidden = false;
    st.demoTimer = setInterval(demoEmit, 1000); demoEmit(); return;
  }
  $('#s-map').classList.remove('demo'); $('#demo-banner').hidden = true; $('#demo-pad').hidden = true;
  watchGps();
}
function watchGps() {
  if (st.watchId != null) return;
  if (!window.isSecureContext) { st.gpsError = 'Cal obrir l’aplicació amb https:// perquè el GPS funcioni.'; renderGps(); return; }
  if (!('geolocation' in navigator)) { st.gpsError = 'Aquest navegador no té GPS disponible.'; renderGps(); return; }
  st.watchStartedAt = Date.now();
  // Sense «timeout»: alguns navegadors aturen el seguiment després d'un error de temps.
  st.watchId = navigator.geolocation.watchPosition(p => onRaw(p.coords.latitude, p.coords.longitude, p.coords.accuracy, p.timestamp || Date.now()), err => {
    st.gpsError = err.code === 1 ? 'Permís de localització denegat. Activeu-lo al navegador (icona del cadenat → Ubicació) i a Android (Configuració → Aplicacions → navegador → Permisos → Ubicació).' : 'Encara no hi ha senyal GPS. Espereu una mica en un lloc obert.';
    renderGps(); st.rawListeners.forEach(fn => fn.onError && fn.onError(st.gpsError));
    if (err.code !== 1) restartGps(3000);
  }, { enableHighAccuracy: true, maximumAge: 2000 });
}
function addRawListener(fn) {
  st.rawListeners.add(fn); watchGps();
  if (st.lastRaw && Date.now() - st.lastFixAt < 8000) setTimeout(() => st.rawListeners.has(fn) && fn(st.lastRaw), 0);
  try { navigator.geolocation.getCurrentPosition(p => onRaw(p.coords.latitude, p.coords.longitude, p.coords.accuracy, p.timestamp || Date.now()), () => { /* el seguiment continua */ }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 }); } catch { /* res */ }
}
function restartGps(delay = 0) {
  if (st.restartT) return;
  st.restartT = setTimeout(() => {
    st.restartT = null;
    if (st.watchId != null) { navigator.geolocation.clearWatch(st.watchId); st.watchId = null; }
    if ($('#s-map').classList.contains('active') && !demo || st.rawListeners.size) watchGps();
  }, delay);
}
// Vigilant: si fa més de 25 s que no arriba cap lectura, es torna a demanar el GPS.
setInterval(() => {
  if (st.watchId == null || demo) return;
  const last = Math.max(st.lastFixAt || 0, st.watchStartedAt || 0);
  if (Date.now() - last > 25000) restartGps(0);
}, 5000);
function stopPosition() {
  if (st.watchId != null && !st.rawListeners.size) { navigator.geolocation.clearWatch(st.watchId); st.watchId = null; }
  if (st.demoTimer) { clearInterval(st.demoTimer); st.demoTimer = null; }
}
const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
function demoEmit() {
  if (!st.demoPos) return;
  const acc = +$('#demo-acc').value, noisy = $('#demo-noise').checked;
  let p = st.demoPos;
  if (noisy) p = destination(p, Math.random() * 360, Math.abs(gauss()) * acc * 0.45);
  onRaw(p.lat, p.lng, acc, Date.now());
}
function onRaw(lat, lng, acc, ts) {
  st.gpsError = null; st.lastFixAt = Date.now(); st.lastRaw = { lat, lng, acc, ts };
  st.coarseCount = acc > 150 ? (st.coarseCount || 0) + 1 : 0;
  st.rawListeners.forEach(fn => fn({ lat, lng, acc, ts }));
  if (!$('#s-map').classList.contains('active')) return;
  const r = st.filter.process(lat, lng, acc, ts);
  st.rawAcc = acc;
  if (r.accepted) { const prev = st.pos; st.pos = r.position; onPosition(prev); }
  renderGps();
}
setInterval(() => { if ($('#s-map').classList.contains('active') && !demo && st.lastFixAt && Date.now() - st.lastFixAt > 15000) { st.gpsError = 'Fa estona que no arriba senyal GPS.'; renderGps(); } }, 5000);

const COARSE_MSG = 'El mòbil només dona una ubicació aproximada. Activeu «Ubicació precisa» per al navegador: Configuració d’Android → Aplicacions → Chrome (o Firefox) → Permisos → Ubicació.';
function renderGps() {
  const b = $('#gps-badge'), acc = st.rawAcc;
  if (demo) { b.className = 'gps-badge sim'; b.textContent = `SIMULAT ±${Math.round(acc || 0)} m`; }
  else if (st.gpsError && !st.pos) { b.className = 'gps-badge bad'; b.textContent = 'Sense GPS'; }
  else if (acc == null) { b.className = 'gps-badge'; b.textContent = 'GPS…'; }
  else { b.className = 'gps-badge ' + (acc <= 8 ? 'good' : acc <= cfg().accOk ? 'mid' : 'bad'); b.textContent = `GPS ±${Math.round(acc)} m`; }
  const w = $('#gps-warn');
  if (st.gpsError) { w.textContent = st.gpsError; w.hidden = false; }
  else if (st.coarseCount >= 2 && !demo) { w.textContent = COARSE_MSG; w.hidden = false; }
  else if (acc != null && acc > cfg().accOk) { w.textContent = `El GPS no és prou precís ara mateix (±${Math.round(acc)} m). Els cascavells són orientatius. Si sou dins del cercle i el botó no s’activa, un adult el pot desbloquejar.`; w.hidden = false; }
  else w.hidden = true;
}

// ---------- Brúixola ----------
function onOrientation(e) {
  let h = null;
  if (typeof e.webkitCompassHeading === 'number') h = e.webkitCompassHeading;
  else if (e.absolute && e.alpha != null) h = (360 - e.alpha) % 360;
  if (h == null) return;
  const so = (screen.orientation && screen.orientation.angle) || 0;
  st.heading = (h + so) % 360; st.headingAt = Date.now();
  const r = $('#compass svg'); if (r) r.style.transform = `rotate(${-st.heading}deg)`;
  const cone = st.posMarker?.getElement()?.querySelector('.heading-cone');
  if (cone) { cone.hidden = false; cone.style.transform = `rotate(${st.heading}deg)`; }
}
if ('ondeviceorientationabsolute' in window) addEventListener('deviceorientationabsolute', onOrientation);
else addEventListener('deviceorientation', onOrientation);

// ---------- Wake Lock (pantalla encesa) ----------
async function keepAwake(on) {
  try {
    if (on && cfg().wakeLock && 'wakeLock' in navigator && !st.wake) { st.wake = await navigator.wakeLock.request('screen'); st.wake.addEventListener('release', () => (st.wake = null)); }
    if (!on && st.wake) { await st.wake.release(); st.wake = null; }
  } catch { /* no suportat o denegat */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && $('#s-map').classList.contains('active')) keepAwake(true); if (document.visibilityState === 'hidden') A.stopRadar(); });

// ---------- Joc ----------
function onPosition(prev) {
  const p = st.pos; if (!p) return;
  const ll = [p.lat, p.lng];
  if (!st.posMarker) {
    st.posMarker = L.marker(ll, { icon: groupIcon(), interactive: false, zIndexOffset: 1000 }).addTo(st.map);
    st.accCircle = L.circle(ll, { radius: st.rawAcc || 10, color: '#2c5aa0', weight: 1, dashArray: '4 4', fillOpacity: 0.08, interactive: false }).addTo(st.map);
    fitView();
  } else {
    st.posMarker.setLatLng(ll); st.accCircle.setLatLng(ll); st.accCircle.setRadius(st.rawAcc || 10);
    if (prev && haversine(prev, p) > 0.8) { const g = st.posMarker.getElement()?.querySelector('.group-ic'); if (g) { g.classList.remove('walk'); void g.offsetWidth; g.classList.add('walk'); } }
    if (st.follow) st.map.panTo(ll, { animate: true, duration: 0.6 });
  }
  // distància recorreguda (ignorant el «tremolor» del GPS)
  const pr = prog();
  if (pr && !pr.tioFound) {
    if (!st.lastCounted) st.lastCounted = p;
    const d = haversine(st.lastCounted, p);
    if (d >= Math.max(3, (st.rawAcc || 5) * 0.5)) { pr.distance += d; st.lastCounted = p; if (Date.now() - st.saveTimer > 15000) { st.saveTimer = Date.now(); saveD(); } }
  }
  updateGame();
}

function fitView() {
  const a = adv(); if (!a || !st.map) return;
  const t = G.activeTarget(a, a.progress);
  const pts = [];
  if (st.pos) pts.push([st.pos.lat, st.pos.lng]);
  if (t.type !== 'done') { const c = G.circleFor(a, t, cfg().radius).center; pts.push([c.lat, c.lng]); }
  if (pts.length === 1) st.map.setView(pts[0], 18);
  else if (pts.length > 1) st.map.fitBounds(L.latLngBounds(pts).pad(0.35), { maxZoom: 19, paddingBottomRight: [0, 120] });
}

function renderTargets() {
  const a = adv(); if (!a || !st.targetLayer) return;
  st.targetLayer.clearLayers(); st.guide = null;
  const r = cfg().radius;
  for (const it of G.visibleItems(a, a.progress, r)) {
    if (it.kind === 'found' && cfg().showFound) L.marker([it.pos.lat, it.pos.lng], { icon: L.divIcon({ className: 'target-ic', html: Art.mandarinaFound({ w: 30 }), iconSize: [30, 30] }), interactive: false }).addTo(st.targetLayer);
    if (it.kind === 'clue' || it.kind === 'tio') {
      const isTio = it.kind === 'tio', c = it.circle.center;
      L.circle([c.lat, c.lng], { radius: r, color: isTio ? '#c8282e' : '#d0640a', weight: 4, fillColor: isTio ? '#e8b33a' : '#f28c1b', fillOpacity: 0.22, dashArray: isTio ? null : '10 8', interactive: false }).addTo(st.targetLayer);
      L.marker([c.lat, c.lng], { icon: L.divIcon({ className: 'target-ic bob', html: isTio ? Art.tio({ w: 70 }) : Art.mandarina({ w: 44 }), iconSize: isTio ? [70, 54] : [44, 44] }), interactive: false }).addTo(st.targetLayer);
    }
    if (it.kind === 'tio-found') L.marker([it.pos.lat, it.pos.lng], { icon: L.divIcon({ className: 'target-ic', html: Art.tio({ w: 64, blanket: true }), iconSize: [64, 50] }), interactive: false }).addTo(st.targetLayer);
  }
  renderProgress(); updateGame();
}

function renderProgress() {
  const a = adv(); if (!a) return;
  const n = a.progress.found.length, revealed = G.isTioRevealed(a, a.progress);
  $('#progress').innerHTML = a.clues.map((c, i) => `<span class="pi ${i < n ? 'done' : i === n ? 'now' : 'todo'}" title="Pell ${i + 1}">${i < n ? Art.mandarinaFound({ w: 26 }) : Art.mandarina({ w: 26 })}</span>`).join('') +
    `<span class="tio-slot" title="El Tió">${revealed ? Art.tio({ w: 34 }) : '?'}</span>`;
  $('#progress').setAttribute('aria-label', `${n} de ${a.clues.length} pells trobades`);
}

function updateGame() {
  const a = adv(); if (!a) return;
  const pr = a.progress, t = G.activeTarget(a, pr), c = cfg();
  const fb = $('#b-found'); fb.classList.toggle('tio', t.type === 'tio');
  fb.textContent = t.type === 'tio' ? '🪵 Hem trobat el Tió!' : '🍊 L’hem trobat!';
  if (t.type === 'done') { fb.disabled = true; A.stopRadar(); return; }
  const dist = G.distances(st.pos, a, t, c.radius);
  if (!dist) { setProx({ key: 'nogps', text: pr.noGps ? 'Mode sense GPS: busqueu amb el mapa!' : st.gpsError ? 'Sense GPS' : 'Buscant el GPS…' }); fb.disabled = !(pr.overrideFor === t.id || pr.noGps); st.btn = !fb.disabled; A.setRadar(null); return; }
  st.zone = G.zoneWithHysteresis(dist.dReal, st.zone, c.radar, 1);
  const z = G.capZoneForAccuracy(st.zone, st.rawAcc, c.accOk, c.radar);
  const msg = G.proximityMessage(dist.dReal, z, c.radar);
  if (msg.key === 'far') { const dz = Math.max(0, dist.dCenter - c.radius); const ap = dz < 100 ? Math.round(dz / 10) * 10 : Math.round(dz / 25) * 25; msg.text = 'Fred!'; msg.sub = `uns ${ap} m fins a la zona`; }
  setProx(msg);
  if (!st.overlay && A.getEnabled()) A.setRadar(G.intervalFor(z, c.radar)); else A.setRadar(null);
  st.btn = G.buttonEnabled({ dCenter: dist.dCenter, radius: c.radius, prev: st.btn, tol: c.tolerance + (c.adaptAcc ? G.accuracyMargin(st.rawAcc) : 0), hyst: 2, override: pr.overrideFor === t.id || !!pr.noGps });
  fb.disabled = !st.btn;
  // guia discontínua quan som lluny
  const far = c.farArrow && dist.dCenter - c.radius > 25;
  const ll = [[st.pos.lat, st.pos.lng], [dist.circle.center.lat, dist.circle.center.lng]];
  if (far) { if (!st.guide) st.guide = L.polyline(ll, { color: '#e8b33a', weight: 5, dashArray: '2 12', lineCap: 'round', interactive: false }).addTo(st.targetLayer); else st.guide.setLatLngs(ll); }
  else if (st.guide) { st.targetLayer.removeLayer(st.guide); st.guide = null; }
}
let lastProxKey = '';
function setProx(m) {
  const p = $('#prox'); p.dataset.k = m.key; $('#prox-text').innerHTML = `<b>${esc(m.text)}</b>${m.sub ? `<small>${esc(m.sub)}</small>` : ''}`;
  if (m.key !== lastProxKey && ['warm', 'hot', 'vhot', 'here'].includes(m.key)) { p.classList.remove('ring'); void p.offsetWidth; p.classList.add('ring'); }
  lastProxKey = m.key;
}

async function startGame({ fresh = false } = {}) {
  await A.unlock();
  A.setVolume(cfg().volume); A.setEnabled(cfg().sound); A.setVibration(cfg().vibration);
  const a = adv(); if (!a) return;
  if (fresh || !a.progress.startedAt) { a.progress = { ...G.newProgress(), startedAt: Date.now() }; saveD(); }
  st.zone = null; st.btn = false; st.follow = true; st.lastCounted = null; st.overlay = false;
  show('s-map'); initMap(); setLayer(cfg().mapType);
  if (st.posMarker) { st.map.removeLayer(st.posMarker); st.map.removeLayer(st.accCircle); st.posMarker = null; }
  renderSoundBtn(); renderTargets(); startPosition(); keepAwake(true); updateOfflineNote();
  if (fresh) { const b = await S.getAudio('start'); if (!(await A.playCustom(b, { maxSec: 30 }))) A.jingleBells(); }
  if (!st.pos) { const t = G.activeTarget(a, a.progress); if (t.type !== 'done') { const c = G.circleFor(a, t, cfg().radius).center; st.map.setView([c.lat, c.lng], 18); } }
}

function leaveGame() {
  A.stopAll(); stopPosition(); keepAwake(false); st.overlay = false;
  if (demo) { demo = null; data = S.load(); }
  renderWelcome(); show('s-welcome');
}

const FOUND_MSGS = [
  n => `Molt bé, ${n}! Heu trobat una altra pell de mandarina!`,
  () => 'El Tió ha passat per aquí. Seguiu buscant!',
  n => `Quins ulls, ${n}! El Tió s’ha menjat una altra mandarina.`,
  () => 'Ja falta menys! Les pells porten cap al Tió.'
];
async function onFound() {
  const a = adv(), pr = a.progress, t = G.activeTarget(a, pr);
  const ev = G.confirmFind(a, pr, t.id, st.btn && !$('#b-found').disabled);
  if (!ev) return;
  saveD(); A.stopRadar(); st.zone = null; st.btn = false; st.overlay = true;
  if (ev === 'clue') {
    A.chimes();
    const k = pr.found.length;
    $('#found-art').innerHTML = Art.mandarina({ w: 110 });
    $('#found-title').textContent = `Molt bé, ${names()}!`;
    $('#found-msg').textContent = k === 1 ? 'Heu trobat la primera pell de mandarina. El Tió ha passat per aquí!' : FOUND_MSGS[k % FOUND_MSGS.length](names());
    $('#found-count').innerHTML = a.clues.map((c, i) => i < k ? Art.mandarinaFound({ w: 34 }) : `<span style="opacity:.25">${Art.mandarina({ w: 30 })}</span>`).join('') + ` <b>${k} de ${a.clues.length}</b>`;
    $('#found-next').textContent = 'Següent pista';
    $('#ov-found').hidden = false; confetti($('#ov-found canvas'), 2200);
  } else if (ev === 'lastClue') {
    A.drumrollMagic();
    $('#tio-art').innerHTML = Art.tio({ w: 200 });
    $('#tio-msg').textContent = 'Heu trobat totes les pells de mandarina! El Tió ja és molt a prop. Ara sí, anem a buscar-lo!';
    $('#ov-tio').hidden = false; confetti($('#ov-tio canvas'), 3500, ['#e8b33a', '#f7d77a', '#fff']);
    setTimeout(async () => { if ($('#ov-tio').hidden) return; const blob = (await S.getAudio('tioAppear')) || (await S.getAudio('tioFound')); if (!(await A.playCustom(blob, { maxSec: 25 }))) A.cagaTio({ withSticks: false }); }, 1900);
  } else if (ev === 'tio') {
    showFinal();
  }
  renderTargets();
}
function closeCelebration(id) {
  $(id).hidden = true; st.overlay = false; A.stopMelodies(); st.follow = true; fitView(); updateGame();
}

const SONG = ['Caga tió,', 'caga torró,', 'avellanes i mató.', 'Si no cagues bé,', 'et donaré un cop de bastó.', 'Caga tió!'];
async function showFinal() {
  const a = adv(), pr = a.progress;
  A.stopRadar(); keepAwake(false);
  $('#final-art').innerHTML = data.explorers.slice(0, 2).map(e => Art.avatar(e, { w: 62 })).join('') + Art.tio({ w: 150, blanket: true }) + data.explorers.slice(2, 4).map(e => Art.avatar(e, { w: 62 })).join('');
  $('#final-msg').textContent = `Enhorabona, ${names()}! Heu trobat el Tió! Ara toca portar-lo a casa, tapar-lo amb una manta i donar-li molt de menjar!`;
  const min = Math.max(1, Math.round(((pr.finishedAt || Date.now()) - (pr.startedAt || Date.now())) / 60000));
  const km = pr.distance >= 1000 ? (pr.distance / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(pr.distance) + ' m';
  $('#final-stats').innerHTML = `<div><b>${min}</b><small>minuts</small></div><div><b>${a.clues.length}</b><small>pells trobades</small></div><div><b>${km}</b><small>recorregut aprox.</small></div>`;
  const hasSong = !!(await S.getAudio('tioFound'));
  const lines = hasSong ? userLyrics() : SONG;
  $('#final-song').hidden = !lines.length;
  $('#final-song').innerHTML = lines.map(l => `<span>${esc(l)}</span>`).join('<br>');
  $('#final-song-b').textContent = hasSong ? '🎵 Tornar a posar la cançó' : '🎵 Cantar el Caga Tió';
  $('#ov-final').hidden = false; confetti($('#ov-final canvas'), 6000);
  setTimeout(singSong, 700);
}
const userLyrics = () => String(cfg().songLyrics || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(0, 80);
let lyricT = null;
async function singSong() {
  clearInterval(lyricT);
  const blob = await S.getAudio('tioFound');
  const custom = await A.playCustom(blob);
  const spans = $$('#final-song span'), box = $('#final-song');
  const mark = i => { spans.forEach((x, k) => x.classList.toggle('on', k === i)); const s = spans[i]; if (s && box.scrollHeight > box.clientHeight) box.scrollTop = s.offsetTop - box.offsetTop - box.clientHeight / 2 + 12; };
  if (custom) {
    // La lletra avança segons el temps de la cançó (aproximat: es reparteix per igual entre les línies)
    const t0 = Date.now();
    lyricT = setInterval(() => {
      const p = A.customProgress();
      if (!p) { if (Date.now() - t0 > 3000) { clearInterval(lyricT); mark(-1); } return; }
      const lead = Math.max(0, (cfg().lyricsDelay || 0));
      const f = Math.max(0, (p.t - lead) / Math.max(1, p.d - lead));
      mark(Math.min(spans.length - 1, Math.floor(f * spans.length)));
    }, 250);
    return;
  }
  const dur = A.cagaTio(), step = (dur * 1000) / (spans.length + 0.5);
  spans.forEach((s, i) => setTimeout(() => mark(i), i * step));
  setTimeout(() => mark(-1), spans.length * step + 800);
}
async function showDiploma() {
  const a = adv(), pr = a.progress;
  const min = Math.max(1, Math.round(((pr.finishedAt || Date.now()) - (pr.startedAt || Date.now())) / 60000));
  const km = pr.distance >= 1000 ? (pr.distance / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(pr.distance) + ' m recorreguts';
  const svg = Art.diplomaSVG({ names: names(), date: new Date().toLocaleDateString('ca-ES', { day: 'numeric', month: 'long', year: 'numeric' }), clues: a.clues.length, minutes: min, km, explorers: data.explorers });
  let src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  try {
    const img = new Image(); img.src = src; await img.decode();
    const cv = document.createElement('canvas'); cv.width = 1200; cv.height = 880; cv.getContext('2d').drawImage(img, 0, 0, 1200, 880);
    src = cv.toDataURL('image/png');
  } catch { /* es mostra l'SVG */ }
  await dialog('Diploma d’exploradores del Tió', `<img class="diploma-img" src="${src}" alt="Diploma d'exploradores del Tió"><p class="muted">Per desar-lo: manteniu el dit sobre la imatge i trieu «Baixa la imatge», o feu servir el botó.</p><a class="btn gold" style="display:block;text-align:center;text-decoration:none" download="diploma-tio.png" href="${src}">Desar el diploma</a>`, [{ label: 'Tancar', cls: 'primary' }]);
}

// ---------- Confeti ----------
function confetti(cv, ms = 3000, cols = ['#c8282e', '#e8b33a', '#2c6a46', '#f28c1b', '#fbf3e2']) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ctx = cv.getContext('2d'); const W = (cv.width = innerWidth), H = (cv.height = innerHeight);
  const ps = Array.from({ length: 140 }, () => ({ x: Math.random() * W, y: -20 - Math.random() * H * 0.5, r: 4 + Math.random() * 6, c: cols[Math.floor(Math.random() * cols.length)], vy: 2 + Math.random() * 3, vx: -1.5 + Math.random() * 3, a: Math.random() * 6, va: -0.2 + Math.random() * 0.4, star: Math.random() < 0.25 }));
  const t0 = performance.now();
  (function f(now) {
    ctx.clearRect(0, 0, W, H);
    for (const p of ps) {
      p.x += p.vx; p.y += p.vy; p.a += p.va; if (p.y > H + 20 && now - t0 < ms - 800) { p.y = -10; p.x = Math.random() * W; }
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c;
      if (p.star) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? p.r * 0.45 : p.r; ctx.lineTo(r * Math.cos(i * Math.PI / 5), r * Math.sin(i * Math.PI / 5)); } ctx.fill(); }
      else ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
      ctx.restore();
    }
    if (now - t0 < ms) requestAnimationFrame(f); else ctx.clearRect(0, 0, W, H);
  })(t0);
}

// ---------- So ----------
const BELL_ON = Art.bellIcon({ w: 28 });
function renderSoundBtn() { const on = cfg().sound; $('#b-sound').innerHTML = on ? BELL_ON : `<span style="position:relative;display:grid">${BELL_ON}<b style="position:absolute;inset:0;display:grid;place-items:center;color:#c8282e;font-size:30px">⁄</b></span>`; $('#b-sound').setAttribute('aria-label', on ? 'So activat' : 'So desactivat'); }
$('#b-sound').onclick = async () => { await A.unlock(); data.settings.sound = !cfg().sound; saveReal(); A.setEnabled(cfg().sound); renderSoundBtn(); toast(cfg().sound ? 'So activat' : 'So desactivat'); updateGame(); };

// ---------- Pantalla de benvinguda ----------
function renderWelcome() {
  $('#welcome-scene').innerHTML = Art.welcomeScene(data.explorers);
  $('#b-adult').innerHTML = Art.gearIcon({ w: 20 });
  const a = adv(), pr = a?.progress;
  const inProgress = a && pr.startedAt && !pr.tioFound && G.adventureProblems(a).length === 0;
  $('#b-continue').hidden = !inProgress;
  let framed = false; try { framed = window.top !== window; } catch { framed = true; }
  if (framed) { $('#welcome-hint').textContent = 'Vista prèvia: aquí no hi ha GPS ni teseles de mapa. Feu servir «Provar el joc» (toqueu el mapa per moure-us) o el menú d’adults (PIN 1234).'; return; }
  $('#welcome-hint').textContent = !a ? 'Un adult ha de preparar abans l’aventura al bosc (botó ⚙ de dalt).' : G.adventureProblems(a).length ? 'L’aventura encara no està preparada del tot. Cal el menú d’adults (⚙).' : `Aventura: ${a.name} · ${a.clues.length} pells de mandarina`;
}
$('#b-start').onclick = async () => {
  await A.unlock();
  const a = adv();
  if (!a || G.adventureProblems(a).length) {
    const r = await dialog('L’aventura no està preparada', `<p>${a ? esc(G.adventureProblems(a).join(' ')) : 'Encara no hi ha cap aventura.'}</p><p>Un adult ha d’anar al bosc, amagar el Tió i registrar les pells de mandarina des del menú d’adults.</p>`, [{ label: 'Provar el joc', value: 'demo' }, { label: 'Menú d’adults', value: 'adult', cls: 'primary' }]);
    if (r === 'demo') startDemo(); else if (r === 'adult') openAdult();
    return;
  }
  if (a.progress.startedAt && !a.progress.tioFound && a.progress.found.length) {
    const r = await dialog('Ja hi ha una aventura començada', `<p>Porteu ${a.progress.found.length} de ${a.clues.length} pells trobades.</p>`, [{ label: 'Començar de nou', value: 'new' }, { label: 'Continuar', value: 'cont', cls: 'primary' }]);
    if (r === 'cont') return startGame();
    if (r === 'new') { if (!(await askPin('PIN per començar de nou'))) return; }
    else return;
  }
  st.teamThen = () => startGame({ fresh: true });
  renderTeam(); show('s-team');
};
$('#b-continue').onclick = () => startGame();
$('#b-demo').onclick = () => startDemo();
$('#b-adult').onclick = () => openAdult();

// ---------- Exploradores ----------
const ROWS = [['size', 'Mida', [['gran', 'Gran'], ['petit', 'Petit']]], ['kind', 'Avatar', [['nena', 'Nena'], ['nen', 'Nen']]]];
const SW = [['hair', 'Cabell', S.HAIR], ['skin', 'Pell', S.SKIN], ['hat', 'Gorro', S.WOOL], ['scarf', 'Bufanda', S.WOOL]];
function renderTeam() {
  const list = $('#team-list');
  list.innerHTML = data.explorers.map((e, i) => `<div class="ex-card" data-i="${i}">
    <div class="ex-av">${Art.avatar(e, { w: 54 })}</div>
    <input class="ex-name" value="${esc(e.name)}" maxlength="16" placeholder="Nom" aria-label="Nom de l'avatar ${i + 1}" autocomplete="off">
    <div class="ex-opts">
      ${ROWS.map(([k, lab, opts]) => `<div class="opt-row"><span>${lab}</span>${opts.map(([v, t]) => `<button class="chip ${e[k] === v ? 'on' : ''}" data-k="${k}" data-v="${v}">${t}</button>`).join('')}</div>`).join('')}
      ${SW.map(([k, lab, pal]) => `<div class="opt-row"><span>${lab}</span>${Object.entries(pal).map(([v, col]) => `<button class="sw ${e[k] === v ? 'on' : ''}" style="background:${col}" data-k="${k}" data-v="${v}" aria-label="${lab} ${v}"></button>`).join('')}</div>`).join('')}
    </div>
    ${data.explorers.length > 1 ? `<button class="btn small danger ex-del">Treure</button>` : ''}
  </div>`).join('');
  $('#b-add-ex').hidden = data.explorers.length >= 4;
  list.querySelectorAll('.ex-card').forEach(card => {
    const i = +card.dataset.i, e = data.explorers[i];
    card.querySelector('.ex-name').oninput = ev => { e.name = ev.target.value.slice(0, 16); saveReal(); };
    card.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { e[b.dataset.k] = b.dataset.v; saveReal(); renderTeam(); });
    const del = card.querySelector('.ex-del'); if (del) del.onclick = () => { data.explorers.splice(i, 1); saveReal(); renderTeam(); };
  });
}
$('#b-add-ex').onclick = () => {
  const keys = Object.keys(S.WOOL), r = () => keys[Math.floor(Math.random() * keys.length)];
  data.explorers.push({ id: S.uid(), name: '', size: 'petit', kind: 'nena', hair: 'fosc', skin: 'mitjana', hat: r(), scarf: r() }); saveReal(); renderTeam();
  setTimeout(() => [...$$('.ex-name')].pop()?.focus(), 50);
};
$('#b-go').onclick = () => {
  if (data.explorers.some(e => !e.name.trim())) { toast('Falta escriure algun nom'); $$('.ex-name').find(i => !i.value.trim())?.focus(); return; }
  refreshGroupIcon(); renderWelcome();
  const fn = st.teamThen; st.teamThen = null; (fn || (() => show('s-welcome')))();
};
$$('[data-back]').forEach(b => b.onclick = () => { if (st.teamBack) { const f = st.teamBack; st.teamBack = null; f(); } else { if (demo) { demo = null; data = S.load(); } st.teamThen = null; show('s-welcome'); } });

// ---------- Botons del mapa ----------
$('#b-found').onclick = onFound;
$('#found-next').onclick = () => closeCelebration('#ov-found');
$('#tio-go').onclick = () => closeCelebration('#ov-tio');
$('#final-home').onclick = () => { clearInterval(lyricT); $('#ov-final').hidden = true; leaveGame(); };
$('#final-song-b').onclick = async () => { await A.unlock(); singSong(); };
$('#final-diploma').onclick = showDiploma;
$('#b-center').onclick = () => { st.follow = true; if (st.pos) st.map.setView([st.pos.lat, st.pos.lng], Math.max(st.map.getZoom(), 18)); else fitView(); };
$('#b-exit').onclick = async () => { if (await confirmDlg('Sortir de l’aventura?', 'El progrés queda desat i podreu continuar després.', 'Sortir')) leaveGame(); };
$('#b-unlock').onclick = async () => {
  const a = adv(), t = G.activeTarget(a, a.progress); if (t.type === 'done') return;
  if (!(await askPin('Desbloqueig excepcional'))) return;
  const r = await dialog('El GPS no funciona bé?', `<p>Podeu habilitar el botó només per a aquesta pista, o passar a <b>mode sense GPS</b> per a tota l’aventura: el botó estarà sempre actiu i les nenes buscaran guiant-se pel mapa i per vosaltres.</p><p class="muted">Cap pista s’avança sola: sempre cal prémer el botó.</p>`,
    [{ label: 'Cancel·lar', value: null }, { label: 'Només aquesta pista', value: 'one', cls: 'gold' }, { label: a.progress.noGps ? 'Treure el mode sense GPS' : 'Mode sense GPS', value: 'all', cls: 'primary' }]);
  if (!r) return;
  if (r === 'one') { a.progress.overrideFor = t.id; toast('Botó habilitat. Premeu-lo només quan hàgiu trobat l’objecte de veritat.', 4200); }
  else { a.progress.noGps = !a.progress.noGps; toast(a.progress.noGps ? 'Mode sense GPS activat: el botó queda sempre actiu.' : 'Mode sense GPS desactivat.', 4200); }
  saveD(); updateGame();
};
$('#b-layers').onclick = () => {
  $('#layer-list').innerHTML = Object.entries(LAYERS).map(([k, l]) => `<button data-l="${k}" class="${k === st.layerKey ? 'on' : ''}">${l.name}<small>${l.desc}</small></button>`).join('');
  $$('#layer-list button').forEach(b => b.onclick = () => { setLayer(b.dataset.l); data.settings.mapType = b.dataset.l; saveReal(); $('#ov-layers').hidden = true; });
  $('#ov-layers').hidden = false;
};
$('#compass').innerHTML = Art.compassIcon({ w: 40 });
$('#prox-bell').innerHTML = Art.bellIcon({ w: 34 });
A.onBell(iv => { if (iv < 0.4) return; const p = $('#prox'); p.classList.remove('ring'); void p.offsetWidth; p.classList.add('ring'); });
// moure's amb el pad en mode de prova
let padT;
$$('#demo-pad [data-move]').forEach(b => {
  const step = () => { if (!st.demoPos) return; st.demoPos = destination(st.demoPos, +b.dataset.move, 2); demoEmit(); };
  b.addEventListener('pointerdown', e => { e.preventDefault(); step(); clearInterval(padT); padT = setInterval(step, 350); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => clearInterval(padT)));
});
$('#demo-acc').onchange = demoEmit;

// ---------- Mode de prova ----------
function demoAdventureAround(center) {
  const a = S.newAdventure('Ruta de prova');
  let p = center; const brs = [35, 95, 20, 150, 60];
  for (let i = 0; i < 4; i++) { p = destination(p, brs[i], 32 + i * 6); a.clues.push({ id: S.uid(), lat: p.lat, lng: p.lng, acc: 4, name: `Pell ${i + 1}`, notes: '' }); }
  p = destination(p, brs[4], 40); a.tio = { lat: p.lat, lng: p.lng, acc: 4 };
  return a;
}
async function startDemo() {
  await A.unlock();
  const real = adv();
  const opts = [{ label: 'Cancel·lar', value: null }, { label: 'Ruta de prova', value: 'auto', cls: 'primary' }];
  if (real && !G.adventureProblems(real).length) opts.splice(1, 0, { label: 'La meva aventura (còpia)', value: 'copy', cls: 'gold' });
  const r = await dialog('Provar el joc', `<p>El mode de prova simula el GPS: toqueu el mapa o feu servir les fletxes per moure les exploradores.</p><p class="muted">No modifica cap aventura real.</p>`, opts);
  if (!r) return;
  let a;
  if (r === 'copy') { a = JSON.parse(JSON.stringify(real)); a.id = real.id; a.name = real.name + ' (prova)'; }
  else { const c = real?.clues[0] ? { lat: real.clues[0].lat, lng: real.clues[0].lng } : { lat: 41.4189, lng: 2.1080 }; a = demoAdventureAround(c); }
  a.progress = G.newProgress();
  demo = { version: 1, settings: data.settings, explorers: data.explorers, adventures: [a], activeId: a.id };
  const first = a.clues[0];
  st.demoPos = destination(first, 210, 45);
  st.teamThen = () => startGame({ fresh: true });
  renderTeam(); show('s-team');
}

// ---------- Menú d'adults ----------
async function openAdult() {
  if (!(await askPin())) return;
  A.unlock();
  st.editId = data.activeId; show('s-adult'); renderAdult('advs');
}
$('#b-adult-close').onclick = () => { closeAdminGps(); stopGpsTest(); renderWelcome(); show('s-welcome'); };
$$('.tabs button').forEach(b => b.onclick = () => renderAdult(b.dataset.tab));
function renderAdult(tab) {
  $$('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $$('.tab').forEach(t => (t.hidden = t.id !== 'tab-' + tab));
  $('#pin-warn').hidden = cfg().pinChanged;
  if (tab !== 'edit') closeAdminGps();
  if (tab !== 'more') stopGpsTest();
  ({ advs: renderAdvs, edit: renderEdit, cfg: renderCfg, more: renderMore })[tab]();
}

function advStatus(a) {
  const p = a.progress;
  if (p.tioFound) return '<span class="badge">Acabada</span>';
  if (p.startedAt) return `<span class="badge warn">En curs: ${p.found.length}/${a.clues.length}</span>`;
  return '';
}
function renderAdvs() {
  const el = $('#tab-advs');
  el.innerHTML = `<div class="card"><h3>Les vostres aventures</h3>
    ${data.adventures.length ? '' : '<p class="muted">Encara no n’hi ha cap. Creeu-ne una i aneu al bosc a preparar-la.</p>'}
    ${data.adventures.map(a => `<div class="adv ${a.id === data.activeId ? 'active' : ''}" data-id="${a.id}">
      <div class="row spread"><span class="adv-name">${esc(a.name)}</span>${a.id === data.activeId ? '<span class="badge">Activa</span>' : ''}</div>
      <div class="muted">${a.clues.length} pells · Tió ${a.tio ? 'desat ✓' : 'sense desar ✗'} ${advStatus(a)}</div>
      <div class="row">
        ${a.id !== data.activeId ? '<button class="btn small" data-act="activate">Activar</button>' : ''}
        <button class="btn small" data-act="edit">Preparar</button>
        <button class="btn small" data-act="rename">Canviar nom</button>
        <button class="btn small" data-act="dup">Duplicar</button>
        <button class="btn small" data-act="reset">Reiniciar progrés</button>
        <button class="btn small" data-act="export">Exportar</button>
        <button class="btn small danger" data-act="del">Eliminar</button>
      </div></div>`).join('')}
    <button class="btn primary" id="a-new">+ Nova aventura</button></div>
    <div class="card"><h3>Còpies de seguretat</h3><p class="muted">Deseu un fitxer JSON amb totes les aventures (el PIN no s’hi inclou). En importar, les aventures s’afegeixen sense esborrar-ne cap.</p>
      <div class="row"><button class="btn small" id="a-export">Exportar-ho tot</button><label class="btn small" style="display:inline-grid;place-items:center">Importar…<input type="file" id="a-import" accept="application/json,.json" hidden></label></div></div>`;
  el.querySelectorAll('.adv').forEach(row => row.querySelectorAll('[data-act]').forEach(b => b.onclick = () => advAction(row.dataset.id, b.dataset.act)));
  $('#a-new').onclick = async () => {
    const v = await ask('Nova aventura', [{ label: 'Nom de l’aventura', value: `Tió ${new Date().getFullYear()}`, max: 40 }]);
    if (!v) return;
    const a = S.newAdventure(v[0].trim() || 'Nova aventura'); data.adventures.push(a); data.activeId = a.id; st.editId = a.id; saveReal(); renderAdult('edit');
  };
  $('#a-export').onclick = () => downloadText(S.exportJSON(data), `tio-aventures-${new Date().toISOString().slice(0, 10)}.json`);
  $('#a-import').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const n = S.importJSON(data, await f.text()); if (!data.activeId && data.adventures[0]) data.activeId = data.adventures[0].id; saveReal(); toast(`${n} aventures importades`); renderAdvs(); }
    catch (err) { dialog('No s’ha pogut importar', `<p>${esc(err.message)}</p>`, [{ label: 'D’acord', cls: 'primary' }]); }
  };
}
async function advAction(id, act) {
  const a = data.adventures.find(x => x.id === id); if (!a) return;
  if (act === 'activate') { data.activeId = id; saveReal(); toast('Aventura activada'); }
  if (act === 'edit') { st.editId = id; return renderAdult('edit'); }
  if (act === 'rename') { const v = await ask('Canviar el nom', [{ label: 'Nom', value: a.name, max: 40 }]); if (v && v[0].trim()) { a.name = v[0].trim(); saveReal(); } }
  if (act === 'dup') { const c = JSON.parse(JSON.stringify(a)); c.id = S.uid(); c.seedSalt = S.uid(); c.name = a.name + ' (còpia)'; c.progress = G.newProgress(); c.clues.forEach(x => (x.id = S.uid())); data.adventures.push(c); saveReal(); toast('Aventura duplicada'); }
  if (act === 'reset') { if (await confirmDlg('Reiniciar el progrés?', `Es tornarà a començar «${esc(a.name)}» des de la primera pell. Les ubicacions es mantenen.`, 'Reiniciar', 'primary')) { a.progress = G.newProgress(); saveReal(); toast('Progrés reiniciat'); } }
  if (act === 'export') downloadText(S.exportJSON(data, a.id), `tio-${a.name.replace(/[^\w\-]+/g, '_')}.json`);
  if (act === 'del') { if (await confirmDlg('Eliminar l’aventura?', `S’esborrarà «${esc(a.name)}» i totes les seves ubicacions. No es pot desfer (si no teniu còpia).`, 'Eliminar', 'danger')) { data.adventures = data.adventures.filter(x => x.id !== id); if (data.activeId === id) data.activeId = data.adventures[0]?.id || null; saveReal(); } }
  renderAdvs();
}
function downloadText(text, name) {
  try {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  } catch { /* res */ }
  dialog('Còpia de seguretat', `<p class="muted">Si la baixada no comença, copieu aquest text i deseu-lo en un fitxer .json.</p><textarea style="width:100%;height:160px;font-size:12px" readonly>${esc(text)}</textarea>`, [{ label: 'Copiar', value: 'copy' }, { label: 'Tancar', cls: 'primary' }]).then(r => { if (r === 'copy') navigator.clipboard?.writeText(text).then(() => toast('Copiat'), () => toast('No s’ha pogut copiar')); });
}

// --- Preparar l'aventura (mapa d'adults) ---
const editAdv = () => data.adventures.find(a => a.id === st.editId) || adv();
function closeAdminGps() { if (st.adminRaw) { st.rawListeners.delete(st.adminRaw); st.adminRaw = null; } if (!$('#s-map').classList.contains('active')) stopPosition(); }
function renderEdit() {
  const el = $('#tab-edit'), a = editAdv();
  if (!a) { el.innerHTML = '<div class="card"><p>Primer creeu una aventura a la pestanya «Aventures».</p></div>'; return; }
  st.editId = a.id;
  const probs = G.adventureProblems(a);
  el.innerHTML = `<div class="card">
    <div class="row spread"><h3>${esc(a.name)}</h3>${a.id === data.activeId ? '<span class="badge">Activa</span>' : '<button class="btn small" id="e-activate">Activar</button>'}</div>
    ${a.progress.startedAt ? '<p class="problems">Aquesta aventura ja s’ha començat. Si canvieu pistes o l’ordre, reinicieu-ne el progrés.</p>' : ''}
    <p id="e-probs" class="problems ${probs.length ? '' : 'ok'}">${probs.length ? probs.join('<br>') : 'Aventura llesta per jugar ✓'}</p>
    <p class="muted" id="e-gps">La vostra posició: esperant el GPS…</p>
    <div id="amap" class="amap"></div>
    <div class="edit-acts">
      <button class="btn primary" id="e-add-gps">🍊 Afegir pell de mandarina</button>
      <button class="btn ghost" id="e-add-map">📍 Afegir pell tocant el mapa</button>
      <button class="btn gold" id="e-tio-gps">🪵 Guardar la ubicació del Tió</button>
      <button class="btn ghost" id="e-tio-map">📍 Tió tocant el mapa</button>
    </div>
    <p class="small-print">Els cercles discontinus mostren la zona que veuran les nenes (desplaçada de manera estable). El punt petit és la posició real. Podeu arrossegar els marcadors per corregir-los.</p>
  </div>
  <div class="card"><h3>Ordre del recorregut</h3>
    <p class="muted">La pell 1 és la primera que buscaran les nenes; l’última les porta al Tió.</p>
    <div id="e-order"></div>
    <ol class="clue-list" id="e-list"></ol></div>`;
  $('#e-activate')?.addEventListener('click', () => { data.activeId = a.id; saveReal(); renderEdit(); });
  $('#e-add-gps').onclick = () => capture('clue');
  $('#e-tio-gps').onclick = () => capture('tio');
  $('#e-add-map').onclick = () => { st.picking = 'clue'; $('#amap').classList.add('picking'); toast('Toqueu el mapa on heu deixat la pell'); };
  $('#e-tio-map').onclick = () => { st.picking = 'tio'; $('#amap').classList.add('picking'); toast('Toqueu el mapa on heu amagat el Tió'); };
  // mapa
  if (st.amap) { st.amap.remove(); st.amap = null; st.aBase = null; }
  st.amap = L.map('amap', { maxZoom: 21, zoomSnap: 0.5 });
  st.amap.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
  st.aBase = makeTiles(cfg().mapType).addTo(st.amap);
  st.aLayer = L.layerGroup().addTo(st.amap);
  st.aPos = null;
  st.amap.on('click', e => {
    if (!st.picking) return;
    const kind = st.picking; st.picking = null; $('#amap').classList.remove('picking');
    const p = { lat: e.latlng.lat, lng: e.latlng.lng, acc: null };
    if (kind === 'clue') a.clues.push({ id: S.uid(), ...p, name: '', notes: 'Afegida des del mapa' }); else a.tio = p;
    saveReal(); drawAdminMap(true); renderClueList(); refreshProblems();
  });
  drawAdminMap(true); renderClueList();
  // GPS en directe per a l'adult
  st.adminRaw = r => {
    $('#e-gps').textContent = `La vostra posició: ±${Math.round(r.acc)} m ${r.acc > cfg().accOk ? '(precisió baixa)' : ''}`;
    if (!st.amap) return;
    if (!st.aPos) { st.aPos = L.circleMarker([r.lat, r.lng], { radius: 8, color: '#fff', weight: 3, fillColor: '#2c5aa0', fillOpacity: 1 }).addTo(st.amap); if (!a.clues.length && !a.tio) st.amap.setView([r.lat, r.lng], 18); }
    else st.aPos.setLatLng([r.lat, r.lng]);
  };
  addRawListener(st.adminRaw);
  setTimeout(() => st.amap?.invalidateSize(), 80);
}
function refreshProblems() { const a = editAdv(), probs = G.adventureProblems(a), el = $('#e-probs'); if (el) { el.className = 'problems ' + (probs.length ? '' : 'ok'); el.innerHTML = probs.length ? probs.join('<br>') : 'Aventura llesta per jugar ✓'; } }
function drawAdminMap(fit) {
  const a = editAdv(); if (!st.amap) return;
  st.aLayer.clearLayers(); const r = cfg().radius, pts = [];
  const add = (item, label, isTio, onMove) => {
    const tgt = { id: isTio ? 'tio' : item.id, item }, c = G.circleFor(a, tgt, r).center;
    L.circle([c.lat, c.lng], { radius: r, color: isTio ? '#c8282e' : '#d0640a', weight: 2, dashArray: '6 6', fillOpacity: 0.12, interactive: false }).addTo(st.aLayer);
    L.circleMarker([item.lat, item.lng], { radius: 3, color: '#000', weight: 1, fillColor: '#fff', fillOpacity: 1, interactive: false }).addTo(st.aLayer);
    const m = L.marker([item.lat, item.lng], { draggable: true, icon: L.divIcon({ className: '', html: `<div class="adm-ic ${isTio ? 'tio' : ''}">${label}</div>`, iconSize: isTio ? [40, 40] : [34, 34], iconAnchor: isTio ? [20, 46] : [17, 40] }) }).addTo(st.aLayer);
    m.on('dragend', () => { const ll = m.getLatLng(); onMove(ll); saveReal(); drawAdminMap(false); renderClueList(); toast('Coordenades modificades'); });
    pts.push([item.lat, item.lng]);
  };
  a.clues.forEach((c, i) => add(c, i + 1, false, ll => { c.lat = ll.lat; c.lng = ll.lng; c.acc = null; }));
  if (a.tio) add(a.tio, '🪵', true, ll => { a.tio.lat = ll.lat; a.tio.lng = ll.lng; a.tio.acc = null; });
  if (a.clues.length > 1) L.polyline(a.clues.map(c => [c.lat, c.lng]).concat(a.tio ? [[a.tio.lat, a.tio.lng]] : []), { color: '#2f7d4a', weight: 2, dashArray: '2 6', interactive: false }).addTo(st.aLayer);
  if (fit) { if (pts.length > 1) st.amap.fitBounds(pts, { padding: [30, 30], maxZoom: 19 }); else if (pts.length) st.amap.setView(pts[0], 18); else st.amap.setView([41.6, 1.8], 8); }
}
function renderOrderTools() {
  const a = editAdv(), box = $('#e-order'); if (!box) return;
  const rev = G.looksReversed(a);
  box.innerHTML = (rev ? `<p class="problems">Sembla que heu posat les pells des del Tió cap enrere: ara la pell 1 és la que queda més a prop del Tió. Si les nenes han de començar per l’altra punta, invertiu l’ordre.</p>` : '') +
    (a.clues.length > 1 ? `<div class="row" style="margin:8px 0"><button class="btn small ${rev ? 'primary' : ''}" id="e-reverse">⇅ Invertir l’ordre de les pells</button></div>` : '');
  $('#e-reverse')?.addEventListener('click', async () => {
    const started = a.progress.startedAt || a.progress.found.length;
    if (started && !(await confirmDlg('Invertir l’ordre?', 'Aquesta aventura ja s’ha començat. En invertir l’ordre se’n reiniciarà el progrés.', 'Invertir i reiniciar'))) return;
    a.clues.reverse(); if (started) a.progress = G.newProgress();
    saveReal(); drawAdminMap(false); renderClueList(); refreshProblems();
    toast(`Ordre invertit: ara la pell 1 és la més lluny del Tió`);
  });
}
function renderClueList() {
  renderOrderTools();
  const a = editAdv(), ul = $('#e-list'); if (!ul) return;
  const accTxt = x => x.acc ? `±${x.acc} m` : 'manual';
  ul.innerHTML = a.clues.map((c, i) => `<li data-i="${i}"><span class="n">${i + 1}</span><div><b>${esc(c.name || 'Pell ' + (i + 1))}</b><div class="muted">${accTxt(c)}${c.notes ? ' · ' + esc(c.notes) : ''}</div></div>
    <div class="acts"><button data-a="up" aria-label="Pujar" ${i ? '' : 'disabled'}>↑</button><button data-a="down" aria-label="Baixar" ${i < a.clues.length - 1 ? '' : 'disabled'}>↓</button><button data-a="edit" aria-label="Editar">✎</button><button data-a="del" aria-label="Eliminar">🗑</button></div></li>`).join('') +
    (a.tio ? `<li data-i="tio"><span class="n tio">T</span><div><b>El Tió</b><div class="muted">${accTxt(a.tio)} · ocult fins a l’última pell</div></div><div class="acts"><button data-a="edit" aria-label="Editar">✎</button><button data-a="del" aria-label="Eliminar">🗑</button></div></li>` : '<li><span class="n tio">T</span><div class="muted">Falta guardar la ubicació del Tió</div><span></span></li>') +
    (a.clues.length ? '' : '<li><span class="n">?</span><div class="muted">Encara no hi ha cap pell. Al bosc, deixeu la pell a terra i premeu «Afegir pell de mandarina».</div><span></span></li>');
  ul.querySelectorAll('li[data-i]').forEach(li => li.querySelectorAll('[data-a]').forEach(b => b.onclick = () => clueAction(li.dataset.i, b.dataset.a)));
}
async function clueAction(i, act) {
  const a = editAdv(), isTio = i === 'tio', item = isTio ? a.tio : a.clues[+i];
  if (act === 'up' || act === 'down') { const j = +i + (act === 'up' ? -1 : 1); [a.clues[+i], a.clues[j]] = [a.clues[j], a.clues[+i]]; }
  if (act === 'del') { if (!(await confirmDlg(isTio ? 'Esborrar el Tió?' : 'Esborrar la pell?', 'Se’n perdrà la ubicació.', 'Esborrar', 'danger'))) return; if (isTio) a.tio = null; else a.clues.splice(+i, 1); }
  if (act === 'edit') {
    const f = isTio ? [] : [{ label: 'Nom', value: item.name, max: 40 }, { label: 'Observacions', value: item.notes, max: 120 }];
    const v = await ask(isTio ? 'Ubicació del Tió' : `Pell ${+i + 1}`, [...f, { label: 'Latitud', value: item.lat.toFixed(7), type: 'number', step: 'any', inputmode: 'decimal' }, { label: 'Longitud', value: item.lng.toFixed(7), type: 'number', step: 'any', inputmode: 'decimal' }]);
    if (!v) return;
    const [lat, lng] = v.slice(-2).map(Number);
    if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) { toast('Coordenades no vàlides'); return; }
    if (!isTio) { item.name = v[0].trim(); item.notes = v[1].trim(); }
    if (lat !== +item.lat.toFixed(7) || lng !== +item.lng.toFixed(7)) { item.lat = lat; item.lng = lng; item.acc = null; }
  }
  saveReal(); drawAdminMap(false); renderClueList(); refreshProblems();
}

// --- Captura GPS amb mitjana ---
function capture(kind) {
  const a = editAdv(); const samples = []; const t0 = Date.now(), DUR = 20000;
  $('#cap-title').textContent = kind === 'tio' ? '🪵 Guardant la ubicació del Tió' : `🍊 Pell de mandarina ${a.clues.length + 1}`;
  $('#cap-name').parentElement.hidden = kind === 'tio'; $('#cap-notes').parentElement.hidden = kind === 'tio';
  $('#cap-name').value = ''; $('#cap-notes').value = ''; $('#cap-save').disabled = true; $('#cap-save').textContent = 'Desar'; $('#cap-bar').style.width = '0';
  $('#cap-stats').textContent = 'Esperant el GPS…'; $('#cap-warn').textContent = ''; $('#cap-map').hidden = true;
  $('#ov-capture').hidden = false;
  let res = null;
  const tick = setInterval(() => { // compte enrere i ajuda si no arriba res
    const s = Math.round((Date.now() - t0) / 1000);
    if (!samples.length) {
      $('#cap-stats').textContent = `Esperant el GPS… (${s} s)`;
      if (s >= 20) { $('#cap-warn').textContent = st.coarseCount ? COARSE_MSG : 'No arriba senyal GPS. Comproveu que la ubicació del mòbil està activada i en mode precís, i sortiu a un lloc més obert. També la podeu col·locar tocant el mapa.'; $('#cap-map').hidden = false; }
    }
  }, 1000);
  const listener = r => {
    samples.push(r); res = averageReadings(samples);
    const el = Math.min(1, (Date.now() - t0) / DUR);
    $('#cap-bar').style.width = Math.round(el * 100) + '%';
    $('#cap-stats').textContent = `Lectures: ${res.total} · ara ±${Math.round(r.acc)} m · millor ±${Math.round(res.best)} m · estimació ±${Math.round(res.acc)} m`;
    const poor = res.acc > cfg().accOk;
    $('#cap-warn').textContent = r.acc > 150 ? COARSE_MSG : poor ? 'Precisió baixa: espereu uns segons més si podeu, o deseu igualment i, si cal, corregiu-la després arrossegant el marcador al mapa.' : '';
    $('#cap-map').hidden = !poor;
    $('#cap-save').disabled = false;
    $('#cap-save').textContent = poor ? `Desar igualment (±${Math.round(res.acc)} m)` : `Desar (±${Math.round(res.acc)} m)`;
    if (el >= 1 && samples.length >= 3) { $('#cap-stats').textContent += ' · llest'; }
  };
  listener.onError = msg => { if (!samples.length) { $('#cap-warn').textContent = msg; $('#cap-map').hidden = false; } };
  addRawListener(listener);
  if (st.gpsError) listener.onError(st.gpsError);
  const done = () => { clearInterval(tick); st.rawListeners.delete(listener); $('#ov-capture').hidden = true; };
  $('#cap-cancel').onclick = done;
  $('#cap-map').onclick = () => { done(); st.picking = kind; $('#amap').classList.add('picking'); $('#amap').scrollIntoView({ behavior: 'smooth', block: 'center' }); toast(kind === 'tio' ? 'Toqueu el mapa on heu amagat el Tió' : 'Toqueu el mapa on heu deixat la pell'); };
  $('#cap-save').onclick = () => {
    if (!res) return; done();
    const p = { lat: res.lat, lng: res.lng, acc: res.acc };
    if (kind === 'tio') a.tio = p; else a.clues.push({ id: S.uid(), ...p, name: $('#cap-name').value.trim(), notes: $('#cap-notes').value.trim() });
    saveReal(); drawAdminMap(true); renderClueList(); refreshProblems();
    toast(kind === 'tio' ? 'Ubicació del Tió desada' : `Pell ${a.clues.length} desada (±${Math.round(res.acc)} m)`);
  };
}

// --- Ajustos ---
function renderCfg() {
  const c = cfg(), el = $('#tab-cfg');
  el.innerHTML = `<div class="card"><h3>Exploradores</h3><p class="muted">${esc(names())}</p><button class="btn small" id="c-team">Editar noms i avatars</button></div>
  <div class="card"><h3>PIN d’adults</h3><p class="muted">Protegeix d’accessos accidentals; no és un sistema de seguretat.</p>
    <div class="row"><button class="btn small" id="c-pin">Canviar el PIN</button></div></div>
  <div class="card"><h3>Zona de cerca</h3><div class="grid2">
    <label class="field">Radi del cercle (m)<input type="number" id="c-radius" min="3" max="25" step="0.5" value="${c.radius}"></label>
    <label class="field">Marge per activar el botó (m)<input type="number" id="c-tol" min="0" max="10" step="0.5" value="${c.tolerance}"></label>
    <label class="field">Precisió GPS acceptable (m)<input type="number" id="c-acc" min="4" max="60" step="1" value="${c.accOk}"></label>
    <label class="field">Desplaçament del cercle (% del radi)<input type="number" id="c-off" min="0" max="85" step="5" value="${Math.round(c.offsetFrac * 100)}"></label>
  </div><label class="toggle"><input type="checkbox" id="c-adapt" ${c.adaptAcc ? 'checked' : ''}> Ampliar el marge quan el GPS és poc precís (recomanat al bosc)</label>
  <p class="small-print">El botó s’activa a ${c.radius} m + ${c.tolerance} m del centre del cercle${c.adaptAcc ? ', més fins a 12 m extra segons la precisió del GPS en aquell moment' : ''} i es desactiva a partir de 2 m més (histèresi). El desplaçament fa que l’objecte no sigui al centre, però sempre dins del cercle.</p></div>
  <div class="card"><h3>Radar de cascavells</h3><table class="radar"><tr><th>Fins a (m)</th><th>Un cascavell cada (s)</th></tr>
    ${c.radar.map((r, i) => `<tr><td><input type="number" data-r="${i}" data-f="d" min="0.5" step="0.5" value="${r.d}"></td><td><input type="number" data-r="${i}" data-f="i" min="0.1" step="0.1" value="${r.i}"></td></tr>`).join('')}
  </table><p class="small-print">Més lluny de ${c.radar[0].d} m: silenci. Les distàncies han d’anar de més gran a més petita.</p></div>
  <div class="card"><h3>So i vibració</h3>
    <label class="field">Volum<input type="range" id="c-vol" min="0" max="1" step="0.05" value="${c.volume}"></label>
    <label class="toggle"><input type="checkbox" id="c-sound" ${c.sound ? 'checked' : ''}> Sons activats</label>
    <label class="toggle"><input type="checkbox" id="c-vib" ${c.vibration ? 'checked' : ''}> Vibració amb els cascavells</label></div>
  <div class="card"><h3>Mapa i pantalla</h3>
    <label class="field">Mapa per defecte<select id="c-map">${Object.entries(LAYERS).map(([k, l]) => `<option value="${k}" ${k === c.mapType ? 'selected' : ''}>${l.name}</option>`).join('')}</select></label>
    <label class="toggle"><input type="checkbox" id="c-found" ${c.showFound ? 'checked' : ''}> Mostrar les pells ja trobades</label>
    <label class="toggle"><input type="checkbox" id="c-arrow" ${c.farArrow ? 'checked' : ''}> Línia guia quan la zona és lluny (>25 m)</label>
    <label class="toggle"><input type="checkbox" id="c-wake" ${c.wakeLock ? 'checked' : ''}> Mantenir la pantalla encesa durant el joc</label></div>
  <div class="card"><button class="btn small danger" id="c-defaults">Restaurar valors per defecte</button></div>`;
  const num = (id, key, f = x => x) => { $(id).onchange = e => { const v = +e.target.value; if (isFinite(v)) { c[key] = f(v); saveReal(); renderCfg(); } }; };
  num('#c-radius', 'radius', v => Math.min(25, Math.max(3, v)));
  num('#c-tol', 'tolerance', v => Math.min(10, Math.max(0, v)));
  num('#c-acc', 'accOk', v => Math.min(60, Math.max(4, v)));
  num('#c-off', 'offsetFrac', v => Math.min(0.85, Math.max(0, v / 100)));
  $$('#tab-cfg [data-r]').forEach(inp => inp.onchange = () => {
    const i = +inp.dataset.r, f = inp.dataset.f, v = +inp.value; if (!(v > 0)) return renderCfg();
    c.radar[i][f] = v; c.radar.sort((x, y) => y.d - x.d); saveReal(); renderCfg();
  });
  $('#c-vol').oninput = e => { c.volume = +e.target.value; A.setVolume(c.volume); saveReal(); };
  $('#c-vol').onchange = () => A.bell();
  $('#c-sound').onchange = e => { c.sound = e.target.checked; A.setEnabled(c.sound); saveReal(); };
  $('#c-vib').onchange = e => { c.vibration = e.target.checked; A.setVibration(c.vibration); saveReal(); };
  $('#c-map').onchange = e => { c.mapType = e.target.value; saveReal(); };
  $('#c-found').onchange = e => { c.showFound = e.target.checked; saveReal(); };
  $('#c-arrow').onchange = e => { c.farArrow = e.target.checked; saveReal(); };
  $('#c-wake').onchange = e => { c.wakeLock = e.target.checked; saveReal(); };
  $('#c-adapt').onchange = e => { c.adaptAcc = e.target.checked; saveReal(); renderCfg(); };
  $('#c-team').onclick = () => { st.teamBack = () => { show('s-adult'); renderAdult('cfg'); }; st.teamThen = st.teamBack; renderTeam(); show('s-team'); };
  $('#c-pin').onclick = async () => {
    const v = await ask('Nou PIN (4 a 8 xifres)', [{ label: 'Nou PIN', type: 'password', inputmode: 'numeric', max: 8 }, { label: 'Repetiu el PIN', type: 'password', inputmode: 'numeric', max: 8 }]);
    if (!v) return;
    if (!/^\d{4,8}$/.test(v[0])) return toast('El PIN ha de tenir de 4 a 8 xifres');
    if (v[0] !== v[1]) return toast('Els dos PIN no coincideixen');
    c.pin = v[0]; c.pinChanged = true; saveReal(); $('#pin-warn').hidden = true; toast('PIN canviat');
  };
  $('#c-defaults').onclick = async () => { if (await confirmDlg('Restaurar els ajustos?', 'Es mantenen el PIN, els noms i les aventures.', 'Restaurar')) { const keep = { pin: c.pin, pinChanged: c.pinChanged }; data.settings = { ...S.defaultSettings(), ...keep }; saveReal(); renderCfg(); } };
}

// --- So i mapa ---
const SLOTS = [['tioFound', 'Cançó del Tió (aparició i celebració final)'], ['tioAppear', 'Aparició del Tió (opcional, si voleu un so diferent)'], ['start', 'Inici de l’aventura (en lloc de Jingle Bells)']];
async function renderMore() {
  const el = $('#tab-more'), a = adv();
  const has = {}; for (const [k] of SLOTS) has[k] = !!(await S.getAudio(k));
  const layer = LAYERS[cfg().mapType];
  el.innerHTML = `<div class="card"><h3>Prova del GPS</h3><p class="muted">Feu-la al bosc abans d’amagar res: quieteu-vos 30 segons en un lloc obert.</p>
    <div class="row"><button class="btn small primary" id="g-start">Començar la prova</button><button class="btn small" id="g-stop" hidden>Aturar</button></div>
    <div id="g-out" class="gps-diag" hidden></div></div>
  <div class="card"><h3>Prova d’àudio</h3><p class="muted">Pugeu el volum del mòbil i comproveu que se sent bé.</p><div class="row">
    <button class="btn small" data-snd="bell">Cascavell</button><button class="btn small" data-snd="radar">Radar (de lluny a a prop)</button>
    <button class="btn small" data-snd="jb">Jingle Bells</button><button class="btn small" data-snd="chimes">Campanetes</button>
    <button class="btn small" data-snd="drum">Redoble màgic</button><button class="btn small" data-snd="ct">Caga Tió</button><button class="btn small" data-snd="vib">Vibració</button><button class="btn small danger" data-snd="stop">Aturar</button></div></div>
  <div class="card"><h3>Les vostres cançons</h3><p class="muted">Podeu posar la cançó que vulgueu (per exemple «Tió de Nadal» d’El Pot Petit, o una gravació vostra cantant). Pugeu un fitxer d’àudio (MP3, M4A, OGG…) que tingueu al mòbil: es desa només en aquest mòbil i sona a l’aparició del Tió (25 s) i sencera a la celebració final.</p>
    <p class="small-print">L’app no inclou cançons amb drets d’autor. Feu servir una còpia que tingueu legalment, només per a ús familiar, i no la pugeu mai al repositori de GitHub.</p>
    <label class="field" style="margin-top:6px">Lletra de la cançó final (opcional)
      <textarea id="m-lyrics" rows="7" placeholder="Escriviu aquí la lletra, una línia per vers. Sortirà a la pantalla final mentre sona la cançó." style="font-size:16px;padding:10px 12px;border-radius:12px;border:2px solid var(--cream-d);width:100%">${esc(cfg().songLyrics || '')}</textarea></label>
    <label class="field">Segons d’introducció abans de cantar<input type="number" id="m-delay" min="0" max="60" step="1" value="${cfg().lyricsDelay || 0}"></label>
    <p class="small-print">La lletra la poseu vosaltres i es desa només en aquest mòbil. Avança de manera aproximada al llarg de la cançó.</p>
    ${SLOTS.map(([k, lab]) => `<div class="row spread" style="margin:8px 0"><span><b>${lab}</b><br><span class="muted">${has[k] ? 'Àudio propi ✓' : 'So generat'}</span></span><span class="row">
      <label class="btn small" style="display:inline-grid;place-items:center">Pujar…<input type="file" accept="audio/*" data-up="${k}" hidden></label>
      ${has[k] ? `<button class="btn small" data-play="${k}">▶</button><button class="btn small danger" data-rm="${k}">Treure</button>` : ''}</span></div>`).join('')}</div>
  <div class="card"><h3>Mapa sense connexió</h3>
    <p class="muted">Deseu al mòbil el mapa «${layer.name}» de la zona de l’aventura activa (marge de 250 m, zooms 14–19). Útil si al bosc hi ha poca cobertura.</p>
    ${!layer.offline ? '<p class="problems">Les normes d’OpenStreetMap no permeten descarregar zones. Trieu un mapa de l’ICGC a «Ajustos».</p>' : !a || (!a.clues.length && !a.tio) ? '<p class="problems">Primer cal registrar pistes a l’aventura activa.</p>' : `<button class="btn small" id="m-dl">Desar el mapa de la zona</button>`}
    <button class="btn small danger" id="m-clear">Esborrar mapes desats</button>
    <p class="muted" id="m-status"></p></div>
  <div class="card"><h3>Privadesa</h3><p class="small-print">Les aventures, les coordenades, els noms i el progrés es desen només en aquest mòbil (emmagatzematge del navegador). L’app no envia la vostra posició a cap servidor. Per dibuixar el mapa, el mòbil demana imatges («teseles») a l’ICGC o a OpenStreetMap: aquests servidors reben l’adreça IP del mòbil i quines teseles es demanen (és a dir, la zona aproximada que s’està mirant), com en qualsevol web de mapes. Les fonts tipogràfiques es carreguen de Google Fonts la primera vegada.</p></div>
  <div class="card"><h3>Crèdits i llicències</h3><p><b>«A la recerca del Tió» és una aplicació de Jordi Arjona Hidalgo.</b></p><p class="small-print">Cartografia: © Institut Cartogràfic i Geològic de Catalunya (ICGC), CC BY 4.0; fora de Catalunya, dades d’OpenMapTiles/OpenStreetMap (ODbL) i Esri a l’ortofoto. OpenStreetMap: © col·laboradors d’OpenStreetMap (ODbL). Leaflet 1.9.4: llicència BSD-2-Clause. Sons i il·lustracions: generats per l’app. «Jingle Bells» (J. Pierpont, 1857) és de domini públic; l’arranjament és propi. La lletra del «Caga Tió» és tradicional.</p><p class="small-print"><b>© 2026 Jordi Arjona Hidalgo.</b> Aplicació creada per Jordi Arjona Hidalgo. Versió ${VERSION}.</p></div>`;
  el.querySelectorAll('[data-snd]').forEach(b => b.onclick = async () => {
    await A.unlock(); A.setVolume(cfg().volume); A.setEnabled(true); A.setVibration(cfg().vibration);
    const k = b.dataset.snd;
    if (k === 'bell') A.bell(); if (k === 'jb') A.jingleBells(); if (k === 'chimes') A.chimes(); if (k === 'drum') A.drumrollMagic(); if (k === 'ct') A.cagaTio(); if (k === 'stop') A.stopAll();
    if (k === 'vib') { if (navigator.vibrate) navigator.vibrate([100, 60, 100]); else toast('Aquest dispositiu no permet vibrar'); }
    if (k === 'radar') { const iv = cfg().radar.map(r => r.i); let j = 0; A.setRadar(iv[0]); const t = setInterval(() => { j++; if (j >= iv.length) { clearInterval(t); setTimeout(() => A.setRadar(null), 1500); return; } A.setRadar(iv[j]); }, 3200); }
    if (!cfg().sound) setTimeout(() => A.setEnabled(false), 15000);
  });
  el.querySelectorAll('[data-up]').forEach(inp => inp.onchange = async () => { const f = inp.files[0]; if (!f) return; if (f.size > 8e6) return toast('L’àudio és massa gran (màx. 8 MB)'); try { await S.putAudio(inp.dataset.up, f); toast('Àudio desat'); } catch { toast('No s’ha pogut desar l’àudio'); } renderMore(); });
  el.querySelectorAll('[data-play]').forEach(b => b.onclick = async () => { await A.unlock(); A.setEnabled(true); A.playCustom(await S.getAudio(b.dataset.play)); });
  el.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => { await S.delAudio(b.dataset.rm); renderMore(); });
  $('#m-lyrics').oninput = e => { data.settings.songLyrics = e.target.value.slice(0, 4000); saveReal(); };
  $('#m-delay').onchange = e => { const v = +e.target.value; data.settings.lyricsDelay = isFinite(v) ? Math.min(60, Math.max(0, v)) : 0; saveReal(); };
  $('#m-dl')?.addEventListener('click', () => downloadArea(a, cfg().mapType));
  $('#g-start').onclick = gpsTest; $('#g-stop').onclick = stopGpsTest;
  $('#m-clear').onclick = async () => { try { await caches.delete('tio-tiles-offline'); $('#m-status').textContent = 'Mapes desats esborrats.'; } catch { $('#m-status').textContent = 'No disponible en aquest navegador.'; } };
}

// --- Prova del GPS ---
async function gpsTest() {
  stopGpsTest();
  const out = $('#g-out'), t0 = Date.now(); const rs = [];
  out.hidden = false; $('#g-start').hidden = true; $('#g-stop').hidden = false;
  let perm = 'desconegut';
  try { perm = { granted: 'concedit', denied: 'denegat', prompt: 'encara no s’ha demanat' }[(await navigator.permissions.query({ name: 'geolocation' })).state] || perm; } catch { /* no suportat */ }
  const br = /Firefox\//.test(navigator.userAgent) ? 'Firefox' : /Chrome\//.test(navigator.userAgent) ? 'Chrome' : 'altre';
  const draw = (err) => {
    const s = Math.round((Date.now() - t0) / 1000), last = rs[rs.length - 1], best = rs.length ? Math.min(...rs.map(r => r.acc)) : null;
    let v = '', cls = '';
    if (err && !rs.length) { v = err; cls = 'bad'; }
    else if (!rs.length) { v = s < 20 ? 'Esperant la primera lectura…' : 'No arriba cap lectura. Comproveu que la ubicació del mòbil està activada i el permís del navegador.'; cls = s < 20 ? '' : 'bad'; }
    else if (last.acc > 150) { v = COARSE_MSG; cls = 'bad'; }
    else if (last.acc <= 10) { v = 'GPS molt bo. Podeu jugar amb el radi de 6 m.'; cls = 'ok'; }
    else if (last.acc <= 20) { v = 'GPS acceptable. Recomanat: radi 8–10 m (a «Ajustos»).'; cls = 'mid'; }
    else { v = 'GPS dolent aquí. Proveu en una clariana, espereu més, o jugueu amb el mode sense GPS.'; cls = 'bad'; }
    out.innerHTML = `<p class="problems ${cls === 'ok' ? 'ok' : ''}">${esc(v)}</p>
      <table class="radar"><tr><td>Navegador</td><td><b>${br}</b></td></tr><tr><td>Permís d’ubicació</td><td><b>${perm}</b></td></tr>
      <tr><td>Lectures rebudes</td><td><b>${rs.length}</b> en ${s} s</td></tr>
      <tr><td>Precisió ara</td><td><b>${last ? '±' + Math.round(last.acc) + ' m' : '—'}</b></td></tr>
      <tr><td>Millor precisió</td><td><b>${best != null ? '±' + Math.round(best) + ' m' : '—'}</b></td></tr></table>`;
  };
  const listener = r => { rs.push(r); draw(); };
  listener.onError = msg => draw(msg);
  st.gpsTest = { listener, timer: setInterval(() => draw(st.gpsError), 1000) };
  addRawListener(listener); draw();
}
function stopGpsTest() {
  if (!st.gpsTest) return;
  st.rawListeners.delete(st.gpsTest.listener); clearInterval(st.gpsTest.timer); st.gpsTest = null;
  if ($('#g-start')) { $('#g-start').hidden = false; $('#g-stop').hidden = true; }
  if (!$('#s-map').classList.contains('active') && !st.rawListeners.size) stopPosition();
}

// --- Descàrrega de teseles (només ICGC) ---
function tilesFor(bounds, z) {
  const n = 2 ** z, x = lng => Math.floor((lng + 180) / 360 * n);
  const y = lat => { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n); };
  const out = [];
  for (let i = x(bounds.w); i <= x(bounds.e); i++) for (let j = y(bounds.n); j <= y(bounds.s); j++) out.push([z, i, j]);
  return out;
}
async function downloadArea(a, key) {
  const layer = LAYERS[key]; if (!layer.offline) return;
  const pts = a.clues.concat(a.tio ? [a.tio] : []);
  let n = Math.max(...pts.map(p => p.lat)), s = Math.min(...pts.map(p => p.lat)), e = Math.max(...pts.map(p => p.lng)), w = Math.min(...pts.map(p => p.lng));
  const ne = destination(destination({ lat: n, lng: e }, 0, 250), 90, 250), sw = destination(destination({ lat: s, lng: w }, 180, 250), 270, 250);
  const b = { n: ne.lat, e: ne.lng, s: sw.lat, w: sw.lng };
  let list = []; for (let z = 14; z <= 19; z++) list = list.concat(tilesFor(b, z));
  const status = $('#m-status');
  if (list.length > 3000) { status.textContent = `La zona és massa gran (${list.length} teseles). Redueix l’àrea de l’aventura.`; return; }
  if (!('caches' in window)) { status.textContent = 'Aquest navegador no permet desar mapes.'; return; }
  if (!(await confirmDlg('Desar el mapa?', `Es descarregaran ${list.length} teseles (≈${Math.round(list.length * 25 / 1024)} MB aprox.). Millor amb Wi-Fi.`, 'Descarregar'))) return;
  const cache = await caches.open('tio-tiles-offline'); let done = 0, fail = 0;
  const urls = list.map(([z, x, y]) => layer.url.replace('{z}', z).replace('{x}', x).replace('{y}', y));
  const worker = async () => { while (urls.length) { const u = urls.shift(); try { if (!(await cache.match(u))) { const r = await fetch(u, { mode: 'cors' }); if (r.ok) await cache.put(u, r); else fail++; } } catch { fail++; } done++; status.textContent = `Desant: ${done}/${list.length}${fail ? ` (${fail} errors)` : ''}`; } };
  await Promise.all([worker(), worker()]);
  status.textContent = `Mapa desat: ${done - fail} teseles${fail ? `, ${fail} no s’han pogut baixar` : ''}.`;
}

// ---------- Inici ----------
renderWelcome();
A.setVolume(cfg().volume); A.setVibration(cfg().vibration); A.setEnabled(cfg().sound);
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* vista prèvia sense SW */ });
}
window.__tio = { G, S, st, data: () => data, demo: () => demo }; // ajuda per a proves
