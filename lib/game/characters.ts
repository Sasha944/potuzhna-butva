export type CharId = 'sanych' | 'lysyi' | 'kopach' | 'dykyi';
export type WeaponKind = 'flamingo' | 'egg' | 'shovel' | 'penguin';

export interface WeaponDef {
  kind: WeaponKind;
  name: string;
  /** максимальна додаткова швидкість при 100% сили */
  speed: number;
  /** скільки снарядів за постріл */
  count: number;
  /** розкид між снарядами, градуси */
  spread: number;
  /** наскільки вітер зносить снаряд */
  wind: number;
  /** радіус ями в землі */
  carve: number;
  /** радіус ураження */
  blast: number;
  damage: number;
  /** сила відкидання */
  knock: number;
  bounce: boolean;
  /** таймер вибуху в кадрах (0 — вибух при зіткненні) */
  fuse: number;
  spin: number;
}

export interface CharDef {
  id: CharId;
  name: string;
  tagline: string;
  weapon: WeaponKind;
  w: number;
  h: number;
  speed: number;
  color: string;
}

/** Урон знижено: щоб перемогти, треба 5–7 влучань. */
export const WEAPONS: Record<WeaponKind, WeaponDef> = {
  flamingo: {
    kind: 'flamingo', name: 'Ракета «Фламіндіч»', speed: 15, count: 1, spread: 0, wind: 1.6,
    carve: 42, blast: 66, damage: 21, knock: 1.1, bounce: false, fuse: 0, spin: 0,
  },
  egg: {
    kind: 'egg', name: 'Два яйця по 17 ₴', speed: 15, count: 2, spread: 5, wind: 0.8,
    carve: 16, blast: 40, damage: 16, knock: 0.6, bounce: false, fuse: 0, spin: 0.15,
  },
  shovel: {
    kind: 'shovel', name: 'Підкидна лопата', speed: 15, count: 1, spread: 0, wind: 0.3,
    carve: 14, blast: 44, damage: 15, knock: 2.5, bounce: false, fuse: 0, spin: 0.35,
  },
  penguin: {
    kind: 'penguin', name: 'Пінгвін-граната', speed: 14, count: 1, spread: 0, wind: 0.5,
    carve: 38, blast: 60, damage: 19, knock: 1.1, bounce: true, fuse: 180, spin: 0,
  },
};

/** Масштаб малювання персонажів (w/h нижче — вже у світових пікселях). */
export const CHAR_SCALE = 1.7;

export const CHARACTERS: CharDef[] = [
  {
    id: 'sanych', name: 'Санич', tagline: 'Потужноліт з бочки. Фламіндічі напоготові.',
    weapon: 'flamingo', w: 90, h: 140, speed: 1.1, color: '#ff7eb6',
  },
  {
    id: 'lysyi', name: 'Володар Жовтків', tagline: 'Яйця по 17 ₴. Дрібні — тому по два.',
    weapon: 'egg', w: 46, h: 150, speed: 1.4, color: '#ffd54a',
  },
  {
    id: 'kopach', name: 'Копач', tagline: 'Каска, окуляри, лопата. Дипломатія скінчилась.',
    weapon: 'shovel', w: 58, h: 150, speed: 1.3, color: '#9bd35a',
  },
  {
    id: 'dykyi', name: 'Пінгвінатор', tagline: 'Усміхається. Кидає пінгвінів. Не обіймає.',
    weapon: 'penguin', w: 62, h: 150, speed: 1.0, color: '#5b8cff',
  },
];

export const getChar = (id: CharId) => CHARACTERS.find((c) => c.id === id)!;
