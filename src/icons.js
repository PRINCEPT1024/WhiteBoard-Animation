// Business icon library for the whiteboard engine.
// Every icon is authored in a 100 x 100 box.
//   strokes: SVG path strings, drawn in order by the "pen"
//   fills:   { d, color, opacity } shapes that fade in once the strokes finish.
//            color may be a CSS color or a theme key: ink | accent | accent2 | paper | good | bad
// Add your own icons by appending to ICONS (see docs/SCRIPT_REFERENCE.md).

export const circle = (cx, cy, r) =>
  `M${cx - r},${cy} A${r},${r} 0 1,1 ${cx + r},${cy} A${r},${r} 0 1,1 ${cx - r},${cy}`;

const ellipse = (cx, cy, rx, ry) =>
  `M${cx - rx},${cy} A${rx},${ry} 0 1,1 ${cx + rx},${cy} A${rx},${ry} 0 1,1 ${cx - rx},${cy}`;

function gearPath(cx, cy, rOuter, rInner, teeth) {
  const pts = [];
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const w = step * 0.22;
    pts.push([a - step / 2 + w, rInner]);
    pts.push([a - w * 0.9, rOuter]);
    pts.push([a + w * 0.9, rOuter]);
    pts.push([a + step / 2 - w, rInner]);
  }
  return (
    pts
      .map(([a, r], i) => `${i ? 'L' : 'M'}${(cx + Math.sin(a) * r).toFixed(2)},${(cy - Math.cos(a) * r).toFixed(2)}`)
      .join(' ') + ' Z'
  );
}

