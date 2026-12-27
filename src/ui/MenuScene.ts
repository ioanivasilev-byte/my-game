import { FirstPersonArms } from '../weapons/FirstPersonArms';
import * as THREE from 'three';
import { assets } from '../assets/AssetManager';
import { mat } from '../world/Materials';
import { SoldierModel } from '../enemies/SoldierModel';
import { soldierAssets } from '../enemies/SoldierAssets';
import { lookFromCode } from '../systems/Skins';
import { gunAssets } from '../weapons/GunAssets';
import { buildWeapon, dressWeapon } from '../weapons/WeaponModels';
import { buildEquipment } from '../combat/EquipmentModels';
import type { GrenadeKind } from '../combat/Grenades';
import { graffitiTexture, signTexture, softParticle } from '../assets/ProceduralTextures';

/** What the operators and armory pages put on show. */
export type Showcase = { kind: 'operator' } | { kind: 'hands'; code: string } | { kind: 'weapon'; id: string; look: { att: string[]; camo: string } } | { kind: 'equipment'; id: GrenadeKind };
/** Free part of the screen next to the lists, as fractions of the window (centre and size). */
export interface StageRect {
  x: number;
  y: number;
  w: number;
  h: number;
}
const SHOW_AT = new THREE.Vector3(0.4, 1.25, 0.4);
const _v = new THREE.Vector3();
const _to = new THREE.Vector3();
const _box = new THREE.Box3();

/**
 * Main-menu backdrop: an operator standing in a rain-soaked alley at night,
 * lit by a flickering sodium lamp and a cold blue rim light.
 */
