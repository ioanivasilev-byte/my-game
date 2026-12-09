// Облеклото на хората, които се срещат в много глави.
export const LOOK = {
  jesus:   { kind: 'man', beard: true, hair: '#3a2618', robe: '#e9e2d0', robe2: '#c9b48a', skin: '#b07f55' },
  mary:    { kind: 'woman', robe: '#3a5a8a', robe2: '#2a3f66', head: '#2a3f66', skin: '#c99668' },
  peter:   { kind: 'man', beard: true, hair: '#5a4a3a', robe: '#7a5a3a', robe2: '#5a7a8a', skin: '#a8754a', old: false },
  andrew:  { kind: 'man', beard: true, hair: '#3a2616', robe: '#6a7a4a', robe2: '#8a6a45', skin: '#b07f55' },
  john:    { kind: 'man', hair: '#4a3020', robe: '#a8432f', robe2: '#e0c890', skin: '#c99668' },
  james:   { kind: 'man', beard: true, hair: '#3a2616', robe: '#2f6f8f', robe2: '#c9b48a', skin: '#b07f55' },
  philip:  { kind: 'man', beard: true, robe: '#8a6a2a', robe2: '#5a4a3a' },
  thomas:  { kind: 'man', beard: true, robe: '#5a6a5a', robe2: '#8a7a62' },
  matthew: { kind: 'man', beard: true, robe: '#2f5a6a', robe2: '#c7952f', belt: '#8a6a20' },
  judas:   { kind: 'man', beard: true, hair: '#2a1a10', robe: '#6a5a2a', robe2: '#3a3020' },
  magdalene: { kind: 'woman', robe: '#8a2a3a', robe2: '#c9b48a', head: '#c9b48a', skin: '#c99668' },
  martha:  { kind: 'woman', robe: '#7a5a3a', robe2: '#c9b48a', head: '#d9cdb2' },
  mary2:   { kind: 'woman', robe: '#5a4a6a', robe2: '#c9b48a', head: '#8a7a9a' },
  soldier: { kind: 'soldier', robe: '#8a2a2a', robe2: '#9a8a6a' },
  priest:  { kind: 'man', beard: true, old: true, robe: '#e9e2d0', robe2: '#2f4a8a', head: '#e9e2d0', belt: '#c7952f' },
  pharisee:{ kind: 'man', beard: true, robe: '#3a4a6a', robe2: '#c9b48a', head: '#e9dfc8' },
  child:   { kind: 'child', robe: '#c7952f', robe2: '#8a6a45' }
};
export const HANDS = { skin: '#b07f55', sleeve: '#e9e2d0' };
const ROBES = ['#8a6a45', '#5a6b8a', '#a8432f', '#6b5541', '#c7952f', '#4a6a4a', '#7a5a7a', '#9a7a5a', '#5a4a3a'];

// Тълпа, която седи или стои около точка; връща създадените хора.
export function crowd(api, { x, z, n = 12, r1 = 3, r2 = 9, face = null, arc = [0, Math.PI * 2], poses = ['sit', 'sit', null, 'kneel'], seed = 1 }) {
  let s = seed; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = arc[0] + (arc[1] - arc[0]) * R(), d = r1 + (r2 - r1) * R();
    const px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
    const kind = R() < 0.4 ? 'woman' : R() < 0.75 ? 'man' : 'child';
    const yaw = face ? Math.atan2(face[0] - px, face[1] - pz) : R() * 6.28;
    const p = api.addNPC({ x: px, z: pz, yaw, mute: true, solid: true, look: { kind, beard: kind === 'man' && R() < 0.7, robe: ROBES[Math.floor(R() * ROBES.length)], robe2: ROBES[Math.floor(R() * ROBES.length)] } });
    p.pose = poses[Math.floor(R() * poses.length)];
    out.push(p);
  }
  return out;
}

// Учениците вървят след играча (извиква се от day.update).
export function follow(api, ids, t, gap = 2.2) {
  if ((follow.t = (follow.t || 0) + 1) % 20 || api.busy) return;
  const p = api.engine.player;
  ids.forEach((id, i) => {
    const n = api.npc(id); if (!n || !n.obj.visible) return;
    const o = n.obj.position, d = Math.hypot(o.x - p.x, o.z - p.z);
    if (d > 4.5) { const a = p.yaw + (i - (ids.length - 1) / 2) * 0.5; n.script = { pts: [[p.x + Math.sin(a) * (gap + i * 0.4), p.z + Math.cos(a) * (gap + i * 0.4)]], i: 0, speed: d > 12 ? 3.2 : 1.9, cb: null }; }
  });
}
