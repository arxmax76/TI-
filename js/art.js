// art.js — il·lustracions i icones SVG pròpies (dibuixades a mà per a aquesta app)
import { HAIR, SKIN, WOOL } from './store.js';

export const C = { forest: '#1f4a37', forestD: '#12301f', pine: '#2c6a46', red: '#c8282e', redD: '#8f1a20', gold: '#e8b33a', goldL: '#f7d77a', cream: '#fbf3e2', creamD: '#efe0bf', wood: '#8a5a33', woodD: '#5e3a1e', woodL: '#d9b07a', orange: '#f28c1b', orangeD: '#d0640a', orangeL: '#ffc06a', ink: '#2a1d14' };

function shade(hex, f) { // f<0 enfosqueix, f>0 aclareix
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = f < 0 ? 0 : 255, p = Math.abs(f);
  r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

/** Avatar infantil amb gorro, pompó i bufanda. ex = {kind:'nena'|'nen', size:'gran'|'petit', hair, skin, hat, scarf} */
export function avatar(ex, { w = 54, id = 'a' } = {}) {
  const hair = HAIR[ex.hair] || HAIR.fosc, skin = SKIN[ex.skin] || SKIN.mitjana;
  const hat = WOOL[ex.hat] || WOOL.vermell, scarf = WOOL[ex.scarf] || WOOL.verd;
  const coat = shade(hat === WOOL.blanc ? '#6b7f99' : hat, -0.35), small = ex.size === 'petit';
  const s = small ? 0.84 : 1, h = Math.round(w * 1.38 * s), ww = Math.round(w * s);
  const girl = ex.kind !== 'nen';
  return `<svg class="av" viewBox="0 0 60 83" width="${ww}" height="${h}" aria-hidden="true">
  <ellipse cx="30" cy="80" rx="17" ry="3.2" fill="#000" opacity=".22"/>
  <rect x="20" y="66" width="8" height="13" rx="3" fill="#3a2a22"/><rect x="32" y="66" width="8" height="13" rx="3" fill="#3a2a22"/>
  <path d="M18 76h11v4H16a2 2 0 0 1 2-4zM31 76h11a2 2 0 0 1 2 4H31z" fill="#20140f"/>
  <path d="M14 70c0-16 6-27 16-27s16 11 16 27c0 2-2 3-4 3H18c-2 0-4-1-4-3z" fill="${coat}"/>
  <path d="M30 46v26" stroke="${shade(coat, -0.3)}" stroke-width="1.2"/>
  <circle cx="27" cy="55" r="1.3" fill="${shade(coat, 0.4)}"/><circle cx="27" cy="62" r="1.3" fill="${shade(coat, 0.4)}"/>
  <path d="M14 57c-3 4-4 8-3 11" stroke="${coat}" stroke-width="6" stroke-linecap="round" fill="none"/>
  <path d="M46 57c3 4 4 8 3 11" stroke="${coat}" stroke-width="6" stroke-linecap="round" fill="none"/>
  <circle cx="11" cy="69" r="4" fill="${hat}"/><circle cx="49" cy="69" r="4" fill="${hat}"/>
  ${girl ? `<path d="M13 30c-3 8-2 15 2 19 2-6 3-12 3-17zM47 30c3 8 2 15-2 19-2-6-3-12-3-17z" fill="${hair}"/>
  <circle cx="14" cy="49" r="2.4" fill="${hat}"/><circle cx="46" cy="49" r="2.4" fill="${hat}"/>` : ''}
  <circle cx="30" cy="31" r="15" fill="${skin}"/>
  <path d="M15.5 28c2-7 8-10 14.5-10s12.5 3 14.5 10c-4-2-8-3-11-3l-3.5 3-3-3c-4 0-8 1-11.5 3z" fill="${hair}"/>
  <ellipse cx="24" cy="32" rx="1.8" ry="2.2" fill="${C.ink}"/><ellipse cx="36" cy="32" rx="1.8" ry="2.2" fill="${C.ink}"/>
  <circle cx="24.6" cy="31.3" r=".6" fill="#fff"/><circle cx="36.6" cy="31.3" r=".6" fill="#fff"/>
  <circle cx="20.5" cy="37" r="2.6" fill="#ff7b7b" opacity=".45"/><circle cx="39.5" cy="37" r="2.6" fill="#ff7b7b" opacity=".45"/>
  <path d="M26 38.5c2.4 2.2 5.6 2.2 8 0" stroke="${C.ink}" stroke-width="1.5" fill="none" stroke-linecap="round"/>
  <path d="M14 24c0-10 7-16 16-16s16 6 16 16z" fill="${hat}"/>
  <path d="M13 22.5h34a2 2 0 0 1 2 2v2.5a1.5 1.5 0 0 1-1.5 1.5h-35A1.5 1.5 0 0 1 11 27v-2.5a2 2 0 0 1 2-2z" fill="${shade(hat, -0.2)}"/>
  <path d="M15 25.5h30" stroke="${shade(hat, 0.35)}" stroke-width="1.2" stroke-dasharray="2 2"/>
  <path d="M22 13c3-2 13-2 16 0M19 17c4-2 18-2 22 0" stroke="${shade(hat, 0.25)}" stroke-width="1" fill="none" opacity=".7"/>
  <circle cx="30" cy="7" r="5" fill="#fffaf0"/><circle cx="28.3" cy="5.6" r="1.6" fill="#fff"/>
  <path d="M17 45c4 3 22 3 26 0l1 5c-6 3-22 3-28 0z" fill="${scarf}"/>
  <path d="M35 48l2 15 5-1-2-14z" fill="${scarf}"/><path d="M37 60l5-1M36.6 57l4.6-.9" stroke="${shade(scarf, 0.4)}" stroke-width="1"/>
  <path d="M19 47.5c6 1.8 16 1.8 22 0" stroke="${shade(scarf, 0.35)}" stroke-width="1" stroke-dasharray="2 2"/>
</svg>`;
}

/** Tió tradicional, versió amigable: tronc rodanxó, cara gran somrient, barretina vermella i potetes de fusta */
export function tio({ w = 120, blanket = false, happy = true } = {}) {
  const uidn = Math.random().toString(36).slice(2, 7);
  return `<svg class="tio" viewBox="0 0 140 112" width="${w}" height="${Math.round(w * 112 / 140)}" aria-hidden="true">
  <defs>
    <linearGradient id="bk${uidn}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c98a52"/><stop offset=".55" stop-color="#a5683a"/><stop offset="1" stop-color="#7d4a26"/></linearGradient>
    <radialGradient id="fc${uidn}" cx=".42" cy=".38" r=".7"><stop offset="0" stop-color="#fbe3b8"/><stop offset="1" stop-color="#e9bf83"/></radialGradient>
  </defs>
  <ellipse cx="78" cy="106" rx="54" ry="5.5" fill="#000" opacity=".18"/>
  <rect x="112" y="80" width="11" height="24" rx="5.5" fill="#6e4122"/><ellipse cx="118" cy="104" rx="8" ry="3.6" fill="#5a3418"/>
  <rect x="44" y="40" width="88" height="54" rx="27" fill="url(#bk${uidn})"/>
  <path d="M66 50c18-3 38-3 56 0M64 84c20 3 40 3 58 0" stroke="#7d4a26" stroke-width="2.2" fill="none" stroke-linecap="round" opacity=".5"/>
  <path d="M92 62c6 0 9 4 9 8" stroke="#7d4a26" stroke-width="2.2" fill="none" stroke-linecap="round" opacity=".6"/>
  <ellipse cx="98" cy="48" rx="20" ry="4" fill="#fff" opacity=".18"/>
  <path d="M108 41c0-8 2-14 7-18" stroke="#6e4122" stroke-width="3.2" fill="none" stroke-linecap="round"/>
  <path d="M115 23c6-5 13-4 15 0-5 4-11 4-15 0z" fill="#4fae5f"/><path d="M114 26c-6-4-12-2-13 2 5 3 10 2 13-2z" fill="#3e9a50"/>
  ${blanket ? `<path d="M80 38c18-6 40-4 54 6l1 38c-16 9-38 10-56 6z" fill="#d6363c"/>
  <path d="M86 37l2 51M98 35l1 53M110 35v53M122 38l-1 48M80 52c18-3 36-3 54 0M80 68c18-2 37-2 55 0" stroke="#fbf3e2" stroke-width="2.6" opacity=".9"/>
  <path d="M79 88c16 4 38 4 56-4" stroke="#fbf3e2" stroke-width="3.6" stroke-dasharray="1 4" stroke-linecap="round"/>` : ''}
  <rect x="34" y="82" width="12" height="22" rx="6" fill="#6e4122" transform="rotate(8 40 82)"/>
  <rect x="60" y="84" width="12" height="20" rx="6" fill="#6e4122" transform="rotate(-6 66 84)"/>
  <ellipse cx="38" cy="104" rx="9" ry="4" fill="#5a3418"/><ellipse cx="68" cy="104" rx="9" ry="4" fill="#5a3418"/>
  <ellipse cx="47" cy="66" rx="31" ry="32" fill="#8a5530"/>
  <ellipse cx="47" cy="66" rx="27.5" ry="28.5" fill="url(#fc${uidn})"/>
  <ellipse cx="47" cy="68" rx="19" ry="20" fill="none" stroke="#d9a76a" stroke-width="1.3" opacity=".7"/>
  <ellipse cx="47" cy="70" rx="10" ry="11" fill="none" stroke="#d9a76a" stroke-width="1.1" opacity=".6"/>
  <path d="M30 52c3-3 8-3 11 0M53 52c3-3 8-3 11 0" stroke="#5a3418" stroke-width="2.4" fill="none" stroke-linecap="round"/>
  ${happy ? `<ellipse cx="36" cy="61" rx="5.2" ry="6.6" fill="#2a1d14"/><ellipse cx="58" cy="61" rx="5.2" ry="6.6" fill="#2a1d14"/>
  <circle cx="37.8" cy="58.6" r="2.1" fill="#fff"/><circle cx="59.8" cy="58.6" r="2.1" fill="#fff"/><circle cx="34.6" cy="63.6" r="1" fill="#fff"/><circle cx="56.6" cy="63.6" r="1" fill="#fff"/>`
  : `<path d="M31 61c3-4 7-4 10 0M53 61c3-4 7-4 10 0" stroke="#2a1d14" stroke-width="2.8" fill="none" stroke-linecap="round"/>`}
  <ellipse cx="25.5" cy="72" rx="5.5" ry="3.6" fill="#ff7a6b" opacity=".55"/><ellipse cx="68.5" cy="72" rx="5.5" ry="3.6" fill="#ff7a6b" opacity=".55"/>
  <ellipse cx="47" cy="69" rx="3.6" ry="2.8" fill="#b9733f"/><ellipse cx="46" cy="68" rx="1.2" ry=".8" fill="#fff" opacity=".6"/>
  <path d="M35 75c4 13 20 13 24 0z" fill="#7a1d22"/>
  <path d="M40 82.5c3-4 11-4 14 0-4 3-10 3-14 0z" fill="#ff8a8a"/>
  <path d="M36 75.2h22" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".9"/>
  <path d="M17 46c3-17 18-26 34-23 11 2 18 9 30 13 6 2 7 9 1 11-9 3-14-3-21-3-14 0-30 2-44 2z" fill="#d6363c"/>
  <path d="M74 38c6 1 11 4 12 8-2 4-8 4-12 1z" fill="#b8272d"/>
  <path d="M15 44.5c13-2.4 28-2.6 42-1l.5 5.4c-14-1.6-28-1.4-43 .8z" fill="#8f1a20"/>
  <path d="M27 31c7-5 17-6 25-2" stroke="#f26b70" stroke-width="2.6" fill="none" stroke-linecap="round" opacity=".85"/>
</svg>`;
}

/** Mandarina mig pelada */
export function mandarina({ w = 44 } = {}) {
  return `<svg class="mand" viewBox="0 0 64 64" width="${w}" height="${w}" aria-hidden="true">
  <ellipse cx="32" cy="58" rx="20" ry="3.5" fill="#000" opacity=".2"/>
  <path d="M10 44c-6-2-8 5-3 8 6 3 13 2 17-1z" fill="${C.orange}"/><path d="M11 46c3 2 7 3 11 3" stroke="${C.orangeL}" stroke-width="1.5" fill="none"/>
  <path d="M52 46c7-1 8 6 2 8-6 2-12 0-16-3z" fill="${C.orangeD}"/>
  <circle cx="32" cy="36" r="19" fill="${C.orange}"/>
  <path d="M32 17a19 19 0 0 1 17 27c-6 5-14 6-21 3-6-3-9-9-8-16 2-8 6-13 12-14z" fill="#ffd28a"/>
  <path d="M34 20c-1 8 0 17 4 26M42 24c-3 6-4 14-3 21M27 26c3 6 6 13 10 19M47 33c-3 4-6 8-9 12" stroke="#f3a640" stroke-width="1.4" fill="none" stroke-linecap="round"/>
  <path d="M29 23a3 4 0 1 0 0.1 0" fill="#fff" opacity=".5"/>
  <circle cx="21" cy="41" r="1" fill="${C.orangeD}"/><circle cx="18" cy="35" r=".9" fill="${C.orangeD}"/><circle cx="24" cy="47" r=".9" fill="${C.orangeD}"/>
  <path d="M30 18c2-5 6-8 12-8-1 6-5 9-11 9z" fill="#3e8a4f"/><path d="M31 18c3-3 6-5 10-7" stroke="#2a6338" stroke-width="1" fill="none"/>
  <path d="M30 18v-4" stroke="#5a3a1e" stroke-width="2" stroke-linecap="round"/>
</svg>`;
}

/** Pell de mandarina ja trobada (pells + estrella daurada) */
export function mandarinaFound({ w = 30 } = {}) {
  return `<svg class="mandf" viewBox="0 0 64 64" width="${w}" height="${w}" aria-hidden="true">
  <path d="M8 42c-2-10 8-16 16-12-4 6-6 12-4 18-6 1-11-1-12-6z" fill="${C.orange}" opacity=".85"/>
  <path d="M30 50c4-10 16-12 24-6-6 4-12 8-24 6z" fill="${C.orangeD}" opacity=".85"/>
  <path d="M24 28c6-10 20-8 22 2-8-2-15-1-22-2z" fill="${C.orangeL}"/>
  <circle cx="44" cy="20" r="13" fill="${C.gold}" stroke="#fff" stroke-width="3"/>
  <path d="M38 20l4.5 4.5L51 15" stroke="#fff" stroke-width="3.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
}

export function bellIcon({ w = 28 } = {}) {
  return `<svg viewBox="0 0 48 48" width="${w}" height="${w}" aria-hidden="true">
  <path d="M17 9c3-5 11-5 14 0l-3 3h-8z" fill="${C.red}"/><path d="M24 6l-7-3c-2 3 1 6 7 6 6 0 9-3 7-6z" fill="${C.redD}"/>
  <circle cx="24" cy="27" r="15" fill="${C.gold}"/><circle cx="24" cy="27" r="15" fill="none" stroke="#b8861f" stroke-width="2"/>
  <path d="M10 25h28" stroke="#b8861f" stroke-width="2"/><path d="M24 30v7" stroke="#6b4a0d" stroke-width="3.4" stroke-linecap="round"/>
  <circle cx="24" cy="30" r="3" fill="#6b4a0d"/><ellipse cx="18" cy="19" rx="4" ry="2.6" fill="#fff" opacity=".55" transform="rotate(-30 18 19)"/>
</svg>`;
}

export function compassIcon({ w = 26 } = {}) {
  return `<svg viewBox="0 0 48 48" width="${w}" height="${w}" aria-hidden="true">
  <circle cx="24" cy="24" r="21" fill="${C.cream}" stroke="${C.forest}" stroke-width="3"/>
  <path d="M24 7l6 17h-12z" fill="${C.red}"/><path d="M24 41l-6-17h12z" fill="${C.forest}"/>
  <circle cx="24" cy="24" r="3" fill="${C.gold}"/><text x="24" y="17" font-size="0" fill="#fff">N</text>
</svg>`;
}

export function gearIcon({ w = 22 } = {}) {
  return `<svg viewBox="0 0 48 48" width="${w}" height="${w}" aria-hidden="true"><path fill="currentColor" d="M27.6 4l1.1 5.2a15 15 0 0 1 3.7 2.1l5-1.7 3.6 6.2-4 3.5a15 15 0 0 1 0 4.3l4 3.5-3.6 6.2-5-1.7a15 15 0 0 1-3.7 2.1L27.6 44h-7.2l-1.1-5.2a15 15 0 0 1-3.7-2.1l-5 1.7L7 32.2l4-3.5a15 15 0 0 1 0-4.3l-4-3.5 3.6-6.2 5 1.7a15 15 0 0 1 3.7-2.1L20.4 4zM24 17a7 7 0 1 0 0 14 7 7 0 0 0 0-14z"/></svg>`;
}

export function partyIcon({ w = 40 } = {}) {
  return `<svg viewBox="0 0 64 64" width="${w}" height="${w}" aria-hidden="true">
  <path d="M8 58l12-36 22 22z" fill="${C.gold}"/><path d="M12 46l4-12 14 14-12 4zM10 52l2-6 6 6z" fill="${C.red}"/>
  <path d="M34 18c4-6 10-6 12-2M44 26c6-2 10 0 12 4M30 10l2-6M52 14l5-4M50 40l6 2" stroke="${C.forest}" stroke-width="3" fill="none" stroke-linecap="round"/>
  <circle cx="40" cy="8" r="3" fill="${C.red}"/><circle cx="58" cy="24" r="3" fill="${C.gold}"/><circle cx="24" cy="12" r="2.5" fill="${C.orange}"/>
</svg>`;
}

export function star(x, y, r, fill = C.gold, extra = '') {
  const p = [];
  for (let i = 0; i < 10; i++) { const a = Math.PI / 5 * i - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; p.push((x + rr * Math.cos(a)).toFixed(1) + ',' + (y + rr * Math.sin(a)).toFixed(1)); }
  return `<polygon points="${p.join(' ')}" fill="${fill}" ${extra}/>`;
}

function pine(x, y, s, col = C.pine, snow = true) {
  const d = `M${x} ${y - 60 * s}l${18 * s} ${24 * s}h${-7 * s}l${16 * s} ${20 * s}h${-8 * s}l${18 * s} ${22 * s}H${x - 44 * s}l${18 * s} ${-22 * s}h${-8 * s}l${16 * s} ${-20 * s}h${-7 * s}z`;
  return `<rect x="${x - 3 * s}" y="${y + 6 * s}" width="${6 * s}" height="${10 * s}" fill="${C.woodD}"/><path d="${d}" fill="${col}"/>` +
    (snow ? `<path d="M${x} ${y - 60 * s}l${9 * s} ${12 * s}c${-4 * s} ${3 * s} ${-12 * s} ${3 * s} ${-18 * s} 0z" fill="${C.cream}" opacity=".9"/>` : '');
}


function xmasTree(cx, top, h) {
  const w = h * 0.62, y = top;
  const layer = (yy, ww, hh, col) => `<path d="M${cx} ${yy}l${ww / 2} ${hh}c${-ww * 0.3} ${hh * 0.12} ${-ww * 0.7} ${hh * 0.12} ${-ww} 0z" fill="${col}"/>`;
  const balls = [[-0.16, 0.42, '#d6363c'], [0.14, 0.5, '#e8b33a'], [-0.24, 0.72, '#e8b33a'], [0.05, 0.66, '#d6363c'], [0.27, 0.8, '#d6363c'], [-0.05, 0.86, '#fbf3e2']]
    .map(([dx, dy, c]) => `<circle cx="${(cx + dx * w).toFixed(1)}" cy="${(y + dy * h).toFixed(1)}" r="${(h * 0.035).toFixed(1)}" fill="${c}"/>`).join('');
  return `<rect x="${cx - h * 0.05}" y="${y + h * 0.9}" width="${h * 0.1}" height="${h * 0.12}" fill="#5e3a1e"/>` +
    layer(y + h * 0.08, w * 0.55, h * 0.34, '#5cc070') + layer(y + h * 0.28, w * 0.8, h * 0.36, '#46ad5f') + layer(y + h * 0.5, w, h * 0.42, '#379a51') +
    `<path d="M${cx - w * 0.3} ${y + h * 0.47}c${w * 0.2} ${h * 0.06} ${w * 0.45} ${h * 0.04} ${w * 0.6} ${-h * 0.04}M${cx - w * 0.42} ${y + h * 0.74}c${w * 0.3} ${h * 0.07} ${w * 0.6} ${h * 0.05} ${w * 0.82} ${-h * 0.05}" stroke="#f7d77a" stroke-width="${h * 0.02}" fill="none" stroke-linecap="round"/>` +
    balls + star(cx, y + h * 0.07, h * 0.09, '#f7d77a');
}
export { xmasTree };

/** Escena de benvinguda: bosc d'hivern de nit, Tió, mandarines i exploradores */
export function welcomeScene(explorers) {
  const stars = [[40, 30, 5], [110, 18, 3.5], [170, 42, 4], [250, 22, 6], [320, 40, 3.5], [372, 16, 4.5], [205, 70, 2.8], [70, 80, 3]].map(([x, y, r], i) => star(x, y, r, i % 3 ? C.goldL : C.gold, `class="tw" style="animation-delay:${i * 0.4}s"`)).join('');
  const back = [[30, 170, .8], [90, 160, 1], [300, 158, 1.05], [370, 172, .85], [150, 176, .7], [240, 176, .7]].map(([x, y, s]) => pine(x, y, s, '#24553c')).join('');
  const front = [[18, 225, 1.25], [392, 228, 1.3]].map(([x, y, s]) => pine(x, y, s, C.pine)).join('');
  const kids = (explorers || []).slice(0, 4).map((e, i) => `<g transform="translate(${(explorers.length > 2 ? 72 : 92) + i * 32} ${190 + (e.size === 'petit' ? 8 : 0)})">${avatar(e, { w: 40 }).replace('<svg', '<svg x="0" y="0"')}</g>`).join('');
  return `<svg class="scene" viewBox="0 0 400 290" preserveAspectRatio="xMidYMid slice" aria-label="Bosc nevat de nit amb el Tió i les exploradores" role="img">
  <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d2a26"/><stop offset="1" stop-color="#255a45"/></linearGradient>
  <radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${C.goldL}" stop-opacity=".55"/><stop offset="1" stop-color="${C.goldL}" stop-opacity="0"/></radialGradient></defs>
  <rect width="400" height="290" fill="url(#sky)"/>
  <circle cx="330" cy="70" r="40" fill="url(#glow)"/><circle cx="330" cy="70" r="20" fill="${C.cream}"/><circle cx="338" cy="64" r="17" fill="#204c3d" opacity=".9"/>
  ${stars}
  <path d="M0 190c60-20 120-24 200-14s140 4 200-10v124H0z" fill="#d8e6dc" opacity=".35"/>
  ${back}
  <path d="M0 214c70-16 140-18 210-8s130 6 190-6v90H0z" fill="${C.cream}"/>
  <path d="M0 232c80-10 150-8 220 0s120 4 180-4v62H0z" fill="${C.creamD}"/>
  ${front}
  <g transform="translate(196 184)">${tio({ w: 120, blanket: true })}</g>
  <g transform="translate(166 236)">${mandarina({ w: 28 })}</g>
  <g transform="translate(300 250) rotate(18)">${mandarina({ w: 22 })}</g>
  <path d="M110 272c10-3 16 2 24-2M140 262c6-4 12 0 18-3" stroke="${C.orange}" stroke-width="5" stroke-linecap="round" fill="none"/>
  ${kids}
</svg>`;
}

export function logo({ w = 96 } = {}) {
  return `<svg viewBox="0 0 120 120" width="${w}" height="${w}" aria-hidden="true">
  <circle cx="60" cy="60" r="56" fill="${C.forest}"/><circle cx="60" cy="60" r="56" fill="none" stroke="${C.gold}" stroke-width="4"/>
  ${star(28, 30, 6, C.goldL)}${star(92, 26, 4.5, C.gold)}${star(98, 52, 3, C.goldL)}
  ${xmasTree(76, 14, 72)}
  <path d="M10 84c30-10 70-10 100 0v4a56 56 0 0 1-100 0z" fill="${C.cream}"/>
  <g transform="translate(14 30)">${tio({ w: 92 })}</g>
  <g transform="translate(78 74)">${mandarina({ w: 26 })}</g>
</svg>`;
}

/** Diploma com a SVG complet (per desar com a imatge) */
export function diplomaSVG({ names, date, clues, minutes, km, explorers }) {
  const kids = explorers.slice(0, 4).map((e, i) => `<g transform="translate(${110 + i * 62} 262)">${avatar(e, { w: 66 })}</g>`).join('');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 440" width="1200" height="880">
  <rect width="600" height="440" fill="${C.cream}"/><rect x="14" y="14" width="572" height="412" rx="18" fill="none" stroke="${C.forest}" stroke-width="6"/>
  <rect x="26" y="26" width="548" height="388" rx="12" fill="none" stroke="${C.gold}" stroke-width="2" stroke-dasharray="6 5"/>
  ${star(60, 60, 14)}${star(540, 60, 14)}${star(60, 380, 10, C.red)}${star(540, 380, 10, C.red)}
  <text x="300" y="78" text-anchor="middle" font-family="Verdana, DejaVu Sans, sans-serif" font-size="26" font-weight="bold" fill="${C.forest}">Diploma d'exploradores del Tió</text>
  <text x="300" y="116" text-anchor="middle" font-family="Verdana, DejaVu Sans, sans-serif" font-size="17" fill="${C.ink}">Es certifica que</text>
  <text x="300" y="156" text-anchor="middle" font-family="Verdana, DejaVu Sans, sans-serif" font-size="32" font-weight="bold" fill="${C.red}">${esc(names)}</text>
  <text x="300" y="190" text-anchor="middle" font-family="Verdana, DejaVu Sans, sans-serif" font-size="17" fill="${C.ink}">han seguit ${clues} pells de mandarina i han trobat el Tió al bosc.</text>
  <text x="300" y="216" text-anchor="middle" font-family="Verdana, DejaVu Sans, sans-serif" font-size="15" fill="${C.ink}" opacity=".8">${esc(date)} · ${minutes} minuts · ${km}</text>
  <g transform="translate(370 280)">${tio({ w: 170, blanket: true })}</g>
  ${kids}
</svg>`;
}
