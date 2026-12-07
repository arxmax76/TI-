// Proves de la lògica del joc: node tests/logic.test.mjs
import * as G from '../js/game.js';
import { haversine, destination, visualCenter, GpsFilter, averageReadings } from '../js/geo.js';
let ok = 0, ko = 0;
const t = (id, name, cond) => { cond ? ok++ : ko++; console.log(`${cond ? '✔' : '✘'} ${id} ${name}`); };

const base = { lat: 41.4189, lng: 2.1080 };
const adv = { id: 'A1', seedSalt: 's', clues: [], tio: null, progress: G.newProgress() };
let p = base; for (let i = 0; i < 3; i++) { p = destination(p, 40 + i * 50, 35); adv.clues.push({ id: 'c' + i, lat: p.lat, lng: p.lng }); }
const tioPos = destination(p, 100, 40); adv.tio = { lat: tioPos.lat, lng: tioPos.lng };
const R = 6, prog = adv.progress;

// Haversine: 1° de latitud ≈ 111,2 km
t('GEO', 'Haversine 0,001° lat ≈ 111 m', Math.abs(haversine(base, { lat: base.lat + 0.001, lng: base.lng }) - 111.2) < 0.5);
t('GEO', 'destination/haversine coherents (35 m)', Math.abs(haversine(base, destination(base, 77, 35)) - 35) < 0.01);

// Cercle desplaçat: estable i sempre conté l'objecte
let inside = true, stable = true;
for (let k = 0; k < 2000; k++) { const real = destination(base, k % 360, k); const c1 = visualCenter(real, 'x' + k, R), c2 = visualCenter(real, 'x' + k, R); if (haversine(c1, real) > R * 0.65 + 1e-6) inside = false; if (c1.lat !== c2.lat || c1.lng !== c2.lng) stable = false; }
t('4.4', 'L’objecte sempre queda dins del cercle de 6 m (2000 casos)', inside);
t('4.4', 'El desplaçament és estable (determinista)', stable);

// PA-01 / PA-02
let vis = G.visibleItems(adv, prog, R);
t('PA-01', 'En començar només es veu la primera pista', vis.filter(v => v.kind === 'clue').length === 1 && vis.find(v => v.kind === 'clue').id === 'c0');
t('PA-02', 'El Tió no apareix abans d’hora', !vis.some(v => v.kind.startsWith('tio')) && !G.isTioRevealed(adv, prog));

// PA-03 / PA-04 radar
const zs = [30, 14, 9, 5, 2, 0.5].map(d => G.rawZone(d));
t('PA-03', 'Apropar-se fa pujar la zona (més freqüència)', zs.every((z, i) => i === 0 || z > zs[i - 1]));
const iv = zs.map(z => G.intervalFor(z));
t('PA-03', 'Intervals 5 / 3 / 1,5 / 0,5 / 0,2 s i silenci a >15 m', iv[0] === null && iv[1] === 5 && iv[2] === 3 && iv[3] === 1.5 && iv[4] === 0.5 && iv[5] === 0.2);
let z = null; const seq = []; for (const d of [8, 6.2, 5.9, 6.1, 5.4, 6.3, 6.4, 6.6, 7]) { z = G.zoneWithHysteresis(d, z); seq.push(z); }
t('4.6', 'Histèresi: no oscil·la al voltant de 6 m', seq.join(',') === '2,2,2,2,3,3,3,2,2');
t('PA-04', 'Allunyar-se fa baixar la zona', G.zoneWithHysteresis(12, 4) < 4);
t('10', 'Amb precisió dolenta no es diu «aquí mateix»', G.capZoneForAccuracy(5, 30, 15) < 5 && G.capZoneForAccuracy(5, 8, 15) === 5);
t('4.6', 'Lluny es mostra distància aproximada, a prop no', G.proximityMessage(80, 0).approx === 80 && G.proximityMessage(5, 3).approx === undefined);

// PA-05 / botó amb histèresi
t('PA-05', 'Dins del radi el botó s’activa', G.buttonEnabled({ dCenter: 5.5, radius: 6 }));
t('PA-05', 'Fora del radi està desactivat', !G.buttonEnabled({ dCenter: 7, radius: 6 }));
t('10', 'Histèresi del botó (activat es manté fins a radi+2 m)', G.buttonEnabled({ dCenter: 7.5, radius: 6, prev: true }) && !G.buttonEnabled({ dCenter: 8.5, radius: 6, prev: true }));

