// store.js — persistència local (localStorage + IndexedDB per als àudios propis)
import { DEFAULT_RADAR, newProgress } from './game.js';

const KEY = 'tio.v1';
const DEMO_KEY = 'tio.demo.v1';
export const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

export const HAIR = { fosc: '#2b1a12', castany: '#5a3420', ros: '#d9a441', pelroig: '#b4471f', negre: '#121012' };
export const SKIN = { clara: '#f6d2b8', mitjana: '#e2b48f', morena: '#b98059', fosca: '#7a4a2f' };
export const WOOL = { vermell: '#c8282e', verd: '#2f7d4a', blau: '#2c5aa0', groc: '#e9b526', lila: '#7d4fa8', rosa: '#e06a9a', blanc: '#f3efe6' };

export function defaultExplorers() {
  return [
    { id: uid(), name: 'Carla', size: 'gran', kind: 'nena', hair: 'fosc', skin: 'mitjana', hat: 'vermell', scarf: 'verd' },
    { id: uid(), name: 'Nara', size: 'petit', kind: 'nena', hair: 'fosc', skin: 'mitjana', hat: 'lila', scarf: 'groc' }
  ];
}

export function defaultSettings() {
  return {
    pin: '1234', pinChanged: false,
    radius: 6, tolerance: 1, accOk: 15, adaptAcc: true,
    radar: DEFAULT_RADAR.map(r => ({ ...r })),
    volume: 0.8, sound: true, vibration: true,
    mapType: 'estandard', showFound: true, farArrow: true, wakeLock: true,
    offsetFrac: 0.65, songLyrics: '', lyricsDelay: 0
  };
}

export function newAdventure(name = 'Nova aventura') {
  return { id: uid(), name, createdAt: Date.now(), clues: [], tio: null, seedSalt: uid(), progress: newProgress() };
}

function blank() {
  return { version: 1, settings: defaultSettings(), explorers: defaultExplorers(), adventures: [], activeId: null };
}

function migrate(d) {
  const b = blank();
  const out = { ...b, ...d, settings: { ...b.settings, ...(d.settings || {}) } };
  if (!Array.isArray(out.explorers) || !out.explorers.length) out.explorers = b.explorers;
  out.adventures = (out.adventures || []).map(a => ({ ...newAdventure(a.name), ...a, progress: { ...newProgress(), ...(a.progress || {}) } }));
  return out;
}

export function load(demo = false) {
  try {
    const raw = localStorage.getItem(demo ? DEMO_KEY : KEY);
    if (raw) return migrate(JSON.parse(raw));
  } catch (e) { console.warn('No es pot llegir l’emmagatzematge', e); }
  return blank();
}

export function save(data, demo = false) {
  try { localStorage.setItem(demo ? DEMO_KEY : KEY, JSON.stringify(data)); return true; }
  catch (e) { console.warn('No es pot desar', e); return false; }
}

export function exportJSON(data, onlyAdventureId) {
  const advs = onlyAdventureId ? data.adventures.filter(a => a.id === onlyAdventureId) : data.adventures;
  return JSON.stringify({ app: 'a-la-recerca-del-tio', format: 1, exportedAt: new Date().toISOString(), adventures: advs, settings: onlyAdventureId ? undefined : { ...data.settings, pin: undefined }, explorers: data.explorers }, null, 2);
}

/** Importa aventures (s'afegeixen; mai se sobreescriuen les existents). Retorna el nombre importat. */
export function importJSON(data, text) {
  const j = JSON.parse(text);
  if (j.app !== 'a-la-recerca-del-tio' || !Array.isArray(j.adventures)) throw new Error('Aquest fitxer no és una còpia d’«A la recerca del Tió».');
  let n = 0;
  for (const a of j.adventures) {
    if (!Array.isArray(a.clues)) continue;
    const clues = a.clues.filter(c => isFinite(c.lat) && isFinite(c.lng)).map(c => ({ id: c.id || uid(), lat: +c.lat, lng: +c.lng, acc: +c.acc || null, name: String(c.name || ''), notes: String(c.notes || '') }));
    const tio = a.tio && isFinite(a.tio.lat) ? { lat: +a.tio.lat, lng: +a.tio.lng, acc: +a.tio.acc || null } : null;
    const exists = data.adventures.some(x => x.id === a.id);
    data.adventures.push({ ...newAdventure(String(a.name || 'Aventura importada') + (exists ? ' (còpia)' : '')), id: exists ? uid() : (a.id || uid()), clues, tio, seedSalt: a.seedSalt || uid() });
    n++;
  }
  return n;
}

// --- Àudios propis (IndexedDB) ---
function idb() {
  return new Promise((res, rej) => {
    if (!('indexedDB' in self)) return rej(new Error('IndexedDB no disponible'));
    const r = indexedDB.open('tio-audio', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('a');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
export async function putAudio(slot, blob) { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction('a', 'readwrite'); t.objectStore('a').put(blob, slot); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
export async function getAudio(slot) { try { const db = await idb(); return await new Promise((res) => { const q = db.transaction('a').objectStore('a').get(slot); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); } catch { return null; } }
export async function delAudio(slot) { try { const db = await idb(); db.transaction('a', 'readwrite').objectStore('a').delete(slot); } catch { /* res */ } }
