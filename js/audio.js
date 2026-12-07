// audio.js — sons generats amb Web Audio API (sense fitxers externs)
// Jingle Bells (J. Pierpont, 1857) és de domini públic; aquí se'n fa un arranjament propi sintetitzat.

let ctx = null, master = null, comp = null;
let volume = 0.8, enabled = true, vibrate = true;
let radarTimer = null, radarInterval = null, radarNext = 0;
let current = []; // fonts actives (per aturar melodies)
let customPlayer = null;
let bellCb = null;
export function onBell(fn) { bellCb = fn; }

const midi = n => 440 * Math.pow(2, (n - 69) / 12);

export function isUnlocked() { return !!ctx && ctx.state === 'running'; }

/** S'ha de cridar des d'un gest de l'usuari (restricció d'autoreproducció dels navegadors). */
export async function unlock() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4;
      master = ctx.createGain(); master.gain.value = volume;
      master.connect(comp); comp.connect(ctx.destination);
    }
    if (ctx.state !== 'running') await ctx.resume();
    // so buit per «despertar» alguns Android
    const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(master); s.start();
    return ctx.state === 'running';
  } catch (e) { console.warn(e); return false; }
}

export function setVolume(v) { volume = v; if (master) master.gain.setTargetAtTime(v, ctx.currentTime, 0.02); if (customPlayer) customPlayer.volume = v; }
export function setEnabled(on) { enabled = on; if (!on) { stopAll(); } }
export function setVibration(on) { vibrate = on; }
export function getEnabled() { return enabled; }

function buzz(p) { if (vibrate && navigator.vibrate) { try { navigator.vibrate(p); } catch { /* res */ } } }

function noiseBuffer() {
  if (noiseBuffer.b) return noiseBuffer.b;
  const len = ctx.sampleRate * 0.5, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return (noiseBuffer.b = b);
}

function track(node, stopAt) { current.push(node); node.onended = () => { current = current.filter(n => n !== node); }; node.stop(stopAt); }

/** Un sol cop de cascavell: parcials inharmònics + soroll filtrat */
function jingle(t, vol = 0.5) {
  const partials = [2637, 3520, 4186, 5274, 6272];
  partials.forEach((f, k) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f * (1 + (Math.random() - 0.5) * 0.01);
    const a = vol * (0.35 / (k + 1));
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18 + 0.12 / (k + 1));
    o.connect(g); g.connect(master); o.start(t); track(o, t + 0.4);
  });
  const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  n.buffer = noiseBuffer(); f.type = 'bandpass'; f.frequency.value = 7000; f.Q.value = 1.2;
  g.gain.setValueAtTime(vol * 0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  n.connect(f); f.connect(g); g.connect(master); n.start(t); track(n, t + 0.12);
}

/** «Sacsejada» de cascavells (2–3 cops molt seguits) */
export function bell(vol = 0.55) {
  if (!ctx || !enabled) return;
  const t = ctx.currentTime + 0.01;
  jingle(t, vol); jingle(t + 0.045, vol * 0.8); jingle(t + 0.1, vol * 0.6);
}

function tone(t, freq, dur, { type = 'triangle', vol = 0.25, attack = 0.01, release = 0.25, detune = 0 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq; o.detune.value = detune;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.setValueAtTime(vol, t + Math.max(attack, dur - 0.02));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur + release);
  o.connect(g); g.connect(master); o.start(t); track(o, t + dur + release + 0.05);
}

function glock(t, freq, vol = 0.22) { // campaneta
  tone(t, freq, 0.02, { type: 'sine', vol, attack: 0.002, release: 1.1 });
  tone(t, freq * 2.76, 0.01, { type: 'sine', vol: vol * 0.25, attack: 0.002, release: 0.4 });
}

