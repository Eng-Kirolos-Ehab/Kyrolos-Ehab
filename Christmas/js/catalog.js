// Everything that can be put on / around the tree.
const img = (cat, list) => list.map(([id, name, o = {}]) => ({ id, name, cat, type: 'img', ...o }));
const L = { lathe: true };
const flat = { depth: 0.22 }, fat = { depth: 0.85 };

export const CATS = [
  ['people', '🎅', 'شخصيات'], ['animals', '🦊', 'حيوانات'], ['glass', '🔮', 'كور وبلورات'],
  ['balls', '🎨', 'كور ملونة'], ['bells', '🔔', 'أجراس'], ['sweets', '🧁', 'حلويات'],
  ['flora', '🌺', 'ورد وفيونكات ونجوم'], ['toys', '🧸', 'ألعاب وموسيقى'], ['decor', '🏠', 'بيوت وديكور'],
  ['trees', '🎄', 'شجر صغير'], ['frames', '🖼️', 'فريمات صورنا'], ['top', '⭐', 'قمة الشجرة'],
  ['garland', '🎀', 'شرايط وعقود'], ['led', '💡', 'ليد وإضاءة'], ['base', '🎁', 'تحت الشجرة'],
];

export const ITEMS = [
  ...img('people', [['santa', 'سانتا'], ['snowman', 'رجل التلج', fat], ['gingerbread', 'راجل الجنزبيل'], ['nutcracker', 'كسارة البندق'],
    ['elf', 'القزم'], ['ballerina', 'الباليرينا', flat], ['angel', 'الملاك']]),
  ...img('animals', [['reindeer', 'غزال'], ['polarbear', 'دب قطبي', fat], ['fox', 'تعلب'], ['owl', 'بومة'], ['squirrel', 'سنجاب'],
    ['robin', 'عصفور'], ['penguin', 'بطريق', fat], ['rabbit', 'أرنب'], ['hedgehog', 'قنفد'], ['raccoon', 'راكون'], ['teddy', 'دبدوب', fat]]),
  ...img('glass', [['redball', 'كرة حمرا مدهبة', L], ['greenball', 'كرة خضرا مضلعة', L], ['champagne', 'قطرة شامبين', L],
    ['onion', 'بصلة مخططة', L], ['emerald', 'بلورة زمرد', L], ['icicle', 'تلجة', L], ['heart', 'قلب', { depth: 0.6 }],
    ['pinecone', 'كوز صنوبر', L], ['snowglobe', 'كرة التلج', fat], ['moon', 'هلال لولي', flat]]),
  ...img('bells', [['goldbell', 'جرس دهبي'], ['jinglebells', 'جلاجل'], ['lacebell', 'جرس دانتيل', L], ['starbell', 'جرس النجوم'],
    ['twinbells', 'جرسين'], ['greenbell', 'جرس أخضر'], ['jewelbell', 'جرس كريستال', L]]),
  ...img('sweets', [['candycane', 'عصاية حلوى'], ['cocoa', 'كاكاو سخن', fat], ['peppermint', 'نعناع', { depth: 0.35 }], ['cupcake', 'كب كيك', fat],
    ['pudding', 'بودينج', fat], ['macarons', 'ماكرون', L], ['donut', 'دونات', { depth: 0.4 }], ['truffle', 'ترافل', fat],
    ['sweet', 'ملبسة', { depth: 0.5 }], ['yulelog', 'كيكة الجذع', fat]]),
  ...img('flora', [['snowflake', 'ندفة تلج', flat], ['goldstar', 'نجمة دهبي', flat], ['velvetbow', 'فيونكة قطيفة', flat], ['wreath', 'إكليل', { depth: 0.3 }],
    ['mistletoe', 'ميسلتو', flat], ['pinesprig', 'فرع صنوبر', flat], ['poinsettia', 'بنت القنصل', flat], ['holly', 'هولي', flat],
    ['rosette', 'روزيت', flat], ['crystalstar', 'نجمة كريستال', flat]]),
  ...img('toys', [['train', 'القطر'], ['giftbox', 'علبة هدية', fat], ['stocking', 'شراب'], ['drum', 'طبلة', fat], ['rockinghorse', 'حصان هزاز'],
    ['sleigh', 'عربية سانتا'], ['car', 'عربية كلاسيك'], ['violin', 'كمان', { depth: 0.3 }], ['plane', 'طيارة'], ['horn', 'بوق'], ['skates', 'جزمة تزلج']]),
  ...img('decor', [['gingerhouse', 'بيت الجنزبيل'], ['lantern', 'فانوس', fat], ['clock', 'ساعة'], ['church', 'كنيسة'], ['fireplace', 'مدفأة'],
    ['book', 'كتاب', { depth: 0.4 }], ['candle', 'شمعة'], ['mailbox', 'صندوق جوابات', fat]]),
  ...img('trees', [['minitree', 'شجرة صغيرة'], ['crystaltree', 'شجرة زمرد', L], ['pearltree', 'شجرة لولي', L], ['spiraltree', 'شجرة حلزون'],
    ['baskettree', 'شجرة في سبت'], ['rubytree', 'شجرة ياقوت', flat], ['velvettree', 'شجرة قطيفة', { depth: 0.35 }]]),
];

const COLORS = [['red', 'أحمر', '#b3101f'], ['gold', 'دهبي', '#d4a437'], ['silver', 'فضي', '#c9ced6'], ['green', 'أخضر', '#14663a'],
  ['blue', 'أزرق', '#1b4fa8'], ['pink', 'بينك', '#e4739c'], ['white', 'أبيض', '#f4efe6'], ['purple', 'موف', '#6c2f8f'],
  ['copper', 'نحاسي', '#b86b3d'], ['turq', 'تركواز', '#1798a0'], ['black', 'أسود', '#1c1c22'], ['wine', 'نبيتي', '#5e0f22']];
