import { CHAR_SCALE, type CharDef, type WeaponKind } from './characters';
import { drawDemo, drawRigged, loadCharacterSprites, spritesReady, type Pose } from './sprites';

// ───── спрайти: персонажі — шарами (sprites.ts), снаряди — опційні PNG ─────
export function loadSprites() {
  if (typeof window === 'undefined') return;
  loadCharacterSprites();
  loadProjectileSprites();
}

const PROJ_SPRITES: Partial<Record<WeaponKind, HTMLImageElement>> = {};
/** Розмір картинки снаряда в ігрових пікселях (по довшій стороні). */
const PROJ_SIZE: Record<WeaponKind, number> = { flamingo: 80, egg: 28, shovel: 72, penguin: 52 };

export function loadProjectileSprites() {
  if (typeof window === 'undefined') return;
  for (const k of Object.keys(PROJ_SIZE) as WeaponKind[]) {
    if (PROJ_SPRITES[k]) continue;
    const im = new Image();
    im.src = `/sprites/${k}.png`;
    PROJ_SPRITES[k] = im;
  }
}

function projSprite(k: WeaponKind): HTMLImageElement | null {
  const im = PROJ_SPRITES[k];
  return im && im.complete && im.naturalWidth > 0 ? im : null;
}

type Ctx = CanvasRenderingContext2D;
const OUT = '#1b1630';
const SKIN = '#f1c4a0';

export interface DrawOpts {
  facing: 1 | -1;
  t: number;
  walkT: number;
  /** кут прицілу в градусах (0 — вперед, 90 — вгору) */
  aim: number;
  hurt: number;
  dead: boolean;
  holding: boolean;
  /** поза для шарованих спрайтів; без неї — стан спокою */
  pose?: Pose;
}

function circle(c: Ctx, x: number, y: number, r: number, fill: string, stroke = true, lw = 2) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (stroke) { c.lineWidth = lw; c.strokeStyle = OUT; c.stroke(); }
}

function ellipse(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0, stroke = true, lw = 2) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (stroke) { c.lineWidth = lw; c.strokeStyle = OUT; c.stroke(); }
}

function rrect(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string, stroke = true) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
  if (stroke) { c.lineWidth = 2; c.strokeStyle = OUT; c.stroke(); }
}

function line(c: Ctx, x1: number, y1: number, x2: number, y2: number, color: string, lw: number) {
  // контур + заливка для мультяшного вигляду
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.strokeStyle = OUT;
  c.lineWidth = lw + 3;
  c.stroke();
  c.strokeStyle = color;
  c.lineWidth = lw;
  c.stroke();
}

function eye(c: Ctx, x: number, y: number, r: number, o: DrawOpts) {
  if (o.dead) {
    c.strokeStyle = OUT;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x - r, y - r); c.lineTo(x + r, y + r);
    c.moveTo(x + r, y - r); c.lineTo(x - r, y + r);
    c.stroke();
    return;
  }
  circle(c, x, y, r, '#fff', true, 1.5);
  const a = (o.aim * Math.PI) / 180;
  circle(c, x + Math.cos(a) * r * 0.45, y - Math.sin(a) * r * 0.45, r * 0.5, OUT, false);
}

/** Текст, який не дзеркалиться разом із персонажем. */
function label(c: Ctx, text: string, x: number, y: number, facing: number, font: string, color: string) {
  c.save();
  c.translate(x, y);
  c.scale(facing, 1);
  c.font = font;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = color;
  c.fillText(text, 0, 0);
  c.restore();
}

export function drawPenguin(c: Ctx, x: number, y: number, s: number, rot: number, t = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(s, s);
  const flap = Math.sin(t * 0.4) * 0.4;
  ellipse(c, -8, 0, 3, 7, '#1f1f2e', 0.5 + flap);
  ellipse(c, 8, 0, 3, 7, '#1f1f2e', -0.5 - flap);
  ellipse(c, 0, 0, 8, 11, '#1f1f2e');
  ellipse(c, 1, 2, 5.5, 8, '#ffffff', 0, false);
  ellipse(c, -3, 11, 3.5, 1.8, '#ff9f1c');
  ellipse(c, 4, 11, 3.5, 1.8, '#ff9f1c');
  circle(c, -1, -5, 2, '#fff', false);
  circle(c, 4, -5, 2, '#fff', false);
  circle(c, -0.5, -5, 1, OUT, false);
  circle(c, 4.5, -5, 1, OUT, false);
  c.beginPath();
  c.moveTo(0, -2); c.lineTo(8, -1); c.lineTo(1, 1);
  c.closePath();
  c.fillStyle = '#ff9f1c';
  c.fill();
  c.lineWidth = 1;
  c.strokeStyle = OUT;
  c.stroke();
  c.restore();
}

