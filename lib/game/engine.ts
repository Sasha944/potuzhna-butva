import { Terrain } from './terrain';
import { getChar, WEAPONS, type CharDef, type CharId, type WeaponDef } from './characters';
import { drawCharacter, drawProjectile, loadSprites } from './draw';
import { sfx } from './audio';
import { RIGS } from './rig';
import { spawnOffset, type Pose } from './sprites';

export const W = 1280;
export const H = 720;
const WATER = 668;
const G = 0.25;
const GAP_L = 572;
const GAP_R = 708;
const TURN_FRAMES = 30 * 60;
const WIND_ACCEL = 0.02;

export type Difficulty = 'easy' | 'normal' | 'hard';

export interface Input {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  fire: boolean;
  jump: boolean;
}

interface Fighter {
  def: CharDef;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  shownHp: number;
  facing: 1 | -1;
  aim: number;
  onGround: boolean;
  zone: [number, number];
  walkT: number;
  hurt: number;
  dead: boolean;
  drowning: boolean;
  isBot: boolean;
  holding: boolean;
  // ── анімація ──
  /** кут руки з предметом */
  arm: number;
  throwLean: number;
  moveLean: number;
  legB: number;
  legF: number;
  /** кадри «присідання» після приземлення */
  land: number;
  /** летить після вибуху (крутиться) */
  flung: boolean;
  spin: number;
  /** кадри до появи нового предмета в руці */
  reload: number;
  /** 0..1 — анімація появи предмета */
  pop: number;
  egg: boolean;
  walkedAt: number;
  slope: number;
  /** нахил по схилу (санчата Санича) */
  tilt: number;
  /** кадри «обпеченості» */
  burn: number;
  /** накопичена шкода від вогню (показуємо пачкою) */
  burnAcc: number;
  /** пауза між опіками від вогню на землі */
  fireCd: number;
}

interface Fire { x: number; y: number; life: number; max: number; tick: number; }

const ANIM_DEFAULTS = {
  arm: 0, throwLean: 0, moveLean: 0, legB: 0, legF: 0, land: 0, flung: false, spin: 0,
  reload: 0, pop: 1, egg: false, walkedAt: -10, slope: 0, tilt: 0, burn: 0, burnAcc: 0, fireCd: 0,
};

interface ThrowSeq {
  fi: number;
  power: number;
  angles: number[];
  idx: number;
  stage: 'swing' | 'recover' | 'windup';
  t: number;
  from: number;
}

/** Тривалість фаз кидка, кадри (60 кадрів = 1 с). */
const SWING = 7;
const RECOVER = 10;
const WINDUP = 14;

interface Proj {
  w: WeaponDef;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  owner: number;
  age: number;
  fuse: number;
  alive: boolean;
}

interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; color: string; size: number; grav: number;
}

interface FloatText { x: number; y: number; text: string; life: number; color: string; }

type Phase = 'intro' | 'aim' | 'resolve' | 'over';

const BOT_ERR: Record<Difficulty, { angle: number; power: number }> = {
  easy: { angle: 9, power: 0.09 },
  normal: { angle: 4, power: 0.04 },
  hard: { angle: 1.2, power: 0.012 },
};

export interface GameOptions {
  player: CharId;
  bot: CharId;
  difficulty: Difficulty;
  onOver: (playerWon: boolean) => void;
}

export class Game {
  private ctx: CanvasRenderingContext2D;
  private terrain: Terrain;
  /** @internal відкрито для відладки */
  fighters: Fighter[];
  private projectiles: Proj[] = [];
  private particles: Particle[] = [];
  private fires: Fire[] = [];
  private texts: FloatText[] = [];
  private clouds: { x: number; y: number; s: number }[] = [];
  private mountains: number[] = [];
  private sky: CanvasGradient;

  private phase: Phase = 'intro';
  private phaseT = 0;
  private active = 0;
  private turnTimer = TURN_FRAMES;
  private wind = 0;
  private charging = false;
  private power = 0;
  private settle = 0;
  private shake = 0;
  private t = 0;
  private prevJump = false;
  private winner = -1;
  private throwSeq: ThrowSeq | null = null;

  private bot = { stage: 'think' as 'think' | 'walk' | 'aim' | 'charge' | 'done', timer: 0, walkDir: 0 as -1 | 0 | 1, angle: 45, power: 0.5 };

  private raf = 0;
  private last = 0;
  private acc = 0;
  private opts: GameOptions;
  input: Input = { left: false, right: false, up: false, down: false, fire: false, jump: false };

  constructor(canvas: HTMLCanvasElement, opts: GameOptions) {
    this.opts = opts;
    // чітка картинка на retina-екранах
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    this.ctx = canvas.getContext('2d')!;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    loadSprites();
    this.terrain = new Terrain(W, H);
    const x0 = 90 + Math.random() * (GAP_L - 240);
    const x1 = GAP_R + 150 + Math.random() * (W - GAP_R - 240);
    this.terrain.generate(GAP_L, GAP_R, [x0, x1]);

    const spawn = (x: number, zone: [number, number], def: CharDef, isBot: boolean, facing: 1 | -1): Fighter => ({
      def, x, y: this.terrain.groundY(x), vx: 0, vy: 0, hp: 100, shownHp: 100, facing,
      aim: 40, onGround: true, zone, walkT: 0, hurt: 0, dead: false, drowning: false, isBot, holding: true,
      ...ANIM_DEFAULTS,
    });
    this.fighters = [
      spawn(x0, [20, GAP_L - 16], getChar(opts.player), false, 1),
      spawn(x1, [GAP_R + 16, W - 20], getChar(opts.bot), true, -1),
    ];

    this.sky = this.ctx.createLinearGradient(0, 0, 0, H);
    this.sky.addColorStop(0, '#5ec8ff');
    this.sky.addColorStop(0.65, '#bfe9ff');
    this.sky.addColorStop(1, '#ffe7c2');
    for (let i = 0; i < 7; i++) this.clouds.push({ x: Math.random() * W, y: 40 + Math.random() * 180, s: 0.6 + Math.random() * 0.8 });
    const ph = Math.random() * 10;
    for (let x = 0; x <= W; x += 16) this.mountains.push(330 + Math.sin(x * 0.008 + ph) * 50 + Math.sin(x * 0.023 + ph * 2) * 22);
    this.newWind();
  }

