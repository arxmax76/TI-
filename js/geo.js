// geo.js — càlculs geogràfics i filtratge GPS (sense dependències)
export const R_EARTH = 6371008.8; // radi mitjà de la Terra (m)
const toRad = d => d * Math.PI / 180;
const toDeg = r => r * 180 / Math.PI;

/** Distància Haversine en metres entre {lat,lng} */
export function haversine(a, b) {
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Rumb inicial (0 = nord, graus) de a cap a b */
export function bearing(a, b) {
  const φ1 = toRad(a.lat), φ2 = toRad(b.lat), Δλ = toRad(b.lng - a.lng);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/** Punt de destinació des de p amb rumb (graus) i distància (m) */
export function destination(p, brg, dist) {
  const δ = dist / R_EARTH, θ = toRad(brg), φ1 = toRad(p.lat), λ1 = toRad(p.lng);
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  const λ2 = λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2));
  return { lat: toDeg(φ2), lng: ((toDeg(λ2) + 540) % 360) - 180 };
}

/** Generador pseudoaleatori determinista a partir d'un text (FNV-1a + mulberry32) */
export function seededRandom(seed) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  let t = h >>> 0;
  return () => {
    t = (t + 0x6D2B79F5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Centre visual del cercle de cerca: desplaçat de manera ESTABLE respecte del punt real.
 * El desplaçament màxim és maxFrac·radi (< radi), de manera que l'objecte sempre queda dins del cercle.
 */
export function visualCenter(real, seed, radius, maxFrac = 0.65) {
  const rnd = seededRandom(seed);
  const ang = rnd() * 360;
  const dist = Math.sqrt(rnd()) * radius * Math.min(0.9, Math.max(0, maxFrac));
  return destination(real, ang, dist);
}

/**
 * Filtre de Kalman senzill per a posicions GPS (model de velocitat constant amb soroll de procés Q m/s).
 * Inclou rebuig de salts impossibles caminant.
 */
export class GpsFilter {
  constructor({ q = 1.2, maxSpeed = 4.5, maxRejects = 3 } = {}) {
    this.q = q; this.maxSpeed = maxSpeed; this.maxRejects = maxRejects; this.reset();
  }
  reset() { this.lat = null; this.lng = null; this.variance = -1; this.ts = 0; this.rejects = 0; }
  get accuracy() { return this.variance < 0 ? null : Math.sqrt(this.variance); }
  get position() { return this.lat == null ? null : { lat: this.lat, lng: this.lng, acc: this.accuracy }; }
  /** Retorna {accepted, position} */
  process(lat, lng, acc, ts) {
    acc = Math.max(1, acc || 30);
    if (this.variance < 0) { this._set(lat, lng, acc * acc, ts); return { accepted: true, position: this.position }; }
    const dt = Math.max(0.001, (ts - this.ts) / 1000);
    const jump = haversine({ lat: this.lat, lng: this.lng }, { lat, lng });
    const allowed = this.maxSpeed * dt + 2 * (acc + this.accuracy) + 5;
    // Si fa més de 10 s de l'última posició acceptada, es confia en la nova (no quedar-se enganxat)
    if (jump > allowed && this.rejects < this.maxRejects && dt <= 10) { this.rejects++; return { accepted: false, position: this.position }; }
    if (jump > allowed) { this._set(lat, lng, acc * acc, ts); return { accepted: true, position: this.position, reset: true }; }
    this.rejects = 0;
    this.variance += dt * this.q * this.q;
    const k = this.variance / (this.variance + acc * acc);
    this.lat += k * (lat - this.lat);
    this.lng += k * (lng - this.lng);
    this.variance = (1 - k) * this.variance;
    this.ts = ts;
    return { accepted: true, position: this.position };
  }
  _set(lat, lng, v, ts) { this.lat = lat; this.lng = lng; this.variance = v; this.ts = ts; this.rejects = 0; }
}

/**
 * Promitja lectures GPS per registrar una pista. Descarta lectures amb precisió molt pitjor que la millor
 * i fa una mitjana ponderada per 1/precisió². Retorna null si no hi ha lectures.
 */
export function averageReadings(samples) {
  const valid = samples.filter(s => isFinite(s.lat) && isFinite(s.lng) && s.acc > 0);
  if (!valid.length) return null;
  const best = Math.min(...valid.map(s => s.acc));
  const kept = valid.filter(s => s.acc <= Math.max(best * 2, best + 4));
  let sw = 0, la = 0, ln = 0;
  for (const s of kept) { const w = 1 / (s.acc * s.acc); sw += w; la += s.lat * w; ln += s.lng * w; }
  const p = { lat: la / sw, lng: ln / sw };
  // Estimació prudent: no es pot millorar gaire per sota de la millor lectura (errors correlacionats)
  const est = Math.max(best * 0.75, 1 / Math.sqrt(sw), 2);
  const spread = Math.max(...kept.map(s => haversine(p, s)));
  return { ...p, acc: Math.round(est * 10) / 10, best, used: kept.length, total: valid.length, spread: Math.round(spread * 10) / 10 };
}
