/**
 * Піксельний рельєф, що руйнується.
 * solid: 0 — порожньо, 1 — земля (руйнується), 2 — сталь (не руйнується).
 */
export class Terrain {
  readonly w: number;
  readonly h: number;
  solid: Uint8Array;
  canvas: HTMLCanvasElement;
  steelCanvas: HTMLCanvasElement;
  /** травинки поверх контуру */
  decoCanvas: HTMLCanvasElement;
  private dctx: CanvasRenderingContext2D;
  private ctx: CanvasRenderingContext2D;
  private sctx: CanvasRenderingContext2D;
  private ground: Int32Array;
  /** збільшується при кожній зміні картинки рельєфу */
  version = 0;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.solid = new Uint8Array(w * h);
    this.ground = new Int32Array(w);
    const mk = () => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    };
    this.canvas = mk();
    this.steelCanvas = mk();
    this.decoCanvas = mk();
    this.dctx = this.decoCanvas.getContext('2d')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.sctx = this.steelCanvas.getContext('2d')!;
  }

  /** avoid — x-координати, де стоять бійці: над ними й поруч перешкод не ставимо. */
  generate(gapL: number, gapR: number, avoid: number[]) {
    const { w, h } = this;
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const p1 = rnd(0, 7), p2 = rnd(0, 7), p3 = rnd(0, 7);
    const tops = this.ground;
    const inGap = (x: number) => x > gapL && x < gapR;
    const free = (x0: number, x1: number, pad: number) => avoid.every((a) => a < x0 - pad || a > x1 + pad);

    for (let x = 0; x < w; x++) {
      let y = 455 + Math.sin(x * 0.0065 + p1) * 55 + Math.sin(x * 0.018 + p2) * 24 + Math.sin(x * 0.045 + p3) * 7;
      const d = Math.min(Math.abs(x - gapL), Math.abs(x - gapR));
      if (d < 90) y -= (90 - d) * 0.5;
      tops[x] = inGap(x) ? h + 10 : Math.max(250, Math.min(610, Math.round(y)));
    }

    // земляні стовпи між бійцем і прірвою
    const pillar = (zoneL: number, zoneR: number) => {
      for (let tries = 0; tries < 20; tries++) {
        const pw = rnd(50, 76), ph = rnd(70, 130);
        const px = rnd(zoneL + pw, zoneR - pw);
        if (!free(px - pw, px + pw, 80)) continue;
        for (let x = Math.floor(px - pw / 2); x <= px + pw / 2; x++) {
          const k = 1 - Math.abs(x - px) / (pw / 2);
          const top = tops[x] - ph * Math.pow(Math.max(0, k), 0.18);
          tops[x] = Math.min(tops[x], Math.round(top));
        }
        return;
      }
    };
    pillar(60, gapL - 20);
    pillar(gapR + 20, w - 60);
    if (Math.random() < 0.6) pillar(60, gapL - 20);
    if (Math.random() < 0.6) pillar(gapR + 20, w - 60);

    this.solid.fill(0);
    for (let x = 0; x < w; x++) {
      for (let y = Math.max(0, tops[x]); y < h; y++) this.solid[y * w + x] = 1;
    }

    // летючі острови
    const island = (cx: number, cy: number, rx: number, ry: number) => {
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        if (x < 0 || x >= w) continue;
        const k = 1 - ((x - cx) / rx) ** 2;
        if (k <= 0) continue;
        const top = cy - ry * 0.45 * Math.sqrt(k);
        const bot = cy + ry * Math.pow(k, 0.8);
        for (let y = Math.floor(top); y <= bot; y++) if (y >= 0 && y < h) this.solid[y * w + x] = 1;
      }
    };
    island(rnd(600, 680), rnd(210, 260), rnd(60, 80), rnd(22, 30)); // над прірвою
    const sideIsland = (l: number, r: number) => {
      for (let tries = 0; tries < 20; tries++) {
        const rx = rnd(45, 70);
        const cx = rnd(l + rx, r - rx);
        if (!free(cx - rx, cx + rx, 95)) continue;
        island(cx, rnd(200, 300), rx, rnd(18, 26));
        return;
      }
    };
    sideIsland(40, gapL);
    sideIsland(gapR, w - 40);

    this.paintDirt();
    this.version++;

    // сталеві балки
    this.sctx.clearRect(0, 0, w, h);
    const girder = (l: number, r: number) => {
      for (let tries = 0; tries < 30; tries++) {
        const gw = rnd(70, 110), gh = 14;
        const gx = rnd(l, r - gw);
        if (!free(gx, gx + gw, 95)) continue;
        const gy = Math.round(rnd(250, Math.min(tops[Math.floor(gx)], tops[Math.floor(gx + gw)]) - 90));
        const floor = Math.min(tops[Math.floor(gx)], tops[Math.floor(gx + gw)], tops[Math.floor(gx + gw / 2)]);
        if (gy < 160 || gy + gh > floor - 70) continue;
        this.addSteel(Math.round(gx), gy, Math.round(gw), gh, Math.random() < 0.5 ? rnd(-0.25, 0.25) : 0);
        return;
      }
    };
    girder(60, gapL - 10);
    girder(gapR + 10, w - 60);
    if (Math.random() < 0.5) this.addSteel(Math.round(rnd(610, 640)), Math.round(rnd(360, 420)), 40, 40, 0); // ящик над прірвою
  }

  private paintDirt() {
    const { w, h } = this;
    const img = this.ctx.createImageData(w, h);
    const data = img.data;
    const hash = (a: number, b: number) => {
      let v = (a * 374761393 + b * 668265263) | 0;
      v = (v ^ (v >>> 13)) * 1274126177;
      return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
    };
    const tops: [number, number][] = [];
    const CELL = 26;
    for (let x = 0; x < w; x++) {
      let runStart = -1;
      for (let y = 0; y < h; y++) {
        const i = y * w + x;
        if (this.solid[i] !== 1) { runStart = -1; continue; }
        if (runStart < 0) { runStart = y; if (x % 5 === 0) tops.push([x, y]); }
        const depth = y - runStart;
        const n = hash(x, y);
        let cr: number, cg: number, cb: number;
        if (depth < 3) {
          cr = 170; cg = 238; cb = 96;               // світлий край трави
        } else if (depth < 10) {
          const v = n * 18;
          cr = 92 + v; cg = 196 + v; cb = 62;
        } else if (depth < 13) {
          cr = 52; cg = 130; cb = 44;                // темний низ трави
        } else if (depth < 17) {
          cr = 86; cg = 50; cb = 26;                 // тінь під дерном
        } else {
          // земля: тепла, темнішає з глибиною, хвилясті пласти
          const dk = 1 - Math.min(0.32, depth / 520);
          const wave = Math.sin(y * 0.09 + Math.sin(x * 0.02) * 2.2);
          const band = wave > 0.86 ? -26 : wave < -0.9 ? 14 : 0;
          const v = n * 14 - 7;
          cr = (178 + band + v) * dk; cg = (114 + band * 0.8 + v) * dk; cb = (62 + band * 0.5) * dk;
          // камінці
          const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL);
          const hc = hash(gx * 7 + 3, gy * 13 + 5);
          if (hc > 0.8) {
            const sx = (gx + 0.25 + hash(gx, gy + 99) * 0.5) * CELL;
            const sy = (gy + 0.25 + hash(gx + 99, gy) * 0.5) * CELL;
            const r = 3 + hc * 5;
            const dx = (x - sx) / (r * 1.35), dy = (y - sy) / r;
            const d = dx * dx + dy * dy;
            if (d < 1) {
              if (d > 0.62) { cr = 70 * dk; cg = 46 * dk; cb = 30 * dk; }           // контур камінця
              else if (dx + dy < -0.45) { cr = 214; cg = 196; cb = 168; }           // відблиск
              else { cr = 160 * dk; cg = 140 * dk; cb = 118 * dk; }
            }
          }
        }
        const p = i * 4;
        data[p] = cr; data[p + 1] = cg; data[p + 2] = cb; data[p + 3] = 255;
      }
    }
    this.ctx.putImageData(img, 0, 0);
    // травинки над поверхнею
    const c = this.dctx;
    c.clearRect(0, 0, w, h);
    c.lineCap = 'round';
    for (const [x, y] of tops) {
      const r = hash(x, 7);
      if (r < 0.35) continue;
      const len = 4 + r * 7;
      const lean = (hash(x, 11) - 0.5) * 6;
      c.strokeStyle = r > 0.8 ? '#a6e35a' : '#5cbf3c';
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(x, y + 3);
      c.quadraticCurveTo(x + lean * 0.3, y - len * 0.6, x + lean, y - len);
      c.stroke();
    }
  }

  private addSteel(x: number, y: number, bw: number, bh: number, rot: number) {
    const c = this.sctx;
    c.save();
    c.translate(x + bw / 2, y + bh / 2);
    c.rotate(rot);
    c.fillStyle = '#7d8794';
    c.strokeStyle = '#1b1630';
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect(-bw / 2, -bh / 2, bw, bh, 3);
    c.fill();
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.fillRect(-bw / 2 + 3, -bh / 2 + 2, bw - 6, 3);
    c.fillStyle = '#4b5360';
    if (bh > 20) {
      // ящик: хрест
      c.strokeStyle = '#4b5360';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(-bw / 2 + 5, -bh / 2 + 5); c.lineTo(bw / 2 - 5, bh / 2 - 5);
      c.moveTo(bw / 2 - 5, -bh / 2 + 5); c.lineTo(-bw / 2 + 5, bh / 2 - 5);
      c.stroke();
    } else {
      for (let rx = -bw / 2 + 7; rx < bw / 2 - 4; rx += 14) {
        c.beginPath();
        c.arc(rx, 1, 2, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
    // маска колізії (з урахуванням повороту)
    const cx = x + bw / 2, cy = y + bh / 2;
    const cos = Math.cos(-rot), sin = Math.sin(-rot);
    const R = Math.ceil(Math.hypot(bw, bh) / 2) + 1;
    for (let py = Math.floor(cy - R); py <= cy + R; py++) {
      for (let px = Math.floor(cx - R); px <= cx + R; px++) {
        if (px < 0 || py < 0 || px >= this.w || py >= this.h) continue;
        const dx = px - cx, dy = py - cy;
        const lx = dx * cos - dy * sin, ly = dx * sin + dy * cos;
        if (Math.abs(lx) <= bw / 2 && Math.abs(ly) <= bh / 2) this.solid[py * this.w + px] = 2;
      }
    }
  }

  isSolid(x: number, y: number): boolean {
    x = x | 0; y = y | 0;
    if (x < 0 || x >= this.w || y < 0) return false;
    if (y >= this.h) return true;
    return this.solid[y * this.w + x] !== 0;
  }

  groundY(x: number): number {
    return this.ground[Math.max(0, Math.min(this.w - 1, x | 0))];
  }

  carve(cx: number, cy: number, r: number) {
    const { w, h } = this;
    const r2 = r * r;
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(w - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(h - 1, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx, dy = y - cy;
        const i = y * w + x;
        if (dx * dx + dy * dy <= r2 && this.solid[i] === 1) this.solid[i] = 0;
      }
    }
    const d = this.dctx;
    d.save();
    d.globalCompositeOperation = 'destination-out';
    d.beginPath();
    d.arc(cx, cy, r + 4, 0, Math.PI * 2);
    d.fill();
    d.restore();
    const c = this.ctx;
    c.save();
    c.globalCompositeOperation = 'destination-out';
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.fill();
    c.globalCompositeOperation = 'source-atop';
    c.strokeStyle = 'rgba(55, 30, 15, 0.55)';
    c.lineWidth = 6;
    c.beginPath();
    c.arc(cx, cy, r + 2, 0, Math.PI * 2);
    c.stroke();
    c.restore();
    this.version++;
  }
}
