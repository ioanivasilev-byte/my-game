// 3D сцената: места, светлина, подредба, избиране и влачене, камера.
import * as T from '../vendor/three.module.min.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import * as P from './props.js';
import * as L from './layout.js';
import { PALETTES, LINENS } from './data.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
const COLOR = (h) => new T.Color(h);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const MOODS = {
  day: {
    top: '#4f8fcb', mid: '#a8cfe6', hor: '#e4eef0', sun: '#fffdf2', disc: [-.6, .75, .5], cloud: '#ffffff', cloudAmt: .5, stars: 0,
    dir: [-.55, 1, .55], sunI: 3.1, sunC: '#fff1da', env: .62, hemi: [.35, '#dcecff', '#c2a87c'], exp: .92, bulbs: .55, glow: 0, pts: 0,
    waterDeep: '#1f6f8f', waterShal: '#7fd0cb', win: '#eaf4ff', winI: 1.25,
  },
  golden: {
    top: '#6d87b5', mid: '#f0ab8c', hor: '#ffd49b', sun: '#fff3cf', disc: [.1, .115, -1], cloud: '#ffb393', cloudAmt: .62, stars: 0,
    dir: [.32, .5, -1], sunI: 3.6, sunC: '#ffc592', env: .72, hemi: [.55, '#ffd9c0', '#b98a5e'], exp: .95, bulbs: 1.6, glow: .5, pts: 9,
    waterDeep: '#2c5f7c', waterShal: '#7db3ab', win: '#ffc489', winI: 1.5,
  },
  night: {
    top: '#0a1230', mid: '#1c2850', hor: '#4a4a6e', sun: '#f3f1e4', disc: [-.35, .3, -1], cloud: '#39436b', cloudAmt: .35, stars: 1,
    dir: [-.4, .9, -.45], sunI: .85, sunC: '#a9bdf0', env: .75, hemi: [.3, '#5a6aa0', '#6a4a30'], exp: 1.12, bulbs: 3, glow: 1, pts: 34,
    waterDeep: '#0e2440', waterShal: '#2b5568', win: '#22305c', winI: .7,
  },
};

