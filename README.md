# Потужна Битва

Мемна 2D-артилерійська дуель (Next.js + Canvas). Гравець обирає свого бійця і бійця для бота.

## Запуск

```bash
npm install
npm run dev
```

## Деплой на Vercel

Імпортуй репозиторій у Vercel — налаштування за замовчуванням (Next.js) підходять.

## Керування

- ←/→ або A/D — ходити (тільки своєю половиною)
- ↑/↓ або W/S — кут прицілу
- Пробіл — тримай, щоб набрати силу, відпусти — постріл
- Enter — стрибок
- На телефоні — кнопки під екраном

## Свої звуки

1. Поклади файл у `public/sounds/` (напр. `boom.mp3`).
2. Пропиши його в `public/sounds/manifest.json`: `{ "boom": "boom.mp3" }`.
3. Назви звуків: `shoot_flamingo`, `shoot_egg`, `shoot_shovel`, `shoot_penguin`,
   `boom`, `splat`, `clang`, `splash`, `hurt`, `win`, `lose`, `select`.

Гра сама програє власні звуки з підвищеним тоном (мультяшно), див. `CARTOON_RATE` у `lib/game/audio.ts`.
Щоб «спотворити» файл заздалегідь — `scripts/cartoonize.sh` (потрібен ffmpeg: `brew install ffmpeg`).

## Структура

- `lib/game/engine.ts` — фізика, ходи, вітер, бот
- `lib/game/characters.ts` — персонажі та параметри зброї (баланс тут)
- `lib/game/draw.ts` — малювання персонажів і снарядів
- `lib/game/terrain.ts` — рельєф, що руйнується
- `lib/game/audio.ts` — звуки
- `components/GameApp.tsx` — меню вибору, екран бою
