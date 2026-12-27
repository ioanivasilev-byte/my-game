import * as THREE from 'three';
import { WEAPONS, GRENADE, type WeaponDef } from './WeaponData';
import type { ViewModel, VMState } from './ViewModel';
import type { KnifeStyle } from './KnifeWork';
import type { Player, MoveIntent } from '../player/Player';
import type { Input } from '../core/Input';
import type { Ballistics, ShotResult } from '../combat/Ballistics';
import type { Grenades, GrenadeKind } from '../combat/Grenades';
import type { Rockets } from '../combat/Rockets';
import type { Effects } from '../combat/Effects';
import { audio } from '../audio/AudioEngine';
import { clamp, damp, randomInCone, rand } from '../core/math';

interface Slot {
  def: WeaponDef;
  mag: number;
  reserve: number;
}

type State = 'idle' | 'reload' | 'shellStart' | 'shell' | 'shellEnd' | 'cycle' | 'equip' | 'throw' | 'melee' | 'butt';

/** Player inventory and firing logic: 1 = primary, 2 = secondary, 3 = frag grenade. */
export class WeaponSystem {
  slots: Slot[] = [];
  active = 0;
  grenades = GRENADE.count;
  private state: State = 'equip';
  private stateT = 0;
  private stateDur = 0.45;
  private fireCooldown = 0;
  private triggerHeld = false;
  private reloadEmpty = false;
  private pendingSlot = -1;
  ads = 0;
  bloom = 0;
  private shotsInBurst = 0;
  private lastShotTime = 0;
  private time = 0;
  private throwQueued = false;
  /** Maps a weapon id to the definition actually used (player attachments). */
  customize: (id: string) => WeaponDef = (id) => WEAPONS[id] ?? WEAPONS.ak;
  private throwKind: GrenadeKind = 'frag';
  /** Lethal slot (key 3 / G) and its count. */
  lethalKind: 'frag' | 'c4' | 'claymore' = 'frag';
  /** Tactical slot (key H) and its count. */
  tacticalKind: 'smoke' | 'flash' = 'smoke';
  smokes = 1;
  private prevSlot = 0;
  /** Current effective spread (degrees) for the crosshair. */
  spread = 2;
  onShot: ((r: ShotResult[]) => void) | null = null;
  rockets: Rockets | null = null;
  /** Raw shot data (online replication). */
  onFire: ((origin: THREE.Vector3, dirs: THREE.Vector3[], muzzle: THREE.Vector3, weaponId: string) => void) | null = null;
  /** Performs the knife hit test; returns true when something was hit. */
  onMelee: (() => boolean) | null = null;
  /** Looks for somebody within reach as the knife comes out: how to take them down, or a slash. */
  onKnifeOut: (() => KnifeStyle) | null = null;
  /** Blow with the butt of the gun; true when it landed. */
  onButt: (() => boolean) | null = null;
  private style: KnifeStyle = 'slash';
  private inspectT = -1;
  takedown = false;
  private stabs = 0;
  onStab: (() => void) | null = null;
  private meleeQueued = false;
  private meleeDone = false;

  constructor(
    private readonly player: Player,
    private readonly vm: ViewModel,
    private readonly ballistics: Ballistics,
    private readonly grenadeSys: Grenades,
    private readonly fx: Effects,
  ) {}

  loadout(primary: string, secondary: string) {
    this.slots = [primary, secondary].filter((id) => !!id).map((id) => {
      const def = this.customize(id);
      return { def, mag: def.magSize, reserve: def.reserve };
    });
    this.grenades = GRENADE.count;
    this.smokes = 1;
    this.active = 0;
    this.prevSlot = 1;
    this.vm.setWeapon(this.slots[0].def.id, this.slots[0].def.look);
    this.setState('equip', 0.5);
    this.ads = 0;
    this.bloom = 0;
    this.meleeQueued = false;
  }

  /** Refill equipment at spawn. */
  equip(lethal: 'frag' | 'c4' | 'claymore', tactical: 'smoke' | 'flash', none = false) {
    this.lethalKind = lethal;
    this.tacticalKind = tactical;
    this.grenades = none ? 0 : 2;
    this.smokes = none ? 0 : tactical === 'flash' ? 2 : 1;
  }

