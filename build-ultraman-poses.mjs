#!/usr/bin/env node
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(__dirname, 'assets', 'ultraman-plush');
const OUT_JSON = path.join(__dirname, 'assets', 'ultraman-poses.json');

mkdirSync(OUT_DIR, { recursive: true });

function buildDefs() {
  return `
  <defs>
    <!-- Soft plush velvet gradients -->
    <radialGradient id="plushSilver" cx="42%" cy="32%" r="65%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="52%" stop-color="#e9edf4"/>
      <stop offset="86%" stop-color="#c9d2e0"/>
      <stop offset="100%" stop-color="#aeb9cb"/>
    </radialGradient>
    <radialGradient id="plushSilverDark" cx="40%" cy="30%" r="70%">
      <stop offset="0%" stop-color="#e3e9f2"/>
      <stop offset="65%" stop-color="#bac5d6"/>
      <stop offset="100%" stop-color="#96a3b8"/>
    </radialGradient>
    <radialGradient id="plushRed" cx="40%" cy="30%" r="70%">
      <stop offset="0%" stop-color="#ff5e6c"/>
      <stop offset="55%" stop-color="#e1283c"/>
      <stop offset="100%" stop-color="#ac1428"/>
    </radialGradient>
    <radialGradient id="plushEye" cx="40%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#fffce0"/>
      <stop offset="48%" stop-color="#ffe14d"/>
      <stop offset="88%" stop-color="#f5aa0a"/>
      <stop offset="100%" stop-color="#d68400"/>
    </radialGradient>
    <radialGradient id="plushTimer" cx="38%" cy="32%" r="68%">
      <stop offset="0%" stop-color="#e0f9ff"/>
      <stop offset="42%" stop-color="#4fd4ff"/>
      <stop offset="85%" stop-color="#0284c7"/>
      <stop offset="100%" stop-color="#0369a1"/>
    </radialGradient>
    <radialGradient id="plushTimerDim" cx="40%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#c7edff"/>
      <stop offset="60%" stop-color="#38bdf8" stop-opacity="0.78"/>
      <stop offset="100%" stop-color="#0284c7" stop-opacity="0.82"/>
    </radialGradient>
    <radialGradient id="speciumGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.98"/>
      <stop offset="28%" stop-color="#7dd3fc" stop-opacity="0.85"/>
      <stop offset="65%" stop-color="#38bdf8" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>
    </radialGradient>
    <filter id="softPlushShadow" x="-15%" y="-15%" width="130%" height="130%">
      <feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#0f172a" flood-opacity="0.22"/>
    </filter>
    <filter id="eyeGlow" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="1.8" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>`;
}

