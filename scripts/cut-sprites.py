"""
Вирізає персонажів з однієї картинки на білому фоні у окремі PNG з прозорим фоном.

Використання:
  python3 scripts/cut-sprites.py вхід.jpg public/sprites sanych lysyi kopach dykyi

Персонажі шукаються як великі зв'язні області зліва направо,
імена призначаються в тому ж порядку.
"""
import sys
from collections import deque
from PIL import Image, ImageDraw

import os
SPLITS = os.environ.get("SPLITS", "")
THRESH = int(os.environ.get("THRESH", "48"))
src, out_dir, *names = sys.argv[1:]
img = Image.open(src).convert("RGB")
W, H = img.size

# 1) заливаємо білий фон від країв унікальним кольором
MARK = (255, 0, 255)
work = img.copy()
for x in range(0, W, 8):
    for y in (0, H - 1):
        if work.getpixel((x, y)) != MARK:
            ImageDraw.floodfill(work, (x, y), MARK, thresh=THRESH)
for y in range(0, H, 8):
    for x in (0, W - 1):
        if work.getpixel((x, y)) != MARK:
            ImageDraw.floodfill(work, (x, y), MARK, thresh=THRESH)

wp = work.load()
ip = img.load()
solid = bytearray(W * H)
for y in range(H):
    for x in range(W):
        if wp[x, y] != MARK:
            solid[y * W + x] = 1

# 2) прибираємо світлий ореол по краю (1–2 пікселі)
for _ in range(2):
    kill = []
    for y in range(1, H - 1):
        for x in range(1, W - 1):
            i = y * W + x
            if not solid[i]:
                continue
            if solid[i - 1] and solid[i + 1] and solid[i - W] and solid[i + W]:
                continue
            r, g, b = ip[x, y]
            if r > 200 and g > 200 and b > 200:
                kill.append(i)
    for i in kill:
        solid[i] = 0

# 3) зв'язні компоненти
label = [0] * (W * H)
comps = []
cur = 0
for start in range(W * H):
    if not solid[start] or label[start]:
        continue
    cur += 1
    q = deque([start])
    label[start] = cur
    x0 = y0 = 10**9
    x1 = y1 = -1
    n = 0
    while q:
        i = q.popleft()
        n += 1
        x, y = i % W, i // W
        x0, x1, y0, y1 = min(x0, x), max(x1, x), min(y0, y), max(y1, y)
        for j in (i - 1, i + 1, i - W, i + W):
            if 0 <= j < W * H and solid[j] and not label[j] and abs(j % W - x) <= 1:
                label[j] = cur
                q.append(j)
    comps.append((n, cur, x0, y0, x1, y1))

big = [c for c in comps if c[0] > 300]
# межі між персонажами по осі X (центр області) — для картинки, де вони стоять у ряд
splits = [float(v) for v in SPLITS.split(",")] if SPLITS else [W * (k + 1) / len(names) for k in range(len(names) - 1)]
# кожен піксель отримує номер персонажа: ціла область — за її центром,
# а якщо область накриває кілька персонажів (вони торкаються) — за X пікселя
owner_of = {}
merged = set()
for c in big:
    cx = (c[2] + c[4]) / 2
    owner_of[c[1]] = sum(1 for s_ in splits if cx > s_)
    if sum(1 for s_ in splits if c[2] + 15 < s_ < c[4] - 15) > 0:
        merged.add(c[1])

def owner(x, i):
    lab = label[i]
    if lab not in owner_of:
        return -1
    if lab in merged:
        return sum(1 for s_ in splits if x > s_)
    return owner_of[lab]

for k, name in enumerate(names):
    xs, ys = [], []
    for y in range(H):
        row = y * W
        for x in range(W):
            if solid[row + x] and owner(x, row + x) == k:
                xs.append(x); ys.append(y)
    pad = 4
    bx0, by0 = max(0, min(xs) - pad), max(0, min(ys) - pad)
    bx1, by1 = min(W - 1, max(xs) + pad), min(H - 1, max(ys) + pad)
    out = Image.new("RGBA", (bx1 - bx0 + 1, by1 - by0 + 1), (0, 0, 0, 0))
    op = out.load()
    for x, y in zip(xs, ys):
        r, g, b = ip[x, y]
        op[x - bx0, y - by0] = (r, g, b, 255)
    path = f"{out_dir}/{name}.png"
    out.save(path)
    print(f"{path}: {out.size[0]}x{out.size[1]}")


# 4) прибираємо дрібні шматки сусідів, що прилипли до лівого/правого краю спрайта
def clean(path):
    im = Image.open(path)
    w, h = im.size
    px = im.load()
    seen = bytearray(w * h)
    total = sum(1 for y in range(h) for x in range(w) if px[x, y][3])
    for sy in range(h):
        for sx in range(w):
            if seen[sy * w + sx] or not px[sx, sy][3]:
                continue
            q = deque([(sx, sy)])
            seen[sy * w + sx] = 1
            cells = []
            while q:
                x, y = q.popleft()
                cells.append((x, y))
                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if 0 <= nx < w and 0 <= ny < h and not seen[ny * w + nx] and px[nx, ny][3]:
                        seen[ny * w + nx] = 1
                        q.append((nx, ny))
            touches_side = any(x <= 6 or x >= w - 7 for x, _ in cells)
            if len(cells) < total * 0.04 and touches_side:
                for x, y in cells:
                    px[x, y] = (0, 0, 0, 0)
    # білий фон, затиснутий між ногами (внизу спрайта), — теж прозорий
    seen2 = bytearray(w * h)
    for sy in range(int(h * 0.8), h):
        for sx in range(w):
            r, g, b, a = px[sx, sy]
            if seen2[sy * w + sx] or not a or min(r, g, b) < 225:
                continue
            q = deque([(sx, sy)])
            seen2[sy * w + sx] = 1
            cells = []
            while q:
                x, y = q.popleft()
                cells.append((x, y))
                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if 0 <= nx < w and 0 <= ny < h and not seen2[ny * w + nx]:
                        r2, g2, b2, a2 = px[nx, ny]
                        if a2 and min(r2, g2, b2) >= 225:
                            seen2[ny * w + nx] = 1
                            q.append((nx, ny))
            if min(y for _, y in cells) > h * 0.8:
                for x, y in cells:
                    px[x, y] = (0, 0, 0, 0)
    bbox = im.getbbox()
    im.crop(bbox).save(path)
    print(f"{path}: очищено, {im.crop(bbox).size}")


for name in names:
    clean(f"{out_dir}/{name}.png")
