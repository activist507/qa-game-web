# Q&A Game: web app (Step 3)

React + TypeScript + Vite + Tailwind. It talks to the Laravel API in `../api-overlay`.

## Run it

```bash
cd web
npm install
npm run dev          # http://localhost:5173
```

Run the Laravel API as well (`php artisan serve`, port 8000). The dev server proxies `/api` to it, so there is nothing to configure and no CORS to set up.

No backend running yet? Preview the whole game against the built-in mock API, which follows the same rules and response shapes:

```bash
npm run mock                                          # terminal 1, port 8787
VITE_API_TARGET=http://localhost:8787 npm run dev     # terminal 2
```

On Windows PowerShell use: `$env:VITE_API_TARGET="http://localhost:8787"; npm run dev`

## Screens

| Route | What it is |
|---|---|
| `/login` | Create account or sign in, beside a live demo of the time-bank ring |
| `/` | Lobby: rank, XP progress, points, category picker, resume banner |
| `/play` | The round: ring, score, combo, question, answers |
| `/results` | Score, XP and points earned, accuracy, level progress |

Keyboard: press 1 to 4 (or A to D) to answer.

## Where things live

- `src/config.ts`: product name (`APP_NAME` is a placeholder), colours, rank tiers, level maths
- `src/index.css`: design tokens and the glass, button and answer styles
- `src/components/TimerRing.tsx`: the 90-segment time bank
- `src/store/game.ts`: round state and the answer flow
- `src/lib/api.ts`: every API call, in one place
- `mock-api/`: stand-in server for previewing without PHP

## How the clock works on screen

The server owns the real clock. Every response says how much time is left; the ring counts down locally between responses so it looks smooth, and is corrected on the next response. If the local clock reaches zero, the app asks the server whether the round is really over.

The next question appears the instant an answer is submitted, because the server starts its clock then. Feedback (screen flash, floating +2.0s, the "last answer" strip) plays over the new question rather than delaying it.

## Production

`npm run build` writes `dist/`. Serve it from the same domain as the API (or add CORS rules in Laravel's `config/cors.php`) so `/api` calls work without a proxy. Set `VITE_API_BASE` if the API lives elsewhere.