function drawShovel(c: Ctx) {
  // центр — середина держака, лезо зверху
  rrect(c, -2, -20, 4, 40, 2, '#b07438');
  rrect(c, -6, 17, 12, 5, 2, '#5b3b1e');
  c.beginPath();
  c.moveTo(-8, -20); c.lineTo(8, -20); c.lineTo(6, -34); c.lineTo(0, -39); c.lineTo(-6, -34);
  c.closePath();
  c.fillStyle = '#a9b2bc';
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = OUT;
  c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.5)';
  c.fillRect(-4, -32, 2, 9);
}

function strokes(c: Ctx, color: string, lw: number, segs: number[][]) {
  c.strokeStyle = color;
  c.lineWidth = lw;
  c.lineCap = 'round';
  c.beginPath();
  for (const [x1, y1, x2, y2] of segs) {
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
  }
  c.stroke();
}

function pathFill(c: Ctx, fill: string, lw: number, build: () => void) {
  c.beginPath();
  build();
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (lw > 0) {
    c.lineWidth = lw;
    c.strokeStyle = OUT;
    c.stroke();
  }
}

/** Детальне око з кольоровою райдужкою. */
function irisEye(c: Ctx, x: number, y: number, rx: number, ry: number, iris: string, o: DrawOpts) {
  if (o.dead) return eye(c, x, y, Math.max(rx, ry), o);
  ellipse(c, x, y, rx, ry, '#fff', 0, true, 1.2);
  const a = (o.aim * Math.PI) / 180;
  const px = x + Math.cos(a) * rx * 0.35, py = y - Math.sin(a) * ry * 0.3;
  circle(c, px, py, ry * 0.8, iris, false);
  circle(c, px, py, ry * 0.4, '#111', false);
  circle(c, px - ry * 0.25, py - ry * 0.3, ry * 0.22, '#fff', false);
}

/** Голови малюються більшими (чібі-пропорції), щоб обличчя було добре видно. */
export const HEAD_SCALE = 1.25;
function head(c: Ctx, px: number, py: number, draw: () => void) {
  c.save();
  c.translate(px, py);
  c.scale(HEAD_SCALE, HEAD_SCALE);
  c.translate(-px, -py);
  draw();
  c.restore();
}

