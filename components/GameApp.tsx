'use client';

import { useEffect, useRef, useState } from 'react';
import { CHARACTERS, WEAPONS, getChar, type CharId } from '@/lib/game/characters';
import { drawCharacter, loadSprites } from '@/lib/game/draw';
import { Game, type Difficulty, type Input } from '@/lib/game/engine';
import { initAudio, isMuted, setMuted, sfx } from '@/lib/game/audio';

type Screen = 'pick-player' | 'pick-bot' | 'playing';

function CharPreview({ id, size = 140, facing = 1 }: { id: CharId; size?: number; facing?: 1 | -1 }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    loadSprites();
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    const dpr = window.devicePixelRatio || 1;
    cv.width = size * dpr;
    cv.height = size * dpr;
    const def = getChar(id);
    let t = 0;
    let raf = 0;
    const loop = () => {
      t++;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      const scale = (size / 100) * dpr * 0.5;
      ctx.setTransform(scale, 0, 0, scale, (size * dpr) / 2, size * dpr * 0.88);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 50, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      drawCharacter(ctx, def, 0, 0, {
        facing, t, walkT: 0, aim: 20 + Math.sin(t * 0.03) * 15, hurt: 0, dead: false, holding: true,
      });
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [id, size, facing]);
  return <canvas ref={ref} style={{ width: size, height: size }} />;
}

function Picker({
  title, subtitle, onPick, onBack, disabledHint, extra,
}: {
  extra?: React.ReactNode;
  title: string;
  subtitle: string;
  onPick: (id: CharId) => void;
  onBack?: () => void;
  disabledHint?: CharId;
}) {
  return (
    <div className="menu">
      <h1 className="logo">
        ПОТУЖНА <span>БИТВА</span>
      </h1>
      <h2>{title}</h2>
      <p className="sub">{subtitle}</p>
      {extra}
      <div className="cards">
        {CHARACTERS.map((c) => (
          <button
            key={c.id}
            className="card"
            style={{ '--accent': c.color } as React.CSSProperties}
            onClick={() => {
              initAudio();
              sfx('select');
              onPick(c.id);
            }}
          >
            {disabledHint === c.id && <span className="badge">це ти</span>}
            <CharPreview id={c.id} size={230} />
            <strong>{c.name}</strong>
            <em>{c.tagline}</em>
            <span className="weapon">{WEAPONS[c.weapon].name}</span>
          </button>
        ))}
      </div>
      {onBack && (
        <button className="link" onClick={onBack}>
          ← Назад
        </button>
      )}
      <div className="help">
        <b>Керування:</b> ←/→ (A/D) — ходити · ↑/↓ (W/S) — приціл · Пробіл — тримай і відпусти для пострілу · Enter — стрибок
      </div>
    </div>
  );
}

const BTN: { key: keyof Input; label: string; cls: string }[] = [
  { key: 'left', label: '◀', cls: 'l' },
  { key: 'right', label: '▶', cls: 'r' },
  { key: 'up', label: '▲', cls: 'u' },
  { key: 'down', label: '▼', cls: 'd' },
  { key: 'jump', label: 'СТРИБОК', cls: 'j' },
  { key: 'fire', label: 'ВОГОНЬ', cls: 'f' },
];

function Battle({
  player, bot, difficulty, onMenu,
}: {
  player: CharId;
  bot: CharId;
  difficulty: Difficulty;
  onMenu: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const [round, setRound] = useState(0);
  const [result, setResult] = useState<null | boolean>(null);
  const [muted, setMutedState] = useState(isMuted());

  useEffect(() => {
    setResult(null);
    const g = new Game(canvasRef.current!, { player, bot, difficulty, onOver: (won) => setResult(won) });
    gameRef.current = g;
    g.start();
    // для відладки в dev-режимі
    if (process.env.NODE_ENV !== 'production') (window as unknown as { __game?: Game }).__game = g;

    const map: Record<string, keyof Input> = {
      ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
      ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
      Space: 'fire', Enter: 'jump', KeyJ: 'jump',
    };
    const down = (e: KeyboardEvent) => {
      const k = map[e.code];
      if (k) { g.input[k] = true; e.preventDefault(); }
    };
    const up = (e: KeyboardEvent) => {
      const k = map[e.code];
      if (k) { g.input[k] = false; e.preventDefault(); }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      g.stop();
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [player, bot, difficulty, round]);

  const press = (k: keyof Input, v: boolean) => {
    initAudio();
    if (gameRef.current) gameRef.current.input[k] = v;
  };

  return (
    <div className="battle">
      <div className="stage">
        <canvas ref={canvasRef} className="game" />
        <div className="topbtns">
          <button onClick={onMenu}>☰ Меню</button>
          <button
            onClick={() => {
              setMuted(!muted);
              setMutedState(!muted);
            }}
          >
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
        {result !== null && (
          <div className="overlay">
            <div className="result">
              <CharPreview id={result ? player : bot} size={210} />
              <h2>{result ? 'ПЕРЕМОГА!' : 'ПОРАЗКА'}</h2>
              <p>{result ? `${getChar(player).name} розніс суперника.` : `${getChar(bot).name} виявився потужнішим.`}</p>
              <div className="row">
                <button className="primary" onClick={() => setRound((r) => r + 1)}>
                  Реванш
                </button>
                <button onClick={onMenu}>В меню</button>
              </div>
            </div>
          </div>
        )}
      </div>
      <div className="touch">
        {BTN.map((b) => (
          <button
            key={b.key}
            className={`tb ${b.cls}`}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              press(b.key, true);
            }}
            onPointerUp={() => press(b.key, false)}
            onPointerCancel={() => press(b.key, false)}
            onContextMenu={(e) => e.preventDefault()}
          >
            {b.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function GameApp() {
  const [screen, setScreen] = useState<Screen>('pick-player');
  const [player, setPlayer] = useState<CharId>('sanych');
  const [bot, setBot] = useState<CharId>('dykyi');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');

  if (screen === 'pick-player') {
    return (
      <Picker
        title="Обери свого бійця"
        subtitle="Кожен має свою зброю. Обирай з розумом (або з приколу)."
        onPick={(id) => {
          setPlayer(id);
          setScreen('pick-bot');
        }}
      />
    );
  }

  if (screen === 'pick-bot') {
    return (
      <Picker
        title="Кого дати боту?"
        subtitle="Обери суперника, з яким битимешся."
        disabledHint={player}
        onPick={(id) => {
          setBot(id);
          setScreen('playing');
        }}
        onBack={() => setScreen('pick-player')}
        extra={
          <div className="difficulty">
            <span>Складність бота:</span>
            {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => (
              <button key={d} className={d === difficulty ? 'on' : ''} onClick={() => setDifficulty(d)}>
                {{ easy: 'Легко', normal: 'Нормально', hard: 'Потужно' }[d]}
              </button>
            ))}
          </div>
        }
      />
    );
  }

  return <Battle player={player} bot={bot} difficulty={difficulty} onMenu={() => setScreen('pick-player')} />;
}
