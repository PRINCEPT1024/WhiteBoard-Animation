// The drawing hand. The pen tip sits at (0, 0) so the engine can place the
// group directly on the point being drawn. The art is drawn with the pen
// pointing "down" the +y axis and then rotated so the arm enters from the
// lower right of the frame, as in a classic whiteboard video.

export function handMarkup(style, accent, shadowId = "wb-hand-shadow") {
  if (style === 'none') return '';

  const marker = `
    <path d="M0,0 L-5,15 L5,15 Z" fill="#1d2433"/>
    <path d="M-5,15 L-12,36 L12,36 L5,15 Z" fill="#e9ecef" stroke="#9aa3ad" stroke-width="1.5"/>
    <rect x="-13" y="36" width="26" height="200" rx="6" fill="#fbfbfb" stroke="#9aa3ad" stroke-width="1.5"/>
    <rect x="-13" y="58" width="26" height="12" fill="${accent}"/>
    <rect x="-14" y="226" width="28" height="60" rx="7" fill="${accent}"/>
    <rect x="-6" y="40" width="5" height="180" rx="2.5" fill="#ffffff" opacity="0.9"/>`;

  if (style === 'marker') {
    return `<g transform="rotate(-32)" filter="url(#${shadowId})">${marker}</g>`;
  }

  const skin = '#f2c9a8';
  const skinLine = '#c48c6c';
  const shade = '#e2ad8c';
  const light = '#f8dcc6';
  return `
  <g transform="rotate(-30) scale(1.15)" filter="url(#${shadowId})">
    <!-- sleeve -->
    <path d="M-40,378 L206,346 L320,1300 L-70,1300 Z" fill="#2f3b4c"/>
    <path d="M-38,378 L204,346 L210,384 L-34,418 Z" fill="#f4f6f8" stroke="#c7ced6" stroke-width="2"/>
    <!-- thumb, on the far side of the pen (partly hidden by it) -->
    <path d="M22,196 C2,176 -20,140 -25,118 C-28,102 -12,94 -4,104 C8,124 20,150 34,172 Z"
          fill="${skin}" stroke="${skinLine}" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M-21,112 C-19,104 -11,102 -7,108" fill="${light}" stroke="${skinLine}" stroke-width="1.5"/>
    ${marker}
    <!-- back of the hand -->
    <path d="M28,152 C70,128 142,140 178,184 C208,222 212,282 200,332 C196,350 190,362 184,372
             L-14,402 C-24,352 -16,286 0,242 C8,208 14,174 28,152 Z"
          fill="${skin}" stroke="${skinLine}" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M70,258 C106,262 142,286 162,322" fill="none" stroke="${shade}" stroke-width="7" stroke-linecap="round" opacity="0.55"/>
    <path d="M60,190 C66,186 72,186 76,190 M98,196 C104,193 110,194 113,199" fill="none" stroke="${shade}" stroke-width="4" stroke-linecap="round" opacity="0.8"/>
    <!-- middle finger, beside the index finger -->
    <path d="M24,100 C22,85 41,80 49,91 C60,118 72,150 82,176 C88,194 63,204 55,188 C45,160 33,128 24,100 Z"
          fill="${skin}" stroke="${skinLine}" stroke-width="2.5" stroke-linejoin="round"/>
    <!-- index finger, resting on top of the pen -->
    <path d="M-7,70 C-9,53 10,48 17,60 C27,92 39,130 49,162 C55,181 30,191 23,174 C13,142 1,104 -7,70 Z"
          fill="${skin}" stroke="${skinLine}" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M-3,66 C-2,57 8,54 12,61 L7,76 Z" fill="${light}" stroke="${skinLine}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M8,112 C13,108 20,108 23,111" fill="none" stroke="${skinLine}" stroke-width="2" stroke-linecap="round" opacity="0.75"/>
    <path d="M30,96 C35,93 41,93 44,97" fill="none" stroke="${skinLine}" stroke-width="2" stroke-linecap="round" opacity="0.6"/>
  </g>`;
}