  get weapon() {
    return this.slots[this.active].def;
  }
  get current() {
    return this.slots[this.active];
  }
  get reloading() {
    return this.state === 'reload' || this.state === 'shell' || this.state === 'shellStart' || this.state === 'shellEnd';
  }
  get reloadProgress() {
    if (this.state === 'reload') return this.stateT / this.stateDur;
    return -1;
  }
  get scoped() {
    return this.weapon.scope && this.ads > 0.85 && this.state !== 'cycle';
  }

  private setState(s: State, dur: number) {
    this.state = s;
    this.stateT = 0;
    this.stateDur = dur;
  }

  update(dt: number, input: Input | null, move: MoveIntent) {
    this.time += dt;
    this.fireCooldown -= dt;
    this.stateT += dt;
    const w = this.weapon;
    const slot = this.current;
    const alive = this.player.alive;
    // ---------------------------------------------------------------- input
    let wantAds = false, trigger = false;
    if (input && alive) {
      wantAds = input.buttons[2];
      trigger = input.buttons[0] || input.justClicked(0) || input.autoFire;
      if (input.justPressed('Digit1')) this.switchTo(0);
      if (input.justPressed('Digit2')) this.switchTo(1);
      if (input.wheel !== 0 && this.state !== 'throw') this.switchTo(this.active === 0 ? 1 : 0);
      if (input.justPressed('KeyQ')) this.switchTo(this.prevSlot);
      const lethal = input.justPressed('Digit3') || input.justPressed('KeyG');
      if (lethal && this.lethalKind === 'c4' && this.grenadeSys.hasC4(this.player)) {
        // second press: clack the detonator
        this.grenadeSys.detonate(this.player);
        audio.click(null, 1400, 0.5);
      } else if (lethal && this.grenades > 0 && this.state !== 'throw') {
        this.throwQueued = true;
        this.throwKind = this.lethalKind;
      }
      if (input.justPressed('KeyH') && this.smokes > 0 && this.state !== 'throw') {
        this.throwQueued = true;
        this.throwKind = this.tacticalKind;
      }
      if (input.justPressed('KeyR')) this.tryReload();
      if (input.justPressed('KeyV') && this.state !== 'melee' && this.state !== 'throw') this.meleeQueued = true;
    }
    // melee interrupts reloads, cycling and equips immediately
    if (this.meleeQueued && alive && this.state !== 'throw' && this.state !== 'melee' && this.state !== 'butt') {
      this.meleeQueued = false;
      if (this.ads > 0.35) {
        // from the shoulder there is no time for the knife: the butt goes in
        this.setState('butt', 0.52);
        this.meleeDone = false;
        this.ads = 0;
        audio.whoosh();
      } else {
      this.style = this.onKnifeOut?.() ?? 'slash';
      this.takedown = this.style !== 'slash';
      this.stabs = 0;
      this.setState('melee', this.takedown ? 1.05 : 0.58);
      this.meleeDone = false;
      this.ads = 0;
      audio.mechanical('equip');
      }
    }
    // ---------------------------------------------------------------- state machine
    switch (this.state) {
      case 'equip':
        if (this.stateT >= this.stateDur) this.state = 'idle';
        break;
      case 'reload':
        if (this.stateT >= this.stateDur) {
          const need = w.magSize - slot.mag;
          const take = Math.min(need, slot.reserve);
          slot.mag += take;
          slot.reserve -= take;
          this.state = 'idle';
        }
        break;
      case 'shellStart':
        if (this.stateT >= this.stateDur) this.setState('shell', w.reloadTime);
        break;
      case 'shell':
        if (this.stateT >= this.stateDur) {
          if (slot.reserve > 0 && slot.mag < w.magSize) {
            slot.mag++;
            slot.reserve--;
          }
          if (slot.mag >= w.magSize || slot.reserve <= 0 || (trigger && slot.mag > 0)) this.setState('shellEnd', 0.5);
          else this.setState('shell', w.reloadTime);
        }
        break;
      case 'shellEnd':
        if (this.stateT >= this.stateDur) this.state = 'idle';
        break;
      case 'cycle':
        if (this.stateT >= this.stateDur) this.state = 'idle';
        break;
      case 'throw':
        if (this.stateT >= 0.42 && this.throwQueued) {
          this.throwQueued = false;
          const k = this.throwKind;
          if (k === 'smoke' || k === 'flash') this.smokes--;
          else this.grenades--;
          const eye = this.player.eyePosition(new THREE.Vector3());
          const dir = this.player.forward(new THREE.Vector3());
          if (k === 'claymore') {
            // set it down at our feet, facing where we look
            const flat = dir.clone().setY(0).normalize();
            const at = this.player.position.clone().addScaledVector(flat, 0.7);
            at.y = this.grenadeSys.groundAt(at, this.player.position.y + 0.5);
            this.grenadeSys.place(this.player, at, flat);
          } else {
            dir.y += 0.12;
            dir.normalize();
            const fuse = k === 'smoke' ? 1.6 : k === 'flash' ? 1.5 : k === 'c4' ? 9999 : GRENADE.fuse;
            this.grenadeSys.throw(this.player, eye.addScaledVector(dir, 0.5), dir, k === 'c4' ? 12 : 17, fuse, k);
          }
        }
        if (this.stateT >= this.stateDur) {
          this.setState('equip', 0.35);
        }
        break;
      case 'melee':
        if (!this.meleeDone && this.stateT >= (this.takedown ? 0.295 : 0.16)) {
          this.meleeDone = true;
          const hit = this.onMelee?.() ?? false;
          audio.knife(hit);
          if (hit) {
            this.player.addShake(this.takedown ? 0.3 : 0.12);
            this.player.addPunch(0.9, this.takedown ? -0.4 : 0.35);
          }
          this.stabs = hit ? 1 : 2;
        }
        // the second thrust of a takedown, and the blade coming out
        if (this.takedown && this.stabs === 1 && this.stateT >= 0.575) {
          this.stabs = 2;
          audio.knife(true);
          this.onStab?.();
          this.player.addShake(0.22);
          this.player.addPunch(0.7, 0.4);
        }
        if (this.stateT >= this.stateDur) this.state = 'idle';
        break;
      case 'butt':
        if (!this.meleeDone && this.stateT >= 0.2) {
          this.meleeDone = true;
          if (this.onButt?.()) {
            this.player.addShake(0.24);
            this.player.addPunch(0.9, -0.5);
          }
        }
        if (this.stateT >= this.stateDur) this.state = 'idle';
        break;
      case 'idle':
        if (this.pendingSlot >= 0) {
          this.doSwitch(this.pendingSlot);
          this.pendingSlot = -1;
        } else if (this.throwQueued) {
          this.setState('throw', 0.85);
          audio.mechanical('pin');
        } else if (slot.mag === 0 && slot.reserve > 0 && !this.triggerHeld) this.tryReload();
        break;
    }
    // ---------------------------------------------------------------- looking the weapon over
    if (input?.justPressed('KeyI') && this.state === 'idle' && this.inspectT < 0) this.inspectT = 0;
    if (this.inspectT >= 0) {
      this.inspectT += dt / 3.4;
      if (this.inspectT >= 1 || this.state !== 'idle' || trigger || wantAds || move.sprinting || !alive) this.inspectT = -1;
    }
    // ---------------------------------------------------------------- ADS
    const canAds = (this.state === 'idle' || this.state === 'cycle' || this.state === 'equip' || this.state === 'reload') && !move.sprinting && alive;
    const adsTarget = wantAds && canAds && this.state !== 'reload' ? 1 : 0;
    this.ads = clamp(this.ads + (adsTarget ? dt : -dt) / w.adsTime, 0, 1);
    this.player.adsAmount = this.ads;
    this.player.weaponSpeedMult = w.moveSpeed;
    this.player.reloading = this.reloading;
    // ---------------------------------------------------------------- firing
    if (trigger && alive) {
      if (this.state === 'shell' || this.state === 'shellStart') {
        // interrupt shotgun reload
        if (slot.mag > 0) this.setState('shellEnd', 0.4);
      } else if (this.state === 'idle' && this.fireCooldown <= 0 && !move.sprinting && (w.auto || !this.triggerHeld)) {
        if (slot.mag > 0) this.shoot(move);
        else if (!this.triggerHeld) {
          audio.mechanical('empty');
          this.fireCooldown = 0.25;
        }
      }
    }
    if (!trigger) this.shotsInBurst = 0;
    this.triggerHeld = trigger;
    // spread
    this.bloom = damp(this.bloom, 0, this.time - this.lastShotTime > 0.15 ? 6 : 1.5, dt);
    const moveK = clamp(move.speed / 5.2, 0, 1.5);
    const air = this.player.move.onGround ? 0 : 3;
    const crouchK = this.player.prone > 0.5 ? 0.55 : this.player.crouch > 0.5 ? 0.75 : 1;
    const hip = (w.hipSpread + w.moveSpread * moveK + air + this.bloom) * crouchK;
    const ads = (w.adsSpread + w.moveSpread * moveK * 0.25 + air * 0.5 + this.bloom * 0.35) * crouchK;
    this.spread = hip + (ads - hip) * this.ads;
    // ---------------------------------------------------------------- viewmodel
    const vs: VMState = {
      ads: this.ads,
      sprint: move.sprinting ? 1 : 0,
      speed: move.speed,
      onGround: this.player.move.onGround,
      crouch: this.player.crouch,
      mouseDX: input?.mouseDX ?? 0,
      mouseDY: input?.mouseDY ?? 0,
      reload: this.state === 'reload' ? clamp(this.stateT / this.stateDur, 0, 1) : -1,
      reloadEmpty: this.reloadEmpty,
      shellStage: this.state === 'shellStart' ? 'start' : this.state === 'shell' ? 'shell' : this.state === 'shellEnd' ? 'end' : 'none',
      shellT: clamp(this.stateT / this.stateDur, 0, 1),
      cycle: this.state === 'cycle' ? clamp(this.stateT / this.stateDur, 0, 1) : -1,
      equip: this.state === 'equip' ? clamp(this.stateT / this.stateDur, 0, 1) : 1,
      throwT: this.state === 'throw' ? clamp(this.stateT / this.stateDur, 0, 1) : -1,
      melee: this.state === 'melee' ? clamp(this.stateT / this.stateDur, 0, 1) : -1,
      empty: slot.mag === 0,
      style: this.style,
      butt: this.state === 'butt' ? clamp(this.stateT / this.stateDur, 0, 1) : -1,
      inspect: this.inspectT,
      vault: this.player.vaultT,
      strafe: move.strafe,
      vy: move.vy,
    };
    this.vm.hidden = this.scoped || !alive;
    this.vm.update(dt, vs);
  }