/** Санич у бочці-потужнольоті. */
function sanych(c: Ctx, o: DrawOpts) {
  const bob = o.dead ? 0 : Math.sin(o.t * 0.12) * 1;
  c.translate(0, bob);
  line(c, -20, -12, -26, -3, '#3a3d44', 2.5);
  line(c, 16, -12, 22, -3, '#3a3d44', 2.5);
  rrect(c, -33, -4, 63, 4, 2, '#d9cfbf');
  c.save();
  c.translate(-33, -24);
  c.rotate(-0.25);
  rrect(c, -3, -25, 6, 50, 2, '#1d1d22');
  c.rotate(1.35);
  rrect(c, -2.5, -17, 5, 34, 2, '#1d1d22');
  c.restore();
  c.save();
  c.beginPath();
  c.roundRect(-30, -37, 60, 28, 12);
  c.clip();
  c.fillStyle = '#2f6fd6';
  c.fillRect(-30, -37, 60, 14);
  c.fillStyle = '#f4c81c';
  c.fillRect(-30, -23, 60, 14);
  c.fillStyle = 'rgba(0,0,0,0.12)';
  c.fillRect(-14, -37, 3, 28);
  c.fillRect(8, -37, 3, 28);
  c.fillStyle = 'rgba(255,255,255,0.25)';
  c.fillRect(-30, -34, 60, 3);
  c.restore();
  c.beginPath();
  c.roundRect(-30, -37, 60, 28, 12);
  c.lineWidth = 2;
  c.strokeStyle = OUT;
  c.stroke();
  ellipse(c, -28, -23, 5, 13.5, '#f1f1f1');
  ellipse(c, -28, -23, 2, 3, '#b5b5b5', 0, false);
  c.save();
  c.translate(-8, -39);
  c.rotate(-0.06);
  rrect(c, -22, -2, 40, 4, 1.5, '#efebe3');
  c.restore();
  // тулуб: темна куртка + бронежилет
  ellipse(c, 13, -40, 13, 9, '#272b31');
  rrect(c, 5, -52, 17, 16, 4, '#b8a77f');
  strokes(c, '#8f7f5c', 1.5, [[8, -51, 8, -38], [19, -51, 19, -38], [6, -46, 21, -46], [6, -42, 21, -42]]);
  ellipse(c, 4, -51, 7, 6, '#272b31');
  head(c, 13, -48, () => {
    const hx = 15, hy = -59;
    ellipse(c, hx - 10.5, hy + 1, 2.8, 3.6, '#dca783');
    ellipse(c, hx, hy, 11.5, 12.5, '#e3ad88');
    // коротке темне волосся
    pathFill(c, '#2e2119', 1.8, () => {
      c.moveTo(hx - 11.5, hy);
      c.quadraticCurveTo(hx - 13, hy - 15, hx + 1, hy - 14.5);
      c.quadraticCurveTo(hx + 12, hy - 14, hx + 11.5, hy - 6.5);
      c.quadraticCurveTo(hx + 4, hy - 10, hx - 5, hy - 6.5);
      c.quadraticCurveTo(hx - 8, hy - 4, hx - 9, hy + 1);
    });
    strokes(c, '#4a372b', 1, [[hx - 6, hy - 11, hx - 2, hy - 12], [hx + 1, hy - 12, hx + 6, hy - 11.5], [hx - 9, hy - 7, hx - 6, hy - 9]]);
    // борода й вуса
    pathFill(c, '#3a2a1f', 1.5, () => {
      c.moveTo(hx - 10, hy + 1);
      c.quadraticCurveTo(hx - 9, hy + 15, hx + 3, hy + 15);
      c.quadraticCurveTo(hx + 13, hy + 14, hx + 11.5, hy + 2);
      c.quadraticCurveTo(hx + 8, hy + 5, hx + 6, hy + 4.5);
      c.quadraticCurveTo(hx + 1, hy + 5, hx - 3, hy + 7);
      c.quadraticCurveTo(hx - 6, hy + 5, hx - 10, hy + 1);
    });
    strokes(c, '#5e4c40', 0.9, [[hx - 5, hy + 9, hx - 4, hy + 12], [hx, hy + 11, hx + 1, hy + 14], [hx + 6, hy + 10, hx + 6, hy + 13]]);
    ellipse(c, hx + 6, hy + 4, 5.5, 2, '#3a2a1f', -0.1, false);
    strokes(c, '#6b2e2a', 1.6, [[hx + 3.5, hy + 7, hx + 9, hy + 6.6]]);
    // ніс
    pathFill(c, '#d59a76', 1.2, () => {
      c.moveTo(hx + 9, hy - 3);
      c.quadraticCurveTo(hx + 14, hy + 2, hx + 12.5, hy + 3);
      c.quadraticCurveTo(hx + 10.5, hy + 3.6, hx + 9.5, hy + 2.5);
    });
    // очі, мішки під очима, насуплені брови
    irisEye(c, hx + 4, hy - 1.5, 2.4, 1.9, '#5a3d22', o);
    irisEye(c, hx + 10.8, hy - 1.5, 1.9, 1.8, '#5a3d22', o);
    strokes(c, '#b98263', 0.9, [[hx + 2.2, hy + 1.4, hx + 5.8, hy + 1.4], [hx + 9.5, hy + 1.3, hx + 12, hy + 1.3]]);
    if (!o.dead) strokes(c, '#24170f', 2.4, [[hx + 0.5, hy - 5.5, hx + 6.5, hy - 4.6], [hx + 8.8, hy - 4.6, hx + 12.8, hy - 5.8]]);
  });
  ellipse(c, 22, -38, 8, 4, '#272b31', -0.2);
  circle(c, 29, -37, 3, '#e3ad88');
}