// PA-06 / PA-07 / PA-15
const before = prog.found.length;
t('PA-06', 'Sense prémer el botó no s’avança (ni amb botó desactivat)', G.confirmFind(adv, prog, 'c0', false) === null && prog.found.length === before);
t('PA-15', 'El desbloqueig només habilita el botó', G.buttonEnabled({ dCenter: 50, radius: 6, override: true }) && prog.found.length === before);
t('PA-07', 'Prémer registra la pista i apareix la següent', G.confirmFind(adv, prog, 'c0', true) === 'clue' && G.activeTarget(adv, prog).id === 'c1');
t('4.7', 'No es pot confirmar una pista que no és l’activa', G.confirmFind(adv, prog, 'c2', true) === null);
G.confirmFind(adv, prog, 'c1', true);
vis = G.visibleItems(adv, prog, R);
t('PA-02', 'Amb una pista pendent el Tió continua ocult', !vis.some(v => v.kind.startsWith('tio')) && G.activeTarget(adv, prog).type === 'clue');
t('PA-08', 'Confirmar l’última mandarina fa aparèixer el Tió', G.confirmFind(adv, prog, 'c2', true) === 'lastClue' && G.visibleItems(adv, prog, R).some(v => v.kind === 'tio'));
const tc = G.circleFor(adv, G.activeTarget(adv, prog), R);
t('PA-09', 'El radar del Tió es calcula sobre la posició real', G.distances(adv.tio, adv, G.activeTarget(adv, prog), R).dReal < 1e-6 && haversine(tc.center, adv.tio) <= R);
t('PA-10', 'Confirmar el Tió acaba l’aventura', G.confirmFind(adv, prog, 'tio', true) === 'tio' && prog.tioFound && G.activeTarget(adv, prog).type === 'done');

// Filtre GPS
const f = new GpsFilter(); let ts = 0, maxErr = 0;
for (let k = 0; k < 60; k++) { ts += 1000; const truth = destination(base, 90, k * 1.0); const noisy = destination(truth, (k * 137) % 360, (k % 5) * 1.5); const r = f.process(noisy.lat, noisy.lng, 6, ts); if (k > 10) maxErr = Math.max(maxErr, haversine(r.position, truth)); }
t('10', `El filtre suavitza el soroll (error màx. ${maxErr.toFixed(1)} m < 6 m)`, maxErr < 6);
const jump = destination(f.position, 0, 300); const r1 = f.process(jump.lat, jump.lng, 6, ts + 1000);
t('10', 'Rebutja un salt impossible de 300 m en 1 s', !r1.accepted);
const avg = averageReadings([{ lat: base.lat, lng: base.lng, acc: 4 }, { lat: base.lat + 0.00002, lng: base.lng, acc: 5 }, { lat: base.lat + 0.001, lng: base.lng, acc: 40 }]);
t('6.2', 'La mitjana descarta lectures dolentes', avg.used === 2 && haversine(avg, base) < 3);

// Marge adaptatiu
t('10', 'Marge extra segons precisió (0 m amb ±4 m, 6 m amb ±14 m, màx. 12 m)', G.accuracyMargin(4) === 0 && Math.abs(G.accuracyMargin(14) - 6) < 1e-9 && G.accuracyMargin(100) === 12);
t('10', 'Amb GPS dolent (±20 m) el botó s’activa a 14 m del centre', G.buttonEnabled({ dCenter: 14, radius: 6, tol: 1 + G.accuracyMargin(20) }));
t('4.7', 'Mode sense GPS: botó actiu però no avança sol', (() => { const a2 = { id: 'B', clues: [{ id: 'x', lat: 0, lng: 0 }], tio: { lat: 0, lng: 0.001 }, progress: G.newProgress() }; a2.progress.noGps = true; const en = G.buttonEnabled({ dCenter: 999, radius: 6, override: a2.progress.noGps }); return en && a2.progress.found.length === 0 && G.confirmFind(a2, a2.progress, 'x', en) === 'lastClue'; })());

// Ordre del recorregut
t('6.2', 'Detecta pells posades des del Tió cap enrere', (() => { const T = { lat: 41.42, lng: 2.11 }; const near = destination(T, 0, 20), far = destination(T, 0, 120); return G.looksReversed({ tio: T, clues: [near, far] }) && !G.looksReversed({ tio: T, clues: [far, near] }); })());

// Noms
t('4.2', 'Noms: «Carla i Nara» / «A, B i C»', G.joinNames(['Carla', 'Nara']) === 'Carla i Nara' && G.joinNames(['A', 'B', 'C']) === 'A, B i C');
console.log(`\n${ok} correctes, ${ko} errors`); process.exit(ko ? 1 : 0);