  private shoot(move: MoveIntent) {
    const w = this.weapon;
    const slot = this.current;
    slot.mag--;
    this.fireCooldown = 60 / w.rpm;
    this.lastShotTime = this.time;
    this.shotsInBurst++;
    const eye = this.player.eyePosition(new THREE.Vector3());
    const fwd = this.player.camera.getWorldDirection(new THREE.Vector3());
    // tracer origin: viewmodel muzzle mapped into world space
    const muzzleCam = this.vm.muzzleCameraSpace(new THREE.Vector3());
    const muzzle = muzzleCam.clone().applyMatrix4(this.player.camera.matrixWorld);
    const results: ShotResult[] = [];
    const spreadRad = (this.spread * Math.PI) / 180;
    const dir = new THREE.Vector3();
    const dirs: THREE.Vector3[] = [];
    if (w.rocket && this.rockets) {
      // the rocket leaves the tube a little ahead of the eye
      randomInCone(fwd, spreadRad * 0.5, dir);
      this.rockets.fire(this.player, eye.clone().addScaledVector(dir, 0.9).add(_down), dir, w);
    } else for (let i = 0; i < w.pellets; i++) {
      const cone = w.pellets > 1 ? spreadRad : spreadRad * 0.5;
      randomInCone(fwd, cone, dir);
      dirs.push(dir.clone());
      results.push(this.ballistics.fire(this.player, eye, dir, muzzle, w, w.pellets === 1 ? Math.random() < 0.55 : i < 3));
    }
    this.bloom = Math.min(this.bloom + w.bloom, 6);
    // recoil: vertical climbs, horizontal drifts with some randomness
    const adsK = 1 - this.ads * 0.35;
    const crouchK = this.player.prone > 0.5 ? 0.6 : this.player.crouch > 0.5 ? 0.8 : 1;
    const climb = this.shotsInBurst < 4 ? 1 : 0.8;
    const v = ((w.recoilV * Math.PI) / 180) * adsK * crouchK * climb * rand(0.85, 1.15);
    const h = ((w.recoilH * Math.PI) / 180) * adsK * crouchK * rand(-1, 1) + (this.shotsInBurst > 6 ? (Math.sin(this.shotsInBurst * 0.7) * w.recoilH * Math.PI) / 360 : 0);
    this.player.addRecoil(v, h);
    this.player.addShake(0.04 * w.kick);
    this.vm.fire(w);
    audio.gunshot(w.sound, null);
    if (!w.suppressed) this.fx.flashLight(muzzle, 0xffa860, 8 * (w.pellets > 1 ? 1.4 : 1), 10, 0.05);
    this.fx.smoke.spawn({ x: muzzle.x, y: muzzle.y, z: muzzle.z, vx: fwd.x * 0.8, vy: 0.5, vz: fwd.z * 0.8, life: 0.8, size0: 0.08, size1: 0.45, r: 0.75, g: 0.75, b: 0.75, alpha: 0.18, drag: 2 });
    if (w.cycle > 0 && slot.mag > 0) this.setState('cycle', w.cycle);
    else if (w.cycle > 0) this.setState('cycle', w.cycle * 0.6);
    this.onShot?.(results);
    if (!w.rocket) this.onFire?.(eye, dirs, muzzle, w.id);
    void move;
  }