/** Лисий у прямокутних окулярах, з сивою борідкою та яйцями по 17 ₴. */
function lysyi(c: Ctx, o: DrawOpts) {
  const sw = o.dead ? 0 : Math.sin(o.walkT) * 5;
  line(c, -5, -26, -5 + sw, -5, '#2b2f3a', 5.5);
  line(c, 5, -26, 5 - sw, -5, '#2b2f3a', 5.5);
  ellipse(c, -3 + sw, -3, 6, 3, '#151515');
  ellipse(c, 7 - sw, -3, 6, 3, '#151515');
  line(c, -9, -46, -12, -28, '#5d7a3a', 5);
  rrect(c, -12, -51, 24, 28, 7, '#5d7a3a');
  rrect(c, -12, -51, 11, 28, 6, '#353f2b');
  rrect(c, 4, -51, 8, 28, 5, '#353f2b');
  strokes(c, '#20261a', 1.5, [[2, -50, 2, -24]]);
  rrect(c, -3.5, -56, 7, 6, 2, '#efc3a4', false);
  head(c, 1, -54, () => {
    const hx = 1, hy = -66;
    ellipse(c, hx - 11, hy + 1, 3.4, 4.6, '#eab89a');
    ellipse(c, hx - 11, hy + 1, 1.4, 2.4, '#d99a7c', 0, false);
    ellipse(c, hx, hy, 12.5, 14.5, '#efc3a4');
    // сиві залишки волосся біля вух
    c.strokeStyle = '#c9c3bb';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(hx - 1, hy + 1, 11, Math.PI * 0.72, Math.PI * 1.08);
    c.stroke();
    ellipse(c, hx - 4, hy - 9, 5, 3, 'rgba(255,255,255,0.75)', -0.4, false);
    // зморшки на лобі
    c.strokeStyle = '#d9a68a';
    c.lineWidth = 0.9;
    c.beginPath();
    c.arc(hx + 6, hy - 1, 9, Math.PI * 1.35, Math.PI * 1.62);
    c.moveTo(hx + 2.5, hy - 12.2);
    c.arc(hx + 6, hy + 1, 13, Math.PI * 1.4, Math.PI * 1.6);
    c.stroke();
    // щетина
    ellipse(c, hx + 3, hy + 8, 10, 6, 'rgba(110,105,100,0.25)', 0, false);
    // сива борідка + вуса
    pathFill(c, '#e2ded6', 1.5, () => {
      c.moveTo(hx + 0.5, hy + 7);
      c.quadraticCurveTo(hx, hy + 19, hx + 7, hy + 19);
      c.quadraticCurveTo(hx + 13, hy + 17, hx + 12, hy + 7);
      c.quadraticCurveTo(hx + 8, hy + 11, hx + 6, hy + 10.5);
      c.quadraticCurveTo(hx + 3, hy + 11, hx + 0.5, hy + 7);
    });
    strokes(c, '#a8a199', 0.8, [[hx + 4, hy + 13, hx + 4.5, hy + 17], [hx + 8, hy + 13, hx + 8, hy + 17]]);
    pathFill(c, '#cfc9bf', 1.2, () => {
      c.moveTo(hx + 2.5, hy + 7.5);
      c.quadraticCurveTo(hx + 8, hy + 4, hx + 13, hy + 7.5);
      c.quadraticCurveTo(hx + 8, hy + 7, hx + 2.5, hy + 7.5);
    });
    ellipse(c, hx + 8, hy + 9.6, 2.2, 1.5, '#7a3b3b', 0, false);
    // великий ніс
    pathFill(c, '#e3a988', 1.2, () => {
      c.moveTo(hx + 10, hy - 3);
      c.quadraticCurveTo(hx + 16, hy + 3, hx + 13.5, hy + 4.5);
      c.quadraticCurveTo(hx + 11, hy + 5, hx + 10, hy + 3);
    });
    irisEye(c, hx + 4, hy - 2, 2.2, 1.8, '#5b7da6', o);
    irisEye(c, hx + 10.6, hy - 2, 1.8, 1.7, '#5b7da6', o);
    // прямокутні окуляри в синьо-сталевій оправі
    c.fillStyle = 'rgba(190,225,255,0.22)';
    c.strokeStyle = '#3d5a80';
    c.lineWidth = 1.7;
    c.beginPath();
    c.roundRect(hx - 0.5, hy - 4.8, 8.5, 5.6, 1.4);
    c.roundRect(hx + 9.2, hy - 4.8, 6.4, 5.6, 1.4);
    c.fill();
    c.stroke();
    strokes(c, '#3d5a80', 1.7, [[hx + 8, hy - 3.2, hx + 9.2, hy - 3.2], [hx - 0.5, hy - 3.2, hx - 9.5, hy - 1]]);
    // одна брова піднята
    strokes(c, '#9e978f', 1.8, [[hx + 0.5, hy - 7.5, hx + 7, hy - 8.8], [hx + 9.5, hy - 8, hx + 14.5, hy - 7]]);
  });
  line(c, 8, -46, 14, -36, '#5d7a3a', 5);
  if (o.holding) {
    c.beginPath();
    c.arc(17, -32, 7, Math.PI, 0);
    c.strokeStyle = '#7a4a1e';
    c.lineWidth = 2;
    c.stroke();
    ellipse(c, 13, -33, 3, 4, '#fff8e7', 0, true, 1.5);
    ellipse(c, 19, -33, 3, 4, '#fff8e7', 0, true, 1.5);
    rrect(c, 8, -32, 18, 9, 3, '#a0662c');
    rrect(c, 20, -25, 16, 9, 2, '#ffe14d');
    label(c, '17₴', 28, -20.5, o.facing, 'bold 7px sans-serif', OUT);
  }
  circle(c, 14, -36, 3, '#efc3a4');
}

