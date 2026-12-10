"""
Збирає шаровані спрайти персонажів з однієї картинки (персонажі в ряд на білому фоні).

  python3 scripts/build-sprites.py scripts/source-characters.jpg

Що робить:
  1. Прибирає білий фон (і по краях, і затиснутий між деталями) та білий ореол на контурах.
  2. Ділить картинку на 4 персонажі.
  3. Розрізає кожного на шари: тіло, рука, предмет (те, що кидає), задня/передня нога.
     Дірку в тілі під рукою/предметом зафарбовує кольорами навколо.
  4. Пише PNG у public/sprites/<id>/ та координати шарнірів у lib/game/rig.ts.

Усі координати нижче — у пікселях вихідної картинки 1024×1024.
"""
import json
import sys
from collections import deque
from PIL import Image, ImageDraw

SRC = sys.argv[1] if len(sys.argv) > 1 else "scripts/source-characters.jpg"
OUT = "public/sprites"
RIG_TS = "lib/game/rig.ts"

# межі між персонажами по X
SPLITS = [335, 528, 777]
ORDER = ["sanych", "lysyi", "kopach", "dykyi"]

# риг кожного персонажа (координати вихідної картинки)
RIGS = {
    "sanych": {
        "arm": [(250, 476), (297, 474), (300, 528), (284, 542), (262, 540), (249, 522)],
        "item": None,
        "pivot": (276, 536), "wind": -0.45, "release": 0.5,
        "hand": (276, 486),
        "spawn": (318, 540),  # фламіндіч вилітає з носа бочки
        "legs": None,
        "fill": [([(248, 522), (302, 522), (302, 546), (248, 546)], None)],
    },
    "lysyi": {
        "arm": [(464, 426), (514, 420), (526, 470), (514, 508), (494, 522), (480, 547), (446, 550), (436, 524), (456, 500), (460, 470)],
        "item": None,
        "pivot": (448, 540), "wind": -1.1, "release": 0.9,
        "hand": (498, 470),
        "spawn": None,
        "legs": {"hip": 662, "split": 405},
        "fill": [([(428, 496), (478, 496), (478, 554), (428, 554)], (62, 72, 48))],
    },
    "kopach": {
        "arm": [(622, 488), (672, 474), (696, 510), (696, 558), (668, 586), (634, 580), (618, 546)],
        "item": [(504, 276), (545, 261), (581, 265), (593, 280), (603, 298), (611, 318), (622, 345), (632, 375), (635, 397), (621, 415), (600, 422), (560, 414), (520, 406), (502, 390)],
        "item_line": ((598, 405), (704, 600), 10),  # держак лопати: від, до, півширина
        "pivot": (592, 522), "wind": -1.0, "release": 0.8,
        "hand": (658, 532),
        "spawn": None,
        "legs": {"hip": 655, "split": 645},
        "fill": [
            ([(600, 296), (634, 296), (634, 404), (600, 404)], (84, 94, 58)),     # каска
            ([(578, 404), (652, 404), (652, 482), (578, 482)], (224, 204, 166)),  # хутряний комір
            ([(578, 482), (712, 468), (712, 604), (578, 604)], (80, 88, 52)),     # куртка
        ],
    },
    "dykyi": {
        "arm": [(816, 560), (862, 552), (894, 574), (898, 612), (872, 630), (834, 630), (812, 606)],
        "item": [(832, 476), (880, 466), (930, 480), (940, 530), (934, 602), (912, 642), (882, 664), (838, 664), (806, 646), (810, 610), (824, 574), (826, 520)],
        "pivot": (835, 470), "wind": 0.9, "release": -1.3,
        "hand": (872, 566),
        "spawn": None,
        "legs": {"hip": 662, "split": 885},
        "fill": [([(800, 470), (945, 470), (945, 668), (800, 668)], (34, 46, 84))],  # піджак
    },
}

img = Image.open(SRC).convert("RGB")
W, H = img.size
P = img.load()
N = W * H