export const FINISHES = [['gloss', 'لامعة'], ['matte', 'مط'], ['glitter', 'جليتر'], ['stripes', 'مخططة'], ['stars', 'بنجوم']];
for (const [f, fn] of FINISHES) for (const [c, cn, hex] of COLORS)
  ITEMS.push({ id: `ball-${f}-${c}`, name: `${fn} ${cn}`, cat: 'balls', type: 'ball', color: hex, finish: f });

export const SHAPES = [['round', 'دايرة'], ['oval', 'بيضاوي'], ['square', 'مربع'], ['heart', 'قلب'], ['star', 'نجمة'],
  ['hexagon', 'سداسي'], ['scallop', 'وردة'], ['polaroid', 'بولارويد']];
export const METALS = [['gold', '#d9ab4a'], ['silver', '#cfd4dc'], ['red', '#a80f22'], ['green', '#12603a'], ['rose', '#d99a8c'], ['white', '#f3eee4']];

// 3D tree-top stars: [id, name, points, inner radius, colour, style]
for (const [id, name, points, inner, color, style] of [
  ['star-gold', 'نجمة دهبي 3D', 5, 0.42, '#f0b93c', 'metal'], ['star-silver', 'نجمة فضي', 5, 0.42, '#dfe6f0', 'metal'],
  ['star-red', 'نجمة حمرا', 5, 0.45, '#c11626', 'metal'], ['star-glitter', 'نجمة جليتر', 5, 0.45, '#f3c65a', 'glitter'],
  ['star-glow', 'نجمة منورة', 5, 0.44, '#ffd36a', 'glow'], ['star-bethlehem', 'نجمة بيت لحم', 8, 0.27, '#ffdc80', 'rays'],
  ['star-comet', 'نجمة بديل', 5, 0.42, '#ffcc55', 'comet'], ['star-eight', 'نجمة تمانية', 8, 0.52, '#e9b23f', 'metal'],
  ['star-six', 'نجمة سداسية', 6, 0.55, '#eef3fb', 'glow'], ['star-burst', 'نجمة شعاع', 12, 0.35, '#f7c558', 'glow'],
  ['star-double', 'نجمة مزدوجة', 5, 0.42, '#f0b93c', 'double'], ['star-rose', 'نجمة روز جولد', 5, 0.48, '#e3a08e', 'metal'],
]) ITEMS.push({ id, name, cat: 'top', type: 'star', points, inner, color, style });

export const TOPPERS = ['star-gold', 'star-glow', 'star-bethlehem', 'star-comet', 'star-silver', 'star-red', 'star-glitter', 'star-eight',
  'star-six', 'star-burst', 'star-double', 'star-rose', 'goldstar', 'crystalstar', 'angel', 'velvetbow', 'rosette', 'snowflake'];

export const GARLANDS = [['beadsGold', 'خرز دهبي', '#d9ab4a'], ['pearls', 'لولي', '#f2ece0'], ['beadsRed', 'خرز أحمر', '#b3101f'],
  ['tinselGold', 'تنسل دهبي', '#e8bd55'], ['tinselSilver', 'تنسل فضي', '#dfe6ef'], ['ribbonRed', 'شريط أحمر', '#9c0d1f'],
  ['ribbonGold', 'شريط دهبي', '#c99a35'], ['ribbonWhite', 'شريط أبيض', '#f1ece2']];

export const LEDS = [['warm', 'أبيض دافي', ['#ffc56e']], ['cool', 'أبيض تلجي', ['#dcecff']], ['multi', 'ملون', ['#ff3b3b', '#34d058', '#3b8bff', '#ffd23b', '#c35bff']],
  ['redgold', 'أحمر ودهبي', ['#ff2b2b', '#ffc233']], ['ice', 'أزرق', ['#4aa8ff', '#bfe4ff']], ['pink', 'بينك', ['#ff5fa8', '#ffd0e4']],
  ['green', 'أخضر ودهبي', ['#36e07a', '#ffd873']]];
export const LED_MODES = [['steady', 'ثابت'], ['twinkle', 'وميض'], ['chase', 'جري'], ['breathe', 'تنفس'], ['blink', 'تبديل']];

export const TREES = [
  { id: 'classic', name: 'كلاسيك كثيفة', R: 1.45, p: 0.92, color: '#245a2a' },
  { id: 'royal', name: 'نوبيليس عريضة', R: 1.7, p: 1.05, color: '#2f6630' },
  { id: 'deep', name: 'صنوبر غامق', R: 1.5, p: 0.85, color: '#123a22' },
  { id: 'slim', name: 'رفيعة طويلة', R: 0.98, p: 0.8, color: '#1f5228' },
  { id: 'snowy', name: 'متلجة', R: 1.45, p: 0.92, color: '#274f3a', snow: 1 },
  { id: 'white', name: 'بيضا', R: 1.4, p: 0.92, color: '#e9ecf0' },
  { id: 'blue', name: 'سبروس أزرق', R: 1.4, p: 0.95, color: '#4d7f86' },
  { id: 'gold', name: 'دهبية', R: 1.35, p: 0.9, color: '#b8903d' },
];

export const BASES = [['basket', 'سبت خوص'], ['skirt', 'مفرش قطيفة'], ['wood', 'طوق خشب'], ['stand', 'حامل معدن']];
export const ROOMS = [[1, 'أوضة كريمي'], [2, 'قصر أحمر'], [3, 'كوخ حجري'], [4, 'كوخ خشبي']];
export const byId = Object.fromEntries(ITEMS.map(i => [i.id, i]));
