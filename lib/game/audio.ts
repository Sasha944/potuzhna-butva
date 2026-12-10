/**
 * Звуки: синтезовані за замовчуванням.
 * Щоб замінити звук своїм файлом — поклади файл у public/sounds
 * і додай запис у public/sounds/manifest.json, напр. { "boom": "boom.mp3" }.
 * Власні файли програються з підвищеним тоном (мультяшний ефект).
 */
export type SoundName =
  | 'shoot_flamingo' | 'shoot_egg' | 'shoot_shovel' | 'shoot_penguin'
  | 'boom' | 'splat' | 'clang' | 'splash' | 'hurt' | 'win' | 'lose' | 'select';

let ac: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let muted = false;
const custom: Partial<Record<SoundName, AudioBuffer>> = {};

/** Наскільки «мультяшно» підвищувати тон власних звуків. */
const CARTOON_RATE = 1.35;

export function initAudio() {
  if (ac) {
    if (ac.state === 'suspended') ac.resume();
    return;
  }
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  master = ac.createGain();
  master.gain.value = 0.5;
  master.connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  void loadCustom();
}

export function setMuted(m: boolean) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.5;
}
export const isMuted = () => muted;

async function loadCustom() {
  if (!ac) return;
  try {
    const res = await fetch('/sounds/manifest.json');
    if (!res.ok) return;
    const manifest = (await res.json()) as Record<string, string>;
    await Promise.all(
      Object.entries(manifest).map(async ([name, file]) => {
        try {
          const r = await fetch(`/sounds/${file}`);
          if (!r.ok) return;
          custom[name as SoundName] = await ac!.decodeAudioData(await r.arrayBuffer());
        } catch {
          /* пропускаємо битий файл */
        }
      }),
    );
  } catch {
    /* manifest відсутній — тільки синтез */
  }
}

function playBuffer(buf: AudioBuffer) {
  if (!ac || !master) return;
  const src = ac.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = CARTOON_RATE + Math.random() * 0.15;
  src.connect(master);
  src.start();
}

function tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0) {
  if (!ac || !master) return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function hiss(type: BiquadFilterType, f0: number, f1: number, dur: number, vol: number, delay = 0) {
  if (!ac || !master || !noise) return;
  const t = ac.currentTime + delay;
  const src = ac.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t);
  src.stop(t + dur + 0.02);
}

export function sfx(name: SoundName) {
  if (!ac || muted) return;
  const buf = custom[name];
  if (buf) return playBuffer(buf);
  switch (name) {
    case 'shoot_flamingo':
      hiss('bandpass', 700, 2600, 0.55, 0.6);
      tone('sawtooth', 180, 520, 0.35, 0.08);
      break;
    case 'shoot_egg':
      for (let i = 0; i < 3; i++) tone('square', 520 + i * 90, 900, 0.07, 0.1, i * 0.06);
      break;
    case 'shoot_shovel':
      hiss('bandpass', 1500, 350, 0.3, 0.45);
      tone('triangle', 300, 600, 0.15, 0.1);
      break;
    case 'shoot_penguin':
      tone('sawtooth', 560, 300, 0.14, 0.18);
      tone('sawtooth', 620, 320, 0.16, 0.18, 0.17);
      break;
    case 'boom':
      hiss('lowpass', 1400, 70, 0.9, 1);
      tone('sine', 130, 32, 0.7, 0.8);
      break;
    case 'splat':
      hiss('highpass', 2500, 700, 0.14, 0.45);
      tone('sine', 320, 110, 0.12, 0.3);
      break;
    case 'clang':
      tone('triangle', 920, 880, 0.5, 0.35);
      tone('square', 1380, 1300, 0.25, 0.07);
      tone('sine', 2300, 2200, 0.3, 0.08);
      break;
    case 'splash':
      hiss('lowpass', 3500, 250, 0.8, 0.6);
      break;
    case 'hurt':
      tone('square', 420, 180, 0.18, 0.12);
      break;
    case 'win':
      [523, 659, 784, 1046].forEach((f, i) => tone('square', f, f, 0.18, 0.12, i * 0.13));
      break;
    case 'lose':
      [392, 330, 262, 196].forEach((f, i) => tone('sawtooth', f, f * 0.97, 0.25, 0.1, i * 0.2));
      break;
    case 'select':
      tone('square', 660, 990, 0.08, 0.1);
      break;
  }
}