export const ICONS = {
  lightbulb: {
    strokes: [
      'M38,64 C37,54 24,48 24,33 C24,18 36,8 50,8 C64,8 76,18 76,33 C76,48 63,54 62,64 Z',
      'M38,72 L62,72 M40,80 L60,80 M44,88 L56,88',
      'M44,58 L44,46 L47,42 L50,48 L53,42 L56,46 L56,58',
      'M10,30 L2,28 M90,30 L98,28 M18,9 L12,3 M82,9 L88,3',
    ],
    fills: [{ d: 'M38,64 C37,54 24,48 24,33 C24,18 36,8 50,8 C64,8 76,18 76,33 C76,48 63,54 62,64 Z', color: 'accent2' }],
  },
  'chart-up': {
    strokes: [
      'M10,8 L10,90 L94,90',
      'M20,90 L20,68 L32,68 L32,90 M40,90 L40,56 L52,56 L52,90 M60,90 L60,44 L72,44 L72,90 M80,90 L80,30 L92,30 L92,90',
      'M16,52 L36,38 L52,44 L82,10 M70,10 L82,10 L82,22',
    ],
    fills: [
      { d: 'M20,90 L20,68 L32,68 L32,90 Z M40,90 L40,56 L52,56 L52,90 Z M60,90 L60,44 L72,44 L72,90 Z M80,90 L80,30 L92,30 L92,90 Z', color: 'accent' },
    ],
  },
  person: {
    strokes: [circle(50, 26, 15), 'M20,94 C20,66 32,50 50,50 C68,50 80,66 80,94 Z'],
    fills: [{ d: 'M20,94 C20,66 32,50 50,50 C68,50 80,66 80,94 Z', color: 'accent' }],
  },
  team: {
    strokes: [
      circle(22, 38, 9),
      'M4,88 C4,68 12,54 22,54 C27,54 31,56 34,59',
      circle(78, 38, 9),
      'M96,88 C96,68 88,54 78,54 C73,54 69,56 66,59',
      circle(50, 30, 12),
      'M27,94 C27,68 37,50 50,50 C63,50 73,68 73,94 Z',
    ],
    fills: [
      { d: 'M4,88 C4,68 12,54 22,54 C27,54 31,56 34,59 L30,88 Z', color: 'accent2' },
      { d: 'M96,88 C96,68 88,54 78,54 C73,54 69,56 66,59 L70,88 Z', color: 'accent2' },
      { d: 'M27,94 C27,68 37,50 50,50 C63,50 73,68 73,94 Z', color: 'accent' },
    ],
  },
  gear: {
    strokes: [gearPath(50, 50, 44, 34, 9), circle(50, 50, 14)],
    fills: [{ d: gearPath(50, 50, 44, 34, 9) + ' ' + circle(50, 50, 14), color: 'accent', rule: 'evenodd' }],
  },
  target: {
    strokes: [circle(44, 56, 40), circle(44, 56, 26), circle(44, 56, 12), 'M44,56 L90,10', 'M80,6 L90,10 L94,20'],
    fills: [
      { d: circle(44, 56, 40), color: 'bad' },
      { d: circle(44, 56, 26), color: 'paper' },
      { d: circle(44, 56, 12), color: 'bad' },
    ],
  },
  rocket: {
    strokes: [
      'M50,4 C67,18 71,44 64,70 L36,70 C29,44 33,18 50,4 Z',
      circle(50, 34, 8),
      'M36,54 L20,74 L37,70 M64,54 L80,74 L63,70',
      'M42,76 C42,86 50,97 50,97 C50,97 58,86 58,76',
    ],
    fills: [
      { d: 'M36,54 L20,74 L37,70 Z M64,54 L80,74 L63,70 Z', color: 'accent' },
      { d: circle(50, 34, 8), color: 'accent' },
      { d: 'M42,76 C42,86 50,97 50,97 C50,97 58,86 58,76 Z', color: 'accent2' },
    ],
  },
  clock: {
    strokes: [circle(50, 50, 42), 'M50,12 L50,18 M88,50 L82,50 M50,88 L50,82 M12,50 L18,50', 'M50,50 L50,24 M50,50 L68,62'],
    fills: [{ d: circle(50, 50, 42), color: 'accent2', opacity: 0.55 }],
  },
  money: {
    strokes: [
      circle(50, 50, 40),
      circle(50, 50, 31),
      'M61,37 C58,30 42,29 40,38 C38,48 62,49 60,61 C58,71 42,71 39,63',
      'M50,24 L50,76',
    ],
    fills: [{ d: circle(50, 50, 40), color: '#F6C744' }],
  },
  laptop: {
    strokes: ['M20,20 L80,20 L80,66 L20,66 Z', 'M8,74 L92,74 L86,84 L14,84 Z', 'M30,34 L56,34 M30,44 L68,44 M30,54 L48,54'],
    fills: [{ d: 'M20,20 L80,20 L80,66 L20,66 Z', color: 'accent', opacity: 0.3 }],
  },
  check: {
    strokes: [circle(50, 50, 40), 'M30,52 L44,66 L72,36'],
    fills: [{ d: circle(50, 50, 40), color: 'good', opacity: 0.85 }],
  },
  cross: {
    strokes: [circle(50, 50, 40), 'M33,33 L67,67 M67,33 L33,67'],
    fills: [{ d: circle(50, 50, 40), color: 'bad', opacity: 0.85 }],
  },
  megaphone: {
    strokes: ['M14,40 L38,40 L78,16 L78,84 L38,60 L14,60 Z', 'M28,60 L34,86 L46,86 L42,62', 'M86,38 C92,44 92,56 86,62 M92,28 C102,40 102,60 92,72'],
    fills: [{ d: 'M14,40 L38,40 L78,16 L78,84 L38,60 L14,60 Z', color: 'accent' }],
  },
  calendar: {
    strokes: [
      'M12,20 L88,20 L88,90 L12,90 Z',
      'M12,36 L88,36',
      'M32,10 L32,28 M68,10 L68,28',
      'M26,52 L36,52 M46,52 L56,52 M66,52 L76,52 M26,68 L36,68 M46,68 L56,68 M26,82 L36,82',
      circle(71, 74, 9),
    ],
    fills: [
      { d: 'M12,20 L88,20 L88,36 L12,36 Z', color: 'accent' },
      { d: circle(71, 74, 9), color: 'accent2' },
    ],
  },
  document: {
    strokes: ['M22,6 L62,6 L82,26 L82,94 L22,94 Z', 'M62,6 L62,26 L82,26', 'M32,42 L72,42 M32,54 L72,54 M32,66 L72,66 M32,78 L56,78'],
    fills: [{ d: 'M22,6 L62,6 L82,26 L82,94 L22,94 Z', color: 'accent', opacity: 0.18 }],
  },
  magnifier: {
    strokes: [circle(42, 42, 28), 'M62,62 L90,90 M66,58 L94,86', 'M28,34 C30,28 36,22 44,22'],
    fills: [{ d: circle(42, 42, 28), color: 'accent', opacity: 0.25 }],
  },
  cloud: {
    strokes: ['M26,74 C10,74 6,56 18,50 C16,34 34,28 42,38 C46,22 70,20 72,38 C88,36 98,54 86,64 C92,70 86,76 78,74 Z'],
    fills: [{ d: 'M26,74 C10,74 6,56 18,50 C16,34 34,28 42,38 C46,22 70,20 72,38 C88,36 98,54 86,64 C92,70 86,76 78,74 Z', color: 'accent', opacity: 0.3 }],
  },
  shield: {
    strokes: ['M50,6 L86,20 C86,58 72,80 50,94 C28,80 14,58 14,20 Z', 'M32,50 L46,64 L70,36'],
    fills: [{ d: 'M50,6 L86,20 C86,58 72,80 50,94 C28,80 14,58 14,20 Z', color: 'accent' }],
  },
  trophy: {
    strokes: [
      'M30,12 L70,12 L70,36 C70,52 60,60 50,60 C40,60 30,52 30,36 Z',
      'M30,20 C14,20 14,44 32,46 M70,20 C86,20 86,44 68,46',
      'M50,60 L50,74',
      'M34,74 L66,74 L70,88 L30,88 Z',
    ],
    fills: [
      { d: 'M30,12 L70,12 L70,36 C70,52 60,60 50,60 C40,60 30,52 30,36 Z', color: '#F6C744' },
      { d: 'M34,74 L66,74 L70,88 L30,88 Z', color: 'accent' },
    ],
  },
  chat: {
    strokes: [
      'M22,16 L78,16 C84,16 88,20 88,26 L88,58 C88,64 84,68 78,68 L42,68 L24,86 L27,68 L22,68 C16,68 12,64 12,58 L12,26 C12,20 16,16 22,16',
      circle(32, 42, 3) + ' ' + circle(50, 42, 3) + ' ' + circle(68, 42, 3),
    ],
    fills: [{ d: 'M12,16 L78,16 C84,16 88,20 88,26 L88,58 C88,64 84,68 78,68 L42,68 L24,86 L27,68 L22,68 C16,68 12,64 12,58 L12,26 C12,20 16,16 22,16 Z', color: 'accent', opacity: 0.3 }],
  },
  cart: {
    strokes: ['M6,14 L20,14 L32,64 L80,64 L90,30 L25,30', circle(38, 80, 7), circle(74, 80, 7)],
    fills: [{ d: 'M25,30 L90,30 L80,64 L32,64 Z', color: 'accent', opacity: 0.4 }],
  },
  phone: {
    strokes: [
      'M32,4 L68,4 C72,4 75,7 75,11 L75,89 C75,93 72,96 68,96 L32,96 C28,96 25,93 25,89 L25,11 C25,7 28,4 32,4 Z',
      'M30,14 L70,14 L70,80 L30,80 Z',
      circle(50, 88, 3),
    ],
    fills: [{ d: 'M30,14 L70,14 L70,80 L30,80 Z', color: 'accent', opacity: 0.35 }],
  },
  globe: {
    strokes: [circle(50, 50, 42), ellipse(50, 50, 18, 42), 'M8,50 L92,50 M14,30 L86,30 M14,70 L86,70'],
    fills: [{ d: circle(50, 50, 42), color: 'accent', opacity: 0.3 }],
  },
  building: {
    strokes: [
      'M18,94 L18,14 L60,14 L60,94',
      'M60,38 L86,38 L86,94',
      'M6,94 L96,94',
      'M28,26 L36,26 M44,26 L52,26 M28,40 L36,40 M44,40 L52,40 M28,54 L36,54 M44,54 L52,54 M28,68 L36,68 M44,68 L52,68 M68,52 L78,52 M68,66 L78,66 M68,80 L78,80',
    ],
    fills: [
      { d: 'M18,94 L18,14 L60,14 L60,94 Z', color: 'accent', opacity: 0.3 },
      { d: 'M60,38 L86,38 L86,94 L60,94 Z', color: 'accent2', opacity: 0.6 },
    ],
  },
  question: {
    strokes: [circle(50, 50, 42), 'M36,38 C36,22 64,22 64,38 C64,50 50,50 50,62', circle(50, 76, 2.5)],
    fills: [{ d: circle(50, 50, 42), color: 'accent2', opacity: 0.6 }],
  },
  star: {
    strokes: ['M50,6 L62,36 L94,38 L69,58 L78,90 L50,72 L22,90 L31,58 L6,38 L38,36 Z'],
    fills: [{ d: 'M50,6 L62,36 L94,38 L69,58 L78,90 L50,72 L22,90 L31,58 L6,38 L38,36 Z', color: '#F6C744' }],
  },
  heart: {
    strokes: ['M50,88 C20,66 6,50 6,32 C6,16 18,8 30,8 C40,8 47,14 50,22 C53,14 60,8 70,8 C82,8 94,16 94,32 C94,50 80,66 50,88 Z'],
    fills: [{ d: 'M50,88 C20,66 6,50 6,32 C6,16 18,8 30,8 C40,8 47,14 50,22 C53,14 60,8 70,8 C82,8 94,16 94,32 C94,50 80,66 50,88 Z', color: 'bad' }],
  },
  'arrow-right': {
    strokes: ['M8,50 L88,50', 'M66,28 L90,50 L66,72'],
    fills: [],
  },
  puzzle: {
    strokes: [
      'M14,30 L38,30 C36,20 44,14 50,14 C56,14 64,20 62,30 L86,30 L86,52 C76,50 70,58 70,64 C70,70 76,78 86,76 L86,90 L14,90 Z',
    ],
    fills: [
      { d: 'M14,30 L38,30 C36,20 44,14 50,14 C56,14 64,20 62,30 L86,30 L86,52 C76,50 70,58 70,64 C70,70 76,78 86,76 L86,90 L14,90 Z', color: 'accent2', opacity: 0.7 },
    ],
  },
  envelope: {
    strokes: ['M10,24 L90,24 L90,78 L10,78 Z', 'M10,24 L50,56 L90,24'],
    fills: [{ d: 'M10,24 L90,24 L90,78 L10,78 Z', color: 'accent', opacity: 0.25 }],
  },
  lock: {
    strokes: ['M24,44 L76,44 L76,90 L24,90 Z', 'M34,44 L34,30 C34,8 66,8 66,30 L66,44', circle(50, 62, 5) + ' M50,67 L50,78'],
    fills: [{ d: 'M24,44 L76,44 L76,90 L24,90 Z', color: 'accent2' }],
  },
  truck: {
    strokes: ['M6,26 L60,26 L60,70 L6,70 Z', 'M60,40 L80,40 L94,56 L94,70 L60,70', 'M66,46 L78,46 L86,56 L66,56 Z', circle(24, 76, 8), circle(76, 76, 8)],
    fills: [{ d: 'M6,26 L60,26 L60,70 L6,70 Z', color: 'accent' }, { d: circle(24, 76, 8) + ' ' + circle(76, 76, 8), color: 'paper' }],
  },
  house: {
    strokes: ['M10,50 L50,14 L90,50', 'M22,40 L22,90 L78,90 L78,40', 'M42,90 L42,66 L58,66 L58,90', 'M30,52 L40,52 L40,60 L30,60 Z'],
    fills: [{ d: 'M22,40 L50,16 L78,40 L78,90 L22,90 Z', color: 'accent', opacity: 0.25 }, { d: 'M42,90 L42,66 L58,66 L58,90 Z', color: 'accent2' }],
  },
  'thumbs-up': {
    strokes: [
      'M30,46 L44,46 L56,14 C64,14 68,20 66,30 L62,44 L84,44 C92,44 94,52 90,58 L82,86 C80,90 76,92 72,92 L30,92 Z',
      'M10,46 L30,46 L30,92 L10,92 Z',
    ],
    fills: [
      { d: 'M30,46 L44,46 L56,14 C64,14 68,20 66,30 L62,44 L84,44 C92,44 94,52 90,58 L82,86 C80,90 76,92 72,92 L30,92 Z', color: 'accent2', opacity: 0.6 },
      { d: 'M10,46 L30,46 L30,92 L10,92 Z', color: 'accent' },
    ],
  },
  pin: {
    strokes: ['M50,94 C50,94 20,60 20,38 C20,20 34,8 50,8 C66,8 80,20 80,38 C80,60 50,94 50,94 Z', circle(50, 38, 11)],
    fills: [{ d: 'M50,94 C50,94 20,60 20,38 C20,20 34,8 50,8 C66,8 80,20 80,38 C80,60 50,94 50,94 Z', color: 'bad' }, { d: circle(50, 38, 11), color: 'paper' }],
  },
  bell: {
    strokes: ['M22,74 C30,66 28,54 28,44 C28,28 38,18 50,18 C62,18 72,28 72,44 C72,54 70,66 78,74 Z', 'M50,8 L50,18', 'M42,80 C42,92 58,92 58,80'],
    fills: [{ d: 'M22,74 C30,66 28,54 28,44 C28,28 38,18 50,18 C62,18 72,28 72,44 C72,54 70,66 78,74 Z', color: 'accent2' }],
  },
  flag: {
    strokes: ['M20,94 L20,8', 'M20,12 C40,4 56,22 80,12 L80,50 C56,60 40,42 20,50'],
    fills: [{ d: 'M20,12 C40,4 56,22 80,12 L80,50 C56,60 40,42 20,50 Z', color: 'bad' }],
  },
  warning: {
    strokes: ['M50,8 L94,88 L6,88 Z', 'M50,36 L50,62', circle(50, 74, 3)],
    fills: [{ d: 'M50,8 L94,88 L6,88 Z', color: 'accent2' }],
  },
  briefcase: {
    strokes: ['M10,32 L90,32 L90,86 L10,86 Z', 'M36,32 L36,20 L64,20 L64,32', 'M10,52 L44,52 M56,52 L90,52', 'M44,46 L56,46 L56,58 L44,58 Z'],
    fills: [{ d: 'M10,32 L90,32 L90,86 L10,86 Z', color: 'accent2', opacity: 0.8 }],
  },
  hourglass: {
    strokes: ['M22,8 L78,8 M22,92 L78,92', 'M30,8 C30,36 46,42 46,50 C46,58 30,64 30,92 M70,8 C70,36 54,42 54,50 C54,58 70,64 70,92'],
    fills: [{ d: 'M36,26 L64,26 C60,36 52,42 50,46 C48,42 40,36 36,26 Z M34,88 C38,74 46,70 50,68 C54,70 62,74 66,88 Z', color: 'accent2' }],
  },
  graduation: {
    strokes: ['M50,18 L94,36 L50,54 L6,36 Z', 'M26,45 L26,68 C38,80 62,80 74,68 L74,45', 'M86,40 L86,66'],
    fills: [{ d: 'M50,18 L94,36 L50,54 L6,36 Z', color: 'accent' }],
  },
  robot: {
    strokes: [
      'M24,30 L76,30 L76,78 L24,78 Z',
      circle(38, 50, 6) + ' ' + circle(62, 50, 6),
      'M38,66 L62,66',
      'M50,30 L50,16 ' + circle(50, 12, 4),
      'M24,46 L16,46 L16,62 L24,62 M76,46 L84,46 L84,62 L76,62',
    ],
    fills: [{ d: 'M24,30 L76,30 L76,78 L24,78 Z', color: 'accent', opacity: 0.3 }],
  },
  percent: {
    strokes: [circle(28, 28, 12), circle(72, 72, 12), 'M82,14 L18,86'],
    fills: [{ d: circle(28, 28, 12) + ' ' + circle(72, 72, 12), color: 'accent2' }],
  },
  'pie-chart': {
    strokes: [circle(50, 50, 40), 'M50,50 L50,10 M50,50 L84.6,70'],
    fills: [{ d: circle(50, 50, 40), color: 'accent2', opacity: 0.5 }, { d: 'M50,50 L50,10 A40,40 0 0,1 84.6,70 Z', color: 'accent' }],
  },
  key: {
    strokes: [circle(30, 50, 18), 'M48,50 L92,50 L92,62 M78,50 L78,60'],
    fills: [{ d: circle(30, 50, 18), color: 'accent2' }],
  },

};

