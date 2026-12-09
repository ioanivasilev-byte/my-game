// Общи правила за записания глас: деление на изречения и ключ за всяко изречение.
export function splitParts(text) {
  return (text.match(/(?:[^.!?…;:]|:(?=\d))+[.!?…;:]*[»“"')]*\s*/g) || [text]).filter(x => x.trim());
}
export function norm(s) {
  return s.toLowerCase().replace(/ё/g, 'е').replace(/[^а-яѝa-z0-9]+/g, ' ').trim();
}
export function hashKey(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}