  start() {
    this.last = performance.now();
    const loop = (now: number) => {
      this.acc += Math.min(100, now - this.last);
      this.last = now;
      while (this.acc >= 1000 / 60) {
        this.step();
        this.acc -= 1000 / 60;
      }
      this.render();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
  }

  // ───────────────────────── логіка ─────────────────────────

  private newWind() {
    this.wind = Math.round((Math.random() * 2 - 1) * 10) / 10;
  }

  private step() {
    this.t++;
    this.phaseT++;
    if (this.shake > 0) this.shake *= 0.88;

    if (this.phase === 'intro' && this.phaseT > 90) this.beginTurn(0);

    if (this.phase === 'aim') {
      const f = this.fighters[this.active];
      if (f.isBot) this.botStep(f);
      else this.humanStep(f);
      if (this.phase === 'aim') {
        this.turnTimer--;
        if (this.turnTimer <= 0) {
          if (this.charging) this.fire(f, this.power);
          else this.toResolve();
        }
        if (this.fighters.some((x) => x.dead)) this.toResolve();
      }
    }

    this.updateThrow();
    for (const f of this.fighters) this.physics(f);
    this.fighters.forEach((f, i) => this.animate(f, i));
    this.updateProjectiles();
    this.updateFires();
    this.updateParticles();

    if (this.phase === 'resolve') {
      const calm = !this.throwSeq && this.fires.length === 0 && this.projectiles.length === 0 && this.fighters.every((f) => f.dead || (f.onGround && f.vx === 0));
      this.settle = calm ? this.settle + 1 : 0;
      if (this.settle > 45) this.endTurn();
    }
  }

  private beginTurn(i: number) {
    this.active = i;
    this.phase = 'aim';
    this.phaseT = 0;
    this.turnTimer = TURN_FRAMES;
    this.charging = false;
    this.power = 0;
    for (const f of this.fighters) {
      if (!f.holding) { f.holding = true; f.pop = 0; }
      f.reload = 0;
    }
    this.bot.stage = 'think';
    this.bot.timer = 40 + Math.random() * 30;
    const f = this.fighters[i];
    const enemy = this.fighters[1 - i];
    f.facing = enemy.x > f.x ? 1 : -1;
  }

  private toResolve() {
    this.phase = 'resolve';
    this.phaseT = 0;
    this.charging = false;
    this.settle = 0;
  }

  private endTurn() {
    const [a, b] = this.fighters;
    if (a.dead || b.dead) {
      this.phase = 'over';
      this.phaseT = 0;
      this.winner = a.dead && b.dead ? -1 : a.dead ? 1 : 0;
      const playerWon = this.winner === 0;
      sfx(playerWon ? 'win' : 'lose');
      setTimeout(() => this.opts.onOver(playerWon), 1200);
      return;
    }
    this.newWind();
    this.beginTurn(1 - this.active);
  }

  private humanStep(f: Fighter) {
    const inp = this.input;
    if (!this.charging) {
      if (inp.left) this.walk(f, -1);
      else if (inp.right) this.walk(f, 1);
      if (inp.up) f.aim = Math.min(86, f.aim + 1);
      if (inp.down) f.aim = Math.max(-25, f.aim - 1);
      if (inp.jump && !this.prevJump) this.jump(f);
    }
    this.prevJump = inp.jump;
    if (inp.fire) {
      if (!this.charging && f.onGround) {
        this.charging = true;
        this.power = 0;
      }
      if (this.charging) {
        this.power = Math.min(1, this.power + 1 / 80);
        if (this.power >= 1) this.fire(f, 1);
      }
    } else if (this.charging) {
      this.fire(f, this.power);
    }
  }

  private walk(f: Fighter, dir: -1 | 1) {
    f.facing = dir;
    if (!f.onGround) return;
    // вгору — повільніше, вниз — трохи швидше
    const nx = f.x + dir * f.def.speed * (f.slope > 0.15 ? 0.65 : f.slope < -0.15 ? 1.15 : 1);
    if (nx < f.zone[0] || nx > f.zone[1]) return;
    let ny = f.y;
    if (this.terrain.isSolid(nx, ny - 1)) {
      let ok = false;
      for (let dy = 1; dy <= 7; dy++) {
        if (!this.terrain.isSolid(nx, ny - 1 - dy)) { ny -= dy; ok = true; break; }
      }
      if (!ok) return;
    }
    if (this.terrain.isSolid(nx, ny - f.def.h * 0.8)) return;
    // прилипання вниз по схилу
    if (!this.terrain.isSolid(nx, ny)) {
      for (let dy = 1; dy <= 7; dy++) {
        if (this.terrain.isSolid(nx, ny + dy)) { ny += dy - 1; break; }
      }
    }
    const dy = ny - f.y;
    f.slope = f.slope * 0.7 + Math.max(-0.6, Math.min(0.6, -dy / Math.max(0.5, Math.abs(nx - f.x)))) * 0.3;
    f.x = nx;
    f.y = ny;
    f.walkT += 0.28;
    f.walkedAt = this.t;
  }

  private jump(f: Fighter) {
    if (!f.onGround) return;
    f.vy = -5.4;
    f.vx = f.facing * 2;
    f.onGround = false;
    f.land = 0;
  }

  /** Точка вильоту снаряда: рука в позі кидка (з ригу спрайта). */
  private muzzle(f: Fighter) {
    const o = spawnOffset(f.def);
    return { x: f.x + o.x * f.facing, y: f.y + o.y - this.hover(f) };
  }

  /** Початок кидка: снаряди вилітають з анімацією (яйця — двома окремими кидками). */
  private fire(f: Fighter, power: number) {
    const w = WEAPONS[f.def.weapon];
    const angles: number[] = [];
    for (let i = 0; i < w.count; i++) {
      // розкид завжди «вперед»: жоден снаряд не летить назад при вертикальному прицілі
      angles.push(Math.max(-25, Math.min(89, f.aim + (i - (w.count - 1) / 2) * w.spread)));
    }
    this.throwSeq = { fi: this.fighters.indexOf(f), power, angles, idx: 0, stage: 'swing', t: 0, from: f.arm };
    this.toResolve();
  }

  private spawnProjectile(f: Fighter, owner: number, w: WeaponDef, ang: number, power: number, shot: number) {
    const a = (ang * Math.PI) / 180;
    const sp = (3 + power * w.speed) * (shot > 0 ? 0.97 : 1);
    const m = this.muzzle(f);
    this.projectiles.push({
      w, x: m.x, y: m.y, vx: Math.cos(a) * sp * f.facing, vy: -Math.sin(a) * sp,
      rot: 0, owner, age: 0, fuse: w.fuse, alive: true,
    });
    sfx(`shoot_${w.kind}`);
  }

  private updateThrow() {
    const q = this.throwSeq;
    if (!q) return;
    const f = this.fighters[q.fi];
    const rig = RIGS[f.def.id];
    const w = WEAPONS[f.def.weapon];
    q.t++;
    if (q.stage === 'swing') {
      // різкий мах уперед (прискорюється)
      const k = Math.min(1, q.t / SWING);
      const e = k * k;
      f.arm = q.from + (rig.release - q.from) * e;
      f.throwLean = -0.07 + 0.17 * e;
      if (q.t >= SWING) {
        this.spawnProjectile(f, q.fi, w, q.angles[q.idx], q.power, q.idx);
        f.egg = false;
        if (q.idx === q.angles.length - 1 && rig.hasItem) {
          f.holding = false;
          f.reload = 40;
        }
        q.stage = 'recover';
        q.t = 0;
      }
    } else if (q.stage === 'recover') {
      const k = Math.min(1, q.t / RECOVER);
      const e = 1 - (1 - k) * (1 - k);
      f.arm = rig.release * (1 - e);
      f.throwLean = 0.1 * (1 - e);
      if (q.t >= RECOVER) {
        q.idx++;
        if (q.idx < q.angles.length) {
          q.stage = 'windup';
          q.t = 0;
        } else {
          this.throwSeq = null;
        }
      }
    } else {
      // замах для наступного кидка (друге яйце)
      const k = Math.min(1, q.t / WINDUP);
      const e = 1 - (1 - k) * (1 - k);
      f.arm = rig.wind * Math.min(1, 0.4 + q.power) * e;
      f.throwLean = -0.07 * e;
      f.egg = f.def.weapon === 'egg';
      if (q.t >= WINDUP) {
        q.stage = 'swing';
        q.t = 0;
        q.from = f.arm;
      }
    }
  }

  /** Анімація ніг, нахилів, рук у спокої/заряді, перезарядки предмета. */
  private animate(f: Fighter, i: number) {
    const rig = RIGS[f.def.id];
    const to = (a: number, b: number, k: number) => a + (b - a) * k;
    if (!(this.throwSeq && this.throwSeq.fi === i)) {
      const charging = i === this.active && this.charging && this.phase === 'aim';
      const k = charging ? Math.min(1, this.power / 0.3) : 0;
      f.arm = to(f.arm, rig.wind * k, 0.25);
      f.throwLean = to(f.throwLean, -0.07 * k, 0.2);
      f.egg = f.def.weapon === 'egg' && charging;
    }
    const moving = f.walkedAt >= this.t - 1;
    let tb = 0, tf = 0, lean = 0;
    if (f.dead) {
      tb = 0; tf = 0;
    } else if (!f.onGround) {
      // у повітрі: ноги «бігом», нахил за швидкістю
      if (f.vy < 0) { tb = 0.5; tf = -0.6; } else { tb = 0.22; tf = -0.32; }
      lean = Math.max(-0.25, Math.min(0.25, f.vx * f.facing * 0.04));
      if (f.def.id === 'sanych') lean = f.vy < 0 ? -0.14 : 0.1;
    } else if (moving) {
      const sw = Math.sin(f.walkT);
      tb = sw * 0.42;
      tf = -sw * 0.42;
      lean = f.slope * 0.35;
    } else {
      f.slope *= 0.8;
    }
    f.legB = to(f.legB, tb, 0.35);
    f.legF = to(f.legF, tf, 0.35);
    f.moveLean = to(f.moveLean, lean, 0.15);
    if (f.land > 0) f.land--;
    if (f.flung && !f.onGround) f.spin += f.vx * f.facing * 0.012;
    else f.spin *= 0.8;
    if (f.reload > 0 && --f.reload === 0) {
      f.holding = true;
      f.pop = 0;
    }
    if (f.pop < 1) f.pop = Math.min(1, f.pop + 0.07);
  }

  /** Санич ширяє над землею: висота над ногами (ігрові пікселі). */
  private hover(f: Fighter) {
    if (f.def.id !== 'sanych' || f.dead) return 0;
    const i = this.fighters.indexOf(f);
    return 16 + Math.sin(this.t * 0.04 + i * 2) * 13 + Math.sin(this.t * 0.11) * 3;
  }

  /** Перша тверда точка під x, шукаючи біля рівня y. */
  private groundNear(x: number, y: number) {
    for (let yy = Math.round(y) - 14; yy <= y + 24; yy++) if (this.terrain.isSolid(x, yy)) return yy;
    return y + 24;
  }

  /**
   * Як стоїть на нерівній землі: точка малювання (нижча ступня торкається землі),
   * на скільки підняти кожну ногу, нахил санчат.
   */
  private stance(f: Fighter) {
    const res = { y: f.y, legBY: 0, legFY: 0, tilt: 0 };
    if (!f.onGround || f.dead || f.drowning) return res;
    const rig = RIGS[f.def.id];
    const s = f.def.h / rig.h;
    if (rig.legs) {
      const bx = f.x + (rig.legs.back[0] - rig.feet[0]) * s * f.facing;
      const fx = f.x + (rig.legs.front[0] - rig.feet[0]) * s * f.facing;
      const gb = this.groundNear(bx, f.y), gf = this.groundNear(fx, f.y);
      const low = Math.min(f.y + 22, Math.max(gb, gf));
      res.y = low;
      res.legBY = Math.max(0, Math.min(24, low - gb));
      res.legFY = Math.max(0, Math.min(24, low - gf));
      // легкий нахил корпусу по схилу
      const [xl, yl, xr, yr] = bx < fx ? [bx, gb, fx, gf] : [fx, gf, bx, gb];
      const worldAng = Math.atan2(yr - yl, Math.max(1, xr - xl));
      res.tilt = Math.max(-0.12, Math.min(0.12, worldAng * 0.3)) * f.facing;
    } else {
      const half = rig.w * s * 0.33;
      const gl = this.groundNear(f.x - half, f.y), gr = this.groundNear(f.x + half, f.y);
      const ang = Math.max(-0.45, Math.min(0.45, Math.atan2(gr - gl, half * 2)));
      res.tilt = ang * f.facing;
      res.y = Math.max(f.y, (gl + gr) / 2) + 2;
    }
    return res;
  }

  private poseFor(f: Fighter): Pose {
    const landK = f.land / 12;
    let sx = 1 + landK * 0.1;
    let sy = 1 - landK * 0.14;
    if (!f.onGround && f.vy < -1) {
      sy *= 1.06;
      sx *= 0.96;
    }
    if (!f.dead) sy *= 1 + Math.sin(this.t * 0.08 + f.x * 0.01) * 0.012;
    const moving = f.walkedAt >= this.t - 1;
    const bob = f.dead ? 0 : f.def.id === 'sanych' ? this.hover(f) + (moving ? Math.abs(Math.sin(f.walkT * 2)) * 2 : 0)
      : moving ? Math.abs(Math.sin(f.walkT)) * 2.5 : 0;
    const st = this.stance(f);
    f.tilt += (st.tilt - f.tilt) * 0.25;
    return {
      arm: f.arm, lean: f.throwLean + f.moveLean + f.spin + f.tilt + (f.def.id === 'sanych' && !f.dead ? Math.cos(this.t * 0.04) * 0.06 : 0), legB: f.legB, legF: f.legF, sx, sy,
      showItem: f.holding, itemPop: f.pop, egg: f.egg, bob, legBY: st.legBY, legFY: st.legFY,
      burn: Math.min(1, f.burn / 60),
    };
  }

  private physics(f: Fighter) {
    if (f.hurt > 0) f.hurt--;
    f.shownHp += (f.hp - f.shownHp) * 0.1;
    if (f.drowning) {
      f.y += 0.6;
      return;
    }
    if (!f.onGround) {
      f.vy = Math.min(12, f.vy + G);
      const steps = Math.ceil(Math.max(Math.abs(f.vx), Math.abs(f.vy)) / 2) || 1;
      for (let s = 0; s < steps; s++) {
        const nx = f.x + f.vx / steps;
        const ny = f.y + f.vy / steps;
        if (this.terrain.isSolid(nx, ny - f.def.h * 0.5)) f.vx = -f.vx * 0.2;
        else f.x = nx;
        if (f.vy < 0) {
          if (this.terrain.isSolid(f.x, ny - f.def.h)) f.vy = 0;
          else f.y = ny;
        } else if (this.terrain.isSolid(f.x, ny)) {
          let yy = ny;
          let k = 0;
          while (this.terrain.isSolid(f.x, yy - 1) && k < 30) { yy--; k++; }
          f.y = yy;
          const impact = f.vy;
          if (impact > 2.5) f.land = 12;
          if (impact > 9.8 && !f.dead) {
            // падіння з великої висоти шкодить
            const dmg = Math.round((impact - 9.8) * 7);
            f.hp = Math.max(0, f.hp - dmg);
            f.hurt = 20;
            this.texts.push({ x: f.x, y: f.y - f.def.h - 10, text: `-${dmg}`, life: 60, color: '#ff9b4d' });
            if (f.hp <= 0) f.dead = true;
          }
          f.vy = 0;
          f.vx = 0;
          f.onGround = true;
          f.flung = false;
          break;
        } else {
          f.y = ny;
        }
      }
    } else if (!this.terrain.isSolid(f.x, f.y)) {
      let snapped = false;
      for (let dy = 1; dy <= 3; dy++) {
        if (this.terrain.isSolid(f.x, f.y + dy)) { f.y += dy - 1; snapped = true; break; }
      }
      if (!snapped) f.onGround = false;
    }
    if (!f.dead && (f.y > WATER + 4 || f.x < -40 || f.x > W + 40)) this.drown(f);
  }

  private drown(f: Fighter) {
    f.dead = true;
    f.drowning = true;
    f.hp = 0;
    f.onGround = true;
    f.vx = f.vy = 0;
    sfx('splash');
    this.splash(f.x, WATER, 30);
    this.texts.push({ x: f.x, y: WATER - 60, text: 'БУЛЬ!', life: 90, color: '#7fd4ff' });
  }

  private updateProjectiles() {
    for (const p of this.projectiles) {
      if (!p.alive) continue;
      p.age++;
      p.vx += this.wind * WIND_ACCEL * p.w.wind;
      p.vy += G;
      p.rot += p.w.spin * Math.sign(p.vx || 1);
      if (p.w.kind === 'flamingo' && p.vy > 0.5) {
        // на спуску фламіндіч спалахує
        const k = Math.min(1, p.vy / 5);
        const n = Math.random() < k ? 2 : 1;
        for (let q = 0; q < n; q++) this.flame(p.x - p.vx * 2, p.y - p.vy * 2, 4 + k * 5, k);
      }
      const sp = Math.hypot(p.vx, p.vy);
      const steps = Math.max(1, Math.ceil(sp / 3));
      for (let s = 0; s < steps && p.alive; s++) {
        const dx = p.vx / steps, dy = p.vy / steps;
        p.x += dx;
        p.y += dy;
        const hitF = this.fighters.findIndex(
          (f, i) => !f.dead && i !== p.owner &&
            Math.abs(p.x - f.x) < f.def.w / 2 + 10 && p.y < f.y + 4 - this.hover(f) && p.y > f.y - f.def.h - 6 - this.hover(f),
        );
        if (hitF >= 0) {
          this.explode(p);
          break;
        }
        if (this.terrain.isSolid(p.x, p.y)) {
          if (p.w.bounce) {
            p.x -= dx;
            p.y -= dy;
            if (this.terrain.isSolid(p.x, p.y + 3)) {
              p.vy = -p.vy * 0.35;
              if (Math.abs(p.vy) < 1) p.vy = 0;
              p.vx *= 0.9;
            } else {
              p.vx = -p.vx * 0.5;
            }
            break;
          }
          this.explode(p);
          break;
        }
      }
      if (!p.alive) continue;
      if (p.fuse > 0 && --p.fuse === 0) this.explode(p);
      else if (p.y > WATER) {
        p.alive = false;
        this.splash(p.x, WATER, 12);
        sfx('splash');
      } else if (p.x < -300 || p.x > W + 300) p.alive = false;
    }
    this.projectiles = this.projectiles.filter((p) => p.alive);
  }

  private explode(p: Proj) {
    p.alive = false;
    const w = p.w;
    this.terrain.carve(p.x, p.y, w.carve);
    for (const f of this.fighters) {
      if (f.dead) continue;
      const cx = f.x, cy = f.y - f.def.h / 2;
      const dist = Math.max(0, Math.hypot(cx - p.x, cy - p.y) - f.def.w * 0.4);
      if (dist >= w.blast) continue;
      const k = 1 - dist / w.blast;
      const dmg = Math.round(w.damage * (0.35 + 0.65 * k));
      f.hp = Math.max(0, f.hp - dmg);
      f.hurt = 30;
      let nx = cx - p.x, ny = cy - p.y;
      const len = Math.hypot(nx, ny) || 1;
      nx /= len; ny /= len;
      const imp = w.knock * (1.5 + 4.5 * k);
      f.vx += nx * imp;
      f.vy = Math.min(f.vy + ny * imp, -(1.2 + 3 * k) * w.knock);
      f.onGround = false;
      f.flung = true;
      this.texts.push({ x: f.x, y: f.y - f.def.h - 10, text: `-${dmg}`, life: 70, color: '#ff4d4d' });
      if (f.hp <= 0) {
        f.dead = true;
        this.texts.push({ x: f.x, y: f.y - f.def.h - 34, text: 'НОКАУТ!', life: 100, color: '#ffe14d' });
      } else sfx('hurt');
    }
    // частинки
    if (w.kind === 'egg') {
      for (let i = 0; i < 14; i++) this.particle(p.x, p.y, i % 3 ? '#fff8e7' : '#ffc21a', 3, 3);
      sfx('splat');
    } else if (w.kind === 'shovel') {
      for (let i = 0; i < 12; i++) this.particle(p.x, p.y, i % 2 ? '#8a5a2b' : '#ffffff', 2.5, 4);
      this.texts.push({ x: p.x, y: p.y - 20, text: 'БАМЦ!', life: 50, color: '#ffffff' });
      sfx('clang');
    } else {
      const n = w.kind === 'flamingo' ? 40 : 30;
      for (let i = 0; i < n; i++) {
        const c = ['#ffb02e', '#ff5a1f', '#ffe14d', '#8a5a2b', '#555'][i % 5];
        this.particle(p.x, p.y, c, 4 + Math.random() * 3, 6);
      }
      if (w.kind === 'flamingo') {
        for (let i = 0; i < 8; i++) this.particle(p.x, p.y, '#ff7eb6', 3, 5);
        // палаюча калюжа навколо місця влучання
        for (let k = -2; k <= 2; k++) {
          const fx = p.x + k * 17 + (Math.random() - 0.5) * 8;
          const gy = this.groundNear(fx, p.y + 10);
          if (gy - p.y > 70 || gy >= WATER) continue;
          const life = 100 + Math.random() * 40;
          this.fires.push({ x: fx, y: gy, life, max: life, tick: Math.floor(Math.random() * 15) });
        }
      }
      sfx('boom');
    }
    this.shake = Math.max(this.shake, w.blast / 6);
  }

  private particle(x: number, y: number, color: string, size: number, speed: number) {
    const a = Math.random() * Math.PI * 2;
    const s = Math.random() * speed;
    const life = 30 + Math.random() * 30;
    this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2, life, max: life, color, size, grav: 0.18 });
  }

  /** Язичок полум'я (частинка, що летить угору). */
  private flame(x: number, y: number, size: number, k = 1) {
    const life = 14 + Math.random() * 14;
    const col = Math.random() < 0.35 ? '#fff17a' : Math.random() < 0.6 ? '#ffb02e' : '#ff5a1f';
    this.particles.push({
      x: x + (Math.random() - 0.5) * 8, y: y + (Math.random() - 0.5) * 6,
      vx: (Math.random() - 0.5) * 0.8, vy: -0.8 - Math.random() * 1.6 * k,
      life, max: life, color: col, size, grav: -0.03,
    });
  }

  private smoke(x: number, y: number) {
    const life = 40 + Math.random() * 30;
    this.particles.push({
      x: x + (Math.random() - 0.5) * 10, y, vx: (Math.random() - 0.5) * 0.6 + this.wind * 0.3, vy: -0.6 - Math.random() * 0.6,
      life, max: life, color: 'rgba(70,60,60,0.5)', size: 5 + Math.random() * 4, grav: -0.005,
    });
  }

  /** Вогонь на землі: палить тих, хто стоїть поруч; обпечені ще трохи тліють. */
  private updateFires() {
    for (const fr of this.fires) {
      fr.life--;
      fr.tick++;
      // вогонь «сидить» на землі (якщо землю вибили — падає)
      if (!this.terrain.isSolid(fr.x, fr.y)) fr.y = this.groundNear(fr.x, fr.y + 8);
      if (fr.y >= WATER) fr.life = 0;
      const k = fr.life / fr.max;
      if (Math.random() < 0.55 + k * 0.4) this.flame(fr.x, fr.y - 2, 3 + k * 5, 0.6 + k);
      if (Math.random() < 0.06) this.smoke(fr.x, fr.y - 18);
      {
        for (const f of this.fighters) {
          if (f.dead || f.fireCd > 0) continue;
          const hy = f.y - this.hover(f);
          if (Math.abs(fr.x - f.x) < f.def.w / 2 + 6 && fr.y > hy - f.def.h && fr.y < hy + 14) {
            if (f.burn <= 0) {
              this.texts.push({ x: f.x, y: f.y - f.def.h - 30, text: 'ПЕЧЕ!', life: 60, color: '#ff9b2e' });
            }
            f.burn = 150;
            f.fireCd = 16;
            this.burnHit(f, 1);
          }
        }
      }
    }
    this.fires = this.fires.filter((f) => f.life > 0);
    // обпечені: тліють, димлять, потроху втрачають здоров'я
    for (const f of this.fighters) {
      if (f.fireCd > 0) f.fireCd--;
      if (f.burn <= 0 || f.dead) { if (f.dead) f.burn = 0; continue; }
      f.burn--;
      const hy = f.y - this.hover(f);
      if (Math.random() < 0.25) this.smoke(f.x, hy - f.def.h * 0.85);
      if (f.burn > 90 && Math.random() < 0.5) this.flame(f.x + (Math.random() - 0.5) * f.def.w * 0.6, hy - f.def.h * (0.3 + Math.random() * 0.6), 4, 0.8);
      if (f.burn % 40 === 0) this.burnHit(f, 1);
      if (f.burn % 30 === 0 && f.burnAcc > 0) {
        this.texts.push({ x: f.x, y: f.y - f.def.h - 10, text: `-${f.burnAcc}`, life: 50, color: '#ff9b2e' });
        f.burnAcc = 0;
      }
    }
  }

  private burnHit(f: Fighter, dmg: number) {
    f.hp = Math.max(0, f.hp - dmg);
    f.burnAcc += dmg;
    f.hurt = Math.max(f.hurt, 8);
    if (f.hp <= 0 && !f.dead) {
      f.dead = true;
      this.texts.push({ x: f.x, y: f.y - f.def.h - 34, text: 'ПІДСМАЖЕНО!', life: 100, color: '#ffe14d' });
    }
  }

  private splash(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const life = 30 + Math.random() * 25;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 20, y, vx: (Math.random() - 0.5) * 4, vy: -2 - Math.random() * 5,
        life, max: life, color: i % 2 ? '#bfe9ff' : '#5ab0ff', size: 3, grav: 0.25,
      });
    }
  }

  private updateParticles() {
    for (const p of this.particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.grav;
      p.life--;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const t of this.texts) { t.y -= 0.6; t.life--; }
    this.texts = this.texts.filter((t) => t.life > 0);
    for (const c of this.clouds) {
      c.x += 0.15 + this.wind * 0.6;
      if (c.x > W + 120) c.x = -120;
      if (c.x < -120) c.x = W + 120;
    }
  }

  // ───────────────────────── бот ─────────────────────────

  private botStep(f: Fighter) {
    const b = this.bot;
    b.timer--;
    switch (b.stage) {
      case 'think':
        if (b.timer <= 0) {
          b.stage = 'walk';
          b.walkDir = Math.random() < 0.6 ? (Math.random() < 0.5 ? -1 : 1) : 0;
          b.timer = 20 + Math.random() * 50;
        }
        break;
      case 'walk':
        if (b.walkDir) this.walk(f, b.walkDir);
        if (b.timer <= 0) {
          const enemy = this.fighters[1 - this.active];
          f.facing = enemy.x > f.x ? 1 : -1;
          this.planShot(f, enemy);
          b.stage = 'aim';
        }
        break;
      case 'aim': {
        const d = b.angle - f.aim;
        f.aim += Math.sign(d) * Math.min(Math.abs(d), 1.2);
        if (Math.abs(d) < 0.5) {
          b.stage = 'charge';
          this.charging = true;
          this.power = 0;
        }
        break;
      }
      case 'charge':
        this.power = Math.min(1, this.power + 1 / 80);
        if (this.power >= b.power) {
          b.stage = 'done';
          this.fire(f, b.power);
        }
        break;
    }
  }

  private planShot(f: Fighter, enemy: Fighter) {
    const w = WEAPONS[f.def.weapon];
    const tx = enemy.x, ty = enemy.y - 8;
    let best = { score: Infinity, angle: 45, power: 0.6 };
    for (let ang = 5; ang <= 85; ang += 2.5) {
      for (let pw = 0.2; pw <= 1.0001; pw += 0.025) {
        const hit = this.simulate(f, w, ang, pw);
        let score = Math.hypot(hit.x - tx, hit.y - ty);
        if (Math.hypot(hit.x - f.x, hit.y - f.y) < w.blast + 20) score += 1000;
        if (score < best.score) best = { score, angle: ang, power: pw };
      }
    }
    const err = BOT_ERR[this.opts.difficulty];
    this.bot.angle = Math.max(2, Math.min(88, best.angle + (Math.random() * 2 - 1) * err.angle));
    this.bot.power = Math.max(0.15, Math.min(1, best.power + (Math.random() * 2 - 1) * err.power));
  }

  private simulate(f: Fighter, w: WeaponDef, ang: number, pw: number) {
    const a = (ang * Math.PI) / 180;
    const speed = 3 + pw * w.speed;
    const m = this.muzzle(f);
    let x = m.x, y = m.y;
    let vx = Math.cos(a) * speed * f.facing, vy = -Math.sin(a) * speed;
    for (let i = 0; i < 400; i++) {
      vx += this.wind * WIND_ACCEL * w.wind;
      vy += G;
      const steps = Math.max(1, Math.ceil(Math.hypot(vx, vy) / 3));
      for (let s = 0; s < steps; s++) {
        x += vx / steps;
        y += vy / steps;
        if (this.terrain.isSolid(x, y) || y > WATER) return { x, y };
      }
      if (x < -300 || x > W + 300) break;
    }
    return { x, y: 9999 };
  }

  // ───────────────────────── рендер ─────────────────────────

  private render() {
    const c = this.ctx;
    c.save();
    if (this.shake > 0.5) c.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);

    c.fillStyle = this.sky;
    c.fillRect(-20, -20, W + 40, H + 40);
    // сонце з променями
    c.save();
    c.translate(1080, 110);
    c.rotate(this.t * 0.002);
    c.fillStyle = 'rgba(255, 240, 170, 0.35)';
    for (let k = 0; k < 12; k++) {
      c.rotate(Math.PI / 6);
      c.beginPath();
      c.moveTo(-10, 0);
      c.lineTo(10, 0);
      c.lineTo(0, 110);
      c.closePath();
      c.fill();
    }
    c.restore();
    c.fillStyle = '#ffe98a';
    c.strokeStyle = '#f2b544';
    c.lineWidth = 5;
    c.beginPath();
    c.arc(1080, 110, 44, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    for (const cl of this.clouds) this.drawCloud(cl.x, cl.y, cl.s);
    // дві смуги гір: дальня світліша, ближча темніша, з м'яким контуром
    const ridge = (off: number, amp: number, fill: string, line: string) => {
      c.beginPath();
      c.moveTo(0, H);
      this.mountains.forEach((y, i) => c.lineTo(i * 16, off + (y - 330) * amp));
      c.lineTo(W, H);
      c.closePath();
      c.fillStyle = fill;
      c.fill();
      c.strokeStyle = line;
      c.lineWidth = 3;
      c.stroke();
    };
    ridge(300, 1.1, '#a9c9e6', '#87a9cc');
    c.save();
    c.translate(-260, 0);
    ridge(400, -0.7, '#86b3a3', '#5f8f7f');
    c.translate(W * 0.75, 0);
    ridge(410, 0.6, '#86b3a3', '#5f8f7f');
    c.restore();

    c.drawImage(this.outlinedTerrain(), 0, 0);
    c.drawImage(this.terrain.decoCanvas, 0, 0);
    c.drawImage(this.terrain.steelCanvas, 0, 0);

    this.fighters.forEach((f) => {
      if (f.dead && f.drowning) return;
      // тінь під ногами — «прив'язує» персонажа до землі
      const gy = f.onGround ? this.stance(f).y : this.groundNear(f.x, f.y + 30);
      const air = Math.max(0, Math.min(1, (gy - f.y + this.hover(f)) / 120));
      c.fillStyle = `rgba(30, 15, 5, ${0.32 * (1 - air)})`;
      c.beginPath();
      c.ellipse(f.x, gy - 1, f.def.w * 0.62 * (1 - air * 0.5), 6 * (1 - air * 0.5), 0, 0, Math.PI * 2);
      c.fill();
    });
    this.fighters.forEach((f, i) => {
      const pose = this.poseFor(f);
      const drawY = f.onGround ? this.stance(f).y : f.y;
      drawCharacter(c, f.def, f.x, drawY, {
        facing: f.facing, t: this.t, walkT: f.walkT, aim: f.aim, hurt: f.hurt, dead: f.dead, holding: f.holding,
        pose,
      });
      if (!f.dead) this.drawMiniHp(f, i === this.active && this.phase === 'aim');
    });

    for (const p of this.projectiles) {
      if (p.w.kind === 'flamingo' && p.vy > 0.5) {
        // жар навколо палаючого фламіндіча
        const k = Math.min(1, p.vy / 5);
        const r = 30 + k * 30;
        const gr = c.createRadialGradient(p.x, p.y, 2, p.x, p.y, r);
        gr.addColorStop(0, `rgba(255, 220, 90, ${0.55 * k})`);
        gr.addColorStop(0.5, `rgba(255, 120, 30, ${0.3 * k})`);
        gr.addColorStop(1, 'rgba(255, 80, 20, 0)');
        c.fillStyle = gr;
        c.beginPath();
        c.arc(p.x, p.y, r, 0, Math.PI * 2);
        c.fill();
      }
      drawProjectile(c, p.w.kind, p.x, p.y, p.vx, p.vy, p.rot, p.fuse, this.t);
      if (p.y < 0 && p.x > 0 && p.x < W) {
        // снаряд над екраном — показуємо стрілку
        c.fillStyle = '#ffe14d';
        c.strokeStyle = '#1b1630';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(p.x, 96);
        c.lineTo(p.x - 9, 112);
        c.lineTo(p.x + 9, 112);
        c.closePath();
        c.fill();
        c.stroke();
      }
    }

    for (const p of this.particles) {
      c.globalAlpha = Math.max(0, p.life / p.max);
      c.fillStyle = p.color;
      c.beginPath();
      c.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;

    this.drawWater();

    if (this.phase === 'aim') this.drawAim(this.fighters[this.active]);

    c.textAlign = 'center';
    for (const t of this.texts) {
      c.globalAlpha = Math.min(1, t.life / 25);
      c.font = 'bold 26px system-ui, sans-serif';
      c.lineWidth = 5;
      c.strokeStyle = '#1b1630';
      c.strokeText(t.text, t.x, t.y);
      c.fillStyle = t.color;
      c.fillText(t.text, t.x, t.y);
    }
    c.globalAlpha = 1;
    c.restore();

    this.drawHud();
  }

  private terrOut: HTMLCanvasElement | null = null;
  private terrOutVer = -1;

  /** Рельєф із темним мультяшним контуром (як у персонажів); перемальовується після вибухів. */
  private outlinedTerrain() {
    const tr = this.terrain;
    if (this.terrOut && this.terrOutVer === tr.version) return this.terrOut;
    if (!this.terrOut) {
      this.terrOut = document.createElement('canvas');
      this.terrOut.width = W;
      this.terrOut.height = H;
    }
    const o = this.terrOut.getContext('2d')!;
    o.globalCompositeOperation = 'source-over';
    o.clearRect(0, 0, W, H);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      o.drawImage(tr.canvas, Math.cos(a) * 3, Math.sin(a) * 3);
    }
    o.globalCompositeOperation = 'source-in';
    o.fillStyle = '#2a170c';
    o.fillRect(0, 0, W, H);
    o.globalCompositeOperation = 'source-over';
    o.drawImage(tr.canvas, 0, 0);
    this.terrOutVer = tr.version;
    return this.terrOut;
  }

  private drawCloud(x: number, y: number, s: number) {
    const c = this.ctx;
    const blob = () => {
      c.beginPath();
      c.arc(x, y, 26 * s, 0, Math.PI * 2);
      c.arc(x + 30 * s, y - 10 * s, 32 * s, 0, Math.PI * 2);
      c.arc(x + 62 * s, y, 24 * s, 0, Math.PI * 2);
      c.arc(x + 30 * s, y + 8 * s, 24 * s, 0, Math.PI * 2);
    };
    c.save();
    blob();
    c.strokeStyle = '#8fb3d9';
    c.lineWidth = 6;
    c.stroke();
    blob();
    c.fillStyle = '#ffffff';
    c.fill();
    c.fillStyle = 'rgba(160, 196, 235, 0.45)';
    c.beginPath();
    c.ellipse(x + 30 * s, y + 18 * s, 50 * s, 10 * s, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  private drawWater() {
    const c = this.ctx;
    for (let layer = 0; layer < 2; layer++) {
      c.fillStyle = layer ? 'rgba(30, 110, 200, 0.85)' : 'rgba(90, 170, 240, 0.6)';
      c.beginPath();
      c.moveTo(0, H);
      for (let x = 0; x <= W; x += 10) {
        c.lineTo(x, WATER + layer * 6 + Math.sin(x * 0.03 + this.t * (layer ? 0.05 : -0.04)) * 4);
      }
      c.lineTo(W, H);
      c.fill();
    }
  }

  private drawMiniHp(f: Fighter, active: boolean) {
    const c = this.ctx;
    const x = f.x - 22, y = f.y - f.def.h - 18;
    c.fillStyle = 'rgba(27,22,48,0.7)';
    c.beginPath();
    c.roundRect(x - 2, y - 2, 48, 9, 4);
    c.fill();
    c.fillStyle = f.hp > 50 ? '#4ade80' : f.hp > 25 ? '#facc15' : '#ef4444';
    c.beginPath();
    c.roundRect(x, y, (44 * f.shownHp) / 100, 5, 3);
    c.fill();
    if (active) {
      const bob = Math.sin(this.t * 0.12) * 3;
      c.fillStyle = '#ffe14d';
      c.strokeStyle = '#1b1630';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(f.x - 7, y - 16 + bob);
      c.lineTo(f.x + 7, y - 16 + bob);
      c.lineTo(f.x, y - 7 + bob);
      c.closePath();
      c.fill();
      c.stroke();
    }
  }

  private drawAim(f: Fighter) {
    if (f.isBot && this.bot.stage !== 'aim' && this.bot.stage !== 'charge') return;
    const c = this.ctx;
    const a = (f.aim * Math.PI) / 180;
    const m0 = this.muzzle(f);
    const ox = m0.x, oy = m0.y;
    const dx = Math.cos(a) * f.facing, dy = -Math.sin(a);
    c.setLineDash([4, 6]);
    c.strokeStyle = 'rgba(255,255,255,0.8)';
    c.lineWidth = 2;
    c.beginPath();
    const r0 = 12;
    c.moveTo(ox + dx * r0, oy + dy * r0);
    c.lineTo(ox + dx * (r0 + 55), oy + dy * (r0 + 55));
    c.stroke();
    c.setLineDash([]);
    const cx = ox + dx * (r0 + 60), cy = oy + dy * (r0 + 60);
    c.strokeStyle = '#ff3b5c';
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(cx, cy, 8, 0, Math.PI * 2);
    c.moveTo(cx - 12, cy); c.lineTo(cx - 4, cy);
    c.moveTo(cx + 4, cy); c.lineTo(cx + 12, cy);
    c.moveTo(cx, cy - 12); c.lineTo(cx, cy - 4);
    c.moveTo(cx, cy + 4); c.lineTo(cx, cy + 12);
    c.stroke();
    if (this.charging) {
      const bw = 70, bx = f.x - bw / 2, by = f.y + 10;
      c.fillStyle = 'rgba(27,22,48,0.8)';
      c.beginPath();
      c.roundRect(bx - 3, by - 3, bw + 6, 14, 6);
      c.fill();
      const g = c.createLinearGradient(bx, 0, bx + bw, 0);
      g.addColorStop(0, '#4ade80');
      g.addColorStop(0.6, '#facc15');
      g.addColorStop(1, '#ef4444');
      c.fillStyle = g;
      c.beginPath();
      c.roundRect(bx, by, bw * this.power, 8, 4);
      c.fill();
    }
  }

  private drawHud() {
    const c = this.ctx;
    const bar = (f: Fighter, x: number, alignRight: boolean, tag: string) => {
      const w = 320;
      c.fillStyle = 'rgba(27,22,48,0.75)';
      c.beginPath();
      c.roundRect(x, 16, w, 54, 14);
      c.fill();
      c.font = 'bold 18px system-ui, sans-serif';
      c.textAlign = alignRight ? 'right' : 'left';
      c.fillStyle = f.def.color;
      c.fillText(`${f.def.name}`, alignRight ? x + w - 14 : x + 14, 38);
      c.font = 'bold 12px system-ui, sans-serif';
      c.fillStyle = 'rgba(255,255,255,0.6)';
      c.textAlign = alignRight ? 'left' : 'right';
      c.fillText(tag, alignRight ? x + 14 : x + w - 14, 37);
      c.fillStyle = 'rgba(255,255,255,0.15)';
      c.beginPath();
      c.roundRect(x + 14, 46, w - 28, 12, 6);
      c.fill();
      c.fillStyle = f.hp > 50 ? '#4ade80' : f.hp > 25 ? '#facc15' : '#ef4444';
      const fw = ((w - 28) * f.shownHp) / 100;
      c.beginPath();
      c.roundRect(alignRight ? x + w - 14 - fw : x + 14, 46, Math.max(0, fw), 12, 6);
      c.fill();
    };
    bar(this.fighters[0], 16, false, 'ТИ');
    bar(this.fighters[1], W - 336, true, 'БОТ');

    // вітер і таймер
    const cx = W / 2;
    c.fillStyle = 'rgba(27,22,48,0.75)';
    c.beginPath();
    c.roundRect(cx - 110, 16, 220, 70, 14);
    c.fill();
    c.textAlign = 'center';
    c.font = 'bold 12px system-ui, sans-serif';
    c.fillStyle = 'rgba(255,255,255,0.65)';
    c.fillText('ВІТЕР', cx, 34);
    const wl = this.wind * 70;
    c.strokeStyle = '#7fd4ff';
    c.fillStyle = '#7fd4ff';
    c.lineWidth = 5;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(cx, 48);
    c.lineTo(cx + wl, 48);
    c.stroke();
    if (Math.abs(wl) > 3) {
      const s = Math.sign(wl);
      c.beginPath();
      c.moveTo(cx + wl + s * 8, 48);
      c.lineTo(cx + wl - s * 2, 41);
      c.lineTo(cx + wl - s * 2, 55);
      c.closePath();
      c.fill();
    }
    c.font = 'bold 16px system-ui, sans-serif';
    c.fillStyle = '#fff';
    if (this.phase === 'aim') {
      const sec = Math.ceil(this.turnTimer / 60);
      c.fillStyle = sec <= 5 ? '#ff4d4d' : '#fff';
      c.fillText(`${this.active === 0 ? 'Твій хід' : 'Хід бота'} · ${sec}с`, cx, 76);
    } else if (this.phase === 'resolve') {
      c.fillText('…', cx, 76);
    }

    if (this.phase === 'intro') {
      const k = Math.min(1, this.phaseT / 20);
      c.save();
      c.translate(W / 2, H / 2 - 40);
      c.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k);
      c.globalAlpha = this.phaseT > 70 ? Math.max(0, 1 - (this.phaseT - 70) / 20) : k;
      c.font = '900 96px system-ui, sans-serif';
      c.lineWidth = 10;
      c.strokeStyle = '#1b1630';
      c.strokeText('БІЙ!', 0, 0);
      c.fillStyle = '#ffe14d';
      c.fillText('БІЙ!', 0, 0);
      c.restore();
    }
  }
}