/** Toca una melodia: notes = [[midi|null, temps], ...] */
function play(notes, bpm = 140, { lead = 'bells', bass = null, start = 0 } = {}) {
  if (!ctx || !enabled) return 0;
  const beat = 60 / bpm; let t = ctx.currentTime + 0.05 + start;
  for (const [n, b] of notes) {
    if (n != null) {
      if (lead === 'bells') { glock(t, midi(n + 12), 0.2); tone(t, midi(n), b * beat * 0.8, { type: 'triangle', vol: 0.16, release: 0.12 }); }
      else tone(t, midi(n), b * beat * 0.85, { type: 'square', vol: 0.07, release: 0.08 });
    }
    t += b * beat;
  }
  if (bass) { let tb = ctx.currentTime + 0.05 + start; for (const [n, b] of bass) { if (n != null) tone(tb, midi(n), b * beat * 0.9, { type: 'sine', vol: 0.22, release: 0.1 }); tb += b * beat; } }
  return t - ctx.currentTime;
}

// Jingle Bells (tornada), en Do major. Arranjament propi.
const JB = [[64,1],[64,1],[64,2],[64,1],[64,1],[64,2],[64,1],[67,1],[60,1.5],[62,.5],[64,4],
  [65,1],[65,1],[65,1.5],[65,.5],[65,1],[64,1],[64,1],[64,.5],[64,.5],[64,1],[62,1],[62,1],[64,1],[62,2],[67,2],
  [64,1],[64,1],[64,2],[64,1],[64,1],[64,2],[64,1],[67,1],[60,1.5],[62,.5],[64,4],
  [65,1],[65,1],[65,1.5],[65,.5],[65,1],[64,1],[64,1],[64,.5],[64,.5],[67,1],[67,1],[65,1],[62,1],[60,4]];
const JB_BASS = [[48,4],[48,4],[48,4],[48,4],[53,4],[48,4],[50,4],[55,4],[48,4],[48,4],[48,4],[48,4],[53,4],[48,4],[55,4],[48,4]];

export function jingleBells() { stopMelodies(); return play(JB, 168, { bass: JB_BASS }); }

/** Campanetes màgiques de felicitació */
export function chimes() {
  if (!ctx || !enabled) return;
  stopMelodies();
  const t = ctx.currentTime + 0.03;
  [72, 76, 79, 84, 88, 91, 96].forEach((n, i) => glock(t + i * 0.09, midi(n), 0.2));
  buzz([60, 40, 60]);
}

/** Redoble + efecte màgic (última pell) */
export function drumrollMagic() {
  if (!ctx || !enabled) return;
  stopMelodies();
  const t0 = ctx.currentTime + 0.03;
  for (let i = 0; i < 36; i++) {
    const t = t0 + i * 0.045, n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = noiseBuffer(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.8;
    const v = 0.12 + 0.3 * (i / 36);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    n.connect(f); f.connect(g); g.connect(master); n.start(t); track(n, t + 0.08);
  }
  const tb = t0 + 36 * 0.045;
  tone(tb, 98, 0.3, { type: 'sine', vol: 0.5, attack: 0.002, release: 0.4 });
  [84, 88, 91, 96, 100, 103, 108].forEach((n, i) => glock(tb + 0.05 + i * 0.06, midi(n), 0.16));
  // escombrada ascendent
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(400, tb); o.frequency.exponentialRampToValueAtTime(2400, tb + 1);
  g.gain.setValueAtTime(0.0001, tb); g.gain.exponentialRampToValueAtTime(0.08, tb + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, tb + 1.2);
  o.connect(g); g.connect(master); o.start(tb); track(o, tb + 1.3);
  buzz([40, 30, 40, 30, 40, 30, 200]);
}

/** Cop de bastó (per al «Caga tió!») */
function stick(t, vol = 0.6) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.12);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
  o.connect(g); g.connect(master); o.start(t); track(o, t + 0.2);
  const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g2 = ctx.createGain();
  n.buffer = noiseBuffer(); f.type = 'lowpass'; f.frequency.value = 2500;
  g2.gain.setValueAtTime(vol * 0.6, t); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  n.connect(f); f.connect(g2); g2.connect(master); n.start(t); track(n, t + 0.06);
}

