import { CHARACTERS, type CharDef, type CharId } from './characters';
import { RIGS, type Rig } from './rig';

/**
 * Шаровані спрайти персонажів: тіло, рука, предмет, задня й передня нога.
 * Файли лежать у public/sprites/<id>/, координати шарнірів — у rig.ts.
 */

type LayerName = 'body' | 'arm' | 'item' | 'legB' | 'legF';
type Layers = Partial<Record<LayerName, HTMLImageElement>>;

const LAYERS: Partial<Record<CharId, Layers>> = {};

export function loadCharacterSprites() {
  if (typeof window === 'undefined') return;
  for (const ch of CHARACTERS) {
    if (LAYERS[ch.id]) continue;
    const rig = RIGS[ch.id];
    const names: LayerName[] = ['body'];
    if (rig.hasArm) names.push('arm');
    if (rig.hasItem) names.push('item');
    if (rig.legs) names.push('legB', 'legF');
    const set: Layers = {};
    for (const n of names) {
      const im = new Image();
      im.src = `/sprites/${ch.id}/${n}.png`;
      set[n] = im;
    }
    LAYERS[ch.id] = set;
  }
}

const ready = (im?: HTMLImageElement) => !!im && im.complete && im.naturalWidth > 0;

export function spritesReady(id: CharId) {
  const l = LAYERS[id];
  return !!l && ready(l.body);
}

/** Поза персонажа на поточний кадр (рахується в рушії). */
export interface Pose {
  /** поворот руки з предметом, рад (0 — як на картинці) */
  arm: number;
  /** нахил усього тіла вперед (+) / назад (−), рад */
  lean: number;
  legB: number;
  legF: number;
  sx: number;
  sy: number;
  /** чи видно предмет у руці (лопату, пінгвіна) */
  showItem: boolean;
  /** 0..1 — предмет «вискакує» після перезарядки */
  itemPop: number;
  /** яйце в руці (для Лисого) */
  egg: boolean;
  /** підскок під час ходьби, ігрові пікселі */
  bob: number;
  /** наскільки підняти задню / передню ногу (ігрові пікселі) — стоїть на схилі */
  legBY?: number;
  legFY?: number;
  /** 0..1 — обпечений (кіптява) */
  burn?: number;
}

export const IDLE_POSE: Pose = {
  arm: 0, lean: 0, legB: 0, legF: 0, sx: 1, sy: 1, showItem: true, itemPop: 1, egg: false, bob: 0,
};

function rotateAround(px: number, py: number, x: number, y: number, a: number): [number, number] {
  const dx = x - px, dy = y - py;
  const c = Math.cos(a), s = Math.sin(a);
  return [px + dx * c - dy * s, py + dx * s + dy * c];
}

/**
 * Точка вильоту снаряда відносно ніг бійця (для facing = 1) у світових пікселях:
 * рука в позі кидка, або фіксована точка (ніс бочки у Санича).
 */
export function spawnOffset(def: CharDef): { x: number; y: number } {
  const rig = RIGS[def.id];
  const s = def.h / rig.h;
  const p = rig.spawn ?? rotateAround(rig.pivot[0], rig.pivot[1], rig.hand[0], rig.hand[1], rig.release);
  return { x: (p[0] - rig.feet[0]) * s, y: (p[1] - rig.feet[1]) * s };
}

function layer(c: CanvasRenderingContext2D, im: HTMLImageElement | undefined, pivot: [number, number] | null, angle: number) {
  if (!ready(im)) return;
  if (pivot && angle) {
    c.save();
    c.translate(pivot[0], pivot[1]);
    c.rotate(angle);
    c.translate(-pivot[0], -pivot[1]);
    c.drawImage(im!, 0, 0);
    c.restore();
  } else {
    c.drawImage(im!, 0, 0);
  }
}

/** Додаткові «трюкові» параметри предмета й рук (для демо в меню). */
export interface Trick {
  /** обертання предмета навколо точки at (пікселі спрайта) */
  itemRot?: number;
  itemAt?: [number, number];
  itemDX?: number;
  itemDY?: number;
  itemSX?: number;
  /** «шлейф» предмета — попередні кути обертання */
  ghosts?: number[];
  /** яйця в повітрі (пікселі спрайта) */
  eggs?: [number, number][];
}

