// Профил на играча (пази се в телефона): име, аватар, монети, покупки,
// запазени коли, статистики и значки.
import { SHOP, sanitizeVehicle, defaultVehicle } from './vehicles.js';

export const AVATARS = [
  '😎', '🤠', '👽', '🤖', '🐱', '🐶', '🦊', '🐼', '🐸', '🦄', '🐯', '🐵',
  '👻', '💀', '🎃', '🤡', '👑', '🔥', '⚡', '🌈', '🍕', '🍩', '🚀', '🏎️',
];

export const BADGES = {
  first_race: { icon: '🏁', name: 'Първо състезание' },
  first_win:  { icon: '🥇', name: 'Първа победа' },
  races10:    { icon: '🎮', name: '10 състезания' },
  wins5:      { icon: '🏆', name: '5 победи' },
  sniper:     { icon: '🎯', name: '3 попадения в едно състезание' },
  survivor:   { icon: '💀', name: 'Оцеля в „Последният отпада“' },
  champion:   { icon: '👑', name: 'Шампион' },
  menace:     { icon: '😈', name: '5 попадения като публика' },
  record:     { icon: '⏱️', name: 'Личен рекорд' },
  collector:  { icon: '🛍️', name: '5 покупки от магазина' },
  rich:       { icon: '🪙', name: '1000 монети наведнъж' },
};

// монети за място (1-во, 2-ро, 3-то, останалите)
export const COINS = { place: [100, 60, 40], other: 20, hit: 10, specHit: 5, spec: 10, champion: 200 };
const MAX_CARS = 5;

const KEY = 'tpr-profile';

export function loadProfile() {
  let p = null;
  try { p = JSON.parse(localStorage.getItem(KEY)); } catch { /* нов профил */ }
  if (!p || typeof p !== 'object') {
    // пренасяме старите данни (име и кола)
    let v = null;
    try { v = JSON.parse(localStorage.getItem('tpr-vehicle')); } catch { /* няма */ }
    p = {
      name: localStorage.getItem('tpr-name') || '',
      avatar: AVATARS[Math.floor(Math.random() * AVATARS.length)],
      coins: 150, // подарък за начало
      owned: {},
      cars: [sanitizeVehicle(v || defaultVehicle())],
      carIdx: 0,
      stats: {},
      badges: [],
    };
  }
  p.owned = p.owned || {};
  for (const cat of Object.keys(SHOP)) if (!Array.isArray(p.owned[cat])) p.owned[cat] = [];
  p.stats = { races: 0, wins: 0, podiums: 0, hits: 0, specHits: 0, elimWins: 0, champs: 0, bought: 0, ...p.stats };
  p.badges = Array.isArray(p.badges) ? p.badges : [];
  p.cars = (Array.isArray(p.cars) && p.cars.length ? p.cars : [defaultVehicle()]).slice(0, MAX_CARS).map(sanitizeVehicle);
  p.carIdx = Math.max(0, Math.min(p.cars.length - 1, p.carIdx | 0));
  p.coins = Math.max(0, Math.floor(Number(p.coins) || 0));
  if (!AVATARS.includes(p.avatar)) p.avatar = AVATARS[0];
  return p;
}

export function saveProfile(p) {
  localStorage.setItem(KEY, JSON.stringify(p));
  localStorage.setItem('tpr-name', p.name);
}

export const owns = (p, cat, key) => !(SHOP[cat] && key in SHOP[cat]) || p.owned[cat].includes(key);
export const price = (cat, key) => SHOP[cat]?.[key] ?? 0;

export function buy(p, cat, key) {
  const cost = price(cat, key);
  if (!cost || owns(p, cat, key) || p.coins < cost) return false;
  p.coins -= cost;
  p.owned[cat].push(key);
  p.stats.bought++;
  saveProfile(p);
  return true;
}

export function canAddCar(p) { return p.cars.length < MAX_CARS; }

// след състезание: монети, статистики и нови значки
export function applyResults(p, m) {
  const earned = [];
  const newBadges = [];
  const s = p.stats;
  if (m.spectator) {
    const c = COINS.spec + COINS.specHit * (m.hits || 0);
    earned.push(['🍿', c]);
    s.specHits += m.hits || 0;
  } else {
    s.races++;
    const place = m.place;
    const placeCoins = place <= 3 ? COINS.place[place - 1] : COINS.other;
    earned.push([`${place}.`, placeCoins]);
    if (m.hits) { earned.push(['🎯', COINS.hit * Math.min(5, m.hits)]); s.hits += m.hits; }
    if (place === 1) s.wins++;
    if (place <= 3) s.podiums++;
    if (place === 1 && m.mode === 'elim') s.elimWins++;
    if (m.champ?.last && m.champ.standing === 1) { s.champs++; earned.push(['👑', COINS.champion]); }
    if (m.hits >= 3) newBadges.push('sniper');
  }
  const total = earned.reduce((a, [, c]) => a + c, 0);
  p.coins += total;
  const has = (b) => p.badges.includes(b) || newBadges.includes(b);
  const check = (b, cond) => { if (cond && !has(b)) newBadges.push(b); };
  check('first_race', s.races >= 1);
  check('first_win', s.wins >= 1);
  check('races10', s.races >= 10);
  check('wins5', s.wins >= 5);
  check('survivor', s.elimWins >= 1);
  check('champion', s.champs >= 1);
  check('menace', s.specHits >= 5);
  check('collector', s.bought >= 5);
  check('rich', p.coins >= 1000);
  const fresh = newBadges.filter((b) => !p.badges.includes(b));
  p.badges.push(...fresh);
  saveProfile(p);
  return { total, earned, badges: fresh };
}

export function addBadge(p, b) {
  if (p.badges.includes(b)) return false;
  p.badges.push(b);
  saveProfile(p);
  return true;
}
