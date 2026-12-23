// Сливане на две промени, направени едновременно на два телефона: base е последното общо състояние.
const obj = (x) => x && typeof x === 'object' && !Array.isArray(x), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const id = (x) => obj(x) ? x.id ?? x.v : undefined, keyed = (...l) => l.some((a) => a?.length) && l.every((a) => a == null || (Array.isArray(a) && a.every((x) => id(x) != null)));
export function merge(base, mine, theirs) {
  if (same(mine, theirs) || same(theirs, base)) return mine; if (same(mine, base)) return theirs;
  if (obj(mine) && obj(theirs)) { const b = obj(base) ? base : {}, o = {}; for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) { const v = merge(b[k], mine[k], theirs[k]); if (v !== undefined) o[k] = v; } return o; }
  if (Array.isArray(mine) && Array.isArray(theirs) && keyed(base, mine, theirs)) {
    const m = (a) => new Map((a || []).map((x) => [id(x), x])), B = m(base), M = m(mine), T = m(theirs), out = [];
    for (const k of new Set([...M.keys(), ...T.keys()])) { const v = merge(B.get(k), M.get(k), T.get(k)); if (v !== undefined) out.push(v); } return out;
  }
  if (Array.isArray(mine) && Array.isArray(theirs) && [...mine, ...theirs].every((x) => typeof x === 'string')) { const b = Array.isArray(base) ? base : []; return [...theirs.filter((x) => mine.includes(x) || !b.includes(x)), ...mine.filter((x) => !theirs.includes(x) && !b.includes(x))]; }
  return mine;
}