function buildBigHead({ tilt = 0, shiftX = 0, shiftY = 0, sleepy = false, happy = false } = {}) {
  const eyeLeft = sleepy
    ? `<path d="M 55 83 Q 68 92 82 82" fill="none" stroke="#eab308" stroke-width="5.5" stroke-linecap="round"/>
       <path d="M 57 83 Q 68 89 80 82" fill="none" stroke="#fef08a" stroke-width="2.2" stroke-linecap="round"/>`
    : `<g filter="url(#eyeGlow)">
         <ellipse cx="69" cy="82" rx="16.5" ry="12.5" transform="rotate(14 69 82)" fill="url(#plushEye)" stroke="#b4690e" stroke-width="1.4"/>
         <ellipse cx="64" cy="77" rx="5.2" ry="3.2" transform="rotate(12 64 77)" fill="#ffffff" opacity="0.82"/>
         <circle cx="74" cy="86" r="1.8" fill="#ffffff" opacity="0.58"/>
       </g>`;

  const eyeRight = sleepy
    ? `<path d="M 118 82 Q 132 92 145 83" fill="none" stroke="#eab308" stroke-width="5.5" stroke-linecap="round"/>
       <path d="M 120 82 Q 132 89 143 83" fill="none" stroke="#fef08a" stroke-width="2.2" stroke-linecap="round"/>`
    : `<g filter="url(#eyeGlow)">
         <ellipse cx="131" cy="82" rx="16.5" ry="12.5" transform="rotate(-14 131 82)" fill="url(#plushEye)" stroke="#b4690e" stroke-width="1.4"/>
         <ellipse cx="126" cy="77" rx="5.2" ry="3.2" transform="rotate(-12 126 77)" fill="#ffffff" opacity="0.82"/>
         <circle cx="136" cy="86" r="1.8" fill="#ffffff" opacity="0.58"/>
       </g>`;

  const cheeks = happy || sleepy
    ? `<ellipse cx="49" cy="96" rx="8.5" ry="4.5" fill="#fb7185" opacity="0.34"/>
       <ellipse cx="151" cy="96" rx="8.5" ry="4.5" fill="#fb7185" opacity="0.34"/>`
    : `<ellipse cx="49" cy="96" rx="7.5" ry="4" fill="#fb7185" opacity="0.22"/>
       <ellipse cx="151" cy="96" rx="7.5" ry="4" fill="#fb7185" opacity="0.22"/>`;

  return `
  <g transform="translate(${shiftX}, ${shiftY}) rotate(${tilt} 100 78)">
    <!-- Plush rounded side ears -->
    <rect x="26" y="68" width="16" height="30" rx="8" fill="url(#plushSilverDark)" stroke="#7c8aa1" stroke-width="1.6"/>
    <rect x="158" y="68" width="16" height="30" rx="8" fill="url(#plushSilverDark)" stroke="#7c8aa1" stroke-width="1.6"/>

    <!-- Super-oversized round plush head -->
    <ellipse cx="100" cy="80" rx="64" ry="56" fill="url(#plushSilver)" stroke="#8896ad" stroke-width="2"/>

    <!-- Plush red cheek/temple pattern accents -->
    <path d="M 43 96 Q 55 123 76 130 Q 54 118 46 95 Z" fill="url(#plushRed)" opacity="0.92"/>
    <path d="M 157 96 Q 145 123 124 130 Q 146 118 154 95 Z" fill="url(#plushRed)" opacity="0.92"/>

    <!-- Subtle stitched center plush seam -->
    <path d="M 100 30 L 100 132" fill="none" stroke="#9aa7bd" stroke-width="1.1" stroke-dasharray="3.2 3.2" opacity="0.55"/>

    <!-- Iconic silver plush head crest fin -->
    <path d="M 90 46 Q 91 13 100 10 Q 109 13 110 46 Q 100 50 90 46 Z" fill="url(#plushSilver)" stroke="#8896ad" stroke-width="1.8"/>
    <path d="M 96 42 Q 97 19 100 15 Q 103 19 104 42 Z" fill="#ffffff" opacity="0.55"/>

    <!-- Soft plush specular highlight on forehead -->
    <ellipse cx="78" cy="48" rx="18" ry="8" transform="rotate(-16 78 48)" fill="#ffffff" opacity="0.45"/>

    <!-- Eyes & blush -->
    ${eyeLeft}
    ${eyeRight}
    ${cheeks}

    <!-- Cute subtle plush mouth / chin seam -->
    <path d="M 91 108 Q 100 113 109 108" fill="none" stroke="#7c8aa1" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M 96 117 L 104 117" fill="none" stroke="#7c8aa1" stroke-width="1.8" stroke-linecap="round" opacity="0.7"/>
  </g>`;
}