// Words that suggest each symbol. The editor uses these to offer symbols
// that match what a scene says ("growth" -> chart-up, pie-chart...).
export const KEYWORDS = {
  lightbulb: 'idea ideas innovation innovate creative creativity insight think thinking solution solve inspiration bright smart',
  'chart-up': 'growth grow sales revenue increase profit results kpi performance up scale scaling metrics analytics data improve',
  person: 'person customer client user you individual employee member profile someone',
  team: 'team people staff group community employees colleagues together collaboration audience users customers',
  gear: 'process system settings automation operations engineering workflow efficiency setup configure tool tools',
  target: 'goal goals target aim focus objective strategy mission precision accurate hit',
  rocket: 'launch start startup fast speed boost growth takeoff accelerate rocket new',
  clock: 'time busy deadline hours schedule fast quick minutes waiting late',
  money: 'money cash dollar save savings cost costs price pay payment budget profit income earn',
  laptop: 'computer laptop software online web digital app platform saas dashboard work',
  check: 'yes done complete success approved correct good benefit tick ok easy',
  cross: 'no wrong problem fail failure error mistake bad stop avoid without',
  megaphone: 'marketing announce announcement promote promotion advertise ads campaign voice brand loud',
  calendar: 'date calendar plan planning schedule event meeting appointment day week month deadline',
  document: 'document report paper contract file text plan proposal policy script invoice',
  magnifier: 'search find research discover analyze analysis explore look seo investigate',
  cloud: 'cloud storage online hosting server backup sync internet',
  shield: 'security secure safe safety protect protection trust insurance privacy reliable',
  trophy: 'win winner award success best champion achievement prize first reward',
  chat: 'chat talk message conversation support feedback comment discuss communication contact story',
  cart: 'shop shopping buy purchase cart ecommerce store order sales retail checkout',
  phone: 'phone mobile app smartphone call notification notifications device text',
  globe: 'world global international worldwide internet everywhere countries travel',
  building: 'company business office corporate enterprise organization firm headquarters bank',
  question: 'question why how what problem unknown confused doubt faq help',
  star: 'star quality rating review reviews favorite premium excellent best',
  heart: 'love care health like favorite passion customer happy wellbeing',
  'arrow-right': 'next forward arrow step move direction then',
  puzzle: 'solution fit integration piece puzzle missing match connect strategy',
  envelope: 'email mail newsletter message inbox contact letter send',
  lock: 'lock secure security password private privacy protected access',
  truck: 'delivery shipping truck logistics transport supply order courier fleet',
  house: 'home house property real estate mortgage family living rent',
  'thumbs-up': 'like approve good great positive recommend satisfied happy agree',
  pin: 'location map place local address store near visit where',
  bell: 'notification alert reminder news update ring attention',
  flag: 'milestone goal start finish country flag mark achievement',
  warning: 'warning risk danger caution alert issue problem attention',
  briefcase: 'business work job career professional office services consulting',
  hourglass: 'time waiting wait slow delay patience deadline duration',
  graduation: 'education learn learning training course school student university knowledge',
  robot: 'ai automation robot bot artificial intelligence machine automated smart',
  percent: 'percent discount sale offer rate interest deal off',
  'pie-chart': 'share market data statistics breakdown percentage analytics report split',
  key: 'key access unlock solution secret important login',
};

