// Движения на хората: ходене, разговор, коленичене, седене, молитва, работа, клякане…
// state: 'idle' | 'walk' | 'talk' | 'kneel' | 'sit' | 'pray' | 'praise' | 'work' | 'crouch' | 'hold' | 'carry' | 'wave' | 'point' | 'bow' | 'cheer'
const lerp = (a, b, k) => a + (b - a) * k;

export function animatePerson(obj, state, t, dt, seed = 0) {
  const rig = obj.userData.rig;
  if (!rig) return;
  const { robe, upper, armL, armR, head } = rig;
  const k = Math.min(1, dt * 7);
  const ph = t + seed;
  // цели: [лява ръка x, z], [дясна ръка x, z], горна част y и наклон, глава x/y, дреха височина
  let lx = 0, lz = -0.12, rx = 0, rz = 0.12, uy = 0, ux = 0, hx = 0, hy = 0, ry = 1, rw = 1;
  const breathe = Math.sin(ph * 1.7) * 0.012;
  switch (state) {
    case 'walk': {
      const w = Math.sin(ph * 7.5) * 0.55;
      lx = w; rx = -w; hy = Math.sin(ph * 3.7) * 0.05; break;
    }
    case 'talk':
      rx = -0.7 + Math.sin(ph * 2.6) * 0.3; rz = 0.25 + Math.sin(ph * 1.9) * 0.1;
      lx = -0.2 + Math.sin(ph * 2.1 + 1) * 0.12;
      hx = Math.sin(ph * 2.3) * 0.06; hy = Math.sin(ph * 1.1) * 0.12; break;
    case 'kneel':
      uy = -0.5; ry = 0.55; rw = 1.18; lx = -0.5; rx = -0.5; lz = 0.25; rz = -0.25; hx = 0.25; break;
    case 'sit':
      uy = -0.55; ry = 0.5; rw = 1.2; lx = -0.6; rx = -0.6; lz = 0.2; rz = -0.2; break;
    case 'pray':
      lx = -1.15; rx = -1.15; lz = 0.55; rz = -0.55; hx = 0.3; break;
    case 'praise':
      lx = -2.7; rx = -2.7; lz = -0.35; rz = 0.35; hx = -0.25; break;
    case 'work': {
      const w = Math.sin(ph * 6);
      rx = -0.9 + w * 0.55; lx = -0.75 + Math.sin(ph * 6 + 1.2) * 0.2; lz = 0.2; rz = -0.1; hx = 0.35; ux = 0.15; break;
    }
    case 'crouch':
      uy = -0.62; ry = 0.48; rw = 1.15; ux = 0.35; lx = -0.6; rx = -0.6; hx = -0.2; break;
    case 'peek':
      uy = -0.25; ry = 0.78; ux = 0.15; lx = -0.4; rx = -0.4; hy = Math.sin(ph * 2) * 0.4; break;
    case 'hold':
      lx = -1.0; rx = -1.0; lz = 0.6; rz = -0.6; hx = 0.35; break;
    case 'carry':
      rx = -3.0; rz = 0.15; lx = 0.1; break;
    case 'wave':
      rz = 2.5 + Math.sin(ph * 9) * 0.35; rx = 0; break;
    case 'point':
      rx = -1.5; rz = 0.15; hy = 0; break;
    case 'bow':
      ux = 0.5; hx = 0.3; lx = -0.3; rx = -0.3; break;
    case 'cheer': {
      const j = Math.abs(Math.sin(ph * 6));
      lx = -2.6; rx = -2.6; lz = -0.4 - j * 0.3; rz = 0.4 + j * 0.3; uy = j * 0.12; break;
    }
    default:
      lx = Math.sin(ph * 0.9) * 0.04; rx = -lx; hy = Math.sin(ph * 0.37) * 0.25 * Math.max(0, Math.sin(ph * 0.21));
  }
  armL.rotation.x = lerp(armL.rotation.x, lx, k); armL.rotation.z = lerp(armL.rotation.z, lz, k);
  armR.rotation.x = lerp(armR.rotation.x, rx, k); armR.rotation.z = lerp(armR.rotation.z, rz, k);
  upper.position.y = lerp(upper.position.y, uy, k);
  upper.rotation.x = lerp(upper.rotation.x, ux, k);
  upper.scale.y = 1 + breathe;
  head.rotation.x = lerp(head.rotation.x, hx, k); head.rotation.y = lerp(head.rotation.y, hy, k);
  robe.scale.y = lerp(robe.scale.y, ry, k);
  robe.scale.x = robe.scale.z = lerp(robe.scale.x, rw, k);
}