function buildBody({ bodyY = 0, bodyTilt = 0, leftLeg = '', rightLeg = '', leftArm = '', rightArm = '', dimTimer = false } = {}) {
  const timerFill = dimTimer ? 'url(#plushTimerDim)' : 'url(#plushTimer)';
  return `
  <g transform="translate(0, ${bodyY}) rotate(${bodyTilt} 100 162)">
    <!-- Legs (behind torso) -->
    ${leftLeg}
    ${rightLeg}

    <!-- Stubby chubby plush torso -->
    <path d="M 66 132 Q 62 178 76 190 Q 100 196 124 190 Q 138 178 134 132 Q 116 124 100 124 Q 84 124 66 132 Z"
          fill="url(#plushRed)" stroke="#921324" stroke-width="1.8"/>

    <!-- Classic silver chest & shoulder plush markings -->
    <path d="M 68 133 Q 82 145 86 164 Q 70 164 66 146 Z" fill="url(#plushSilver)" stroke="#8896ad" stroke-width="1.2"/>
    <path d="M 132 133 Q 118 145 114 164 Q 130 164 134 146 Z" fill="url(#plushSilver)" stroke="#8896ad" stroke-width="1.2"/>
    <path d="M 73 176 Q 100 183 127 176 Q 124 189 100 192 Q 76 189 73 176 Z" fill="url(#plushSilver)" stroke="#8896ad" stroke-width="1.2"/>

    <!-- Stitched plush belly seam -->
    <path d="M 100 160 L 100 188" fill="none" stroke="#fca5a5" stroke-width="1" stroke-dasharray="2.8 2.8" opacity="0.5"/>

    <!-- Glowing sky-blue crystal Color Timer -->
    <circle cx="100" cy="150" r="10.5" fill="url(#plushSilverDark)" stroke="#64748b" stroke-width="1.5"/>
    <circle cx="100" cy="150" r="7.8" fill="${timerFill}" stroke="#0284c7" stroke-width="1"/>
    <ellipse cx="97.5" cy="147.2" rx="2.7" ry="1.8" transform="rotate(-25 97.5 147.2)" fill="#ffffff" opacity="0.85"/>

    <!-- Arms -->
    ${leftArm}
    ${rightArm}
  </g>`;
}

function wrapSvg(inner) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 220" width="200" height="220">${buildDefs()}<g filter="url(#softPlushShadow)">${inner}</g></svg>`;
}