export const CATEGORIES = {
  'People': ['person', 'team', 'chat', 'heart', 'thumbs-up', 'graduation'],
  'Business & growth': ['chart-up', 'pie-chart', 'building', 'briefcase', 'trophy', 'target', 'rocket', 'flag'],
  'Ideas & strategy': ['lightbulb', 'puzzle', 'magnifier', 'question', 'gear', 'key'],
  'Money & commerce': ['money', 'cart', 'percent', 'truck', 'house'],
  'Tech': ['laptop', 'phone', 'cloud', 'globe', 'robot', 'lock', 'shield'],
  'Time & planning': ['clock', 'hourglass', 'calendar', 'document', 'bell', 'envelope', 'pin'],
  'Marks & symbols': ['check', 'cross', 'warning', 'star', 'megaphone', 'arrow-right'],
};

const stem = (w) => w.toLowerCase().replace(/[^a-z]/g, '').replace(/(ing|ers|er|es|s)$/, '');

// Rank symbols by how well they match a piece of text.
export function suggestIcons(text, limit = 8) {
  const words = new Set(String(text || '').split(/\s+/).map(stem).filter((w) => w.length > 2));
  if (!words.size) return [];
  const scored = [];
  for (const [name, kw] of Object.entries(KEYWORDS)) {
    if (!ICONS[name]) continue;
    const keys = new Set([...kw.split(' '), ...name.split('-')].map(stem));
    let score = 0;
    for (const w of words) if (keys.has(w)) score += 1;
    if (score) scored.push([name, score]);
  }
  return scored.sort((a, b) => b[1] - a[1]).slice(0, limit).map(([n]) => n);
}

