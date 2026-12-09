// Имената на местата във всеки свят: показват се на картата и горе на екрана („Къде съм“).
// [име, x, z, радиус]
import { NAZ } from '../world/nazareth.js';
import { BETH } from '../world/bethlehem.js';
import { JORD } from '../world/jordan.js';
import { GAL } from '../world/galilee.js';
import { JUD } from '../world/judea.js';
import { JERUSALEM as J } from '../world/jerusalem.js';

const at = (p, dx = 0, dz = 0) => [p[0] + dx, p[1] + dz];
const L = (name, p, r = 12) => ({ name, x: p[0], z: p[1], r });

export const LOCAL = {
  nazareth: { holy: 'nazareth', name: 'Назарет', spots: [
    L('Кладенецът', NAZ.well, 9), L('Синагогата', NAZ.synagogue, 12), L('Дърводелската работилница', NAZ.workshop, 9),
    L('Домът на Мария', NAZ.mary, 8), L('Маслобойната', NAZ.press, 10), L('Кошарата', NAZ.pen, 10), L('Домът на Йосиф', NAZ.home, 8)] },
  bethlehem: { holy: 'bethlehem', name: 'Витлеем', spots: [
    L('Оборът', BETH.stable, 10), L('Странноприемницата', BETH.inn, 10), L('Полето на овчарите', BETH.field, 28), L('Къщата', BETH.house, 9)] },
  jordan: { holy: 'jordan', name: 'Река Йордан', spots: [
    L('Бродът на Йоан', JORD.ford, 12), L('Камъкът на Йоан', JORD.john, 6), L('Пещерата в пустинята', JORD.camp, 14),
    L('Камъните в пустинята', JORD.stones, 8), L('Високата планина', JORD.mount, 40), L('Крилото на Храма', JORD.pin, 30), L('Станът край реката', [0, 10], 14)] },
  galilee: { holy: 'capernaum', name: 'Капернаум и Галилейското море', spots: [
    L('Галилейското море', GAL.lake, 55), L('Лодката на Петър', GAL.peterBoat, 7), L('Лодката на Яков и Йоан', GAL.jamesBoat, 7),
    L('Огънят на брега', GAL.fire, 7), L('Мрежите', GAL.nets, 7), L('Къщата на Петър', GAL.peter, 9), L('Синагогата в Капернаум', GAL.syn, 12),
    L('Митницата на Левий', GAL.booth, 7), L('Хълмът на проповедта', GAL.mount, 22), L('Поляната', GAL.meadow, 18), L('Пътят към Капернаум', GAL.spawn, 14)] },
  sychar: { holy: 'sychar', name: 'Сихар в Самария', spots: [L('Кладенецът на Яков', JUD.well, 10), L('Портата на града', JUD.gate, 12), L('Нивите за жетва', [40, -20], 30)] },
  jericho: { holy: 'jericho', name: 'Йерихон', spots: [L('Портата на Йерихон', JUD.gate, 12), L('Смокинята на Закхей', JUD.tree, 8), L('Пътят към Йерусалим', JUD.road, 16), L('Площадът', [0, 4], 14)] },
  bethany: { holy: 'bethany', name: 'Витания', spots: [L('Домът на Марта, Мария и Лазар', JUD.martha, 10), L('Гробът на Лазар', JUD.tomb, 10), L('Пътят', JUD.road, 16)] },
  cana: { holy: 'cana', name: 'Кана Галилейска', spots: [L('Сватбеният двор', [0, 2], 16), L('Пътят', JUD.road, 16)] },
  tabor: { holy: 'tabor', name: 'Планината Тавор', spots: [L('Върхът на планината', JUD.summit, 30)] },
  jerusalem: { holy: 'jerusalem', name: 'Йерусалим', spots: [
    L('Храмовият двор', [0, -50], 40), L('Площадът пред Храма', [0, -12], 16), L('Пазарът', [0, 40], 12), L('Къпалнята Витезда', [50, 30], 14),
    L('Пекарната', [13, 40], 6), L('Грънчарницата', [-13, 30], 6), L('Странноприемницата', [18, 19], 7),
    L('Горницата', J.upper, 13), L('Дворът на Каиафа', J.caiaphas, 13), L('Преторията на Пилат', J.pilate, 10),
    L('Голгота', J.golgotha, 14), L('Градината с гроба', J.tomb, 12), L('Гетсиманската градина', J.gethsemane, 18), L('Западната порта', J.westGate, 8)] }
};

export function localKey(world, opts = {}) { return world === 'judea' ? (opts.place || 'sychar') : world; }

// най-близкото назовано място около точката
export function whereAt(key, x, z) {
  const W = LOCAL[key]; if (!W) return null;
  let best = null, bd = 1e9;
  for (const s of W.spots) { const d = Math.hypot(x - s.x, z - s.z); if (d < s.r && d / s.r < bd) { bd = d / s.r; best = s; } }
  return best;
}