function drawEgg(c: CanvasRenderingContext2D, x: number, y: number, s: number, rot: number) {
  const ex = 10 / s, ey = 13 / s;
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.beginPath();
  c.ellipse(0, 0, ex, ey, 0, 0, Math.PI * 2);
  c.fillStyle = '#fff8e7';
  c.fill();
  c.lineWidth = 2 / s;
  c.strokeStyle = '#1b1630';
  c.stroke();
  c.beginPath();
  c.ellipse(-ex * 0.35, -ey * 0.4, ex * 0.3, ey * 0.35, 0, 0, Math.PI * 2);
  c.fillStyle = '#ffffff';
  c.fill();
  c.restore();
}

function drawItem(c: CanvasRenderingContext2D, im: HTMLImageElement | undefined, rig: Rig, arm: number, tr: Trick | undefined, rot: number) {
  c.save();
  c.translate(rig.pivot[0], rig.pivot[1]);
  c.rotate(arm);
  c.translate(-rig.pivot[0], -rig.pivot[1]);
  if (tr) {
    const at = tr.itemAt ?? rig.hand;
    c.translate(at[0] + (tr.itemDX ?? 0), at[1] + (tr.itemDY ?? 0));
    c.rotate(rot);
    c.scale(tr.itemSX ?? 1, 1);
    c.translate(-at[0], -at[1]);
  }
  layer(c, im, null, 0);
  c.restore();
}

/**
 * Малює персонажа з шарів. Контекст уже зміщено в точку ніг (x, y) і віддзеркалено за facing.
 */
export function drawRigged(c: CanvasRenderingContext2D, def: CharDef, pose: Pose, dead: boolean, hurt: number, tr?: Trick) {
  const rig: Rig = RIGS[def.id];
  const L = LAYERS[def.id]!;
  const s = def.h / rig.h;
  c.translate(0, -pose.bob);
  c.rotate(pose.lean);
  c.scale(pose.sx, pose.sy);
  c.scale(s, s);
  c.translate(-rig.feet[0], -rig.feet[1]);
  if (dead) c.filter = 'grayscale(1) brightness(0.9)';
  else if (hurt > 0 && Math.floor(hurt / 4) % 2 === 0) c.filter = 'sepia(1) saturate(5) hue-rotate(-40deg) brightness(1.1)';
  else if (pose.burn && pose.burn > 0) {
    // кіптява: темніший, теплий відтінок
    const b = pose.burn;
    c.filter = `sepia(${0.5 * b}) brightness(${1 - 0.38 * b}) contrast(${1 + 0.15 * b})`;
  }
  c.imageSmoothingQuality = 'high';

  if (rig.legs) {
    c.save();
    c.translate(0, -(pose.legBY ?? 0) / s);
    layer(c, L.legB, rig.legs.back, pose.legB);
    c.restore();
    c.save();
    c.translate(0, -(pose.legFY ?? 0) / s);
    layer(c, L.legF, rig.legs.front, pose.legF);
    c.restore();
  }
  layer(c, L.body, null, 0);
  if (rig.hasItem && pose.showItem && pose.itemPop > 0) {
    if (tr?.ghosts) {
      tr.ghosts.forEach((g, k) => {
        c.globalAlpha = 0.28 / (k + 1);
        drawItem(c, L.item, rig, pose.arm, tr, g);
      });
      c.globalAlpha = 1;
    }
    if (pose.itemPop < 1) {
      // предмет «вискакує» з руки
      const [hx, hy] = rotateAround(rig.pivot[0], rig.pivot[1], rig.hand[0], rig.hand[1], pose.arm);
      const k = pose.itemPop;
      const sc = k < 0.7 ? (k / 0.7) * 1.15 : 1.15 - (k - 0.7) * 0.5;
      c.save();
      c.translate(hx, hy);
      c.scale(sc, sc);
      c.translate(-hx, -hy);
      drawItem(c, L.item, rig, pose.arm, tr, tr?.itemRot ?? 0);
      c.restore();
    } else {
      drawItem(c, L.item, rig, pose.arm, tr, tr?.itemRot ?? 0);
    }
  }
  if (pose.egg) {
    const [hx, hy] = rotateAround(rig.pivot[0], rig.pivot[1], rig.hand[0], rig.hand[1], pose.arm);
    drawEgg(c, hx + 2 / s, hy - 6.5 / s, s, pose.arm);
  }
  if (rig.hasArm) layer(c, L.arm, rig.pivot, pose.arm);
  if (tr?.eggs) tr.eggs.forEach(([x, y], k) => drawEgg(c, x, y, s, k * 1.3 + x * 0.05));
  c.filter = 'none';
}