const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}`;
const SKYFN = `
uniform vec3 top,mid,hor,sunC,cloudC,disc;uniform float cloudAmt,stars;
vec3 sky(vec3 d,float detail){float y=max(d.y,0.);vec3 c=mix(hor,mid,smoothstep(0.,.22,y));c=mix(c,top,smoothstep(.14,.75,y));
 float s=max(dot(d,disc),0.);c+=sunC*(pow(s,14.)*.16+pow(s,90.)*.3)*(1.-stars*.75);
 if(detail>.5){c=mix(c,sunC*1.15,smoothstep(.99925,.99955,s));
  vec2 q=d.xz/(d.y+.12);float n=fbm(q*1.15+3.);float k=smoothstep(.5,.82,n*(.72+cloudAmt*.55))*smoothstep(.015,.16,d.y);c=mix(c,mix(cloudC,sunC,pow(s,6.)*.6),k*.72);
  vec2 g=floor(d.xz/(d.y+.35)*150.);float r=h21(g);c+=stars*step(.9965,r)*vec3(.9)*smoothstep(.05,.35,d.y)*(1.-k);}
 return c;}`;

export function createScene(canvas, cb) {
  const small = Math.min(innerWidth, innerHeight) < 700;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  let dpr = Math.min(devicePixelRatio || 1, 2);

  const scene = new T.Scene(), camera = new T.PerspectiveCamera(40, 1, .1, 2600);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: .09, minDistance: 3, maxDistance: 46, maxPolarAngle: 1.5, minPolarAngle: .02, screenSpacePanning: false, rotateSpeed: .7, zoomSpeed: .8 });
  let dirty = true; const touch = () => { dirty = true; };
  controls.addEventListener('change', touch);

  /* ---- материали ---- */
  const solid = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: .78 });
  const leafy = solid.clone(); leafy.roughness = .9;
  leafy.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);'); };
  const glass = new T.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: .3, roughness: .05, metalness: .1, side: T.DoubleSide, depthWrite: false });
  const paper = new T.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: T.FrontSide });
  const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.18, 'rgba(255,255,255,.55)'); g.addColorStop(.5, 'rgba(255,255,255,.14)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
  const blobMat = new T.MeshBasicMaterial({ map: dot, color: '#000', transparent: true, opacity: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const bulbMat = new T.MeshBasicMaterial({ color: '#ffe2ae' });
  const glowMat = new T.PointsMaterial({ map: dot, color: '#ffbf6b', size: .8, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false });
  const flameMat = new T.PointsMaterial({ map: dot, color: '#ffc572', size: .34, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false });

  const loader = new T.TextureLoader(), base = new URL('../img/', import.meta.url).href;
  const tex = (f, rep, srgb = true) => { const t = loader.load(base + f, touch); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = maxAniso; if (srgb) t.colorSpace = T.SRGBColorSpace; return t; };

  /* ---- небе и вода ---- */
  const skyU = { top: { value: COLOR(0) }, mid: { value: COLOR(0) }, hor: { value: COLOR(0) }, sunC: { value: COLOR(0) }, cloudC: { value: COLOR(0) }, disc: { value: V(0, 1, 0) }, cloudAmt: { value: 0 }, stars: { value: 0 } };
  const dome = new T.Mesh(new T.SphereGeometry(2000, 48, 24), new T.ShaderMaterial({
    uniforms: skyU, side: T.BackSide, depthWrite: false, toneMapped: false, fog: false,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;${NOISE}${SKYFN}void main(){gl_FragColor=vec4(sky(normalize(d),1.),1.);\n#include <colorspace_fragment>\n}`,
  })); dome.renderOrder = -10; dome.frustumCulled = false; scene.add(dome);

  const waterU = { ...skyU, time: { value: 0 }, deep: { value: COLOR(0) }, shal: { value: COLOR(0) }, dirL: { value: V(0, 1, 0) } };
  const water = () => { const m = new T.Mesh(new T.PlaneGeometry(3600, 1800).rotateX(-Math.PI / 2).translate(0, 0, -900 - 16), new T.ShaderMaterial({
    uniforms: waterU, transparent: true, toneMapped: false,
    vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
    fragmentShader: `varying vec3 w;uniform float time;uniform vec3 deep,shal,dirL;${NOISE}${SKYFN}
    void main(){vec3 v=normalize(cameraPosition-w);float dist=length(cameraPosition-w);
     float off=-17.6-w.z+sin(w.x*.16+time*.25)*.7+sin(w.x*.43-time*.31)*.35+sin(time*.55)*.55;
     float fade=exp(-dist*.012);vec2 p=w.xz;
     float e=.12;vec2 a=vec2(p.x*.32,p.y*.75);
     #define H(q) (vn((q)+vec2(time*.22,time*.5))*.65+vn((q)*2.7-vec2(time*.4,-time*.45))*.3+vn((q)*6.5+time*.6)*.12)
     float h0=H(a);vec3 n=normalize(vec3((h0-H(a+vec2(e,0.)))*(.25+fade*1.0),1.,(h0-H(a+vec2(0.,e)))*(.35+fade*1.5)));
     float F=.03+.97*pow(1.-max(dot(n,v),0.),5.);vec3 r=reflect(-v,n);r.y=abs(r.y)+.015;
     vec3 body=mix(shal,deep,smoothstep(0.,26.,off));vec3 c=mix(body,sky(normalize(r),0.),clamp(F,0.,.85));
     vec3 hv=normalize(v+disc);float sp=pow(max(dot(n,hv),0.),260.);c+=sunC*sp*(1.6-stars*.9);
     float sw=off*.55-time*.35;float line=smoothstep(.80,.98,sin(sw+vn(vec2(p.x*.25,off*.2))*2.6))*exp(-off*.11)*smoothstep(1.5,4.,off);
     float lace=fbm(p*vec2(1.5,2.6)+time*.12);float foam=smoothstep(1.7,.1,off)*smoothstep(.28,.6,lace+.18)+line*smoothstep(.38,.62,lace);
     vec3 fc=mix(vec3(.96),hor,.35)*(1.-stars*.62);c=mix(c,fc,clamp(foam,0.,.92));
     c=mix(c,hor,smoothstep(300.,1700.,dist)*.85);
     gl_FragColor=vec4(c,clamp(smoothstep(-.1,3.8,off)*.93+foam,0.,1.)*step(0.,off));
     #include <colorspace_fragment>
    }` })); m.position.y = -.02; m.renderOrder = 1; return m; };

  /* ---- светлини ---- */
  const sun = new T.DirectionalLight('#fff', 3); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 2048 : 3072);
  Object.assign(sun.shadow.camera, { left: -25, right: 25, top: 25, bottom: -25, near: 1, far: 110 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; sun.shadow.radius = 3;
  scene.add(sun, sun.target); sun.target.position.set(0, 0, -2);
  const hemi = new T.HemisphereLight(); scene.add(hemi);
  const lamps = [[-7.5, -9], [7.5, -9], [-9, 0], [9, 0], [-7, 8], [7, 8]].map(([x, z]) => { const l = new T.PointLight('#ffb765', 0, 17, 1.7); l.position.set(x, 3.4, z); scene.add(l); return l; });
  const altarLamp = new T.PointLight('#ffd09a', 0, 11, 1.7); altarLamp.position.set(0, 2.9, -11.6); scene.add(altarLamp);

  /* ---- околна светлина за отраженията ---- */
  const pmrem = new T.PMREMGenerator(renderer), envs = {};
  function envFor(light, hall) {
    const k = light + (hall ? 'h' : ''); if (envs[k]) return envs[k];
    const s = new T.Scene();
    if (hall) {
      const m = MOODS[light], room = new T.Mesh(new T.BoxGeometry(20, 10, 20), new T.MeshBasicMaterial({ color: COLOR(light === 'night' ? '#4d3a2a' : '#b9a78d'), side: T.BackSide })); s.add(room);
      for (const x of [-9.9, 9.9]) for (const z of [-6, 0, 6]) { const w = new T.Mesh(new T.PlaneGeometry(3, 6), new T.MeshBasicMaterial({ color: COLOR(m.win).multiplyScalar(light === 'night' ? .5 : 3), side: T.DoubleSide })); w.position.set(x, 0, z); w.rotation.y = Math.PI / 2; s.add(w); }
      const c = new T.Mesh(new T.PlaneGeometry(7, 7), new T.MeshBasicMaterial({ color: COLOR('#ffc988').multiplyScalar(light === 'night' ? 3 : 1.4), side: T.DoubleSide })); c.rotation.x = Math.PI / 2; c.position.y = 4.9; s.add(c);
    } else {
      s.add(new T.Mesh(dome.geometry, dome.material));
      const g = new T.Mesh(new T.CircleGeometry(1900, 24).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: COLOR(light === 'night' ? '#1a1712' : light === 'golden' ? '#8f6c4a' : '#a2957c') })); g.position.y = -20; s.add(g);
    }
    return envs[k] = pmrem.fromScene(s, .02, 1, 3000).texture;
  }

  /* ---- места ---- */
  const venues = {};
  const inst = (geo, mat, list, cast = true) => { const m = new T.InstancedMesh(geo, mat, list.length), o = new T.Object3D(); list.forEach(([x, y, z, ry = 0, s = 1, sy = s], i) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(s, sy, s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; return m; };
  const ground = (map, nrm, rep, fn, ns = 1) => {
    const g = new T.PlaneGeometry(420, 420, 140, 140).rotateX(-Math.PI / 2), p = g.attributes.position, c = [];
    for (let i = 0; i < p.count; i++) { let x = p.getX(i), z = p.getZ(i); const k = (v) => Math.sign(v) * (Math.abs(v) / 210) ** 1.7 * 210; x = k(x); z = k(z); const [y, s] = fn(x, z); p.setXYZ(i, x, y, z); g.attributes.uv.setXY(i, x / 10, -z / 10); c.push(s, s, s); }
    g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.computeVertexNormals();
    const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: map === 'grass.jpg' ? '#e4d9b8' : '#ffffff', map: tex(map, rep), normalMap: nrm ? tex(nrm, rep, false) : null, normalScale: new T.Vector2(ns, ns), roughness: .96, vertexColors: true })); m.receiveShadow = true; return m;
  };
  const wob = (x, z) => .93 + .07 * Math.sin(x * .21 + Math.sin(z * .17) * 2) * Math.cos(z * .19 + Math.sin(x * .11));
  const ridge = (R, h, seed, color, a0 = 0, a1 = Math.PI * 2, sharp = 1, snow = 0) => {
    const n = 420, pos = [], col = [], ix = [], c = COLOR(color), w = COLOR('#f4f6f8');
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; let y = 0; [3, 5, 8, 14, 23].forEach((f, o) => { const w = Math.sin(a * f / 2 * (f % 2 ? 2 : 1) + seed * (o + 1) * 1.7); y += (sharp > 1 ? (1 - Math.abs(w)) ** 1.25 * 1.25 : .5 + .5 * w) / (o + 1.4); }); y = h * (.2 + y * .5) * Math.min(1, Math.min(i, n - i) / 14 + (a1 - a0 > 6 ? 1 : 0));
      const x = Math.sin(a) * R, z = -Math.cos(a) * R; pos.push(x, -2, z, x * 1.05, y * .6, z * 1.05, x * 1.1, y, z * 1.1); const k = snow && y > h * snow ? w : c; col.push(c.r, c.g, c.b, c.r * .92, c.g * .92, c.b * .92, k.r, k.g, k.b);
      if (i < n) for (let q = 0; q < 2; q++) { const b = i * 3 + q; ix.push(b, b + 1, b + 3, b + 1, b + 4, b + 3); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals();
    return new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 1 }));
  };
  const rand = P.rng(77);
  const scatter = (n, r0, r1, ok, s0, s1) => { const o = []; let t = 0; while (o.length < n && t++ < n * 40) { const a = rand() * 6.283, d = r0 + (r1 - r0) * Math.sqrt(rand()), x = Math.sin(a) * d, z = -Math.cos(a) * d; if (ok(x, z)) o.push([x, 0, z, rand() * 6.28, s0 + rand() * (s1 - s0)]); } return o; };
  const grassTufts = () => { const m = inst(P.tuft(4), leafy, scatter(small ? 7000 : 14000, 0, 34, (x, z) => z > -34 && !(Math.abs(x) < 1.05 && z < 14) && !(Math.abs(x) < 3.1 && z > -5.8 && z < .6), .7, 1.5), false); return m; };

  const make = {
    beach() {
      const g = new T.Group();
      g.add(ground('sand.jpg', 'sand_n.jpg', 1.25, (x, z) => { const d = Math.max(0, -15.8 - z), far = Math.max(0, Math.hypot(x, z) - 26); return [-Math.min(6, d * .07 + d * d * .004) + (z > -10 ? Math.min(2.2, far * .03) * (Math.sin(x * .2) * .3 + .7) : 0), wob(x, z) * (z < -16.2 ? .74 : 1)]; }, 1.1), water());
      const spots = [[-14.6, -15.9, 1.2, 1], [15.4, -15.7, 3.9, .92], [-17.4, -14.8, 4.4, .78], [18.3, -14.6, .6, 1.05], [-20.5, -12, .3, 1], [-23, -7, 2, 1.1], [-19.8, -1.5, 1, .85], [-25, 3, 4, 1.15], [-22, 10, .8, 1], [20.5, -12.6, 2.6, 1.05], [23.5, -8, 1.2, .9], [19.9, -3, 3.4, 1], [25, 2, .2, 1.1], [21.5, 9, 4, .9], [-29, -13, 5, 1.2], [30, -14, 2, 1.2], [-31, 0, 1, 1], [32, -2, 3, 1.1]];
      [1, 2, 3].forEach((s, k) => g.add(inst(P.palm(s), leafy, spots.filter((_, i) => i % 3 === k).map(([x, z, r, q]) => [x, -.05, z, r, q]))));
      g.add(inst(P.rock(2), solid, [[-29, -.4, -22, 0, 1.7], [-33, -.6, -25, 2, 2.7], [-37, -.5, -21, 1, 3], [31, -.5, -23, 4, 2.2], [35, -.5, -20, 2, 3.2], [40, -.6, -26, 1, 3.6], [-25.5, -.3, -20, 3, .7], [27, -.3, -20.5, 3, .8]]));
      g.add(ridge(620, 46, 2, '#7d8f86', -1.75, -.62), ridge(700, 38, 5, '#8697a0', .72, 1.8)); g.userData.water = true; return g;
    },
    vineyard() {
      const g = new T.Group(), up = (x, z) => { const d = Math.max(0, Math.hypot(x, z + 2) - 30); return Math.min(7, d * d * .0004 + d * .035); };
      g.add(ground('grass.jpg', 'grass_n.jpg', .9, (x, z) => [up(x, z), wob(x, z) * 1.02], .8), grassTufts());
      const rows = []; for (let i = 0; i < 15; i++) { const z = -26 - i * 3.1; for (const x of [-46, -15.5, 15.5, 46]) rows.push([x, up(x, z) - .1, z, 0, 1]); }
      for (let i = 0; i < 7; i++) for (const s of [-1, 1]) for (const z of [-6, 26]) rows.push([s * (27 + i * 3.1), up(s * (27 + i * 3.1), z) - .1, z, Math.PI / 2, 1]);
      g.add(inst(P.vineRow(29, 3), leafy, rows));
      g.add(inst(P.cypress(2), leafy, [[-22.5, 0, -19, 0, 1.15], [-20, 0, -21.2, 2, .95], [22.5, 0, -19, 1, 1.1], [20, 0, -21.4, 4, 1], [-23, 0, -4, 1, 1], [23, 0, -4, 3, 1.1], [-23, 0, 6, 2, 1.1], [23, 0, 6, 5, .95], [-23, 0, 16, 2, 1], [23, 0, 16, 5, 1.05], [-34, 2, -72, 1, 1.7], [-30, 2, -75, 1, 1.5], [9, 2, -72, 1, 1.5], [45, 2, -74, 1, 1.6]]));
      g.add(inst(P.tree(6), leafy, [[-27, 0, -15, 0, 1.15], [28, 0, -13, 2, 1.2], [-52, 3, -76, 1, 2], [64, 3, -72, 3, 2.1], [-4, 3, -92, 2, 1.7], [-12, 3, -95, 1, 1.5]]));
      // каменната къща на хълма
      const h = new P.Builder(), w = '#e6d7bb', rf = '#a8593c'; const bx = (a, b, c, x, y, z, k) => h.box(a, b, c, x, y, z, k);
      bx(20, 6.4, 8, 0, 3.2, 0, w); bx(6, 9.6, 6.4, -11.5, 4.8, .6, '#dccba9'); for (const [x, y, W, D, H] of [[0, 6.4, 21, 9, 2.4], [-11.5, 9.6, 7, 7.4, 1.9]]) h.add(new T.ConeGeometry(.7072, 1, 4, 1).rotateY(Math.PI / 4), rf, new T.Matrix4().compose(V(x, y + H / 2, x ? .6 : 0), new T.Quaternion(), V(W, H, D)));
      for (let i = 0; i < 7; i++) for (const y of [1.7, 4.7]) { bx(1, 1.6, .1, -7 + i * 2.6, y, 4.03, '#5b4c3c'); bx(.4, 1.6, .12, -7.7 + i * 2.6, y, 4.06, '#6f8268'); bx(.4, 1.6, .12, -6.3 + i * 2.6, y, 4.06, '#6f8268'); }
      const house = new T.Mesh(h.geo(), solid); house.position.set(27, up(27, -74) - .4, -76); house.rotation.y = -.28; house.scale.setScalar(1.15); g.add(house);
      g.add(ridge(300, 20, 3, '#7f9468'), ridge(480, 38, 7, '#81998c'), ridge(800, 78, 4, '#93a7b5', 0, Math.PI * 2, 1.3)); return g;
    },
    mountain() {
      const g = new T.Group(), up = (x, z) => { const d = Math.max(0, Math.hypot(x, z + 2) - 27); return Math.min(10, d * d * .0007 + d * .04); };
      g.add(ground('grass.jpg', 'grass_n.jpg', .9, (x, z) => [up(x, z), wob(x, z) * 1.12], .8), grassTufts());
      const ok = (x, z) => !(Math.abs(x) < 15 + Math.max(0, -z - 20) * .35 && z < 0 && Math.hypot(x, z) < 62) && !(z > 16 && Math.abs(x) < 16);
      for (const [i, c] of ['#fdfdf4', '#f3cf5b', '#b48ad8'].entries()) { const b = new P.Builder(); b.cyl(.004, .005, .22, 0, .11, 0, '#5d7a3a', 3); b.add(new T.SphereGeometry(.035, 6, 4), c, new T.Matrix4().compose(V(0, .23, 0), new T.Quaternion(), V(1, .5, 1)));
        g.add(inst(b.geo(), leafy, scatter(700, 17, 46, (x, z) => (Math.abs(x) > 18 || z < -17.5) && Math.sin(x * .5 + i) + Math.cos(z * .4 + i * 2) > -.3, .8, 1.7).map((a) => [a[0], up(a[0], a[2]), a[2], a[3], a[4]]), false)); }
      const t = scatter(small ? 190 : 260, 25, 84, ok, .8, 1.7).map((a) => [a[0], up(a[0], a[2]) - .2, a[2], a[3], a[4]]);
      g.add(inst(P.pine(2), leafy, t.filter((_, i) => i % 2)), inst(P.pine(9), leafy, t.filter((_, i) => !(i % 2))));
      g.add(inst(P.rock(5), solid, scatter(16, 22, 34, (x, z) => Math.abs(x) > 19.5, .3, .9).map((a) => [a[0], up(a[0], a[2]) - .05, a[2], a[3], a[4]])));
      g.add(ridge(230, 24, 3, '#48684a'), ridge(430, 62, 6, '#5f7c78', 0, Math.PI * 2, 1.2), ridge(760, 170, 4, '#7f93a6', 0, Math.PI * 2, 1.6, .62)); return g;
    },
    hall() {
      const g = new T.Group(), h = P.hall(); const walls = new T.Mesh(h.solid, paper); walls.receiveShadow = true; g.add(walls);
      const f = new T.Mesh(new T.PlaneGeometry(h.W * 2, h.Z1 - h.Z0).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: tex('marble.jpg', 1), roughness: .22, metalness: .02 })); f.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? 7 : 8); }); f.position.z = (h.Z0 + h.Z1) / 2; f.receiveShadow = true; g.add(f);
      const wm = new T.MeshBasicMaterial({ toneMapped: false, fog: false }), sh = new T.Shape(); sh.moveTo(-1.15, .7); sh.lineTo(1.15, .7); sh.lineTo(1.15, 5.4); sh.absarc(0, 5.4, 1.15, 0, Math.PI, false); const wg = new T.ShapeGeometry(sh, 20);
      h.win.forEach(([x, z, r]) => { const m = new T.Mesh(wg, wm); m.position.set(x - Math.sin(r) * .1, 0, z - Math.cos(r) * .1); m.rotation.y = r; g.add(m); }); g.userData.win = wm;
      const c = P.chandelier(), at = [[-8, -8.5], [8, -8.5], [0, -2.6], [-8, 5], [8, 5]]; g.add(inst(c.geo, solid, at.map(([x, z]) => [x, 5.9, z, 0, x ? 1.25 : 1.6]), false));
      const pts = []; for (const [x, z] of at) for (const s of c.sp) { const k = x ? 1.25 : 1.6; pts.push(x + s[0] * k, 5.9 + s[1] * k, z + s[2] * k); }
      const gl = new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pts, 3)), flameMat.clone()); gl.material.size = .5; g.add(gl); g.userData.glow = gl; g.userData.hall = true; return g;
    },
  };

  /* ---- подвижна подредба ---- */
  const world = new T.Group(); scene.add(world);
  const MAXT = 40, MAXS = 300, o3 = new T.Object3D();
  const mk = (n, mat, cast = true) => { const m = new T.InstancedMesh(new T.BufferGeometry(), mat, n); m.count = 0; m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true; world.add(m); return m; };
  const I = { chair: mk(MAXS, solid), cloth: mk(MAXT, solid), center: mk(MAXT, solid), setting: mk(MAXS, solid, false), glasses: mk(MAXS, glass, false), blob: mk(MAXS + MAXT, blobMat, false), bunch: mk(60, solid), vase: mk(6, solid), hurri: mk(80, solid, false), hglass: mk(80, glass, false), pole: mk(12, solid), lantern: mk(30, solid, false), bulb: mk(1600, bulbMat, false) };
  I.blob.geometry = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); I.blob.receiveShadow = false; I.glasses.renderOrder = I.hglass.renderOrder = 3;
  I.hurri.geometry = P.hurricane(); I.hglass.geometry = P.hurricaneGlass(); I.pole.geometry = P.pole(); I.lantern.geometry = P.lantern(); I.bulb.geometry = new T.SphereGeometry(.042, 8, 6);
  const wire = new T.Mesh(new T.BufferGeometry(), solid); wire.frustumCulled = false; world.add(wire);
  const glow = new T.Points(new T.BufferGeometry(), glowMat), flames = new T.Points(new T.BufferGeometry(), flameMat); glow.frustumCulled = flames.frustumCulled = false; glow.renderOrder = flames.renderOrder = 5; world.add(glow, flames);
  const runner = new T.Mesh(new T.PlaneGeometry(1.9, 1, 1, 1).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#f8f1e4', roughness: .95 })); runner.receiveShadow = true; world.add(runner);
  const ring = new T.Mesh(new T.RingGeometry(.94, 1, 72).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ffe0a0', transparent: true, opacity: .95, depthTest: false, toneMapped: false })); ring.renderOrder = 9; ring.visible = false; scene.add(ring);
  const altarMesh = new T.Mesh(new T.BufferGeometry(), solid); altarMesh.position.set(L.ALTAR.x, 0, L.ALTAR.z); altarMesh.castShadow = altarMesh.receiveShadow = true; world.add(altarMesh);
  let itemGroup = {}, parquet;

  const cache = new Map(), memo = (k, f) => { if (!cache.has(k)) { if (cache.size > 90) cache.clear(); cache.set(k, f()); } return cache.get(k); };
  const put = (m, i, x, y, z, r, s = 1, sy = s) => { o3.position.set(x, y, z); o3.rotation.set(0, r, 0); o3.scale.set(s, sy, s); o3.updateMatrix(); m.setMatrixAt(i, o3.matrix); };
  const done = (m, n) => { m.count = n; m.instanceMatrix.needsUpdate = true; };

  let S, tables = [], things = [], sel = null, pop = 1;
  const ease = (t) => { t = Math.min(1, Math.max(0, t)); return t <= 0 ? .0001 : 1 + 1.6 * (t - 1) ** 3 + .6 * (t - 1) ** 2; };

  function place() {
    const rec = S.mode === 'reception', on = (k) => !S.on || S.on[k]; let c = 0, st = 0, b = 0; const fl = [];
    const grow = (z, x) => ease(pop * 2.1 - ((z + 13) / 27 * .75 + Math.abs(x) / 18 * .35));
    if (rec) {
      const cnt = L.seatCounts(S, tables.length), foot = L.tableFoot(S);
      tables.forEach((t, i) => {
        const k = grow(t.z, t.x), cs = Math.cos(t.r), sn = Math.sin(t.r), at = (x, z) => [t.x + (x * cs + z * sn) * k, t.z + (-x * sn + z * cs) * k];
        put(I.cloth, i, t.x, 0, t.z, t.r, k); put(I.center, i, t.x, 0, t.z, t.r, k);
        o3.position.set(t.x, .012, t.z); o3.rotation.set(0, t.r, 0); o3.scale.set(foot.hx * 2.7 * k, 1, foot.hz * 2.7 * k); o3.updateMatrix(); I.blob.setMatrixAt(b++, o3.matrix);
        for (const s of L.seatsAround(S, cnt[i])) { const [x, z] = at(s.x, s.z); put(I.chair, c++, x, 0, z, s.r + t.r, k); const d = S.table === 'round' ? .8 : .78, [px, pz] = at(s.x + Math.sin(s.r) * (S.table === 'round' ? .16 : .17), s.z + Math.cos(s.r) * (S.table === 'round' ? .16 : .17)); put(I.setting, st, px, 0, pz, s.r + t.r, k); put(I.glasses, st++, px, 0, pz, s.r + t.r, k); }
        for (const f of P.candleSpots[S.center]) { const [x, z] = at(f[0], f[2]); fl.push(x, f[1] * k, z); }
      });
      const n = on('tables') ? tables.length : 0; done(I.cloth, n); done(I.center, on('center') ? n : 0); if (!n) st = b = 0; if (!n || !on('center')) fl.length = 0;
    } else {
      for (const s of L.ceremonySeats(S.guests)) { const k = grow(s.z, s.x); put(I.chair, c, s.x, 0, s.z, s.r, k); c++; }
      for (const s of L.ceremonySeats(S.guests)) { o3.position.set(s.x, .012, s.z); o3.rotation.set(0, 0, 0); o3.scale.set(1, 1, 1); o3.updateMatrix(); I.blob.setMatrixAt(b++, o3.matrix); }
      done(I.cloth, 0); done(I.center, 0);
    }
    if (!rec && !on('chair')) b = 0; done(I.chair, on('chair') ? c : 0); done(I.setting, st); done(I.glasses, st); done(I.blob, b);
    // пътека
    const rows = L.ceremonyRows(S.guests), z1 = rec ? -11 : -9.2 + rows * 1.05 + .6, z0 = -12.1; let n = 0, hn = 0;
    runner.visible = !rec && !!on('flowers'); runner.scale.z = z1 - z0; runner.position.set(0, S.venue === 'mountain' || S.venue === 'vineyard' ? .05 : .02, (z0 + z1) / 2);
    if (!rec && on('flowers')) for (let z = z0 + .5; z < z1; z += 1.05) for (const s of [-1, 1]) { put(I.bunch, n++, s * 1.1, 0, z, z * 3 + s); if (hn < 78) { for (const [dx, dz, q] of [[.06, .46, 1], [.2, .6, .7]]) { if (hn > 78) break; put(I.hurri, hn, s * (1.05 + dx), 0, z + dz, 0, q); put(I.hglass, hn++, s * (1.05 + dx), 0, z + dz, 0, q); fl.push(s * (1.05 + dx), .23 * q, z + dz); } } }
    done(I.bunch, n); done(I.hurri, hn); done(I.hglass, hn);
    if (!rec) { put(I.vase, 0, -1.9, 0, z1 + .5, 0, 1.1); put(I.vase, 1, 1.9, 0, z1 + .5, 1, 1.1); } done(I.vase, rec || !on('flowers') ? 0 : 2);
    flames.geometry.dispose(); flames.geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(fl, 3));
    for (const it of things) { const g = itemGroup[it.id]; if (g) { g.visible = rec; g.position.set(it.x, 0, it.z); g.rotation.y = it.r; g.scale.setScalar(it.type === 'dance' ? 1 : grow(it.z, it.x)); } }
    markSel(); renderer.shadowMap.needsUpdate = true; dirty = true;
  }

  function lightsLayout() {
    const out = venues[S.venue].userData.hall || S.light === 'day', rec = S.mode === 'reception'; I.pole.visible = I.lantern.visible = I.bulb.visible = wire.visible = glow.visible = !out; if (out) return;
    const Y = 4.2, zs = [-10.6, -1, 8.6], ps = [], sp = [], X = rec ? [3.65, 16.6] : [8.2];
    for (const s of [-1, 1]) for (const x of X) zs.forEach((z, i) => { if (!(rec && x < 5 && i === 2)) ps.push([s * x, z]); });
    const a = (x, z) => [x, Y, z];
    for (const s of [-1, 1]) {
      for (const x of X) for (let i = 0; i < 2; i++) if (!(rec && x < 5 && i === 1)) sp.push([a(s * x, zs[i]), a(s * x, zs[i + 1]), .75]);
      if (rec) zs.forEach((z, i) => { if (i < 2) sp.push([a(s * X[0], z), a(s * X[1], z), .95]); if (i < 2) sp.push([a(s * X[0], z), a(s * X[1], zs[i + 1]), 1.05]); });
    }
    if (rec) zs.slice(0, 2).forEach((z) => sp.push([a(-X[0], z), a(X[0], z), .4]));
    ps.forEach(([x, z], i) => put(I.pole, i, x, 0, z, 0)); done(I.pole, ps.length);
    const w = P.wires(sp); wire.geometry.dispose(); wire.geometry = w.geo;
    w.bulbs.forEach((p, i) => put(I.bulb, i, ...p, 0)); done(I.bulb, w.bulbs.length); w.hang.forEach((p, i) => put(I.lantern, i, p[0], p[1] - .3, p[2], i)); done(I.lantern, w.hang.length);
    const g = [...w.bulbs, ...w.hang.flatMap((p) => [[p[0], p[1] - .55, p[2]], [p[0], p[1] - .55, p[2]], [p[0], p[1] - .5, p[2]]])].flat();
    glow.geometry.dispose(); glow.geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(g, 3));
  }

  function mood() {
    const m = MOODS[S.light], g = venues[S.venue], hall = !!g.userData.hall;
    for (const k of ['top', 'mid', 'hor']) skyU[k].value.set(m[k]); skyU.sunC.value.set(m.sun); skyU.cloudC.value.set(m.cloud); skyU.disc.value.set(...m.disc).normalize(); skyU.cloudAmt.value = m.cloudAmt; skyU.stars.value = m.stars;
    waterU.deep.value.set(m.waterDeep); waterU.shal.value.set(m.waterShal);
    scene.fog = hall ? null : new T.FogExp2(m.hor, S.venue === 'beach' ? .0011 : .0021); dome.visible = !hall; scene.background = hall ? COLOR(S.light === 'night' ? '#15110f' : '#2a2420') : null;
    scene.environment = envFor(S.light, hall); scene.environmentIntensity = hall ? { day: .62, golden: .6, night: .55 }[S.light] : m.env;
    sun.color.set(hall && S.light === 'day' ? '#fff6e8' : m.sunC); sun.intensity = hall ? { day: 1.9, golden: 2.3, night: .7 }[S.light] : m.sunI;
    const d = hall ? V(-.75, 1, .35) : V(...m.dir); if (hall && S.light === 'night') { d.set(.1, 1, .1); sun.color.set('#ffcf97'); } sun.position.copy(sun.target.position).addScaledVector(d.normalize(), 52);
    hemi.intensity = m.hemi[0] * (hall ? .8 : 1); hemi.color.set(m.hemi[1]); hemi.groundColor.set(m.hemi[2]); if (hall) hemi.color.set('#ffe9d0');
    renderer.toneMappingExposure = m.exp * (S.light === 'golden' && !hall && S.venue !== 'beach' ? 1.22 : 1); bulbMat.color.set('#ffdfa8').multiplyScalar(m.bulbs); glowMat.opacity = m.glow * .8; glow.visible = !hall && m.glow > 0 && S.light !== 'day'; flameMat.opacity = .35 + m.glow * .65;
    lamps.forEach((l) => { l.intensity = m.pts * (hall ? .5 : 1); l.position.y = hall ? 5 : 3.4; }); altarLamp.intensity = m.pts * .9;
    if (hall) { g.userData.win.color.set(m.win).multiplyScalar(m.winI > 1.2 ? 1 : m.winI); g.userData.glow.material.opacity = .4 + m.glow * .6; }
    renderer.shadowMap.needsUpdate = true; dirty = true;
  }

  let prev = {};
  function apply(state, tbl, opt = {}) {
    S = state; tables = tbl; things = L.itemsFor(S).filter((t) => t.type !== 'couple' || !S.on || S.on.tables); altarMesh.visible = !S.on || !!S.on.altar;
    const pal = PALETTES[S.palette], lin = LINENS[S.linen].hex, len = L.tableLength(S), key = `${S.palette}|${S.linen}`, ch = (k, v) => { const c = prev[k] !== v; prev[k] = v; return c; };
    if (ch('venue', S.venue)) { for (const k in venues) venues[k].visible = false; if (!venues[S.venue]) { venues[S.venue] = make[S.venue](); scene.add(venues[S.venue]); } venues[S.venue].visible = true; prev.light = null; prev.poles = null; controls.maxDistance = S.venue === 'hall' ? 34 : 46; }
    if (ch('poles', S.mode + (S.light === 'day'))) lightsLayout();
    if (ch('light', S.light)) mood();
    I.chair.geometry = memo('ch' + S.chair, () => P.chair(S.chair));
    I.cloth.geometry = memo(`cl${S.table}${S.size}${S.linen}`, () => P.cloth(S.table, S.size, len, lin));
    if (ch('center', `${S.center}${S.palette}${S.table}${S.size}`)) I.center.geometry = P.centerpiece(S.center, pal, S.table, len);
    I.setting.geometry = memo('se' + S.palette, () => P.setting(pal.c[2])); I.glasses.geometry = memo('gl', P.glasses);
    I.bunch.geometry = memo('bu' + S.palette, () => P.aisleBunch(pal)); I.vase.geometry = memo('va' + S.palette, () => P.bigVase(pal));
    altarMesh.geometry = memo('al' + S.altar + S.palette, () => P.altar(S.altar, pal));
    const ids = new Set(things.map((t) => t.id));
    for (const id in itemGroup) if (!ids.has(id) || itemGroup[id].userData.key !== key) { world.remove(itemGroup[id]); delete itemGroup[id]; }
    for (const t of things) if (!itemGroup[t.id]) {
      const d = memo('it' + t.type + key, () => P.items[t.type](pal, lin)), g = new T.Group(), m = new T.Mesh(d.solid, solid); m.castShadow = m.receiveShadow = true; g.add(m); g.userData.key = key;
      if (d.glass) { const q = new T.Mesh(d.glass, glass); q.renderOrder = 3; g.add(q); }
      if (d.floor) { parquet ||= new T.MeshStandardMaterial({ map: tex('parquet.jpg', 2.4), roughness: .55 }); const f = new T.Mesh(new T.PlaneGeometry(d.floor, d.floor).rotateX(-Math.PI / 2), parquet); f.position.y = .066; f.receiveShadow = true; g.add(f); }
      itemGroup[t.id] = g; world.add(g);
    }
    if (sel && !find(sel)) select(null);
    if (opt.pop && !calm) { pop = 0; } else if (pop >= 1) place(); else place();
  }

  /* ---- избиране и влачене ---- */
  const find = (id) => id?.startsWith('table:') ? tables[+id.slice(6)] : things.find((t) => t.id === id);
  const footOf = (id) => id.startsWith('table:') ? L.tableFoot(S) : L.ITEM_FOOT[id.replace(/\d+$/, '')];
  const inside = (t, f, x, z, pad = 0) => { const dx = x - t.x, dz = z - t.z, c = Math.cos(t.r), s = Math.sin(t.r), lx = dx * c - dz * s, lz = dx * s + dz * c; return f.round ? Math.hypot(lx, lz) < f.hx + pad : Math.abs(lx) < f.hx + pad && Math.abs(lz) < f.hz + pad; };
  const HGT = { dj: 1.4, speaker: 2.1, bar: 2.6, cake: 1.5, tower: 1.4, photo: 2.5, lounge: .9, couple: 1, dance: .08, band: 2.4, letters: 1.4, sparks: 1.2, coffee: 2.2, icecream: 2.2, grill: 2.3, booth: 1.5, balloons: 2.6, welcome: 1.8, gifts: 1.2, kids: 1.6, swing: 2.4, firepit: .7, car: 1.5, castle: 2.6, screen: 2.9, popcorn: 2.2, hightop: 1.3, olive: 2.2, buffet: 1.2, piano: 1.5, lectern: 1.3, heater: 2.2, parasol: 2.5 };
  const rc = new T.Raycaster(), nd = new T.Vector2();
  const ray = (e) => { const r = canvas.getBoundingClientRect(); nd.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); rc.setFromCamera(nd, camera); return rc.ray; };
  const atY = (r, y) => { const t = (y - r.origin.y) / r.direction.y; return t > 0 ? r.at(t, V()) : null; };
  function hit(e) {
    if (!S || S.mode !== 'reception') return null; const r = ray(e); if (r.direction.y > -.01) return null;
    for (let y = 2.6; y >= 0; y -= .1) { const p = atY(r, y); if (!p) continue;
      for (const t of things) if (y <= HGT[t.type] + .01 && inside(t, t.f, p.x, p.z)) return t.id;
      if (y <= 1.05 && (!S.on || S.on.tables)) for (let i = 0; i < tables.length; i++) if (inside(tables[i], L.tableFoot(S), p.x, p.z, -.08)) return 'table:' + i; }
    return null;
  }
  function bad(id) { const me = find(id); if (!me) return false; const a = { ...me, f: footOf(id) };
    return (!S.on || S.on.tables) && tables.some((t, i) => 'table:' + i !== id && L.hits(a, { ...t, f: L.tableFoot(S) })) || things.some((t) => t.id !== id && L.hits(a, t)); }
  function markSel() { const t = sel && S.mode === 'reception' && find(sel); ring.visible = !!t; if (!t) return; const f = footOf(sel); ring.position.set(t.x, .09, t.z); ring.rotation.y = t.r; ring.scale.set((f.round ? f.hx : f.hx * 1.3) + .1, 1, (f.round ? f.hz : f.hz * 1.3) + .1); ring.material.color.set(bad(sel) ? '#ff5a4a' : '#ffe0a0'); }
  function select(id) { sel = id; if (S) markSel(); dirty = true; cb.select(id); }

  let drag = null, down = null; const fingers = new Set();
  canvas.addEventListener('pointerdown', (e) => {
    fingers.add(e.pointerId); if (fingers.size > 1) { if (drag) endDrag(true); down = null; return; }
    if (tour) return; stopFly(); const id = hit(e); down = { x: e.clientX, y: e.clientY, id };
    if (id && (e.pointerType === 'mouse' ? e.button === 0 && !id.startsWith('dance') : id === sel) || (id && id === sel)) { const t = find(id), p = atY(ray(e), .7); drag = { id, ox: t.x - p.x, oz: t.z - p.z, from: { ...t }, moved: false }; controls.enabled = false; }
  }, true);
  addEventListener('pointermove', (e) => {
    if (!drag) { if (e.pointerType === 'mouse' && e.target === canvas && !e.buttons) canvas.style.cursor = hit(e) ? 'grab' : ''; return; }
    if (!drag.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5) return;
    if (!drag.moved) { drag.moved = true; if (sel !== drag.id) select(drag.id); canvas.style.cursor = 'grabbing'; }
    const p = atY(ray(e), .7); if (!p) return; const t = find(drag.id), B = L.BOUNDS;
    t.x = Math.max(-B.x, Math.min(B.x, p.x + drag.ox)); t.z = Math.max(B.z0, Math.min(B.z1, p.z + drag.oz)); pop = 1; place();
  });
  function endDrag(cancel) {
    const d = drag; drag = null; controls.enabled = true; canvas.style.cursor = ''; if (!d?.moved) return;
    const t = find(d.id); if (cancel || bad(d.id)) { Object.assign(t, d.from); place(); if (!cancel) cb.blocked(); return; }
    cb.move(d.id, { x: +t.x.toFixed(2), z: +t.z.toFixed(2), r: t.r });
  }
  const up = (e) => { fingers.delete(e.pointerId); const d = down, moved = drag?.moved; if (drag) endDrag(false); down = null; if (d && !moved && e.type === 'pointerup' && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) select(d.id); };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);

  /* ---- камера ---- */
  let fly = null, tour = null, auto = false;
  const wide = () => Math.min(2, Math.max(1, 1.42 / camera.aspect));
  const HOME = () => { const k = wide(), h = S.venue === 'hall', rec = S.mode === 'reception'; const t = rec ? V(0, 1.9, -4.5) : V(0, 2.1, -7.5), d = rec ? V(0, 5.6, 19.2) : V(0, 4.3, 16.8); if (h) d.multiplyScalar(k > 1.3 ? .8 : .88); return [t.clone().add(d.multiplyScalar(.55 + k * .45)), t]; };
  const stopFly = () => { fly = null; };
  function flyTo([p, t], ms = 1300) { if (calm) ms = 1; controls.enabled = true; fly = { p0: camera.position.clone(), t0: controls.target.clone(), p, t, s: performance.now(), ms }; dirty = true; }
  const cam = {
    home: () => flyTo(HOME()),
    top: () => { const t = V(0, 0, S.mode === 'reception' ? 0 : -5); flyTo([V(0, (S.venue === 'hall' ? 31 : 36) * (camera.aspect < 1.15 ? 1.12 : 1), t.z + .5), t]); },
    zoom: (f) => { const t = controls.target.clone(), d = camera.position.clone().sub(t); d.setLength(Math.max(controls.minDistance, Math.min(controls.maxDistance, d.length() * f))); flyTo([t.clone().add(d), t], 350); },
    turn: (a) => { const t = controls.target.clone(); flyTo([camera.position.clone().sub(t).applyAxisAngle(V(0, 1, 0), a).add(t), t], 500); },
    auto: (on) => { auto = on; controls.autoRotate = on; controls.autoRotateSpeed = .6; dirty = true; },
    focus: (id) => { const t = find(id); if (t) { const a = V(t.x, .6, t.z); flyTo([a.clone().add(V(0, 3.6, 5).multiplyScalar(wide())), a], 900); } },
  };
  const SHOTS = {
    ceremony: [
      { a: [0, 1.65, 11], b: [0, 1.6, -4], t: [0, 1.7, -14.5], t2: [0, 1.8, -14.5], ms: 8500, cap: 'По пътеката към олтара' },
      { a: [-4.6, 1.5, -10.2], b: [4.2, 1.9, -9.6], t: [0, 1.7, -14.5], t2: [0, 1.8, -14.5], ms: 7000, cap: 'Мястото на обещанието' },
      { a: [2.6, 2, -13], b: [-2.4, 2.7, -12.6], t: [0, .8, 0], t2: [0, .6, 1], ms: 7000, cap: 'Погледът на младоженците' },
      { a: [-13, 6, 9], b: [12, 8, 12], t: [0, .6, -6], t2: [0, .6, -6], ms: 9000, cap: 'Цялата церемония' },
    ],
    reception: [
      { a: [-15, 7, 13], b: [2, 8.5, 18], t: [0, .5, -3], t2: [0, .5, -3], ms: 8500, cap: 'Гостите пристигат' },
      { a: [3.2, 1.7, 4.6], b: [2.4, 1.35, -1.2], t: [6.6, .85, -4], t2: [6, .85, -5.4], ms: 7500, cap: 'Подредба на масите' },
      { a: [-2.6, 1.6, -4.4], b: [2.4, 1.75, -5], t: [0, 1.1, -10], t2: [0, 1.2, -11], ms: 7500, cap: 'Масата на младоженците' },
      { a: [0, 1.7, 3.6], b: [0, 3.4, 8.6], t: [0, 1.2, -10], t2: [0, .9, -8], ms: 7500, cap: 'Първият танц' },
      { a: [13, 5, -2], b: [3, 10, 17], t: [-3, .5, -5], t2: [0, .5, -3], ms: 8500, cap: 'Вечерта отвисоко' },
    ],
  };
  function startTour() { const list = SHOTS[S.mode]; tour = { list, i: 0, s: performance.now() }; controls.enabled = false; select(null); cb.tour(list[0].cap, 0, list.length); dirty = true; }
  function stopTour() { if (!tour) return; tour = null; controls.enabled = true; controls.target.copy(tourT); cam.home(); }
  const nextShot = (d = 1) => { if (!tour) return; tour.i = (tour.i + d + tour.list.length) % tour.list.length; tour.s = performance.now(); cb.tour(tour.list[tour.i].cap, tour.i, tour.list.length); dirty = true; };
  const tourT = V(0, 0, 0), sm = (t) => t * t * (3 - 2 * t);

  /* ---- цикъл ---- */
  function size() { const r = canvas.parentElement.getBoundingClientRect(), w = Math.max(2, r.width), h = Math.max(2, r.height); renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); const a = camera.aspect; camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true; return a; }
  const canvasRO = new ResizeObserver(() => { if (!canvas.offsetParent) return; const a = size(); if (S && Math.abs(a - camera.aspect) > .25 && !tour) { const h = HOME(); camera.position.copy(h[0]); controls.target.copy(h[1]); } }); canvasRO.observe(canvas.parentElement);
  let last = 0, slow = 0, popStart = 0, wt = 0;
  function frame(now) {
    requestAnimationFrame(frame); if (!S || document.hidden || !canvas.offsetParent) { last = now; return; }
    const dt = now - last; const active = dirty || fly || tour || auto || drag || pop < 1; const waves = venues[S.venue].userData.water && !calm;
    if (!active && !(waves && dt > 32)) { if (!waves) last = now; controls.update(); return; }
    last = now;
    if (pop < 1) { if (!popStart) popStart = now; pop = Math.min(1, (now - popStart) / 1100); place(); if (pop >= 1) popStart = 0; }
    if (fly) { const t = Math.min(1, (now - fly.s) / fly.ms), e = sm(t); camera.position.lerpVectors(fly.p0, fly.p, e); controls.target.lerpVectors(fly.t0, fly.t, e); if (t >= 1) fly = null; }
    dirty = false;
    if (tour) { const q = tour.list[tour.i], t = Math.min(1, (now - tour.s) / q.ms), e = calm ? .5 : t; camera.position.lerpVectors(V(...q.a), V(...q.b), e); tourT.lerpVectors(V(...q.t), V(...q.t2), e); camera.lookAt(tourT); if (t >= 1) nextShot(); } else controls.update();
    if (camera.position.y < .35) camera.position.y = .35;
    if (waves) { wt += Math.min(dt, 60) / 1000; waterU.time.value = wt; }
    renderer.render(scene, camera);
    if (dt < 400 && active) { slow = slow * .92 + dt * .08; if (slow > 42 && dpr > 1.05) { dpr = Math.max(1, dpr - .35); slow = 20; size(); } }
  }
  requestAnimationFrame(frame);

  const seen = (id) => { const t = find(id); if (!t) return true; const v = V(t.x, .8, t.z).project(camera); return Math.abs(v.x) < .92 && v.y > -.72 && v.y < .8 && v.z < 1; };
  return {
    seen, apply, select, cam, startTour, stopTour, nextShot, bad, get sel() { return sel; }, get touring() { return !!tour; },
    start() { size(); const h = HOME(); camera.position.copy(h[0]); controls.target.copy(h[1]); controls.update(); },
    snapshot(w = 1280, h = 800, home = true) {
      const p = camera.position.clone(), t = controls.target.clone(), a = camera.aspect, r = ring.visible, q = camera.quaternion.clone(); ring.visible = false; if (pop < 1) { pop = 1; popStart = 0; place(); }
      renderer.setPixelRatio(1); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (home) { const H = HOME(); camera.position.copy(H[0]); camera.lookAt(H[1]); }
      renderer.render(scene, camera); const u = canvas.toDataURL('image/jpeg', .88); camera.position.copy(p); camera.quaternion.copy(q); controls.target.copy(t); camera.aspect = a; ring.visible = r; size(); renderer.render(scene, camera); return u;
    },
    debug: { camera, controls, renderer, scene },
  };
}