export class MenuScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  private soldier: SoldierModel | null = null;
  private operatorId = '';
  private rain: THREE.LineSegments;
  private rainPos: Float32Array;
  private lamp: THREE.SpotLight;
  private lampGlow: THREE.Sprite;
  private key: THREE.PointLight;
  /** How far the glow of bright spots is on: none around an exhibit. */
  glow = 1;
  private rim: THREE.DirectionalLight;
  private sky: THREE.PointLight;
  private sign: THREE.Mesh;
  private beam: THREE.Mesh;
  private t = 0;
  private mouse = new THREE.Vector2();
  private smoothMouse = new THREE.Vector2();
  /** Set while a page shows something: the camera frames it inside this rectangle. */
  private stage: StageRect | null = null;
  private readonly frame: StageRect = { x: 0.7, y: 0.5, w: 0.5, h: 0.8 };
  private showcase: Showcase = { kind: 'operator' };
  private showKey = '';
  private item: THREE.Group | null = null;
  private readonly itemSize = new THREE.Vector3(1, 1, 1);
  private showLight: THREE.PointLight;
  /** Turned by dragging. */
  private spin = 0;
  private spinS = 0;
  private focusS = 0;

  constructor() {
    const s = this.scene;
    s.background = new THREE.Color(0x07090c);
    s.fog = new THREE.FogExp2(0x10141a, 0.06);
    if (assets.envMap) {
      s.environment = assets.envMap;
      s.environmentIntensity = 0.12;
    }

    // --- alley geometry
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), wet(mat('asphalt').material as THREE.MeshStandardMaterial, 8));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    s.add(ground);
    const wallL = box(1, 14, 40, mat('brickDark').material, 3);
    wallL.position.set(-5.5, 7, -8);
    const wallR = box(1, 14, 40, mat('concreteDark').material, 3);
    wallR.position.set(6, 7, -8);
    const back = box(14, 14, 1, mat('panelGrey').material, 3);
    back.position.set(0, 7, -24);
    s.add(wallL, wallR, back);
    // graffiti and a dead shop sign
    const graf = new THREE.Mesh(new THREE.PlaneGeometry(4, 2), new THREE.MeshStandardMaterial({ map: graffitiTexture('BLACKOUT', '#c9302c'), transparent: true, roughness: 0.9 }));
    graf.position.set(5.48, 2.2, -6);
    graf.rotation.y = -Math.PI / 2;
    s.add(graf);
    const sign = (this.sign = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.7), new THREE.MeshStandardMaterial({ map: signTexture('АПТЕКА', '#0d3b2a', '#7affc0', 512, 120, 'bold 64px Oswald'), emissive: 0x2aff9a, emissiveIntensity: 0.25, roughness: 0.5 })));
    sign.position.set(-4.98, 4.2, -9);
    sign.rotation.y = Math.PI / 2;
    s.add(sign);
    // props from the asset library
    const addModel = (id: Parameters<typeof assets.model>[0], x: number, z: number, ry: number, sc = 1) => {
      const m = assets.model(id);
      if (!m) return;
      m.position.set(x, 0, z);
      m.rotation.y = ry;
      m.scale.setScalar(sc);
      m.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
      });
      s.add(m);
    };
    addModel('Barrel_01', -3.8, -3.5, 0.4);
    addModel('Barrel_01', -4.3, -2.6, 1.2);
    addModel('wooden_crate_01', 3.8, -1.2, 0.3, 1.2);
    addModel('wooden_crate_01', 4.1, -1.3, 1.1, 1.2);
    addModel('trashbag', -3.6, -0.8, 0);
    addModel('cardboard_box_01', 4.5, -4, 0.7);
    addModel('covered_car', 2.6, -12, 0.15);
    addModel('street_lamp_01', -4.6, -4.5, Math.PI / 2, 1.3);
    addModel('concrete_road_barrier', -1.5, -15, 0.2);
    // puddles (mirror-like patches)
    const puddleMat = new THREE.MeshStandardMaterial({ color: 0x0a0c0e, roughness: 0.02, metalness: 0.2, envMapIntensity: 3, transparent: true, opacity: 0.6 });
    for (const [x, z, r] of [[1.6, 1.8, 0.7], [-1.6, -5, 0.9], [2.2, -8, 1.2]]) {
      const p = new THREE.Mesh(new THREE.CircleGeometry(r, 24), puddleMat);
      p.rotation.x = -Math.PI / 2;
      p.position.set(x, 0.005, z);
      p.scale.set(1, 0.6 + Math.random() * 0.3, 1);
      p.receiveShadow = true;
      s.add(p);
    }

    // --- lighting
    s.add(new THREE.HemisphereLight(0x3d5070, 0x0d0a08, 0.9));
    const key = (this.key = new THREE.PointLight(0xffc48a, 14, 9, 1.6));
    key.position.set(2.2, 2.4, 3.2);
    s.add(key);
    this.lamp = new THREE.SpotLight(0xffa452, 260, 22, 0.75, 0.55, 1.6);
    this.lamp.position.set(-2.2, 6.4, -1.5);
    this.lamp.target.position.set(0.3, 0, 0.5);
    this.lamp.castShadow = true;
    this.lamp.shadow.mapSize.set(2048, 2048);
    this.lamp.shadow.bias = -0.0002;
    this.lamp.shadow.radius = 4;
    s.add(this.lamp, this.lamp.target);
    const rim = (this.rim = new THREE.DirectionalLight(0x6f9bff, 3.2));
    rim.position.set(4, 5, -10);
    rim.target.position.set(0, 1, 0);
    s.add(rim, rim.target);
    const fill = new THREE.PointLight(0xff3a2a, 6, 10, 2);
    fill.position.set(3.5, 1.5, 2.5);
    s.add(fill);
    const sky = (this.sky = new THREE.PointLight(0x3a6dff, 20, 30, 2));
    sky.position.set(0, 9, -18);
    s.add(sky);
    this.lampGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softParticle(), color: 0xffb066, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.lampGlow.position.copy(this.lamp.position);
    this.lampGlow.scale.setScalar(2.4);
    s.add(this.lampGlow);
    // volumetric beam fake
    const beamGeo = new THREE.ConeGeometry(2.8, 6.4, 32, 1, true);
    beamGeo.translate(0, -3.2, 0);
    this.beam = new THREE.Mesh(
      beamGeo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: { uI: { value: 1 } },
        vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV;
          void main(){ vY = position.y; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
        fragmentShader: `uniform float uI; varying float vY; varying vec3 vN; varying vec3 vV;
          void main(){ float edge = pow(abs(dot(vN, vV)), 1.6); float fall = smoothstep(-6.4, 0.0, vY);
            gl_FragColor = vec4(vec3(1.0,0.62,0.3) * 0.07 * edge * fall * uI, 1.0); }`,
      }),
    );
    this.beam.position.copy(this.lamp.position);
    this.beam.lookAt(this.lamp.target.position);
    this.beam.rotateX(-Math.PI / 2);
    s.add(this.beam);

    // soft light on whatever is on show
    this.showLight = new THREE.PointLight(0xdfe9ff, 0, 9, 1.4);
    this.showLight.position.set(-0.7, 2.3, 3);
    s.add(this.showLight);

    // --- rain
    const N = 2600;
    this.rainPos = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) this.resetDrop(i, true);
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x9fb4cc, transparent: true, opacity: 0.32, depthWrite: false }));
    this.rain.frustumCulled = false;
    s.add(this.rain);

    window.addEventListener('mousemove', (e) => {
      this.mouse.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
    });
  }

  private resetDrop(i: number, any: boolean) {
    const x = (Math.random() - 0.5) * 12, z = -Math.random() * 22 + 4;
    const y = any ? Math.random() * 12 : 12 + Math.random() * 2;
    const o = i * 6;
    this.rainPos[o] = x;
    this.rainPos[o + 1] = y;
    this.rainPos[o + 2] = z;
    this.rainPos[o + 3] = x + 0.03;
    this.rainPos[o + 4] = y + 0.35;
    this.rainPos[o + 5] = z;
  }

  /** Show the selected operator (rebuilds the model if it changed). */
  setOperator(id: string, weapon: string) {
    const key = id + ':' + weapon;
    if (key === this.operatorId) return;
    this.operatorId = key;
    if (this.soldier) this.scene.remove(this.soldier.root);
    const sm = new SoldierModel(lookFromCode(id), weapon);
    sm.root.position.set(0.4, 0, 0.4);
    sm.root.rotation.y = -0.45 + Math.PI;
    sm.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
    });
    this.scene.add(sm.root);
    this.soldier = sm;
  }

  /** Free area of the page on screen, or null for the home framing. */
  setStage(r: StageRect | null) {
    if (!r) this.show({ kind: 'operator' });
    else Object.assign(this.frame, r);
    this.stage = r;
  }

  turn(radians: number) {
    this.spin += radians;
  }

  /** Put the operator, a weapon with its attachments and camo, or a piece of equipment on show. */
  show(what: Showcase) {
    const key = JSON.stringify(what);
    if (key === this.showKey) return;
    if (what.kind !== this.showcase.kind || what.kind === 'operator') this.spin = this.spinS = 0;
    this.showKey = key;
    this.showcase = what;
    if (this.item) this.scene.remove(this.item);
    this.item = null;
    if (what.kind === 'operator') return;
    let model: THREE.Object3D;
    if (what.kind === 'hands') {
      // both forearms side by side, fingers up: the left one shows its watch
      const arms = new FirstPersonArms(lookFromCode(what.code)), q = new THREE.Quaternion();
      for (const side of [0, 1] as const) {
        const m = side ? 1 : -1;
        q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0.25, 0, m * 0.97).normalize(), new THREE.Vector3(0, -1, 0), new THREE.Vector3(m * 0.97, 0, -0.25).normalize()));
        arms.reach(side, _v.set(m * 0.085, 0.02, 0), q, _to.set(m * 0.1, -0.4, 0.02), [0.32, 0.36, 0.25]);
      }
      this.itemSize.set(0.3, 0.3, 0.12);
      this.item = new THREE.Group();
      this.item.add(arms.root);
      this.item.position.copy(SHOW_AT);
      this.scene.add(this.item);
      return;
    }
    if (what.kind === 'weapon') {
      gunAssets.inHand(what.id);
      if (!gunAssets.ready(what.id))
        void gunAssets.load(what.id).then(() => {
          if (this.showcase !== what || !gunAssets.ready(what.id)) return;
          this.showKey = '';
          this.show(what);
        });
      const w = buildWeapon(what.id, true, true);
      dressWeapon(w, what.id, what.look, true);
      model = w.root;
    } else model = buildEquipment(what.id, false);
    // centred, so that it turns around its middle
    model.updateMatrixWorld(true);
    _box.setFromObject(model);
    _box.getSize(this.itemSize);
    model.position.sub(_box.getCenter(_v));
    this.item = new THREE.Group();
    this.item.add(model);
    this.item.position.copy(SHOW_AT);
    this.scene.add(this.item);
  }

  setAspect(a: number) {
    this.camera.aspect = a;
    this.camera.updateProjectionMatrix();
  }

  update(dt: number) {
    this.t += dt;
    const t = this.t;
    this.smoothMouse.lerp(this.mouse, 1 - Math.exp(-2.5 * dt));
    this.focusS += ((this.stage ? 1 : 0) - this.focusS) * (1 - Math.exp(-5 * dt));
    this.spinS += (this.spin - this.spinS) * (1 - Math.exp(-14 * dt));
    const f = this.focusS < 0.001 ? 0 : this.focusS, r = this.frame, cam = this.camera;
    // home framing: slow drift + mouse parallax, looking left of the operator so the UI sits on the left
    const dx = Math.sin(t * 0.11) * 0.25 + this.smoothMouse.x * 0.25, dy = Math.sin(t * 0.17) * 0.06 - this.smoothMouse.y * 0.12;
    cam.position.set(2.9 + dx, 1.6 + dy, 5.4 + Math.cos(t * 0.09) * 0.2);
    _to.set(-0.9, 1.25, -1.5);
    // page framing: straight at the exhibit, as large as fits the free area
    const item = this.item, k = 2 * Math.tan((cam.fov * Math.PI) / 360);
    const w = item ? Math.hypot(this.itemSize.x, this.itemSize.z) * 1.12 : 1.15, h = item ? this.itemSize.y * 1.5 : 1.62;
    const d = Math.max(h / (k * Math.max(0.1, r.h)), w / (k * cam.aspect * Math.max(0.1, r.w)), item ? 0.35 : 1.6);
    const y = item ? SHOW_AT.y : 1.14;
    cam.position.lerp(_v.set(SHOW_AT.x + dx * d * 0.1, y + dy * d * 0.1 + d * 0.06, SHOW_AT.z + d), f);
    cam.lookAt(_to.lerp(_v.set(SHOW_AT.x, y, SHOW_AT.z), f));
    if (f > 0) cam.setViewOffset(cam.aspect, 1, (0.5 - r.x) * cam.aspect * f, (0.5 - r.y) * f, cam.aspect, 1);
    else if (cam.view?.enabled) cam.clearViewOffset();
    // bare black steel needs a strong light to be seen at all, painted guns a gentle one
    const long = this.showcase.kind === 'weapon' && this.itemSize.z > 0.4, painted = this.showcase.kind === 'weapon' && this.showcase.look.camo !== 'none';
    this.showLight.intensity = (!item ? 11 : long ? (painted ? 24 : 52) : painted ? 14 : 24) * f;
    // the rain stays out of the way of a small exhibit
    (this.rain.material as THREE.LineBasicMaterial).opacity = 0.32 - (item ? 0.24 : 0.12) * f;
    if (item) {
      // muzzle to the left, slowly showing both the side and the front
      item.rotation.set(0.06, (this.showcase.kind === 'weapon' ? Math.PI / 2 : this.showcase.kind === 'hands' ? 0 : 0.5) + Math.sin(t * 0.45) * 0.38 + this.spinS, 0);
    }
    if (this.soldier) {
      this.soldier.root.visible = !item;
      this.soldier.root.rotation.y = -0.45 + Math.PI + this.spinS;
    }
    // flickering sodium lamp
    const flick = f > 0.5 ? 1 : Math.sin(t * 13) > 0.97 || (Math.sin(t * 0.7) > 0.985 && Math.random() < 0.5) ? 0.25 : 1;
    const base = 1 + Math.sin(t * 50) * 0.02;
    // the street lamp behind the exhibit steps back too, or bright paint and brass flare up
    this.lamp.intensity = 260 * flick * base * (item ? 1 - 0.92 * f : 1);
    (this.beam.material as THREE.ShaderMaterial).uniforms.uI.value = flick * base * (1 - f);
    this.lampGlow.material.opacity = 0.9 * flick * (1 - f);
    // on the operator and weapon pages the back light comes from the side: from behind it glares off the wet ground
    this.rim.position.set(4 + 5 * f, 5, -10 + 8 * f);
    this.key.intensity = 14 * (item ? 1 - 0.85 * f : 1);
    this.glow = 1 - f;
    this.rim.intensity = 3.2 - (painted ? 2.7 : 1.4) * f;
    this.sky.intensity = 20 * (1 - f);
    this.sign.visible = f < 0.5;
    // rain
    const arr = this.rainPos;
    const fall = 14 * dt;
    for (let i = 0; i < arr.length / 6; i++) {
      const o = i * 6;
      arr[o + 1] -= fall;
      arr[o + 4] -= fall;
      arr[o] += 0.6 * dt;
      arr[o + 3] += 0.6 * dt;
      if (arr[o + 1] < 0) this.resetDrop(i, false);
    }
    this.rain.geometry.attributes.position.needsUpdate = true;
    // standing in the rain with the rifle held low-ready
    soldierAssets.wet.value = 0.7;
    soldierAssets.see.value = 0;
    SoldierModel.setView(this.camera);
    if (this.soldier?.root.visible) {
      this.soldier.aimPitch = -0.35 + Math.sin(t * 0.8) * 0.02;
      this.soldier.update(dt, 0, false, false);
    }
  }
}

function box(w: number, h: number, d: number, m: THREE.Material, scale: number) {
  const g = new THREE.BoxGeometry(w, h, d);
  // world-scaled UVs so textures are not stretched
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const n = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    const u = uv.getX(i), v = uv.getY(i);
    const sx = ax > 0.5 ? d : w, sy = ay > 0.5 ? d : h;
    uv.setXY(i, (u * sx) / scale, (v * sy) / scale);
  }
  const mesh = new THREE.Mesh(g, m);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function wet(src: THREE.MeshStandardMaterial, repeat: number) {
  const m = src.clone();
  for (const key of ['map', 'normalMap', 'roughnessMap', 'aoMap', 'metalnessMap'] as const) {
    const t = m[key];
    if (t) {
      const c = t.clone();
      c.repeat.set(repeat, repeat);
      c.needsUpdate = true;
      m[key] = c;
    }
  }
  m.roughness = 0.35;
  m.color = new THREE.Color(0x6a6a6a);
  m.envMapIntensity = 1.5;
  return m;
}