/** Копач: каска без символіки, окуляри, кругле обличчя, хутряний комір, лопата. */
function kopach(c: Ctx, o: DrawOpts) {
  const sw = o.dead ? 0 : Math.sin(o.walkT) * 5;
  if (o.holding) {
    c.save();
    c.translate(-17, -58);
    c.rotate(0.5);
    drawShovel(c);
    c.restore();
    line(c, -9, -43, -20, -49, '#4a5233', 5.5);
    circle(c, -21.5, -49, 3.5, '#1e1e1e');
  } else {
    line(c, -9, -42, -12, -26, '#4a5233', 5.5);
  }
  line(c, -6, -22, -6 + sw, -5, '#4d5531', 6.5);
  line(c, 6, -22, 6 - sw, -5, '#4d5531', 6.5);
  ellipse(c, -4 + sw, -3, 6.5, 3.5, '#1e1e1e');
  ellipse(c, 8 - sw, -3, 6.5, 3.5, '#1e1e1e');
  rrect(c, -14, -47, 28, 29, 8, '#4a5233');
  rrect(c, -7, -40, 16, 13, 3, '#3c4329');
  rrect(c, -5, -38, 5, 4, 1, '#6b7a4a', false);
  rrect(c, 2, -38, 5, 4, 1, '#7d6a4a', false);
  rrect(c, -5, -32, 12, 3, 1, '#2e3320', false);
  ellipse(c, 0, -47, 14, 5, '#d7c09a');
  strokes(c, '#b49a72', 1.2, [[-9, -48, -8, -45], [-4, -49, -3, -45], [2, -49, 3, -45], [7, -48, 8, -45]]);
  head(c, 1, -49, () => {
    const hx = 2, hy = -60;
    ellipse(c, hx - 12.5, hy + 1, 3, 3.8, '#e8b597');
    // кругле повне обличчя з другим підборіддям
    ellipse(c, hx + 0.5, hy + 1, 14, 13.5, '#efc0a2');
    c.strokeStyle = '#dba68a';
    c.lineWidth = 1;
    c.beginPath();
    c.arc(hx + 3, hy + 8, 8, Math.PI * 0.2, Math.PI * 0.8);
    c.stroke();
    ellipse(c, hx - 11, hy - 1, 2, 4.5, '#3a2a1f', 0, false);
    // щетина
    ellipse(c, hx + 3, hy + 8, 10.5, 5, 'rgba(70,55,45,0.22)', 0, false);
    ellipse(c, hx + 8, hy + 5, 4.5, 1.6, 'rgba(70,55,45,0.25)', 0, false);
    // ніс широкий
    pathFill(c, '#e0a585', 1.2, () => {
      c.moveTo(hx + 10, hy - 2);
      c.quadraticCurveTo(hx + 15, hy + 3, hx + 13, hy + 4);
      c.quadraticCurveTo(hx + 10, hy + 4.6, hx + 9, hy + 3);
    });
    strokes(c, '#6b2e2a', 1.8, [[hx + 4.5, hy + 8, hx + 10.5, hy + 7.6]]);
    irisEye(c, hx + 5, hy - 1, 2.1, 1.7, '#3e2a1a', o);
    irisEye(c, hx + 11.4, hy - 1, 1.7, 1.6, '#3e2a1a', o);
    if (!o.dead) strokes(c, '#d8a487', 1, [[hx + 3, hy - 2.6, hx + 7, hy - 2.6], [hx + 10, hy - 2.6, hx + 12.8, hy - 2.6]]);
    // прямокутні тонкі окуляри
    c.fillStyle = 'rgba(190,225,255,0.18)';
    c.strokeStyle = '#2a2a2a';
    c.lineWidth = 1.8;
    c.beginPath();
    c.roundRect(hx + 0.8, hy - 3.6, 8.6, 5.4, 1.2);
    c.roundRect(hx + 10.4, hy - 3.6, 5.6, 5.4, 1.2);
    c.fill();
    c.stroke();
    strokes(c, '#2a2a2a', 1.8, [[hx + 9.4, hy - 2, hx + 10.4, hy - 2], [hx + 0.8, hy - 2, hx - 10.5, hy]]);
    strokes(c, '#3a2a1f', 2.3, [[hx + 1.5, hy - 6.2, hx + 8.5, hy - 6.4], [hx + 10.8, hy - 6.4, hx + 15.5, hy - 6]]);
    // каска
    pathFill(c, '#59663c', 2, () => c.arc(hx, hy - 3.5, 16, Math.PI * 1.02, Math.PI * 1.98));
    ellipse(c, hx, hy - 4.5, 18, 3.2, '#4a5531');
    c.strokeStyle = 'rgba(255,255,255,0.35)';
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(hx, hy - 3.5, 11.5, Math.PI * 1.25, Math.PI * 1.55);
    c.stroke();
    strokes(c, '#3a3f2a', 1.5, [[hx - 12, hy - 3, hx - 6, hy + 11]]);
  });
  line(c, 9, -42, 13, -28, '#4a5233', 5.5);
  circle(c, 13, -27, 3.5, '#1e1e1e');
}

