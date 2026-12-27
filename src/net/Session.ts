import { suppressedSound } from '../systems/Progression';
import type { WeatherId } from '../world/Weather';
import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { Combatant, DamageInfo, HitZone, Team } from '../core/types';
import { Bot } from '../enemies/Bot';
import { RemotePlayer, type PlayerPacket } from './RemotePlayer';
import { net, type NetMsg } from './Net';
import { lookFromCode } from '../systems/Skins';
import { WEAPONS } from '../weapons/WeaponData';
import type { StreakId } from '../combat/Killstreaks';
import type { GrenadeKind } from '../combat/Grenades';
import type { ModeId, MatchResult } from '../systems/modes/GameMode';
import type { Difficulty } from '../core/Settings';
import { audio } from '../audio/AudioEngine';

/** Everything every machine needs to start the same match. */
export interface MatchConfig {
  mode: ModeId;
  difficulty: Difficulty;
  weather: WeatherId;
  map: string;
  /** Co-op: all humans on blue vs AI. Versus: humans split between the teams. */
  coop: boolean;
  hostId: number;
  players: { id: number; name: string; team: Team; operator: string }[];
}

const WEAPON_IDS = Object.keys(WEAPONS);
const r2 = (v: number) => Math.round(v * 100) / 100;
const v3 = (v: THREE.Vector3): [number, number, number] => [r2(v.x), r2(v.y), r2(v.z)];
const V = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);

interface WireDamage {
  v: number;
  a: number;
  amt: number;
  z: HitZone;
  hs: 0 | 1;
  wn: string;
  dir: [number, number, number];
  ex: 0 | 1;
  ml: 0 | 1;
  st: 0 | 1;
}

/**
 * Online match glue. The host runs the full simulation (bots, rules, scoring); every human simulates
 * their own soldier. Hits are detected by the shooter and sent to whoever owns the victim.
 */
export class Session {
  readonly role: 'host' | 'client';
  readonly remotes = new Map<number, RemotePlayer>();
  private off: () => void;
  private psTimer = 0;
  private bsTimer = 0;
  private botShots: number[][] = [];
  private lastFeedKey = '';

  constructor(private readonly g: Game, readonly cfg: MatchConfig) {
    this.role = net.myId === cfg.hostId ? 'host' : 'client';
    this.off = net.on((from, d) => this.receive(from, d));
    net.onLeft = (id) => this.dropPeer(id);
    // other humans
    for (const p of cfg.players) {
      if (p.id === net.myId) continue;
      const look = { ...lookFromCode(p.operator), armband: p.team === 'blue' ? 0x2e7cff : 0xff3b2e };
      const rp = new RemotePlayer(1000 + p.id, p.id, p.name, p.team, look, g.world);
      this.remotes.set(rp.id, rp);
      g.scene.add(rp.model.root);
    }
  }

  get myRef() {
    return 1000 + net.myId;
  }

  /** Every human taking part, local player included. */
  humans(): Combatant[] {
    return [this.g.player, ...this.remotes.values()];
  }

  dispose() {
    this.off();
    net.onLeft = null;
    for (const rp of this.remotes.values()) this.g.scene.remove(rp.model.root);
    this.remotes.clear();
  }

  // ------------------------------------------------------------------ references
  ref(c: Combatant | null): number {
    if (!c) return -1;
    if (c.isPlayer) return this.myRef;
    if (c instanceof RemotePlayer) return c.id;
    return this.g.bots.indexOf(c as Bot);
  }
  byRef(n: number): Combatant | null {
    if (n < 0) return null;
    if (n === this.myRef) return this.g.player;
    if (n >= 1000) return this.remotes.get(n) ?? null;
    return this.g.bots[n] ?? null;
  }
  private ownerOf(c: Combatant): number | 'host' {
    if (c instanceof RemotePlayer) return c.peerId;
    return 'host';
  }

  private packDamage(victim: Combatant, info: DamageInfo): WireDamage {
    return { v: this.ref(victim), a: this.ref(info.attacker), amt: r2(info.amount), z: info.zone, hs: info.headshot ? 1 : 0, wn: info.weaponName, dir: v3(info.direction), ex: info.explosive ? 1 : 0, ml: info.melee ? 1 : 0, st: info.streak ? 1 : 0 };
  }
  private unpackDamage(w: WireDamage): DamageInfo {
    return { amount: w.amt, zone: w.z, attacker: this.byRef(w.a), weaponName: w.wn, direction: V(w.dir), headshot: !!w.hs, explosive: !!w.ex, melee: !!w.ml, streak: !!w.st };
  }