// Find symbols whose name or keywords contain the query.
export function searchIcons(query) {
  const q = String(query || '').toLowerCase().trim();
  if (!q) return Object.keys(ICONS);
  return Object.keys(ICONS).filter((n) => n.includes(q) || (KEYWORDS[n] || '').split(' ').some((k) => k.startsWith(q)));
}

// Static SVG markup of a symbol, for thumbnails.
export function iconSVG(name, theme = {}) {
  const def = typeof name === 'object' ? name : ICONS[name];
  if (!def) return '';
  const t = { ink: '#1d2433', accent: '#2563eb', accent2: '#f59e0b', paper: '#fdfdfb', good: '#22a06b', bad: '#e5484d', ...theme };
  const col = (c) => t[c] || c;
  const fills = (def.fills || [])
    .map((f) => `<path d="${f.d}" fill="${col(f.color)}" fill-opacity="${f.opacity ?? 1}" fill-rule="${f.rule || 'nonzero'}"/>`)
    .join('');
  const strokes = def.strokes
    .map((d) => `<path d="${typeof d === 'string' ? d : d.d}" fill="none" stroke="${col(t.ink)}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`)
    .join('');
  return `<svg viewBox="-6 -6 112 112" xmlns="http://www.w3.org/2000/svg">${fills}${strokes}</svg>`;
}
