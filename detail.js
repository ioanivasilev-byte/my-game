/* Детайли: материали, хора, оборудване на сцената и околност */
import * as T from './vendor/three.module.min.js';

export const v3 = (x, y, z) => new T.Vector3(x, y, z);
export function merge(parts) {
  const p = [], n = [], c = [], push = (to, from) => { for (let i = 0; i < from.length; i++) to.push(from[i]); };
  for (const [g0, x = 0, y = 0, z = 0, paint] of parts) {
    const g = (g0.index ? g0.toNonIndexed() : g0).translate(x, y, z), q = g.attributes.position;
    push(p, q.array); push(n, g.attributes.normal.array);
    for (let i = 0; i < q.count; i++) push(c, paint ? paint(q.getX(i), q.getY(i), q.getZ(i)) : [1, 1, 1]);
  }
  const g = new T.BufferGeometry();
  [['position', p], ['normal', n], ['color', c]].forEach(([k, a]) => g.setAttribute(k, new T.Float32BufferAttribute(a, 3)));
  return g;
}
const Y = v3(0, 1, 0);
/* крайник или тръба между две точки */
export const limb = (a, b, r, paint, seg = 8) => {
  const A = v3(...a), B = v3(...b), d = B.clone().sub(A), g = new T.CapsuleGeometry(r, d.length(), 3, seg);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(Y, d.normalize())); const m = A.add(B).multiplyScalar(.5);
  return [g, m.x, m.y, m.z, paint];
};
const bar = (a, b, r, paint, seg = 4) => {
  const A = v3(...a), B = v3(...b), d = B.clone().sub(A), g = new T.CylinderGeometry(r, r, d.length(), seg, 1);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(Y, d.normalize())); const m = A.add(B).multiplyScalar(.5);
  return [g, m.x, m.y, m.z, paint];
};
const box = (w, h, d, x, y, z, c) => [new T.BoxGeometry(w, h, d), x, y, z, c && (() => c)];
const cyl = (r, R, h, x, y, z, c, seg = 14) => [new T.CylinderGeometry(r, R, h, seg), x, y, z, c && (() => c)];