  // ------------------------------------------------------------------ outbound
  remoteHit(victim: Combatant, info: DamageInfo) {
    const to = this.ownerOf(victim);
    net.send(to, { k: 'hit', ...this.packDamage(victim, info) });
  }

  /** A barricade broke here (melee breaks are not otherwise replicated). */
  boards(i: number) {
    net.send('others', { k: 'brd', i });
  }

  rocket(owner: Combatant, from: THREE.Vector3, vel: THREE.Vector3, weaponId: string) {
    if (owner instanceof RemotePlayer || (owner instanceof Bot && this.role === 'client')) return;
    net.send('others', { k: 'rkt', o: this.ref(owner), p: v3(from), v: v3(vel), w: weaponId });
  }

  /** A bricked-up doorway was blown open here. */
  breach(i: number) {
    if (i >= 0) net.send('others', { k: 'bre', i });
  }

  /** A car blew up here. */
  car(i: number) {
    if (i >= 0) net.send('others', { k: 'car', i });
  }

  /** Host: scripted map event. */
  mapEvent(e: string, i: number, a: number) {
    net.send('others', { k: 'evt', e, i, a: r2(a) });
  }

  /** Client: our soldier died. Everyone mirrors the death; the host scores it. */
  reportDeath(info: DamageInfo) {
    net.send('others', { k: 'died', ...this.packDamage(this.g.player, info) });
  }

  /** Host: a kill happened (scored already). */
  feed(attacker: Combatant | null, victim: Combatant, info: DamageInfo) {
    if (this.role !== 'host') return;
    net.send('others', { k: 'feed', ...this.packDamage(victim, info), sc: attacker && attacker !== victim && attacker.team !== victim.team ? 1 : 0 });
  }

  shot(origin: THREE.Vector3, dirs: THREE.Vector3[], weaponId: string, muzzle: THREE.Vector3) {
    net.send('others', { k: 'sh', r: this.myRef, o: v3(origin), m: v3(muzzle), d: dirs.map((d) => [Math.round(d.x * 1e4) / 1e4, Math.round(d.y * 1e4) / 1e4, Math.round(d.z * 1e4) / 1e4]), w: weaponId, sp: this.g.weapons.weapon.suppressed ? 1 : 0 });
  }

  botShot(bot: Bot, muzzle: THREE.Vector3, hits: THREE.Vector3[]) {
    if (this.role !== 'host') return;
    const row = [this.g.bots.indexOf(bot), r2(muzzle.x), r2(muzzle.y), r2(muzzle.z)];
    for (const h of hits) row.push(r2(h.x), r2(h.y), r2(h.z));
    this.botShots.push(row);
  }

  nade(owner: Combatant, from: THREE.Vector3, vel: THREE.Vector3, fuse: number, kind: GrenadeKind = 'frag') {
    // only replicate grenades this machine owns
    if (owner instanceof RemotePlayer || (owner instanceof Bot && this.role === 'client')) return;
    net.send('others', { k: 'nade', o: this.ref(owner), p: v3(from), v: v3(vel), f: r2(fuse), s: kind === 'smoke' ? 1 : 0, kd: kind });
  }

  /** Our C4 went off. */
  detonate(owner: Combatant) {
    if (owner instanceof RemotePlayer || (owner instanceof Bot && this.role === 'client')) return;
    net.send('others', { k: 'c4x', o: this.ref(owner) });
  }

  streak(owner: Combatant, id: StreakId, target: THREE.Vector3 | null, ang: number) {
    if (owner instanceof RemotePlayer || (owner instanceof Bot && this.role === 'client')) return;
    net.send('others', { k: 'stk', o: this.ref(owner), id, t: target ? v3(target) : null, an: r2(ang) });
  }

  /** Host: (re)spawn a remote human at a position chosen here. */
  spawnRemote(rp: RemotePlayer, pos: THREE.Vector3, yaw: number) {
    net.send(rp.peerId, { k: 'spawn', p: v3(pos), y: r2(yaw) });
  }

  /** Host: grant a purchase to a remote human. */
  grant(rp: RemotePlayer, item: string) {
    net.send(rp.peerId, { k: 'grant', item });
  }

  end(result: MatchResult, finalPos: THREE.Vector3 | null) {
    if (this.role !== 'host') return;
    net.send('others', { k: 'end', r: result, fp: finalPos ? v3(finalPos) : null });
  }