/** Дикий: широке кругле обличчя, кучері з сивиною, руда борода, усмішка, синій піджак. */
function dykyi(c: Ctx, o: DrawOpts) {
  const sw = o.dead ? 0 : Math.sin(o.walkT) * 3;
  const SUIT = '#26345c';
  line(c, -10, -14, -10 + sw, -4, '#1f2a48', 8);
  line(c, 10, -14, 10 - sw, -4, '#1f2a48', 8);
  ellipse(c, -8 + sw, -3, 7.5, 3.5, '#151515');
  ellipse(c, 12 - sw, -3, 7.5, 3.5, '#151515');
  // піджак
  circle(c, 0, -30, 23, SUIT);
  c.save();
  c.beginPath();
  c.arc(0, -30, 22, 0, Math.PI * 2);
  c.clip();
  // сорочка + краватка
  pathFill(c, '#a9c8ea', 0, () => {
    c.moveTo(-5, -54);
    c.lineTo(2, -28);
    c.lineTo(11, -54);
  });
  pathFill(c, '#3b2347', 1, () => {
    c.moveTo(2, -48);
    c.lineTo(0, -36);
    c.lineTo(2.5, -29);
    c.lineTo(5, -36);
    c.lineTo(3.5, -48);
  });
  strokes(c, '#c0392b', 0.8, [[0.6, -40, 4.4, -42], [0.4, -35, 4.6, -37]]);
  // лацкани
  strokes(c, '#1a2442', 2, [[-5, -53, 1, -30], [11, -53, 3, -30]]);
  strokes(c, '#3a4a78', 1, [[-12, -40, -6, -46], [14, -38, 9, -46]]);
  c.restore();
  circle(c, 14, -41, 1.4, '#e8c547', false);
  rrect(c, 9, -24, 9, 2.5, 1, '#1a2442', false);
  head(c, 1, -46, () => {
    const hx = 2, hy = -58;
    // кучері ззаду
    const curl = (x: number, y: number, r: number, col: string) => circle(c, x, y, r, col, true, 1.2);
    curl(hx - 13, hy - 4, 4.5, '#3f3129');
    curl(hx - 12.5, hy + 3, 4, '#4a3a30');
    ellipse(c, hx - 13.5, hy + 2, 3.2, 4, '#e2a98a');
    // широке кругле обличчя
    ellipse(c, hx + 1, hy + 1, 15, 14.5, '#eab394');
    // кучеряве волосся з сивиною
    const top: [number, number, number, string][] = [
      [-12, -8, 4.6, '#4a3a30'], [-9, -12, 5, '#3f3129'], [-4, -15, 5.2, '#4a3a30'], [2, -16, 5.4, '#5a4a3e'],
      [8, -15, 5, '#3f3129'], [13, -12, 4.4, '#4a3a30'], [15.5, -7, 3.6, '#5a4a3e'], [-1, -11, 4.6, '#6e6056'],
      [6, -11.5, 4.2, '#4a3a30'], [11, -9, 3.6, '#3f3129'],
    ];
    for (const [dx, dy, r, col] of top) curl(hx + dx, hy + dy, r, col);
    strokes(c, '#8d8178', 0.9, [[hx - 6, hy - 15, hx - 3, hy - 16], [hx + 3, hy - 18, hx + 6, hy - 17], [hx + 10, hy - 13, hx + 13, hy - 14]]);
    // рум'янець
    ellipse(c, hx + 9.5, hy + 2, 4.5, 3, 'rgba(225,95,80,0.45)', 0, false);
    ellipse(c, hx - 5, hy + 2, 4, 2.8, 'rgba(225,95,80,0.35)', 0, false);
    // руда борода з сивими пасмами
    pathFill(c, '#8a5a3a', 1.8, () => {
      c.moveTo(hx - 13.5, hy + 1);
      c.quadraticCurveTo(hx - 15, hy + 24, hx + 2, hy + 25);
      c.quadraticCurveTo(hx + 19, hy + 23, hx + 15.5, hy + 1);
      c.quadraticCurveTo(hx + 14, hy + 8, hx + 11, hy + 8);
      c.quadraticCurveTo(hx + 6, hy + 13, hx + 1, hy + 8);
      c.quadraticCurveTo(hx - 3, hy + 8, hx - 8, hy + 7);
      c.quadraticCurveTo(hx - 12, hy + 5, hx - 13.5, hy + 1);
    });
    strokes(c, '#c2b4a6', 1, [
      [hx - 9, hy + 10, hx - 8, hy + 17], [hx - 3, hy + 14, hx - 2, hy + 21], [hx + 4, hy + 15, hx + 4, hy + 22],
      [hx + 10, hy + 13, hx + 11, hy + 19], [hx + 14, hy + 6, hx + 14, hy + 12],
    ]);
    strokes(c, '#5e3a22', 1, [[hx - 6, hy + 12, hx - 5, hy + 19], [hx + 1, hy + 16, hx + 1, hy + 23], [hx + 8, hy + 15, hx + 8, hy + 21]]);
    // широка усмішка з зубами
    pathFill(c, '#7a2a2a', 1.4, () => {
      c.moveTo(hx + 0.5, hy + 8);
      c.quadraticCurveTo(hx + 6, hy + 9, hx + 12, hy + 7.5);
      c.quadraticCurveTo(hx + 7, hy + 14.5, hx + 0.5, hy + 8);
    });
    pathFill(c, '#fbf6ea', 0, () => {
      c.moveTo(hx + 1.5, hy + 8.4);
      c.quadraticCurveTo(hx + 6, hy + 9.4, hx + 11, hy + 8);
      c.quadraticCurveTo(hx + 6, hy + 11, hx + 1.5, hy + 8.4);
    });
    strokes(c, '#d8cfbf', 0.6, [[hx + 4, hy + 8.8, hx + 4, hy + 10], [hx + 7, hy + 8.9, hx + 7, hy + 10.2]]);
    // вуса
    pathFill(c, '#7a4e30', 1.2, () => {
      c.moveTo(hx - 1, hy + 7.5);
      c.quadraticCurveTo(hx + 6, hy + 3, hx + 13.5, hy + 7);
      c.quadraticCurveTo(hx + 6, hy + 6.5, hx - 1, hy + 7.5);
    });
    // широкий картопляний ніс
    pathFill(c, '#e09c80', 1.3, () => {
      c.moveTo(hx + 7.5, hy - 3);
      c.quadraticCurveTo(hx + 9, hy + 1, hx + 8, hy + 3);
      c.quadraticCurveTo(hx + 12, hy + 6.5, hx + 15.5, hy + 3.5);
      c.quadraticCurveTo(hx + 16.5, hy + 0.5, hx + 13, hy - 0.5);
      c.quadraticCurveTo(hx + 11.5, hy - 3, hx + 7.5, hy - 3);
    });
    ellipse(c, hx + 12.5, hy + 3.2, 1.2, 0.8, '#a8604a', 0, false);
    if (o.dead) {
      eye(c, hx + 3.5, hy - 2.5, 2, o);
      eye(c, hx + 11, hy - 2.5, 2, o);
    } else {
      // примружені очі: ліве майже закрите, праве трохи відкрите
      ellipse(c, hx + 3.5, hy - 2, 2.4, 0.8, '#3a2618', 0, false);
      ellipse(c, hx + 11, hy - 2.2, 2, 1.1, '#3a2618', 0, false);
      circle(c, hx + 11.2, hy - 2.3, 0.6, '#9fb3a0', false);
      c.strokeStyle = OUT;
      c.lineWidth = 1.4;
      c.beginPath();
      c.arc(hx + 3.5, hy - 0.8, 3.2, Math.PI * 1.15, Math.PI * 1.85);
      c.moveTo(hx + 13.6, hy - 1.4);
      c.arc(hx + 11, hy - 1, 2.7, Math.PI * 1.15, Math.PI * 1.85);
      c.stroke();
      strokes(c, '#c47f68', 0.9, [[hx + 1, hy + 1, hx + 6, hy + 1.2], [hx + 9, hy + 0.8, hx + 13, hy + 0.6]]);
    }
    // брови
    strokes(c, '#6b5444', 2, [[hx, hy - 6, hx + 6.5, hy - 6.8], [hx + 9, hy - 6.8, hx + 14, hy - 6.2]]);
  });
  if (o.holding) drawPenguin(c, 24, -28, 1, 0.2, o.t);
  ellipse(c, 17, -32, 6, 11, SUIT, 0.6);
  circle(c, 21, -24, 3.2, '#eab394');
}