/* ---------- Материали с фактура, смятана от позицията в света ---------- */
const GRAIN = {
  stone: `float R=length(wp.xz),q=floor(R/.95),A=atan(wp.x,wp.z)*(q+.5)*.95/1.5+q*.37;float w=min(fwidth(A),.5);
    float e=min(fract(A),1.-fract(A));float j=(1.-smoothstep(.006,.014+w,e))*clamp(.03/(w+.01),0.,1.);
    float tone=gh(vec2(floor(A),q));float far=clamp(1.2-w*2.,0.,1.);
    diffuseColor.rgb*=(.84+.2*tone*far)*(.82+.36*gn(wp.xz*2.3+wp.y))*(.9+.2*gn(wp.xz*13.)*far)*(1.-.45*j);`,
  grass: `float n=gn(wp.xz*.09)*.6+gn(wp.xz*.5)*.4,f=gn(wp.xz*vec2(5.,7.));diffuseColor.rgb*=.55+.6*n+.35*f;diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.6,1.25,.7),smoothstep(.55,.8,gn(wp.xz*.045+9.))*.6);`,
  wood: `float k=wp.x/.42,w=min(fwidth(k),.5),e=min(fract(k),1.-fract(k));diffuseColor.rgb*=(.7+.5*gh(vec2(floor(k),3.)))*(.8+.35*gn(vec2(wp.x*22.,wp.z*1.7)))*(1.-.6*(1.-smoothstep(.01,.03+w,e))*clamp(.06/(w+.01),0.,1.));`,
  leaf: `diffuseColor.rgb*=.55+.55*gn(wp.xz*1.7+wp.y*2.)+.45*gn(wp.xz*6.+wp.y*5.);`,
  rock: `diffuseColor.rgb*=.5+.6*gn(wp.xz*.8+wp.y)+.4*gn(wp.xz*4.+wp.y*6.);`,
};
export function lam(color, o = {}) {
  const { grain, ...rest } = o, m = new T.MeshLambertMaterial({ color, side: T.DoubleSide, flatShading: true, ...rest });
  if (grain) {
    m.customProgramCacheKey = () => grain;
    m.onBeforeCompile = sh => {
      sh.vertexShader = 'varying vec3 wp;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wq=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        wq=instanceMatrix*wq;
        #endif
        wp=(modelMatrix*wq).xyz;`);
      sh.fragmentShader = `varying vec3 wp;
        float gh(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*37.);}
        float gn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+1.),f.x),f.y);}
        ` + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n{' + GRAIN[grain] + '}');
    };
  }
  return m;
}

/* ---------- Публиката наблизо: стави, коси, пози ---------- */
const C = () => [1, 0, 0], Hr = () => [0, 1, 0], Sk = () => [0, 0, 1], Pt = () => [0, 0, 0];
const POSES = {
  lap: [[.25, .73, .0], [.09, .62, -.28]], up: [[.31, 1.2, -.08], [.25, 1.5, -.12]],
  phone: [[.24, .86, -.2], [.05, 1.27, -.36]], clap: [[.25, .86, -.14], [.03, 1.06, -.33]],
};
function human(pose, hair) {
  const [e, h] = POSES[pose], parts = [];
  const torso = new T.LatheGeometry([[0, .48], [.15, .5], [.165, .6], [.16, .76], [.195, .93], [.185, 1.0], [.12, 1.05], [.055, 1.075]].map(p => new T.Vector2(...p)), 16).scale(1, 1, .66); torso.computeVertexNormals();
  parts.push([torso, 0, 0, 0, C], limb([0, 1.03, 0], [0, 1.13, -.01], .05, Sk));
  parts.push([new T.SphereGeometry(.1, 14, 11).scale(.88, 1.2, 1), 0, 1.24, -.015, Sk], [new T.SphereGeometry(.018, 8, 6), 0, 1.225, -.12, Sk]);
  for (const s of [-1, 1]) {
    parts.push([new T.SphereGeometry(.022, 8, 6).scale(.5, 1.2, 1), s * .09, 1.235, 0, Sk], [new T.SphereGeometry(.011, 6, 5), s * .035, 1.26, -.106, Pt]);
    parts.push(limb([s * .18, .97, 0], [s * e[0], e[1], e[2]], .052, C, 10), limb([s * e[0], e[1], e[2]], [s * h[0], h[1], h[2]], .036, Sk, 8), [new T.SphereGeometry(.036, 9, 7).scale(1, 1.2, .6), s * h[0], h[1] + .04, h[2] - .01, Sk]);
    for (let i = 0; i < 4; i++) parts.push(bar([s * h[0] + (i - 1.5) * .017, h[1] + .065, h[2] - .01], [s * h[0] + (i - 1.5) * .024, h[1] + .13 - Math.abs(i - 1.5) * .008, h[2] - .025], .0085, Sk, 5));
    parts.push(limb([s * h[0] - s * .03, h[1] + .03, h[2]], [s * h[0] - s * .06, h[1] + .08, h[2] - .01], .01, Sk, 5));
    parts.push(limb([s * .09, .55, 0], [s * .1, .54, -.4], .078, Pt), limb([s * .1, .5, -.42], [s * .1, .1, -.42], .052, Pt), [new T.BoxGeometry(.09, .07, .24), s * .1, .035, -.47, Pt]);
  }
  parts.push([new T.SphereGeometry(.108, 16, 12).scale(.92, 1.15, 1), 0, 1.268, .012, Hr]);
  if (hair === 'long') parts.push([new T.SphereGeometry(.1, 14, 12).scale(1, 1.9, .5), 0, 1.13, .065, Hr]);
  if (hair === 'bun') parts.push([new T.SphereGeometry(.052, 12, 9), 0, 1.36, .07, Hr]);
  if (hair === 'curl') for (let i = 0; i < 14; i++) { const a = i * 2.4, y = i / 14; parts.push([new T.SphereGeometry(.05, 7, 5), Math.cos(a) * .085 * (1.1 - y * .7), 1.24 + y * .13, .045 + Math.sin(a) * .055, Hr]); }
  return merge(parts);
}
const KINDS = [['lap', 'short'], ['lap', 'long'], ['up', 'bun'], ['up', 'short'], ['phone', 'long'], ['clap', 'curl'], ['lap', 'curl'], ['clap', 'short']];
const SKIN = ['#f0c4a2', '#dba27c', '#b87a55', '#8a5638', '#f4d0b5', '#c98f69'], HAIR = ['#2a1a12', '#150f0c', '#6b4526', '#b08348', '#4a2a1a', '#8d3f22'], CLOTH = ['#eadfce', '#f07a66', '#2c6f7a', '#e8b445', '#79b8ad', '#31454d', '#a8443e', '#d5e4e0', '#4d6b76', '#203a42'];
export function makeNear(scene, time, screen) {
  const CAP = 90, dummy = new T.Object3D(), c = new T.Color();
  const mat = new T.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = sh => {
    sh.uniforms.t = time;
    sh.vertexShader = 'uniform float t;attribute vec3 iHair;attribute vec3 iSkin;\n' + sh.vertexShader
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor=color.r*instanceColor+color.g*iHair+color.b*iSkin+(1.-color.r-color.g-color.b)*vec3(.025,.04,.06);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph=instanceMatrix[3].x*3.1+instanceMatrix[3].z*1.7;transformed.x+=sin(t*1.7+ph)*.03*smoothstep(.5,1.2,position.y)+sin(t*2.6+ph*.2)*.16*max(0.,position.y-1.3)*step(.16,abs(position.x));transformed.y+=abs(sin(t*2.6+ph*.12))*.03*smoothstep(.5,.8,position.y);');
  };
  const sets = KINDS.map(([p, h]) => {
    const m = new T.InstancedMesh(human(p, h), mat, CAP); m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = true;
    for (const k of ['iHair', 'iSkin']) m.geometry.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(CAP * 3), 3));
    m.setColorAt(0, c.set('#fff')); scene.add(m); return m;
  });
  const phone = new T.InstancedMesh(new T.PlaneGeometry(.085, .16).translate(0, 1.36, -.36), new T.MeshBasicMaterial({ map: screen, side: T.DoubleSide }), CAP);
  phone.count = 0; phone.frustumCulled = false; scene.add(phone);
  return {
    clear() { sets.forEach(m => m.count = 0); phone.count = 0; },
    fill(people, put, me) { // връща хората, за които има подробен модел
      this.clear(); const done = [];
      for (const p of people) {
        const r = Math.imul(p.n + 11, 2654435761) >>> 0; let k = [0, 1, 0, 6, 1, 7, 0, 5, 2, 1, 6, 4, 0, 3, 7, 1][r >>> 28];
        if (k > 1 && k < 6 && p.r < me.r + .5 && Math.hypot(p.r - me.r, (p.a - me.a) * me.r) < 4) k = r & 64 ? 0 : 6; // нищо не закрива гледката
        const m = sets[k];
        if (m.count >= CAP) continue;
        const i = m.count++; put(dummy, p); dummy.rotation.y += ((r >>> 8 & 255) / 255 - .5) * .5; dummy.scale.setScalar(.95 + (r >>> 16 & 15) / 150); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
        if (k === 4) phone.setMatrixAt(phone.count++, dummy.matrix);
        m.setColorAt(i, c.set(CLOTH[(r >>> 4) % CLOTH.length])); c.set(HAIR[(r >>> 9) % 6]).toArray(m.geometry.attributes.iHair.array, i * 3); c.set(SKIN[(r >>> 14) % 6]).toArray(m.geometry.attributes.iSkin.array, i * 3);
        done.push(p);
      }
      for (const m of sets) { m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = m.geometry.attributes.iHair.needsUpdate = m.geometry.attributes.iSkin.needsUpdate = true; }
      phone.instanceMatrix.needsUpdate = true; return done;
    },
  };
}

/* ---------- Музиканти ---------- */
export function player(color, kind, look = {}) {
  const top = () => new T.Color(color).toArray(), sk = () => new T.Color(look.skin || '#c98a66').toArray(), hr = () => new T.Color(look.hair || '#1c120d').toArray(), leg = () => new T.Color(look.legs || '#16262c').toArray(), shoe = () => [.75, .7, .62];
  const sit = kind === 'drums', o = sit ? -.32 : 0, P = [];
  const body = new T.LatheGeometry([[0, .88], [.14, .9], [.15, 1.02], [.17, 1.2], [.21, 1.4], [.19, 1.47], [.06, 1.54]].map(p => new T.Vector2(...p)), 18).scale(1, 1, .62); body.computeVertexNormals();
  P.push([body, 0, o, 0, top], limb([0, 1.5 + o, 0], [0, 1.62 + o, .01], .05, sk), [new T.SphereGeometry(.105, 20, 16).scale(.88, 1.2, 1), 0, 1.72 + o, .02, sk], [new T.SphereGeometry(.018, 8, 6), 0, 1.705 + o, .128, sk], [new T.SphereGeometry(.113, 18, 14).scale(.94, 1.15, 1), 0, 1.75 + o, -.012, hr], cyl(.158, .158, .05, 0, .95 + o, 0, [.25, .12, .06]));
  if (look.long) P.push([new T.SphereGeometry(.11, 14, 12).scale(1.05, 2, .5), 0, 1.6 + o, -.07, hr]);
  for (const s of [-1, 1]) {
    P.push([new T.SphereGeometry(.012, 6, 5), s * .036, 1.735 + o, .112, () => [.02, .02, .02]]);
    if (sit) P.push(limb([s * .1, .6, 0], [s * .22, .62, .42], .08, leg), limb([s * .22, .6, .42], [s * .22, .12, .46], .055, leg), [new T.BoxGeometry(.1, .08, .27), s * .22, .04, .52, shoe]);
    else P.push(limb([s * .09, .88, 0], [s * .15, .48, .05], .082, leg), limb([s * .15, .48, .05], [s * .17, .12, 0], .058, leg), [new T.BoxGeometry(.1, .08, .27), s * .17, .04, .06, shoe]);
  }
  const arm = (s, e, h) => P.push(limb([s * .2, 1.42 + o, 0], e, .054, top, 10), limb(e, h, .038, sk), [new T.SphereGeometry(.048, 9, 7), ...h, sk]);
  const black = [.05, .06, .07], metal = [.7, .72, .72];
  if (kind === 'sing') { arm(1, [.42, 1.62, .05], [.5, 1.98, .1]); arm(-1, [-.3, 1.26, .2], [-.05, 1.52, .26]); P.push(bar([0, .02, .34], [0, 1.55, .3], .014, () => metal, 6), limb([0, 1.57, .28], [0, 1.63, .2], .026, () => black), cyl(.17, .19, .03, 0, .02, .34, black)); }
  if (kind === 'guitar' || kind === 'bass') {
    arm(1, [.36, 1.2, .1], [.62, 1.3, .3]); arm(-1, [-.36, 1.18, .02], [-.12, 1.03, .27]);
    const w = kind === 'bass' ? [.12, .38, .33] : [.85, .26, .1], long = kind === 'bass' ? 1.12 : .95;
    const blob = (r, x, y) => [new T.CylinderGeometry(r, r, .06, 24).rotateX(Math.PI / 2), x, y, .23, () => w];
    P.push(blob(.19, -.2, .99), blob(.15, -.01, 1.07), [new T.CylinderGeometry(.09, .09, .065, 18).rotateX(Math.PI / 2), -.12, 1.03, .235, () => [.95, .9, .78]], bar([.05, 1.08, .25], [long, 1.4, .27], .026, () => [.3, .17, .09], 6), box(.17, .1, .035, long + .05, 1.42, .27, w), bar([-.2, 1.0, .28], [long, 1.4, .3], .005, () => metal), bar([-.2, .985, .28], [long, 1.385, .3], .005, () => metal), limb([-.17, 1.03, .16], [.13, 1.47, .1], .018, () => [.1, .05, .03]));
  }
  if (kind === 'keys') {
    arm(1, [.33, 1.18, .12], [.24, 1.12, .42]); arm(-1, [-.33, 1.18, .12], [-.24, 1.12, .42]);
    P.push(box(1.5, .1, .4, 0, 1.0, .52, [.08, .1, .11]), box(1.4, .02, .17, 0, 1.06, .43, [.95, .95, .9]), box(1.3, .1, .34, 0, 1.3, .72, [.75, .2, .15]));
    for (let i = 0; i < 25; i++) if (![2, 6].includes(i % 7)) P.push(box(.028, .025, .1, -.66 + i * .055, 1.075, .47, black));
    for (const s of [-1, 1]) P.push(bar([s * .6, .02, .3], [s * .6, 1.28, .75], .02, () => metal), bar([s * .6, .02, .8], [s * .6, .98, .35], .02, () => metal));
  }
  if (sit) {
    arm(1, [.36, .92, .15], [.3, 1.02, .46]); arm(-1, [-.34, .95, .18], [-.24, 1.18, .45]);
    const wood = [.95, .32, .22], skinD = [.95, .92, .84], drum = (r, h, x, y, z, tilt = 0) => P.push([new T.CylinderGeometry(r, r, h, 24).rotateX(tilt), x, y, z, () => wood], [new T.CylinderGeometry(r * .97, r * .97, h + .015, 24).rotateX(tilt), x, y, z, () => skinD], [new T.TorusGeometry(r, .013, 5, 24).rotateX(Math.PI / 2 + tilt), x, y + h * .48, z, () => metal]);
    P.push([new T.CylinderGeometry(.34, .34, .45, 30).rotateX(Math.PI / 2), 0, .36, 1.0, () => wood], [new T.CylinderGeometry(.325, .325, .46, 30).rotateX(Math.PI / 2), 0, .36, 1.0, () => skinD], [new T.TorusGeometry(.34, .02, 6, 30), 0, .36, 1.225, () => metal]);
    drum(.17, .15, -.32, .72, .5); drum(.16, .2, -.2, .86, .88, .25); drum(.16, .2, .2, .86, .88, .25); drum(.22, .38, .66, .5, .6);
    for (const [x, y, z, r] of [[-.75, .98, .6, .19], [-.6, 1.32, 1.0, .25], [.65, 1.35, .98, .28], [.95, 1.12, .5, .24]]) P.push([new T.ConeGeometry(r, .035, 26, 1, true).rotateZ(x * .15), x, y, z, () => [.95, .68, .25]], bar([x, .02, z], [x, y, z], .012, () => metal, 5));
    P.push(limb([.3, 1.02, .46], [.62, 1.33, .85], .009, () => [.85, .7, .5]), limb([-.24, 1.18, .45], [-.3, 1.4, .85], .009, () => [.85, .7, .5]), cyl(.17, .17, .08, 0, .52, 0, black), cyl(.02, .02, .5, 0, .26, 0, metal));
  }
  return merge(P);
}

/* ---------- Оборудване на сцената ---------- */
function truss(h, w) {
  const P = [], c = () => [.62, .67, .68], q = w / 2;
  for (const [x, z] of [[-q, -q], [q, -q], [q, q], [-q, q]]) P.push(bar([x, 0, z], [x, h, z], .035, c, 6));
  for (let y = 0, i = 0; y < h - .01; y += w, i++) for (const [a, b] of [[[-q, -q], [q, -q]], [[q, -q], [q, q]], [[q, q], [-q, q]], [[-q, q], [-q, -q]]]) {
    P.push(bar([a[0], y, a[1]], [b[0], y, b[1]], .018, c)); const [s, e] = i % 2 ? [a, b] : [b, a]; P.push(bar([s[0], y, s[1]], [e[0], Math.min(h, y + w), e[1]], .018, c));
  }
  return P;
}
export function buildStage({ add, scatter, mat }) {
  const P = [], black = [.045, .055, .065], grey = [.16, .18, .19];
  for (const s of [-1, 1]) {
    const x = s * 14.2, z = .5; // кула с озвучаване
    for (const [g, a, b, c, p] of truss(11, .8)) P.push([g, a + x, b, c + z, p]);
    P.push(box(2.2, .3, 2.2, x, .15, z, grey), bar([x, 10.9, z], [x - s * .2, 10.9, z + 1.7], .05, () => [.6, .65, .66], 6));
    for (let i = 0; i < 9; i++) { const tilt = -.05 + i * i * .0075, g = new T.BoxGeometry(1.25, .44, .62).rotateX(tilt), y = 10.3 - i * .47, zz = z + 1.75 - i * i * .012; P.push([g, x, y, zz, () => black], [new T.BoxGeometry(1.1, .34, .02).rotateX(tilt), x, y - Math.sin(tilt) * .32, zz + .32, () => grey]); }
    for (let i = 0; i < 4; i++) P.push(box(1.2, .75, .9, s * (5 + i * 1.35), .4, 11.6 - i * i * .33 - i * .55, black), [new T.CylinderGeometry(.29, .29, .03, 20).rotateX(Math.PI / 2), s * (5 + i * 1.35), .4, 12.07 - i * i * .33 - i * .55, () => grey]);
    for (let i = 0; i < 6; i++) P.push(box(2, .22 * (i + 1), .32, s * 9.7, .11 * (i + 1), -7.4 - (6 - i) * .32 + 1.6, [.2, .3, .32])); // стълби
  }
  for (const [x, z] of [[-1.1, 7.6], [1.1, 7.6], [-5.6, 5.6], [5.6, 5.6], [-6.6, 1.6], [6.6, 1.6]]) P.push([new T.CylinderGeometry(.28, .28, .75, 3).rotateZ(Math.PI / 2).rotateX(-.35), x, 1.58, z, () => black]);
  for (const [x, z, n] of [[-7.6, -.6, 2], [7.4, -.6, 2], [5.8, -1.7, 1], [-3.6, -2.6, 1]]) for (let i = 0; i < n; i++) P.push(box(.8, .75, .4, x, 1.78 + i * .77, z, [.1, .11, .1]), box(.7, .5, .02, x, 1.72 + i * .77, z + .21, [.3, .26, .2]), box(.7, .1, .02, x, 2.05 + i * .77, z + .21, [.8, .62, .3]));
  for (const [x, z] of [[-3.7, 4.3], [3.7, 4.3], [-5.4, .5]]) P.push(cyl(.17, .19, .03, x, 1.42, z, black), bar([x, 1.42, z], [x, 2.95, z], .014, () => [.7, .7, .7], 6), bar([x, 2.95, z], [x * .97, 3.12, z - .5], .012, () => [.7, .7, .7], 6), limb([x * .97, 3.12, z - .5], [x * .965, 3.13, z - .6], .028, () => black));
  let sx = 1; for (let i = 0; i < 9; i++) { sx = -sx; const x = sx * (1 + i * .75), c = new T.CatmullRomCurve3([v3(x, 1.42, 5 - i * .4), v3(x * .6 + Math.sin(i) * 1.2, 1.42, 3.2), v3(x * 1.2, 1.42, 1), v3(-x * .5, 1.42, -.6), v3(sx * 7, 1.42, -.9)]); P.push([new T.TubeGeometry(c, 30, .022, 4), 0, 0, 0, () => black]); }
  // режисьорски пулт зад предните сектори
  P.push(box(5, .95, .9, 0, 3.1, 29.9, [.12, .16, .17]), box(4.7, .05, .75, 0, 3.6, 29.85, [.3, .33, .34]), box(5.4, .5, .08, 0, 2.95, 29.3, [.75, .28, .22]));
  add(merge(P), mat);
  const knobs = scatter(new T.BoxGeometry(.05, .04, .05), new T.MeshBasicMaterial(), 160, (o, i) => o.position.set(-2.2 + (i % 40) * .113, 3.65, 29.62 + Math.floor(i / 40) * .14));
  const c = new T.Color(); for (let i = 0; i < 160; i++) knobs.setColorAt(i, c.set(['#ff6b57', '#ffc83d', '#43d3c6', '#6b7f80'][(i * 7 + (i >> 3)) % 4]));
  // осветителни тела и предна рампа
  scatter(new T.CylinderGeometry(.09, .12, .09, 10), new T.MeshBasicMaterial({ color: new T.Color(3, 2.1, 1.2) }), 38, (o, i) => { const a = -1.3 + i * 2.6 / 37; o.position.set(Math.sin(a) * 11.25, 1.47, -.5 + Math.cos(a) * 11.25); });
  const head = merge([box(.5, .16, .4, 0, .08, 0, [.08, .09, .1]), box(.07, .5, .2, -.27, .4, 0, [.08, .09, .1]), box(.07, .5, .2, .27, .4, 0, [.08, .09, .1]), cyl(.2, .15, .55, 0, .55, 0, [.1, .11, .12], 16)]);
  scatter(head, mat, 12, (o, i) => { const x = (i - 5.5) / 5.5; o.position.set(x * 13, .9, -7.5 - (1 - x * x) * 3); o.scale.setScalar(1.25); });
  // ламели по челото на сцената и предпазна ограда
  scatter(new T.BoxGeometry(.3, 1.05, .06), new T.MeshLambertMaterial({ color: '#2f6a73', emissive: '#0d3b40' }), 74, (o, i) => { const a = -1.5 + i * 3 / 73; o.position.set(Math.sin(a) * 11.92, .72, -.5 + Math.cos(a) * 11.92); o.rotation.y = a; });
  const fence = [bar([-.68, .05, 0], [-.68, 1.05, 0], .025, null, 6), bar([.68, .05, 0], [.68, 1.05, 0], .025, null, 6), bar([-.68, 1.05, 0], [.68, 1.05, 0], .03, null, 6), bar([-.68, .2, 0], [.68, .2, 0], .02), bar([-.6, .08, -.5], [-.6, .5, 0], .02), bar([.6, .08, -.5], [.6, .5, 0], .02)];
  for (let i = 1; i < 9; i++) fence.push(bar([-.68 + i * .151, .2, 0], [-.68 + i * .151, 1.05, 0], .011));
  scatter(merge(fence), lam('#a9b7b6'), 27, (o, i) => { const a = -1.25 + i * 2.5 / 26; o.position.set(Math.sin(a) * 15, 0, Math.cos(a) * 15); o.rotation.y = a; });
}
/* Стоящи хора: екип и разхождащи се */
export const standing = merge([
  limb([-.09, .85, 0], [-.11, .1, .04], .07, () => [.25, .3, .36]), limb([.09, .85, 0], [.11, .1, -.04], .07, () => [.25, .3, .36]),
  [new T.CylinderGeometry(.19, .15, .58, 10).scale(1, 1, .65), 0, 1.17, 0], limb([-.21, 1.4, 0], [-.27, .95, .04], .05), limb([.21, 1.4, 0], [.27, .95, .04], .05),
  [new T.SphereGeometry(.11, 12, 10).scale(.9, 1.15, 1), 0, 1.65, 0, () => [.75, .5, .38]], [new T.SphereGeometry(.116, 12, 10).scale(.94, 1.1, 1), 0, 1.68, -.015, () => [.12, .08, .06]]]);

/* ---------- Околност ---------- */
const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
export const phoneScreen = () => canvasTex(64, 120, x => { x.fillStyle = '#123640'; x.fillRect(0, 0, 64, 120); for (let i = 0; i < 9; i++) { const a = Math.PI + i * Math.PI / 9; x.fillStyle = i % 2 ? '#ffb347' : '#ffe0a0'; x.beginPath(); x.moveTo(32, 78); x.arc(32, 78, 27, a, a + Math.PI / 9); x.fill(); } x.fillStyle = '#071a20'; x.fillRect(4, 78, 56, 6); x.fillStyle = '#ff5a47'; x.beginPath(); x.arc(32, 107, 5, 0, 7); x.fill(); });
export const BARS = [[-.92, 'БАР'], [-.36, 'СУВЕНИРИ'], [.36, 'БАР'], [.92, 'КАФЕ']];
export function buildPark({ add, scatter, dots, polar, rnd, top, hill, half }) {
  // павилиони на горната алея
  for (const [a, name] of BARS) {
    const g = new T.Group(), P = [box(4.4, 1.05, .5, 0, .52, -1, [.83, .74, .6]), box(4.6, .08, .75, 0, 1.08, -1.05, [.35, .2, .12]), box(4.4, 2.7, .12, 0, 1.35, 1, [.5, .36, .26]), box(.12, 2.7, 2, -2.15, 1.35, 0, [.5, .36, .26]), box(.12, 2.7, 2, 2.15, 1.35, 0, [.5, .36, .26])];
    for (let i = 0; i < 26; i++) P.push(cyl(.035, .05, .26, -1.9 + (i % 13) * .31, 1.62 + (i > 12) * .5, .82, [[.2, .55, .5], [.8, .4, .15], [.75, .7, .5]][i % 3], 7)); P.push(box(4, .04, .28, 0, 1.47, .82, [.7, .5, .3]), box(4, .04, .28, 0, 1.97, .82, [.7, .5, .3]));
    for (let i = 0; i < 9; i++) P.push([new T.BoxGeometry(.52, .05, 3.2).rotateX(-.13), -2.08 + i * .52, 2.85, -.2, () => i % 2 ? [.95, .93, .85] : [.95, .33, .25]]);
    const m = new T.Mesh(merge(P), lam('#fff', { vertexColors: true, emissive: '#2c170b' })); g.add(m);
    const sign = new T.Mesh(new T.PlaneGeometry(2.8, .6), new T.MeshBasicMaterial({ side: T.DoubleSide, map: canvasTex(448, 96, x => { x.fillStyle = '#06252d'; x.fillRect(0, 0, 448, 96); x.fillStyle = '#ffe3b0'; x.font = '800 62px Unbounded,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, 224, 52, 420); }) })); sign.position.set(0, 3.4, -1.6); sign.rotation.y = Math.PI; g.add(sign);
    g.position.copy(polar(69.3, a, top)); g.rotation.y = a; add(g);
  }
  // стълбище, вход и алеи
  scatter(new T.BoxGeometry(5, .5, .62), lam('#b3a48e', { grain: 'rock' }), 70, (o, i) => { const r = 71 + i * .6; o.position.set(0, hill(r) - .02, r); });
  add(new T.LatheGeometry([new T.Vector2(113, .06), new T.Vector2(117.5, .06)], 90, -1.35, 2.7), lam('#a08d72', { grain: 'rock' }));
  const gate = [cyl(.35, .45, 5, -4, 2.5, 113.5, [.9, .85, .74]), cyl(.35, .45, 5, 4, 2.5, 113.5, [.9, .85, .74])];
  for (let i = 0; i < 9; i++) { const a = (i - 4) * .36; gate.push(limb([0, 4.6, 113.5], [Math.sin(a) * 4.1, 4.6 + Math.cos(a) * 3.3, 113.5], .16 + .05 * (i % 2), () => i % 2 ? [1, .42, .34] : [1, .86, .62])); }
  add(merge(gate), lam('#fff', { vertexColors: true, emissive: '#4a2a18' }));
  const lamps = []; for (let i = 0; i < 7; i++) for (const s of [-1, 1]) lamps.push(v3(s * 3.1, hill(73 + i * 6.3), 73 + i * 6.3));
  for (let i = 0; i < 26; i++) { const a = -1.3 + i * 2.6 / 25; if (Math.abs(a) > .06) lamps.push(polar(112.3, a, 0)); }
  scatter(merge([cyl(.05, .08, 3, 0, 1.5, 0), cyl(.2, .05, .2, 0, 3.05, 0)]), lam('#24383d'), lamps.length, (o, i) => o.position.copy(lamps[i]));
  dots(lamps.map(p => p.clone().setY(p.y + 3.3)), 1.7, '#ffc873');
  const cl = new T.Color(), folk = scatter(standing, lam('#fff', { vertexColors: true, flatShading: false }), 110, (o, i) => {
    if (i < 45) o.position.copy(polar(66.8 + rnd() * 1.6, (rnd() * 2 - 1) * half, top)); else if (i < 60) { const r = 72 + rnd() * 40; o.position.set((rnd() - .5) * 4, hill(r) + .24, r); } else o.position.copy(polar(113.4 + rnd() * 3.6, (rnd() * 2 - 1) * 1.2, .06));
    o.rotation.y = rnd() * 6.3;
  });
  for (let i = 0; i < 110; i++) folk.setColorAt(i, cl.set(CLOTH[i % CLOTH.length]));
  // храсти
  scatter(merge([[new T.IcosahedronGeometry(.6, 1).scale(1.2, .8, 1), 0, .3, 0], [new T.IcosahedronGeometry(.45, 1), .55, .25, .2], [new T.IcosahedronGeometry(.4, 1), -.45, .22, .3]]), lam('#4f8f63', { grain: 'leaf' }), 420, (o, i) => {
    const r = i < 160 ? 71.6 + rnd() : i < 300 ? 110.5 + rnd() : 118.5 + rnd() * 1.5; let a = (rnd() * 2 - 1) * half; if (Math.abs(a) < .055) a += .1; o.position.copy(polar(r, a, hill(r))); o.scale.setScalar(.7 + rnd() * .9); o.rotation.y = rnd() * 6;
  });
  // кей с лодки
  const dock = [], plank = [.62, .47, .33]; for (let i = 0; i < 95; i++) dock.push(box(3, .1, .42, 66, -.35, -13 - i * .47, plank.map(q => q * (.75 + rnd() * .45)))); for (let i = 0; i < 10; i++) for (const s of [-1, 1]) dock.push(cyl(.14, .14, 3.2, 66 + s * 1.45, -1.1, -14 - i * 4.8, [.35, .26, .2], 7));
  add(merge(dock), lam('#fff', { vertexColors: true }));
  const boat = merge([[new T.SphereGeometry(1.4, 18, 8, 0, 6.3, Math.PI / 2, Math.PI / 2).scale(.75, .6, 1.9), 0, .55, 0, () => [.92, .93, .88]], box(1.5, .06, 3.8, 0, .5, 0, [.55, .38, .25]), box(1, .6, 1.1, 0, .85, .4, [.95, .9, .8]), box(1.02, .22, .8, 0, .95, .4, [.1, .25, .3]), bar([0, .5, -.5], [0, 5.5, -.5], .04, () => [.8, .75, .65], 6)]);
  scatter(boat, lam('#fff', { vertexColors: true }), 12, (o, i) => { o.position.set(66 + (i % 2 ? 1 : -1) * 3.6, -1.5, -18 - (i >> 1) * 6.4); o.rotation.y = (i % 2 ? 1 : -1) * Math.PI / 2; });
  dots(Array.from({ length: 10 }, (_, i) => v3(66 + (i % 2 ? 1.45 : -1.45), 1, -14 - i * 4.8)), 1.3, '#ffc873');
  // къщи по отсрещния бряг
  const win = canvasTex(64, 64, x => { x.fillStyle = '#24434a'; x.fillRect(0, 0, 64, 64); for (let i = 0; i < 16; i++) { x.fillStyle = [1, 4, 6, 7, 11, 14].includes(i) ? '#ffcf86' : '#16323a'; x.fillRect(5 + (i % 4) * 15, 6 + (i >> 2) * 15, 8, 9); } });
  scatter(new T.BoxGeometry(1, 1, 1).translate(0, .5, 0), new T.MeshBasicMaterial({ map: win, fog: false }), 230, (o, i) => { const s = i % 2 ? 1 : -1, x = 130 + rnd() * 480, k = Math.min(1, x / 600); o.position.set(s * x, k * rnd() * 14 - 2, -322 + k * 110); o.scale.set(7 + rnd() * 10, 5 + rnd() * 9, 6); });
}