  // ------------------------------------------------------------------ per frame
  update(dt: number) {
    for (const rp of this.remotes.values()) rp.update(dt, this.g.camera.position);
    this.psTimer -= dt;
    if (this.psTimer <= 0) {
      this.psTimer = 1 / net.rate;
      const p = this.g.player;
      const pk: PlayerPacket = {
        p: v3(p.position),
        v: [r2(p.velocity.x), r2(p.velocity.z)],
        y: r2(p.yaw),
        pi: r2(p.pitch),
        c: r2(p.crouch),
        pr: r2(p.prone),
        a: p.alive ? 1 : 0,
        hp: Math.round(p.health),
        ar: Math.round(p.armor),
        w: this.g.weapons.slots.length ? this.g.weapons.weapon.id : 'pistol',
        sp: p.sprinting ? 1 : 0,
        f: this.g.interactHeld ? 1 : 0,
        rl: this.g.weapons.reloading ? 1 : 0,
        l: p.lit ? 1 : 0,
      };
      net.send('others', { k: 'ps', r: this.myRef, ...pk });
    }
    if (this.role === 'host') {
      this.bsTimer -= dt;
      if (this.bsTimer <= 0) {
        this.bsTimer = 1 / Math.min(15, net.rate);
        const b = this.g.bots.map((x) => [r2(x.position.x), r2(x.position.y), r2(x.position.z), r2(x.yaw), r2(x.aimPitch), r2(x.netCrouch), x.netFlags, WEAPON_IDS.indexOf(x.weapon.id), Math.round(x.health), x.benched ? 1 : 0, x.team === 'blue' ? 0 : 1]);
        const sc = this.g.combatants.map((c) => [this.ref(c), c.kills, c.deaths]);
        net.send('others', { k: 'bs', b, m: this.g.mode.net(), sh: this.botShots, sc, u: [r2(this.g.streaks.uavUntil.blue - this.g.streaks.clock), r2(this.g.streaks.uavUntil.red - this.g.streaks.clock)] });
        this.botShots = [];
      }
    }
  }