// ───────────────────────── демо-рухи в меню ─────────────────────────

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => { const k = clamp01(v); return k * k * (3 - 2 * k); };
/** 0..1 у межах відрізка [a, b] */
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));

/**
 * Розворот «з підскоком»: персонаж підстрибує, у верхній точці міняє бік,
 * трохи стискається по X і м'яко приземляється. Повертає множник по X і висоту стрибка.
 */
function hopTurn(t: number, a: number, c: number, dur = 34) {
  const k1 = seg(t, a, a + dur), k2 = seg(t, c, c + dur);
  const side = (k1 >= 0.5 ? 1 : 0) - (k2 >= 0.5 ? 1 : 0);
  const hopK = k1 > 0 && k1 < 1 ? k1 : k2 > 0 && k2 < 1 ? k2 : 0;
  const hop = Math.sin(hopK * Math.PI) * 14;
  const squeeze = 1 - Math.sin(hopK * Math.PI) * 0.12;
  return { fx: (side ? -1 : 1) * squeeze, hop, land: hopK > 0.85 ? (1 - hopK) / 0.15 : 0 };
}

function handAt(rig: Rig, arm: number) {
  return rotateAround(rig.pivot[0], rig.pivot[1], rig.hand[0], rig.hand[1], arm);
}

/** Анімований «показ» персонажа: у кожного свій трюк. Контекст у точці ніг. */
export function drawDemo(c: CanvasRenderingContext2D, def: CharDef, t: number) {
  const rig = RIGS[def.id];
  const s = def.h / rig.h;
  const pose: Pose = { ...IDLE_POSE, sy: 1 + Math.sin(t * 0.08) * 0.012 };
  const tr: Trick = {};
  let turn = { fx: 1, hop: 0, land: 0 };

  if (def.id === 'lysyi') {
    // жонглювання трьома яйцями, потім розворот
    const T = 420, u = t % T;
    const jug = u < 260 ? ease(seg(u, 0, 20)) * (1 - ease(seg(u, 240, 260))) : 0;
    const P = 42; // кадрів на один кидок
    pose.arm = -0.15 + Math.sin((t / P) * Math.PI * 2) * 0.22 * jug;
    const [hx, hy] = handAt(rig, pose.arm);
    if (jug > 0) {
      tr.eggs = [0, 1, 2].map((i) => {
        const p = ((t / (P * 3)) + i / 3) % 1;
        const hgt = 150 * jug;
        return [hx + 62 + Math.sin(p * Math.PI * 2) * 30, hy - 10 - hgt * 4 * p * (1 - p)] as [number, number];
      });
      pose.lean = Math.sin((t / P) * Math.PI * 2) * 0.02;
    }
    turn = hopTurn(u, 290, 380);
  } else if (def.id === 'sanych') {
    // «бочкоплан»: набір висоти, мертва петля, піке, вихід із піке
    const T = 360, u = t % T;
    const cy = 75; // центр обертання (ігрові пікселі над ногами)
    let rot = 0, dy = 0;
    const climb = ease(seg(u, 40, 80));
    rot = -0.4 * climb;
    dy = -18 * climb;
    const loop = ease(seg(u, 80, 140));
    rot -= loop * Math.PI * 2;
    const dive = ease(seg(u, 140, 165));
    rot += dive * 1.05;
    dy += dive * 30;
    const pull = ease(seg(u, 165, 210));
    rot -= pull * 0.65;
    dy -= pull * 12;
    if (u < 40 || u > 210) {
      const back = ease(seg(u, 210, 250));
      rot = (-0.4 + 1.05 - 0.65) * (1 - back);
      dy = (-18 + 30 - 12) * (1 - back);
    }
    const speed = Math.abs(Math.sin(loop * Math.PI)) + dive * (1 - pull);
    c.translate(0, dy - cy);
    c.rotate(rot);
    c.translate(0, cy);
    if (speed > 0.15) {
      // лінії швидкості позаду
      c.save();
      c.strokeStyle = `rgba(255,255,255,${Math.min(0.7, speed * 0.6)})`;
      c.lineWidth = 3;
      c.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const yy = -40 - i * 16 + Math.sin(t * 0.7 + i) * 3;
        const len = 22 + ((t * 7 + i * 13) % 18);
        c.beginPath();
        c.moveTo(-58 - i * 4, yy);
        c.lineTo(-58 - i * 4 - len, yy);
        c.stroke();
      }
      c.restore();
    }
    pose.arm = Math.sin(t * 0.3) * 0.12 * (speed > 0.15 ? 1 : 0.3);
    pose.bob = 12 + Math.sin(t * 0.05) * 10;
    turn = hopTurn(u, 270, 320);
  } else if (def.id === 'dykyi') {
    // фокуси з пінгвіном: підкидання з сальто, танець, «дзига»
    const T = 420, u = t % T;
    const at = rig.itemC ?? rig.hand;
    tr.itemAt = at;
    const toss = seg(u, 40, 100);
    if (toss > 0 && toss < 1) {
      tr.itemDY = -170 * 4 * toss * (1 - toss);
      tr.itemRot = -toss * Math.PI * 2;
      pose.arm = -0.35 * Math.sin(toss * Math.PI);
      pose.lean = -0.04 * Math.sin(toss * Math.PI);
    }
    const catchK = seg(u, 100, 112);
    if (catchK > 0 && catchK < 1) pose.sy *= 1 - Math.sin(catchK * Math.PI) * 0.05;
    const dance = seg(u, 120, 200);
    if (dance > 0 && dance < 1) {
      tr.itemRot = Math.sin(dance * Math.PI * 8) * 0.35;
      tr.itemDY = -Math.abs(Math.sin(dance * Math.PI * 8)) * 18;
      pose.lean = Math.sin(dance * Math.PI * 8) * 0.04;
    }
    const spin = seg(u, 210, 290);
    if (spin > 0 && spin < 1) {
      tr.itemSX = Math.cos(ease(spin) * Math.PI * 8);
      tr.itemDY = -40 * Math.sin(spin * Math.PI);
    }
    turn = hopTurn(u, 305, 375);
  } else if (def.id === 'kopach') {
    // лопата як нунчаки: розкручування навколо кисті, вісімка, фінальна стійка
    const T = 380, u = t % T;
    tr.itemAt = rig.hand;
    const k = seg(u, 30, 230);
    if (k > 0 && k < 1) {
      const turns = 6;
      const ang = ease(k) * turns * Math.PI * 2;
      tr.itemRot = ang;
      const sp = Math.sin(k * Math.PI);
      tr.ghosts = sp > 0.3 ? [ang - 0.35 * sp, ang - 0.7 * sp] : undefined;
      pose.arm = Math.sin(ang) * 0.35 * sp;
      pose.lean = Math.sin(ang * 0.5) * 0.05 * sp;
      pose.legB = Math.sin(ang * 0.5) * 0.08 * sp;
      pose.legF = -Math.sin(ang * 0.5) * 0.08 * sp;
    }
    // «ката»: різкий випад після кручення
    const strike = seg(u, 235, 260) - seg(u, 270, 290);
    pose.arm += rig.release * 0.6 * ease(strike);
    pose.lean += 0.08 * ease(strike);
    turn = hopTurn(u, 305, 345);
  }

  c.scale(turn.fx, 1);
  pose.bob += turn.hop;
  if (turn.hop > 0) {
    // у стрибку ноги підтягуються
    pose.legB += 0.25 * (turn.hop / 14);
    pose.legF -= 0.3 * (turn.hop / 14);
  }
  pose.sy *= 1 - turn.land * 0.06;
  void s;
  drawRigged(c, def, pose, false, 0, tr);
}
