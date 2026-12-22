// Кадрите за примерните фирми: стил, промени, елемент или реквизит, две гледни точки.
const it = (tpl, k, d, h, over = {}) => ({ tpl, over: { guests: 60, items: { [k]: 1 }, moved: { [k + 0]: { x: 0, z: 3, r: 0 } }, ...over }, cams: [[[d * .42, h + .75, 3 + d], [0, h, 3]], [[-d * .62, h + .25, 3 + d * .72], [0, h, 3]]] });
const st = (tpl, prop, args, d, h, over = {}) => ({ tpl, prop: [prop, args], over: { guests: 60, items: {}, moved: {}, ...over }, cams: [[[d * .3, h + .35, 3 + d], [0, h, 3]], [[-d * .5, h + .1, 3 + d * .7], [0, h, 3]]] });
const sc = (tpl, over, ...cams) => ({ tpl, over, cams });
const T = [[3.9, 1.75, -.4], [6.1, .95, -3.4]], T2 = [[4.3, 1.35, -5], [5.9, .9, -2.6]];
export const SHOTS = {
  'v-lazur': sc('seaset', {}, [[-9, 3.2, 7], [3, 1.6, -14]], [[0, 2.2, 6], [0, 2, -14]]), 'v-lozite': sc('vine', {}, [[9, 3, 8], [-2, 2, -14]], [[0, 7, 15], [0, 1, -8]]),
  'v-kristal': sc('hall', { palette: 'blush' }, [[-9, 2.8, 9], [2, 2.6, -12]], [[8, 5, 12], [-2, 1.5, -6]]), 'v-borika': sc('pine', {}, [[8, 2.6, 8], [-2, 2.6, -14]], [[-10, 5, 10], [2, 1, -6]]),
  'c-trapeza': sc('vine', { center: 'low' }, [[4.2, 1.7, -1], [6, .8, -4]], [[7.6, 1.5, 1], [5.6, .8, -3]]), 'c-hapka': it('hall', 'buffet', 3.1, .85), 'c-zhar': it('azure', 'grill', 3.9, 1.15),
  'p-tih': st('seaset', 'camera', [], 1.9, 1.35), 'p-svetlopis': sc('azure', { mode: 'ceremony', light: 'golden' }, [[1.4, 1.6, -5], [0, 1.7, -14.5]], [[-4, 1.6, -9], [0, 1.7, -14.5]]), 'p-mig': st('lav', 'camera', [], 1.9, 1.35), 'p-abit': st('ball', 'camera', [], 1.9, 1.35),
  'f-lenta': st('vine', 'cine', [], 2, 1.4), 'f-visoko': st('pine', 'drone', [], 2, 1.85), 'f-emisia': st('hall', 'cine', [], 2, 1.4),
  'd-nishka': sc('pine', { mode: 'ceremony', palette: 'blush', light: 'golden' }, [[2.6, 1.8, -8.6], [0, 1.6, -14.5]], [[-1.2, 1.5, -6], [0, 1.6, -14.5]]), 'd-balon': it('hall', 'balloons', 5.2, 1.35, { palette: 'sea' }), 'd-svesht': sc('ball', { center: 'candle' }, T, T2),
  'l-bozhur': sc('hall', { palette: 'blush', center: 'tall' }, [[4.4, 1.9, -1.4], [5.7, 1.35, -2.95]], T), 'l-lavanda': sc('lav', { center: 'low' }, [[4.7, 1.35, -1.6], [5.7, .85, -2.95]], T),
  'm-ritam': it('stars', 'dj', 3.3, 1), 'm-orkestar': it('vine', 'band', 6.6, 1.35), 'm-kvartet': it('hall', 'piano', 4, .85, { moved: { piano0: { x: 0, z: 3, r: .5 } } }),
  'h-dumi': sc('lav', { mode: 'ceremony' }, [[0, 1.7, -4], [0, 1.7, -14.5]], [[3, 1.7, -10], [0, 1.6, -14.5]]), 'h-mikrofon': it('stars', 'lectern', 2.4, 1),
  't-maslo': it('hall', 'cake', 1.9, 1.05), 't-troha': it('lav', 'cake', 2, 1.05), 't-gelato': it('azure', 'icecream', 3, 1.25),
  'b-ledche': it('seaset', 'bar', 4.2, 1.3), 'b-zarno': it('hall', 'coffee', 3, 1.25),
  'g-ruzh': st('hall', 'vanity', [], 2.1, 1.05), 'g-sutrin': st('hall', 'vanity', [], 2.3, 1.05, { light: 'golden' }),
  'r-shlef': st('hall', 'dress', ['#fdf8ee'], 3, .85), 'r-bal': st('ball', 'dress', ['#8c1f35'], 3, .85), 'r-rever': st('hall', 'suit', ['#232a3a'], 1.9, 1.12),
  'a-retro': it('vine', 'car', 4.6, .75, { moved: { car0: { x: 0, z: 3, r: -.55 } } }), 'a-pat': it('lav', 'car', 4.6, .75, { moved: { car0: { x: 0, z: 3, r: .4 } } }),
  'i-pismo': st('hall', 'paper', ['#7a2f3b'], 1.15, .8), 'i-burkanche': it('lav', 'gifts', 2.3, .85),
  'k-skok': it('pine', 'castle', 6.2, 1.2), 'k-palatka': it('azure', 'kids', 4, .75),
  's-iskra': { ...it('stars', 'sparks', 5, 1.2), over: { guests: 60, items: { dance: 1, sparks: 4 }, moved: {} }, cams: [[[1.5, 1.9, 6], [0, 1.2, -4]], [[-5, 1.5, 3.6], [0, 1.1, -4]]] }, 's-bukvi': it('stars', 'letters', 4.4, .8),
  'n-pod': it('seaset', 'lounge', 4.2, .6), 'n-ekran': it('hall', 'screen', 4.8, 1.6),
  'o-spisak': it('pine', 'welcome', 2.3, 1.05), 'o-firma': sc('ball', { guests: 160 }, [[0, 9, 14], [0, 0, -4]], [[-13, 4, 9], [2, 1, -6]]),
};