def minc(i):
    r, g, b = P[i % W, i // W]
    return min(r, g, b)


# ── 1. фон від країв ──
MARK = (255, 0, 255)
work = img.copy()
for x in range(0, W, 8):
    for y in (0, H - 1):
        if work.getpixel((x, y)) != MARK:
            ImageDraw.floodfill(work, (x, y), MARK, thresh=30)
for y in range(0, H, 8):
    for x in (0, W - 1):
        if work.getpixel((x, y)) != MARK:
            ImageDraw.floodfill(work, (x, y), MARK, thresh=30)
WP = work.load()
solid = bytearray(N)
for y in range(H):
    for x in range(W):
        if WP[x, y] != MARK:
            solid[y * W + x] = 1


def neighbors4(i):
    x = i % W
    if x > 0:
        yield i - 1
    if x < W - 1:
        yield i + 1
    if i >= W:
        yield i - W
    if i < N - W:
        yield i + W


# ── 2. білий фон, затиснутий між деталями (фон = рівно ~254, деталі темніші) ──
seen = bytearray(N)
removed_enclosed = 0
for s in range(N):
    if not solid[s] or seen[s] or minc(s) < 249:
        continue
    q = deque([s])
    seen[s] = 1
    cells = []
    while q:
        i = q.popleft()
        cells.append(i)
        for j in neighbors4(i):
            if solid[j] and not seen[j] and minc(j) >= 249:
                seen[j] = 1
                q.append(j)
    mean = sum(minc(i) for i in cells) / len(cells)
    if len(cells) >= 30 and mean >= 252.8:
        for i in cells:
            solid[i] = 0
        removed_enclosed += len(cells)
print("прибрано затиснутого фону, пікселів:", removed_enclosed)

# ── 3. білий/сірий ореол на контурах ──
def sat(i):
    r, g, b = P[i % W, i // W]
    return max(r, g, b) - min(r, g, b)


def is_dark(i):
    r, g, b = P[i % W, i // W]
    return max(r, g, b) < 85


def dark_near(i, rad=4):
    x, y = i % W, i // W
    for dy in range(-rad, rad + 1):
        for dx in range(-rad, rad + 1):
            xx, yy = x + dx, y + dy
            if 0 <= xx < W and 0 <= yy < H:
                j = yy * W + xx
                if solid[j] and is_dark(j):
                    return True
    return False


# (а) світлі пікселі поза чорним контуром: знімаємо шар за шаром, поки поруч є контур
for _ in range(6):
    kill = [i for i in range(N) if solid[i] and any(not solid[j] for j in neighbors4(i))
            and (minc(i) > 205 or (minc(i) > 105 and sat(i) < 55 and dark_near(i)))]
    if not kill:
        break
    for i in kill:
        solid[i] = 0

# (б) сіра тінь під ногами: заливка від фону крізь світло-сірі пікселі внизу
q = deque(i for i in range(int(H * 0.6) * W, N) if not solid[i])
while q:
    i = q.popleft()
    for j in neighbors4(i):
        if solid[j] and j // W > H * 0.6 and minc(j) > 120 and sat(j) < 40:
            solid[j] = 0
            q.append(j)

FEET_Y = max(i // W for i in range(N) if solid[i]) - 70
# (г) світла смужка під підошвами: знімаємо сірі крайові пікселі біля ніг
for _ in range(4):
    kill = [i for i in range(FEET_Y * W, N) if solid[i] and minc(i) > 90 and sat(i) < 50
            and any(not solid[j] for j in neighbors4(i))]
    if not kill:
        break
    for i in kill:
        solid[i] = 0

# (в) замкнені світлі плями внизу (між ногами)
seen2 = bytearray(N)
for st in range(FEET_Y * W, N):
    if not solid[st] or seen2[st] or minc(st) < 200 or sat(st) > 40:
        continue
    q = deque([st]); seen2[st] = 1; cells = []
    while q:
        i = q.popleft(); cells.append(i)
        for j in neighbors4(i):
            if solid[j] and not seen2[j] and j // W >= FEET_Y and minc(j) >= 200 and sat(j) <= 40:
                seen2[j] = 1; q.append(j)
    if len(cells) >= 8 and sum(minc(i) for i in cells) / len(cells) > 225:
        for i in cells:
            solid[i] = 0

alpha = bytearray(N)
color = {}
for i in range(N):
    if solid[i]:
        alpha[i] = 255
for i in range(N):
    if not solid[i] or all(solid[j] for j in neighbors4(i)):
        continue
    # крайовий піксель: «знімаємо» домішку білого і робимо напівпрозорим
    r, g, b = P[i % W, i // W]
    if max(r, g, b) > 85:
        # останній світлий край — приглушуємо до кольору контуру
        color[i] = (max(0, r // 3), max(0, g // 3), max(0, b // 3))
        alpha[i] = 200
        continue
    a = max(0.35, min(1.0, (255 - min(r, g, b)) / 165))
    if a < 1:
        color[i] = tuple(max(0, min(255, int((c - (1 - a) * 255) / a))) for c in (r, g, b))
        alpha[i] = int(a * 255)

# ── 4. зв'язні області → персонажі ──
label = [0] * N
comps = []
cur = 0
for s in range(N):
    if not solid[s] or label[s]:
        continue
    cur += 1
    q = deque([s])
    label[s] = cur
    x0 = x1 = s % W
    n = 0
    while q:
        i = q.popleft()
        n += 1
        x = i % W
        x0, x1 = min(x0, x), max(x1, x)
        for j in neighbors4(i):
            if solid[j] and not label[j]:
                label[j] = cur
                q.append(j)
    comps.append((n, cur, x0, x1))
owner_of, merged = {}, set()
for n, lab, x0, x1 in comps:
    if n < 120:
        continue
    owner_of[lab] = sum(1 for s_ in SPLITS if (x0 + x1) / 2 > s_)
    if any(x0 + 15 < s_ < x1 - 15 for s_ in SPLITS):
        merged.add(lab)


def owner_raw(i):
    lab = label[i]
    if lab not in owner_of:
        return -1
    if lab in merged:
        x = i % W
        k = sum(1 for s_ in SPLITS if x > s_)
        s_ = SPLITS[2]
        if abs(x - s_) < 26:
            # Копач (оливковий) і Дикий (темно-синій) торкаються — ділимо за кольором
            r, g, b = P[x, i // W]
            if max(r, g, b) <= 38 or abs(b - max(r, g)) <= 4:
                return None  # чорний контур — вирішимо за сусідами
            return 3 if b > max(r, g) else 2
        return k
    return owner_of[lab]


OWN = {}


def owner(i):
    if i in OWN:
        return OWN[i]
    o = owner_raw(i)
    if o is None:
        x, y = i % W, i // W
        votes = {}
        for dy in range(-5, 6):
            for dx in range(-5, 6):
                xx, yy = x + dx, y + dy
                if 0 <= xx < W and 0 <= yy < H and solid[yy * W + xx]:
                    v = owner_raw(yy * W + xx)
                    if v is not None and v >= 0:
                        votes[v] = votes.get(v, 0) + 1
        o = max(votes, key=votes.get) if votes else sum(1 for s_ in SPLITS if x > s_)
    OWN[i] = o
    return o


def in_poly(x, y, poly):
    inside = False
    j = len(poly) - 1
    for k in range(len(poly)):
        xi, yi = poly[k]
        xj, yj = poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = k
    return inside


def near_segment(x, y, a, b, r):
    (ax, ay), (bx, by) = a, b
    dx, dy = bx - ax, by - ay
    t = max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
    px, py = ax + t * dx, ay + t * dy
    return (x - px) ** 2 + (y - py) ** 2 <= r * r


rig_out = {}
for k, cid in enumerate(ORDER):
    rig = RIGS[cid]
    pix = [i for i in range(N) if alpha[i] and owner(i) == k]
    # прибираємо дрібні шматки (наприклад, край сусіда, що торкався)
    pset = set(pix)
    seen_c, keep = set(), set()
    for st in pix:
        if st in seen_c:
            continue
        q = deque([st])
        seen_c.add(st)
        part = []
        while q:
            i = q.popleft()
            part.append(i)
            for j in neighbors4(i):
                if j in pset and j not in seen_c:
                    seen_c.add(j)
                    q.append(j)
        if len(part) >= len(pix) * 0.03:
            keep.update(part)
    pix = [i for i in pix if i in keep]
    xs = [i % W for i in pix]
    ys = [i // W for i in pix]
    bx0, by0, bx1, by1 = min(xs) - 2, min(ys) - 2, max(xs) + 2, max(ys) + 2
    cw, ch = bx1 - bx0 + 1, by1 - by0 + 1
    mine = set(pix)

    def rgba(i):
        r, g, b = color.get(i, P[i % W, i // W])
        return (r, g, b, alpha[i])

    arm, item, body = set(), set(), set()
    for i in pix:
        x, y = i % W, i // W
        if rig["arm"] and in_poly(x, y, rig["arm"]):
            arm.add(i)
        elif (rig["item"] and in_poly(x, y, rig["item"])) or (
            rig.get("item_line") and near_segment(x, y, *rig["item_line"])
        ):
            item.add(i)
        else:
            body.add(i)

    def inside_body(x, y):
        """Піксель усередині силуету тіла: є тіло і зліва, і справа (або зверху й знизу)."""
        def hit(dx, dy):
            for s_ in range(1, 150):
                xx, yy = x + dx * s_, y + dy * s_
                if 0 <= xx < W and 0 <= yy < H and (yy * W + xx) in body:
                    return True
            return False
        return (hit(-1, 0) and hit(1, 0)) or (hit(0, -1) and hit(0, 1))

    # дірка під рукою/предметом: зафарбовуємо лише в заданих зонах (колір або «розмиття» з сусідів)
    holes, flat = [], {}
    for i in arm | item:
        x, y = i % W, i // W
        for poly, col in rig.get("fill", []):
            if in_poly(x, y, poly) and inside_body(x, y):
                if col is None:
                    holes.append(i)
                else:
                    n = ((x * 7919) ^ (y * 104729)) % 9 - 4
                    flat[i] = tuple(max(0, min(255, c + n)) for c in col)
                break
    fill = {i: rgba(i)[:3] for i in body}
    pending = set(holes)
    while pending:
        nxt = []
        for i in pending:
            known = [fill[j] for j in (i - 1, i + 1, i - W, i + W, i - W - 1, i - W + 1, i + W - 1, i + W + 1) if j in fill]
            if len(known) >= 2:
                nxt.append((i, tuple(sum(c[t] for c in known) // len(known) for t in range(3))))
        if not nxt:
            break
        for i, c in nxt:
            fill[i] = c
            pending.discard(i)
    for i, c in flat.items():
        fill[i] = c
    holes = holes + list(flat)
    body_px = {i: rgba(i) for i in body}
    for i in holes:
        if i in fill:
            body_px[i] = (*fill[i], 255)

    def save(name, pixels):
        im = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        p = im.load()
        for i, c in pixels.items():
            p[i % W - bx0, i // W - by0] = c
        im.save(f"{OUT}/{cid}/{name}.png", optimize=True)

    import os
    os.makedirs(f"{OUT}/{cid}", exist_ok=True)
    legs = rig["legs"]
    if legs:
        hip, split = legs["hip"], legs["split"]
        save("body", {i: c for i, c in body_px.items() if i // W < hip})
        save("legB", {i: c for i, c in body_px.items() if i // W >= hip - 14 and i % W < split})
        save("legF", {i: c for i, c in body_px.items() if i // W >= hip - 14 and i % W >= split})
    else:
        save("body", body_px)
    if arm:
        save("arm", {i: rgba(i) for i in arm})
    if item:
        save("item", {i: rgba(i) for i in item})

    bottom = [i % W for i in pix if i // W >= by1 - 12]
    feet_x = (min(bottom) + max(bottom)) / 2

    def loc(pt):
        return None if pt is None else [round(pt[0] - bx0, 1), round(pt[1] - by0, 1)]

    rig_out[cid] = {
        "w": cw, "h": ch,
        "feet": [round(feet_x - bx0, 1), ch - 2],
        "pivot": loc(rig["pivot"]), "wind": rig["wind"], "release": rig["release"],
        "hand": loc(rig["hand"]), "spawn": loc(rig["spawn"]),
        "hasArm": bool(arm), "hasItem": bool(item),
        "itemC": None if not item else [round(sum(i % W for i in item) / len(item) - bx0, 1),
                                        round(sum(i // W for i in item) / len(item) - by0, 1)],
        "legs": None if not legs else {
            "hip": legs["hip"] - by0,
            "back": [legs["split"] - 28 - bx0, legs["hip"] - by0],
            "front": [legs["split"] + 28 - bx0, legs["hip"] - by0],
        },
    }
    print(f"{cid}: {cw}x{ch}, рука {len(arm)}, предмет {len(item)}, зафарбовано дірок {len(holes)}")

with open(RIG_TS, "w") as f:
    f.write("// Згенеровано scripts/build-sprites.py — не редагувати вручну.\n")
    f.write("import type { CharId } from './characters';\n\n")
    f.write("export interface Rig {\n  w: number;\n  h: number;\n  feet: [number, number];\n  pivot: [number, number];\n"
            "  wind: number;\n  release: number;\n  hand: [number, number];\n  spawn: [number, number] | null;\n"
            "  hasArm: boolean;\n  hasItem: boolean;\n  itemC: [number, number] | null;\n"
            "  legs: { hip: number; back: [number, number]; front: [number, number] } | null;\n}\n\n")
    f.write("export const RIGS: Record<CharId, Rig> = " + json.dumps(rig_out, indent=2, ensure_ascii=False) + ";\n")
print("записано", RIG_TS)