  // ------------------------------------------------------------------ inbound
  private receive(from: number, d: NetMsg) {
    const g = this.g;
    switch (d.k) {
      case 'ps': {
        const rp = this.remotes.get(d.r as number);
        if (rp) rp.apply(d as unknown as PlayerPacket);
        break;
      }
      case 'bs': {
        if (this.role !== 'client') break;
        const rows = d.b as number[][];
        // the host may have added bots (survival)
        for (const row of rows.slice(g.bots.length)) g.ensureBots(row[10] ? 'red' : 'blue', g.bots.filter((b) => b.team === (row[10] ? 'red' : 'blue')).length + 1);
        rows.forEach((row, i) => {
          const b = g.bots[i];
          if (!b) return;
          b.remote = true;
          if (!!row[9] !== b.benched) g.bench(b, !!row[9]);
          if (b.benched) return;
          b.netApply(row[0], row[1], row[2], row[3], row[4], row[5], row[6], WEAPON_IDS[row[7]], row[8]);
        });
        g.mode.applyNet(d.m);
        for (const s of d.sh as number[][]) this.renderBotShot(s);
        for (const [ref, k, de] of d.sc as number[][]) {
          const c = this.byRef(ref);
          if (c && !c.isPlayer) {
            c.kills = k;
            c.deaths = de;
          }
        }
        const u = d.u as number[];
        g.streaks.uavUntil.blue = g.streaks.clock + u[0];
        g.streaks.uavUntil.red = g.streaks.clock + u[1];
        break;
      }
      case 'sh': {
        const rp = this.remotes.get(d.r as number);
        const w = WEAPONS[d.w as string];
        if (!rp || !w) break;
        const o = V(d.o as number[]);
        const m = V(d.m as number[]);
        const dirs = d.d as number[][];
        dirs.forEach((dd, i) => g.ballistics.fire(rp, o, V(dd), m, w, dirs.length === 1 || i < 3, true));
        if (!d.sp) g.fx.muzzleFlash(m, V(dirs[0]), w.category === 'SHOTGUN' ? 1.4 : 1);
        audio.gunshot(d.sp ? suppressedSound(w.sound) : w.sound, m);
        g.firingUntil.set(rp, g.time + 0.6);
        if (this.role === 'host') g.noise(rp.position, d.sp ? 25 : w.category === 'SNIPER' ? 120 : 85, rp);
        break;
      }
      case 'hit': {
        const w = d as unknown as WireDamage;
        const victim = this.byRef(w.v);
        if (!victim || !victim.alive || victim.remote) break;
        const info = this.unpackDamage(w);
        const was = victim.alive;
        victim.applyDamage(info);
        g.onDamage(victim, info, was && !victim.alive);
        break;
      }
      case 'died': {
        const w = d as unknown as WireDamage;
        const victim = this.byRef(w.v);
        if (!(victim instanceof RemotePlayer)) break;
        const info = this.unpackDamage(w);
        victim.die(info.direction, info.explosive ? 1 : 0.2, info.zone, !!info.melee);
        if (this.role === 'host') g.processKill(info.attacker, victim, info);
        break;
      }
      case 'feed': {
        if (this.role !== 'client') break;
        const w = d as unknown as WireDamage & { sc: 0 | 1 };
        const key = `${w.v}:${w.a}:${w.wn}:${Math.round(g.time)}`;
        if (key === this.lastFeedKey) break;
        this.lastFeedKey = key;
        const victim = this.byRef(w.v);
        if (!victim) break;
        const info = this.unpackDamage(w);
        const attacker = info.attacker;
        if (w.sc && attacker?.isPlayer) attacker.kills++;
        if (victim instanceof Bot) victim.puppetDie(info.direction, info.explosive ? 1 : info.melee ? 0.1 : 0.2, !!info.melee);
        if (victim instanceof RemotePlayer) victim.die(info.direction, info.explosive ? 1 : 0.2, info.zone, !!info.melee);
        if (attacker?.isPlayer && victim !== attacker) {
          g.hitmarker = { time: g.time, kill: true, headshot: info.headshot };
          audio.hitmarker(true, info.headshot);
          if (info.headshot) g.stats.headshots++;
        }
        g.applyKill(attacker, victim, info, !!w.sc);
        break;
      }
      case 'nade': {
        const owner = this.byRef(d.o as number);
        if (owner) g.grenades.spawn(owner, V(d.p as number[]), V(d.v as number[]), d.f as number, (d.kd as GrenadeKind) ?? (d.s ? 'smoke' : 'frag'));
        break;
      }
      case 'c4x': {
        const owner = this.byRef(d.o as number);
        if (owner) g.grenades.detonate(owner, true);
        break;
      }
      case 'stk': {
        const owner = this.byRef(d.o as number);
        if (owner) g.streaks.call(d.id as StreakId, owner, d.t ? V(d.t as number[]) : undefined, d.an as number, true);
        break;
      }
      case 'rkt': {
        const owner = this.byRef(d.o as number);
        const w = WEAPONS[d.w as string];
        if (owner && w) g.rockets.spawn(owner, V(d.p as number[]), V(d.v as number[]), w, true);
        break;
      }
      case 'bre': {
        const w = g.brk.breaches[d.i as number];
        if (w && !w.broken) g.ballistics.breach(w, 9999, null);
        break;
      }
      case 'car': {
        const c = g.brk.cars[d.i as number];
        if (c && !c.destroyed && c.fuse < 0) c.fuse = 0.05;
        break;
      }
      case 'brd': {
        const b = g.brk.boards[d.i as number];
        if (b && !b.broken) g.brk.damageBoards(b, 9999);
        break;
      }
      case 'evt':
        if (d.e === 'crash') g.startCrash(d.i as number, d.a as number);
        break;
      case 'spawn':
        g.spawnPlayerAt(V(d.p as number[]), d.y as number);
        break;
      case 'grant':
        g.buy(d.item as string);
        audio.mechanical('equip');
        break;
      case 'end': {
        if (this.role !== 'client') break;
        g.endFromNet(d.r as MatchResult, d.fp ? V(d.fp as number[]) : null);
        break;
      }
    }
    void from;
  }

  private renderBotShot(s: number[]) {
    const g = this.g;
    const bot = g.bots[s[0]];
    if (!bot || !bot.alive) return;
    const m = new THREE.Vector3(s[1], s[2], s[3]);
    const w = bot.weapon;
    for (let i = 4; i + 2 < s.length; i += 3) {
      const h = new THREE.Vector3(s[i], s[i + 1], s[i + 2]);
      if (i === 4 || Math.random() < 0.5) g.fx.tracer(m, h);
      g.fx.impact(h, m.clone().sub(h).normalize(), 'concrete');
    }
    g.fx.muzzleFlash(m, new THREE.Vector3(-Math.sin(bot.yaw), 0, -Math.cos(bot.yaw)), w.category === 'SHOTGUN' ? 1.4 : 1);
    audio.gunshot(w.sound, m);
    g.firingUntil.set(bot, g.time + 0.8);
  }

  private dropPeer(peerId: number) {
    const rp = this.remotes.get(1000 + peerId);
    if (!rp) return;
    this.g.message(`${rp.name} LEFT`, '', 'warning');
    this.g.scene.remove(rp.model.root);
    this.remotes.delete(rp.id);
    this.g.refreshCombatants();
  }
}
