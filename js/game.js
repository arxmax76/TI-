// game.js — regles del joc (funcions pures, provables sense navegador)
import { haversine, visualCenter } from './geo.js';

export const DEFAULT_RADAR = [ // distància màxima (m) → interval entre cascavells (s)
  { d: 15, i: 5 }, { d: 10, i: 3 }, { d: 6, i: 1.5 }, { d: 3, i: 0.5 }, { d: 1, i: 0.2 }
];

/** Zona bruta: 0 = silenci (més lluny que el primer llindar) … radar.length = la més propera */
export function rawZone(d, radar = DEFAULT_RADAR) {
  let z = 0;
  for (let k = 0; k < radar.length; k++) if (d <= radar[k].d) z = k + 1;
  return z;
}

/** Zona amb histèresi: per canviar de zona cal superar el límit en hyst/2 metres. */
export function zoneWithHysteresis(d, prev, radar = DEFAULT_RADAR, hyst = 1) {
  if (prev == null) return rawZone(d, radar);
  const raw = rawZone(d, radar);
  if (raw === prev) return prev;
  if (raw > prev) { const z = rawZone(d + hyst / 2, radar); return z > prev ? z : prev; }
  const z = rawZone(d - hyst / 2, radar); return z < prev ? z : prev;
}

/** Interval (s) per a una zona; null = silenci */
export function intervalFor(zone, radar = DEFAULT_RADAR) { return zone <= 0 ? null : radar[zone - 1].i; }

/** Si la precisió és dolenta, el radar no pot afirmar «aquí mateix»: es limita la zona. */
export function capZoneForAccuracy(zone, acc, accOk, radar = DEFAULT_RADAR) {
  if (acc == null || acc <= accOk) return zone;
  return Math.min(zone, Math.max(1, radar.length - 2));
}

/** Missatge de proximitat (sense distància exacta a prop) */
export function proximityMessage(d, zone, radar = DEFAULT_RADAR) {
  if (d == null) return { key: 'nogps', text: 'Buscant el GPS…' };
  if (zone >= radar.length) return { key: 'here', text: 'Aquí mateix!' };
  if (zone >= radar.length - 2) return { key: 'vhot', text: 'Molt calent!' };
  if (zone === radar.length - 3) return { key: 'hot', text: 'Calent!' };
  if (zone >= 1) return { key: 'warm', text: 'Tebi!' };
  if (d <= 30) return { key: 'cold', text: 'Fred!' };
  const approx = d < 100 ? Math.round(d / 10) * 10 : Math.round(d / 25) * 25;
  return { key: 'far', text: `Fred! Queden uns ${approx} m`, approx };
}

/** Marge extra segons la precisió informada pel GPS (màx. 12 m): si el GPS dubta, el botó és més permissiu. */
export function accuracyMargin(acc) { if (acc == null || !isFinite(acc)) return 0; return Math.min(12, Math.max(0, (acc - 4) * 0.6)); }

/** Estat del botó de confirmació amb histèresi. dCenter: distància al centre VISUAL del cercle. */
export function buttonEnabled({ dCenter, radius, prev = false, tol = 0, hyst = 2, override = false }) {
  if (override) return true;
  if (dCenter == null) return false;
  return prev ? dCenter <= radius + tol + hyst : dCenter <= radius + tol;
}

export function newProgress() {
  return { found: [], tioFound: false, noGps: false, startedAt: null, finishedAt: null, distance: 0, overrideFor: null, tioRevealedAt: null };
}

/** Objectiu actiu. El Tió només és objectiu quan TOTES les pistes estan confirmades. */
export function activeTarget(adv, prog) {
  const n = adv.clues.length;
  if (prog.found.length < n) return { type: 'clue', index: prog.found.length, item: adv.clues[prog.found.length], id: adv.clues[prog.found.length].id };
  if (!prog.tioFound && adv.tio) return { type: 'tio', index: n, item: adv.tio, id: 'tio' };
  return { type: 'done' };
}

export function isTioRevealed(adv, prog) { return prog.found.length >= adv.clues.length && !!adv.tio; }

export function circleFor(adv, target, radius) {
  const seed = `${adv.id}:${target.id}:${adv.seedSalt || ''}`;
  return { center: visualCenter(target.item, seed, radius, adv.offsetFrac ?? 0.65), radius };
}

/**
 * Elements que es poden dibuixar a la pantalla infantil. MAI inclou el Tió abans de confirmar l'última pista,
 * ni pistes futures.
 */
export function visibleItems(adv, prog, radius) {
  const out = [];
  adv.clues.forEach((c, i) => { if (i < prog.found.length) out.push({ kind: 'found', id: c.id, pos: { lat: c.lat, lng: c.lng }, index: i }); });
  const t = activeTarget(adv, prog);
  if (t.type === 'clue') out.push({ kind: 'clue', id: t.id, index: t.index, circle: circleFor(adv, t, radius) });
  if (t.type === 'tio') out.push({ kind: 'tio', id: 'tio', circle: circleFor(adv, t, radius) });
  if (t.type === 'done' && adv.tio) out.push({ kind: 'tio-found', id: 'tio', pos: { lat: adv.tio.lat, lng: adv.tio.lng } });
  return out;
}

/** Confirmació manual. Només avança si el botó està habilitat i l'objectiu coincideix. Retorna l'esdeveniment. */
export function confirmFind(adv, prog, targetId, enabled, now = Date.now()) {
  const t = activeTarget(adv, prog);
  if (!enabled || t.type === 'done' || t.id !== targetId) return null;
  prog.overrideFor = null;
  if (t.type === 'clue') {
    prog.found.push(t.id);
    const last = prog.found.length === adv.clues.length;
    if (last && adv.tio) prog.tioRevealedAt = now;
    return last ? 'lastClue' : 'clue';
  }
  prog.tioFound = true; prog.finishedAt = now;
  return 'tio';
}

/** Cert si sembla que les pells s'han posat del Tió cap enrere (la 1 és la més propera al Tió). */
export function looksReversed(adv) {
  if (!adv.tio || adv.clues.length < 2) return false;
  const f = adv.clues[0], l = adv.clues[adv.clues.length - 1];
  return haversine(f, adv.tio) < haversine(l, adv.tio);
}

export function adventureProblems(adv) {
  const p = [];
  if (!adv.clues.length) p.push('Falta afegir com a mínim una pell de mandarina.');
  if (!adv.tio) p.push('Falta guardar la ubicació del Tió.');
  return p;
}

/** Distància a l'objectiu real i al centre visual */
export function distances(pos, adv, target, radius) {
  if (!pos || target.type === 'done') return null;
  const c = circleFor(adv, target, radius);
  return { dReal: haversine(pos, target.item), dCenter: haversine(pos, c.center), circle: c };
}

export function joinNames(names) {
  const n = names.filter(Boolean);
  if (n.length <= 1) return n[0] || 'exploradores';
  return n.slice(0, -1).join(', ') + ' i ' + n[n.length - 1];
}