  tryReload() {
    const w = this.weapon;
    const slot = this.current;
    if (this.state !== 'idle' && this.state !== 'cycle') return;
    if (slot.mag >= w.magSize || slot.reserve <= 0) return;
    this.reloadEmpty = slot.mag === 0;
    if (w.reloadType === 'shell') {
      this.setState('shellStart', 0.35);
      return;
    }
    this.setState('reload', this.reloadEmpty ? w.reloadEmpty : w.reloadTime);
  }

  private switchTo(i: number) {
    if (i === this.active || i >= this.slots.length) return;
    if (this.state === 'throw') return;
    this.pendingSlot = i;
    // weapon swaps cancel reloads
    if (this.state !== 'idle' && this.state !== 'equip') this.state = 'idle';
  }

  private doSwitch(i: number) {
    this.prevSlot = this.active;
    this.active = i;
    this.vm.setWeapon(this.slots[i].def.id, this.slots[i].def.look);
    this.setState('equip', this.slots[i].def.category === 'PISTOL' ? 0.32 : 0.5);
    audio.mechanical('equip');
    this.ads = 0;
  }

  /** Pick up / buy a weapon: replaces the primary, or becomes it when only a sidearm is carried. */
  give(id: string) {
    if (!WEAPONS[id]) return;
    const def = this.customize(id);
    const slot = { def, mag: def.magSize, reserve: def.reserve };
    const existing = this.slots.findIndex((s) => s.def.id === id);
    if (existing >= 0) {
      this.slots[existing] = slot;
      this.doSwitch(existing);
      return;
    }
    if (this.slots.length < 2) this.slots.unshift(slot);
    else if (def.slot === 'secondary') {
      this.slots[1] = slot;
      this.active = -1;
      this.doSwitch(1);
      return;
    } else this.slots[0] = slot;
    this.active = -1;
    this.doSwitch(0);
  }

  refillAmmo() {
    for (const s of this.slots) s.reserve = s.def.reserve;
  }
}

const _down = new THREE.Vector3(0, -0.08, 0);
