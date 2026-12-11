// Прост филтър за обидни думи в имената (български и английски).
// Не е перфектен, но спира най-честите думи и опитите със заместени букви.
const ROOTS = [
  // български (кирилица)
  'пичк', 'путк', 'путьо', 'еба', 'ебе', 'ебн', 'ебан', 'курв', 'курец', 'кура', 'хуй', 'хуя', 'мамка', 'мамицат',
  'педал', 'педер', 'шибан', 'шибай', 'гъз', 'задник', 'лайн', 'кучк', 'кучи син', 'простак', 'тъпанар', 'идиот', 'малоумн', 'дебил', 'циган',
  // латиница / шльокавица
  'fuck', 'fuk', 'shit', 'bitch', 'cunt', 'dick', 'cock', 'pussy', 'whore', 'slut', 'nigg', 'fag', 'retard', 'nazi', 'hitler', 'rape',
  'pichk', 'putk', 'kurv', 'kurec', 'hui', 'huy', 'mamka', 'eba', 'shiban', 'pedal', 'peder', 'gaz', 'debil',
];
// подменени букви: 0→o, 1→i, 3→e, 4→a, 5→s, @→a, $→s и латиница, която изглежда като кирилица
const LOOK = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i' };
const LAT2CYR = { a: 'а', e: 'е', o: 'о', p: 'р', c: 'с', x: 'х', y: 'у', k: 'к', m: 'м', t: 'т', h: 'н', b: 'в' };

function variants(text) {
  const low = text.toLowerCase().replace(/[013457@$!]/g, (ch) => LOOK[ch]);
  const squeezed = low.replace(/[\s._\-*]+/g, '');
  const cyr = squeezed.replace(/[aeopcxykmthb]/g, (ch) => LAT2CYR[ch]);
  return [low, squeezed, cyr];
}

export function isBad(text) {
  const v = variants(String(text || ''));
  return ROOTS.some((r) => {
    const root = r.replace(/\s/g, '');
    // кратките корени (≤3 букви) само като начало на дума, за да не хващаме „гъзария“ в средата на думи и т.н.
    if (root.length <= 3) return v.some((s) => new RegExp(`(^|[^\\p{L}])${root}`, 'u').test(s)) || v[1].startsWith(root);
    return v.some((s) => s.includes(root));
  });
}

// Връща чисто име: обидното се заменя с весело резервно име.
const FALLBACK = ['Бърз Таралеж', 'Турбо Патица', 'Луда Гума', 'Капитан Газ', 'Мълния', 'Хлъзгав Банан', 'Ракетата', 'Сладко Кюфте'];
export function cleanName(name, fallbackLen = 14) {
  const n = String(name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, fallbackLen);
  if (!n) return '';
  if (isBad(n)) return FALLBACK[Math.floor(Math.random() * FALLBACK.length)];
  return n;
}