export function drawCharacter(c: Ctx, def: CharDef, x: number, y: number, o: DrawOpts) {
  c.save();
  const shake = o.hurt > 0 ? Math.sin(o.hurt * 1.7) * 2 : 0;
  c.translate(x + shake, y);
  if (o.dead) {
    c.translate(0, -2);
    c.rotate(-o.facing * 0.25);
  }
  if (spritesReady(def.id)) {
    c.scale(o.facing, 1);
    if (o.pose) drawRigged(c, def, o.pose, o.dead, o.hurt);
    else drawDemo(c, def, o.t);
    c.restore();
    return;
  }
  c.scale(o.facing * CHAR_SCALE, CHAR_SCALE);
  switch (def.id) {
    case 'sanych': sanych(c, o); break;
    case 'lysyi': lysyi(c, o); break;
    case 'kopach': kopach(c, o); break;
    case 'dykyi': dykyi(c, o); break;
  }
  c.restore();
}

/** Наскільки збільшені снаряди (фламіндіч, яйця, лопата, пінгвін). */
export const PROJ_SCALE = 2.2;

export function drawProjectile(c: Ctx, kind: WeaponKind, x: number, y: number, vx: number, vy: number, rot: number, fuse: number, t: number) {
  c.save();
  c.translate(x, y);
  const sp = projSprite(kind);
  if (sp) {
    const size = PROJ_SIZE[kind];
    const k = size / Math.max(sp.naturalWidth, sp.naturalHeight);
    const w = sp.naturalWidth * k, h = sp.naturalHeight * k;
    if (kind === 'flamingo') {
      // картинка дивиться вправо — повертаємо за напрямком польоту
      c.rotate(Math.atan2(vy, vx));
      // летить вліво — дзеркалимо, щоб голова не була внизу
      if (vx < 0) c.scale(1, -1);
      ellipse(c, -w / 2 - 6, 0, 10 + Math.random() * 6, 5, '#ffb02e', 0, false);
      c.drawImage(sp, -w / 2, -h / 2, w, h);
    } else if (kind === 'penguin') {
      c.save();
      c.rotate(vx * 0.08);
      if (vx < 0) c.scale(-1, 1);
      c.drawImage(sp, -w / 2, -h, w, h);
      c.restore();
    } else {
      c.rotate(rot);
      c.drawImage(sp, -w / 2, -h / 2, w, h);
    }
    if (kind === 'penguin' && fuse > 0) {
      c.font = 'bold 24px system-ui, sans-serif';
      c.textAlign = 'center';
      c.lineWidth = 4;
      c.strokeStyle = OUT;
      const txt = String(Math.ceil(fuse / 60));
      c.strokeText(txt, 0, -h - 8);
      c.fillStyle = '#ffe14d';
      c.fillText(txt, 0, -h - 8);
    }
    c.restore();
    return;
  }
  switch (kind) {
    case 'flamingo': {
      const a = Math.atan2(vy, vx);
      c.rotate(a);
      // летить вліво — дзеркалимо, щоб голова не була внизу
      c.scale(PROJ_SCALE, vx < 0 ? -PROJ_SCALE : PROJ_SCALE);
      ellipse(c, -21, 0, 8 + Math.random() * 5, 4, '#ffb02e', 0, false);
      ellipse(c, -19, 0, 4, 2, '#fff3b0', 0, false);
      line(c, -12, 3, -24, 6, '#ff7eb6', 1.5);
      line(c, -12, 1, -25, 2, '#ff7eb6', 1.5);
      ellipse(c, 0, 0, 14, 6.5, '#ff7eb6');
      ellipse(c, -3, -2, 7, 3, '#e85b9c', -0.2);
      c.beginPath();
      c.moveTo(10, -3);
      c.quadraticCurveTo(20, -6, 15, -14);
      c.strokeStyle = OUT;
      c.lineWidth = 5;
      c.stroke();
      c.strokeStyle = '#ff7eb6';
      c.lineWidth = 3;
      c.stroke();
      circle(c, 16, -15, 4, '#ff7eb6');
      c.beginPath();
      c.moveTo(19, -16); c.lineTo(26, -12); c.lineTo(19, -13);
      c.closePath();
      c.fillStyle = OUT;
      c.fill();
      circle(c, 17, -16, 1, OUT, false);
      break;
    }
    case 'egg':
      c.rotate(rot);
      c.scale(PROJ_SCALE, PROJ_SCALE);
      ellipse(c, 0, 0, 4.5, 6, '#fff8e7', 0, true, 1.2);
      ellipse(c, -1.3, -2, 1.3, 2, 'rgba(255,255,255,0.9)', 0, false);
      break;
    case 'shovel':
      c.rotate(rot);
      c.scale(PROJ_SCALE * 0.8, PROJ_SCALE * 0.8);
      drawShovel(c);
      break;
    case 'penguin':
      // піднято вгору, щоб великий пінгвін не тонув у землі (точка колізії — його лапи)
      drawPenguin(c, 0, -10 * PROJ_SCALE, 0.9 * PROJ_SCALE, vx * 0.08, t);
      if (fuse > 0) {
        c.font = 'bold 24px system-ui, sans-serif';
        c.textAlign = 'center';
        c.lineWidth = 3;
        c.strokeStyle = OUT;
        const txt = String(Math.ceil(fuse / 60));
        c.strokeText(txt, 0, -32 * PROJ_SCALE);
        c.fillStyle = '#ffe14d';
        c.fillText(txt, 0, -32 * PROJ_SCALE);
      }
      break;
  }
  c.restore();
}