// Tonada infantil generada, inspirada en el ritme de la cantarella del Caga Tió (no és una transcripció).
// Ritme: «Ca-ga ti-ó, / ca-ga tor-ró, / a-ve-lla-nes i ma-tó…» + cops de bastó.
const CT = [[67,1],[64,1],[67,1],[64,1],null,[69,1],[67,1],[69,1],[67,1],null,
  [67,.5],[67,.5],[69,.5],[67,.5],[64,1],[60,1],null,[62,.5],[62,.5],[64,.5],[62,.5],[60,1],[67,1],null,[64,1],[67,1],[72,2]];
export function cagaTio({ withSticks = true } = {}) {
  if (!ctx || !enabled) return 0;
  stopMelodies();
  const bpm = 132, beat = 60 / bpm; let t = ctx.currentTime + 0.05;
  const t0 = t;
  for (const n of CT) {
    if (n === null) { if (withSticks) stick(t, 0.55); t += beat * 0.5; continue; }
    tone(t, midi(n[0]), n[1] * beat * 0.85, { type: 'square', vol: 0.06, release: 0.06 });
    glock(t, midi(n[0] + 12), 0.12);
    t += n[1] * beat;
  }
  if (withSticks) { stick(t + 0.1, 0.7); stick(t + 0.45, 0.7); stick(t + 0.8, 0.9); }
  buzz([80, 60, 80, 60, 200]);
  return t + 1 - t0;
}

/** Reprodueix un àudio propi (Blob) si existeix; si no, retorna false */
export async function playCustom(blob, { maxSec = 0 } = {}) {
  if (!blob || !enabled) return false;
  stopMelodies();
  try {
    const url = URL.createObjectURL(blob);
    const pl = new Audio(url); customPlayer = pl; pl.volume = volume;
    pl.onended = () => URL.revokeObjectURL(url);
    await pl.play();
    if (maxSec > 0) setTimeout(() => { // fosa de 2 s i aturada
      if (customPlayer !== pl) return;
      const v0 = pl.volume; let k = 0;
      const t = setInterval(() => { k++; pl.volume = Math.max(0, v0 * (1 - k / 20)); if (k >= 20) { clearInterval(t); pl.pause(); } }, 100);
    }, maxSec * 1000);
    return true;
  } catch (e) { console.warn(e); return false; }
}

/** Progrés de l'àudio propi que sona ara: {t, d} en segons, o null */
export function customProgress() {
  if (!customPlayer || customPlayer.paused || !isFinite(customPlayer.duration)) return null;
  return { t: customPlayer.currentTime, d: customPlayer.duration };
}

export function stopMelodies() {
  current.forEach(n => { try { n.stop(); } catch { /* ja aturat */ } });
  current = [];
  if (customPlayer) { try { customPlayer.pause(); } catch { /* res */ } customPlayer = null; }
}

// --- Radar sonor ---
/** Fixa l'interval entre cascavells (s); null = silenci */
export function setRadar(intervalSec) {
  if (intervalSec === radarInterval) return;
  const prev = radarInterval; radarInterval = intervalSec;
  if (intervalSec == null) { stopRadarTimer(); return; }
  const now = performance.now() / 1000;
  if (prev == null) radarNext = now + 0.1;            // comença ràpid
  else radarNext = Math.min(radarNext, now + intervalSec); // si s'escurça, no esperar tot l'interval antic
  if (!radarTimer) radarTimer = setInterval(radarTick, 50);
}
function radarTick() {
  if (radarInterval == null) return;
  const now = performance.now() / 1000;
  if (now >= radarNext) {
    bell(radarInterval < 0.4 ? 0.45 : 0.55); if (bellCb) bellCb(radarInterval);
    if (radarInterval >= 0.4) buzz(35);
    radarNext = now + radarInterval;
  }
}
function stopRadarTimer() { if (radarTimer) clearInterval(radarTimer); radarTimer = null; radarInterval = null; }
export function stopRadar() { stopRadarTimer(); }
export function stopAll() { stopRadar(); stopMelodies(); }