const poses = {
  idle: wrapSvg(
    buildBody({
      leftLeg: `<rect x="73" y="182" width="21" height="26" rx="10.5" fill="url(#plushSilver)" stroke="#8896ad" stroke-width="1.6"/>
                <path d="M 73 196 Q 83.5 200 94 196 L 94 202 Q 83.5 208 73 202 Z" fill="url(#plushRed)" opacity="0.88"/>`,
      rightLeg: `<rect x="106" y="182" width="21" height="26" rx="10.5" fill="url(#plushSilver)" stroke="#8896ad" stroke-width="1.6"/>
                 <path d="M 106 196 Q 116.5 200 127 196 L 127 202 Q 116.5 208 106 202 Z" fill="url(#plushRed)" opacity="0.88"/>`,
      leftArm: `<g transform="rotate(24 66 140)">
                  <rect x="48" y="136" width="22" height="32" rx="11" fill="url(#plushRed)" stroke="#921324" stroke-width="1.6"/>
                  <ellipse cx="59" cy="164" rx="10" ry="8.5" fill="url(#plushSilver)" stroke="#8896ad" stroke-width="1.4"/>
                </g>`,
      rightArm: `<g transform="rotate(-24 134 140)">
                   <rect x="130" y="136" width="22" height="32" rx="11" fill="url(#plushRed)" stroke="#921324" stroke-width="1.6"/>
                   <ellipse cx="141" cy="164" rx="10" ry="8.5" fill="url(#plushSilver)" stroke="#8896ad" stroke-width="1.4"/>
                 </g>`,
    }) + buildBigHead({ tilt: -3, happy: true })
  ),

  walk1: wrapSvg(
    buildBody({
      bodyY: 1,
      bodyTilt: 4,
      // Left leg forward & lifted, right leg planted back
      leftLeg: `<g transform="translate(8, -5) rotate(-26 84 184)">
                  <rect x="74" y="180" width="21" height="26" rx="10.5" fill="url(#plushSilver)" stroke="#8896ad" stroke-width="1.6"/>
                  <ellipse cx="84.5" cy="202" rx="10" ry="6.5" fill="url(#plushRed)" opacity="0.9"/>
                </g>`,
      rightLeg: `<g transform="translate(-6, 1) rotate(22 116 184)">
                   <rect x="106" y="182" width="21" height="26" rx="10.5" fill="url(#plushSilverDark)" stroke="#8896ad" stroke-width="1.6"/>
                   <ellipse cx="116.5" cy="204" rx="10" ry="6.5" fill="url(#plushRed)" opacity="0.85"/>
                 </g>`,
      // Arms swing opposite to legs
      leftArm: `<g transform="rotate(36 66 138)">
                  <rect x="48" y="134" width="21" height="32" rx="10.5" fill="url(#plushRed)" stroke="#921324" stroke-width="1.6"/>
                  <ellipse cx="58.5" cy="162" rx="9.5" ry="8" fill="url(#plushSilver)" stroke="#8896ad" stroke-width="1.4"/>
                </g>`,
      rightArm: `<g transform="rotate(-44 134 138)">
                   <rect x="130" y="134" width="21" height="32" rx="10.5" fill="url(#plushRed)" stroke="#921324" stroke-width="1.6"/>
                   <ellipse cx="140.5" cy="162" rx="9.5" ry="8" fill="url(#plushSilver)" stroke="#8896ad" stroke-width="1.4"/>
                 </g>`,
    }) + buildBigHead({ tilt: 5, shiftX: 3, shiftY: 1, happy: true })
  ),

  walk2: wrapSvg(
    buildBody({
      bodyY: -4,
      bodyTilt: -4,
      // Opposite stride: right leg forward & lifted, left leg back
      leftLeg: `<g transform="translate(-8, 2) rotate(24 84 184)">
                  <rect x="74" y="182" width="21" height="26" rx="10.5" fill="url(#plushSilverDark)" stroke="#8896ad" stroke-width="1.6"/>
                  <ellipse cx="84.5" cy="204" rx="10" ry="6.5" fill="url(#plushRed)" opacity="0.85"/>
                </g>`,
      rightLeg: `<g transform="translate(8, -6) rotate(-28 116 184)">
                   <rect x="106" y="180" width="21" height="26" rx="10.5" fill="url(#plushSilver)" stroke="#8896ad" stroke-width="1.6"/>
                   <ellipse cx="116.5" cy="202" rx="10" ry="6.5" fill="url(#plushRed)" opacity="0.9"/>
                 </g>`,
      leftArm: `<g transform="rotate(-42 66 138)">
                  <rect x="48" y="134" width="21" height="32" rx="10.5" fill="url(#plushRed)" stroke="#921324" stroke-width="1.6"/>
                  <ellipse cx="58.5" cy="162" rx="9.5" ry="8" fill="url(#plushSilver)" stroke="#8896ad" stroke-width="1.4"/>
                </g>`,
      rightArm: `<g transform="rotate(36 134 138)">
                   <rect x="130" y="134" width="21" height="32" rx="10.5" fill="url(#plushRed)" stroke="#921324" stroke-width="1.6"/>
                   <ellipse cx="140.5" cy="162" rx="9.5" ry="8" fill="url(#plushSilver)" stroke="#8896ad" stroke-width="1.4"/>
                 </g>`,
    }) + buildBigHead({ tilt: -5, shiftX: -2, shiftY: -4, happy: true })
  ),

  done: wrapSvg(
    `<circle cx="108" cy="150" r="46" fill="url(#speciumGlow)"/>` +
    buildBody({
      bodyY: -2,
      leftLeg: `<rect x="72" y="182" width="22" height="26" rx="11" transform="rotate(6 83 185)" fill="url(#plushSilver)" stroke="#8896ad" stroke-width="1.6"/>`,
      rightLeg: `<rect x="106" y="182" width="22" height="26" rx="11" transform="rotate(-6 117 185)" fill="url(#plushSilver)" stroke="#8896ad" stroke-width="1.6"/>`,
      // Specium Beam "+" crossed plush arms!
      leftArm: `<g transform="translate(8, 2) rotate(-68 88 152)">
                  <rect x="78" y="128" width="20" height="44" rx="10" fill="url(#plushRed)" stroke="#921324" stroke-width="1.6"/>
                  <ellipse cx="88" cy="128" rx="9.5" ry="8.5" fill="url(#plushSilver)" stroke="#8896ad" stroke-width="1.4"/>
                </g>`,
      rightArm: `<g transform="translate(-4, -2) rotate(10 112 146)">
                   <rect x="100" y="122" width="20" height="44" rx="10" fill="url(#plushRed)" stroke="#921324" stroke-width="1.6"/>
                   <ellipse cx="110" cy="122" rx="9.5" ry="8.5" fill="url(#plushSilver)" stroke="#8896ad" stroke-width="1.4"/>
                 </g>`,
    }) +
    // Energy beam starburst at crossed wrists
    `<g transform="translate(108, 148)">
       <path d="M 0 -22 L 4.5 -4.5 L 22 0 L 4.5 4.5 L 0 22 L -4.5 4.5 L -22 0 L -4.5 -4.5 Z" fill="#e0f9ff" opacity="0.92"/>
       <circle cx="0" cy="0" r="6" fill="#ffffff"/>
       <circle cx="-26" cy="-16" r="2.8" fill="#7dd3fc"/>
       <circle cx="28" cy="-12" r="2.4" fill="#bae6fd"/>
       <circle cx="22" cy="18" r="2.5" fill="#7dd3fc"/>
     </g>` +
    buildBigHead({ tilt: 2, shiftY: -2, happy: true })
  ),

  sleepy: wrapSvg(
    buildBody({
      bodyY: 8,
      dimTimer: true,
      // Cozy tucked sitting plush legs
      leftLeg: `<ellipse cx="78" cy="194" rx="16" ry="11" transform="rotate(-12 78 194)" fill="url(#plushSilver)" stroke="#8896ad" stroke-width="1.6"/>
                <circle cx="67" cy="194" r="6.5" fill="url(#plushRed)" opacity="0.86"/>`,
      rightLeg: `<ellipse cx="122" cy="194" rx="16" ry="11" transform="rotate(12 122 194)" fill="url(#plushSilver)" stroke="#8896ad" stroke-width="1.6"/>
                 <circle cx="133" cy="194" r="6.5" fill="url(#plushRed)" opacity="0.86"/>`,
      leftArm: `<g transform="rotate(14 68 148)">
                  <rect x="54" y="138" width="20" height="28" rx="10" fill="url(#plushRed)" stroke="#921324" stroke-width="1.6"/>
                  <ellipse cx="64" cy="162" rx="9" ry="7.5" fill="url(#plushSilver)" stroke="#8896ad" stroke-width="1.4"/>
                </g>`,
      rightArm: `<g transform="rotate(-14 132 148)">
                   <rect x="126" y="138" width="20" height="28" rx="10" fill="url(#plushRed)" stroke="#921324" stroke-width="1.6"/>
                   <ellipse cx="136" cy="162" rx="9" ry="7.5" fill="url(#plushSilver)" stroke="#8896ad" stroke-width="1.4"/>
                 </g>`,
    }) +
    buildBigHead({ tilt: 11, shiftX: 3, shiftY: 11, sleepy: true }) +
    // Cute pastel Zzz floating
    `<g fill="#93c5fd" font-family="system-ui, sans-serif" font-weight="800" opacity="0.92">
       <text x="150" y="42" font-size="16" transform="rotate(8 150 42)">Z</text>
       <text x="164" y="28" font-size="12" transform="rotate(14 164 28)">z</text>
       <text x="174" y="18" font-size="9" transform="rotate(18 174 18)">z</text>
     </g>`
  ),
};

const packed = {};
for (const [name, svg] of Object.entries(poses)) {
  const cleanSvg = svg.replace(/\n\s+/g, ' ').trim();
  writeFileSync(path.join(OUT_DIR, `${name}.svg`), svg.trim() + '\n', 'utf8');
  packed[name] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(cleanSvg);
}

const posesMap = {
  idle: packed.idle,
  laptop1: packed.walk1,
  laptop2: packed.walk2,
  write1: packed.walk1,
  write2: packed.walk2,
  done: packed.done,
  sleepy: packed.sleepy,
};

writeFileSync(OUT_JSON, JSON.stringify(posesMap), 'utf8');
console.log(`[build-ultraman-poses] generated 5 SVG poses -> ${OUT_JSON} (${(JSON.stringify(posesMap).length / 1024).toFixed(1)} KB)`);
