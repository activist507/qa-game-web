# QuizRush web

The player-facing app for the Q&A game: sign in, pick a category, race the clock, climb the ranks. Built with React, TypeScript, Vite and Tailwind. It talks to the [API repo](../qa-game-api) over HTTP and holds no game logic of its own; the server decides every answer, score and clock.

"QuizRush" is a placeholder name. Change `APP_NAME` in `src/config.ts`.

## Quick start

Requires Node 20.19 or newer (22 recommended).

```bash
npm install
npm run dev        # http://localhost:5173
```

Run the API too (`php artisan serve`, port 8000). The dev server forwards every `/api` request to it, so there is nothing to configure and no CORS to set up.

No API running? Preview everything against the built-in mock, which follows the same rules and response shapes:

```bash
npm run mock                                          # terminal 1, port 8787
VITE_API_TARGET=http://localhost:8787 npm run dev     # terminal 2
```

On Windows PowerShell: `$env:VITE_API_TARGET="http://localhost:8787"; npm run dev`

In the mock, a player named `admin` gets the question review screen.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run typecheck` | TypeScript check, no output files |
| `npm run build` | Type-check, then build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run mock` | Start the mock API on port 8787 |

GitHub Actions runs `typecheck` and `build` on every push and pull request.

## Screens

| Route | What it is |
|---|---|
| `/login` | Create account or sign in, beside a live demo of the time-bank ring |
| `/` | Lobby: rank, XP, points, category picker, resume banner |
| `/play` | The round: timer ring, score, combo, question, answers (keys 1 to 4 or A to D) |
| `/results` | Score, XP and points earned, accuracy, level progress |
| `/admin` | Question review, for admins only: approve, reject and edit drafts |

## Where things live

```
src/
  config.ts              product name, colours, ranks, level maths
  index.css              design tokens and shared styles
  lib/api.ts             every API call, in one place
  lib/useCountdown.ts    smooth local countdown, corrected by the server
  store/auth.ts          signed-in player
  store/game.ts          the round in progress and the answer flow
  components/            TimerRing, Burst, RankBadge, ...
  pages/                 one file per screen
mock-api/                stand-in server for previewing without PHP
```

## How the clock works

The server owns the real clock. Every response says how much time is left; the ring counts down locally between responses so it moves smoothly, and is corrected on the next response. If the local clock reaches zero, the app asks the server whether the round is really over.

A tap never waits for the network:

- Every response also carries the next question (`next_question`), so it comes up the moment an answer is tapped. The server starts that question's clock when the answer reaches it, so the trip back is not charged.
- When the answer key is present, the tap is scored on the spot with the round's `rules`: the clock gains or loses time, the "+2.0s" or "−3.0s" shows, and score and combo move. The server still scores every answer; when its reply lands, its numbers replace the guess (they normally match).
- Answers are sent straight away, even if the previous one has not been confirmed. The server takes them in order.
- If the next question has not arrived yet (a very quick second tap on a slow connection), the buttons hold and the clock pauses until it does.

The logic is in `src/lib/roundPlay.ts`; both solo play (`store/game.ts`) and duels (`store/duel.ts`) use it.

To feel a slow connection in the mock, start it with `MOCK_LATENCY_MS=800 npm run mock` (PowerShell: `$env:MOCK_LATENCY_MS=800; npm run mock`). `MOCK_PREFETCH=off` turns off sending the next question ahead, for comparison.

## Configuration

| Variable | Used for | Default |
|---|---|---|
| `VITE_API_BASE` | Full API address in production, for example `https://api.example.com/api` | `/api` (same site) |
| `VITE_SITE_URL` | The site's own address, for link previews and the sitemap. Vercel's production domain is used if unset | from Vercel |
| `VITE_API_TARGET` | Where the dev server forwards `/api` | `http://localhost:8000` |

| `VITE_REVERB_APP_KEY`, `_HOST`, `_PORT`, `_SCHEME` | Optional live duel updates over Reverb | unset (polling only) |

`VITE_` variables are baked into the build and visible to anyone, so never put a secret in one. See `.env.example`.

## Deploying (Cloudflare Pages)

1. Create a Pages project from this repo.
2. Build command `npm run build`, output directory `dist`, Node version 22.
3. Add the environment variable `VITE_API_BASE` with the full API address, then redeploy. It is read at build time.
4. In the API's settings, add the site's address to `CORS_ALLOWED_ORIGINS`, or the browser will block every request.

Pages serves `index.html` for unknown paths when there is no `404.html`, so refreshing on `/play` works. Any other static host needs the same "send every path to index.html" rule.

## Trying duels with one browser

`npm run mock` starts a fake API. In it, a waiting player gets a bot opponent after 4 seconds, so you can play a whole duel alone. Set `BOT_AFTER_MS=600000` to wait for a second human instead (open a second browser profile), and `DUEL_COUNTDOWN_MS=2000` to shorten the countdown.

## Tournaments in the mock

`npm run mock` serves three open tournaments (daily, weekly, monthly) with a few pretend players on each board, and one finished daily so you can see prizes. Real ones come from the API.

## Accounts in the mock

Emails are not sent by the mock. When you ask for a password reset or a confirmation email, the mock API prints the link in its terminal; open it to try the pages. Set `MOCK_WEB` to the web app's address if it is not `http://localhost:5173`.

## Daily quests in the mock

The mock gives every player three fixed quests (answer 20, get 15 right, finish 3 rounds) and a play streak. Progress is added when a solo round ends with at least 3 answers, and the first such round of the day starts the streak. The real API picks quests per day and resets them at midnight in `GAME_TIMEZONE`.

## Leaderboard and profiles in the mock

`/leaderboard` has four tabs (this week, this month, all time, duels) and `/players/:username` shows a public profile. The mock adds six pretend players (nova_k, lagos_ace, mira, zed, tobi, hana) so the boards are not empty. Profiles never show an email address.

## Badges in the mock

`/achievements` lists badges with progress; earned ones come first. The mock has 10 badges (the real API has 21, set in `config/game.php`). Unlocks are checked when a solo round ends and when a quest is claimed, and the results screen shows what that round unlocked.

## Public pages

Visitors who are not signed in see the home page at `/`; signed-in players get the lobby there, and the home page stays reachable at `/home`. `/about` and `/contact` are open to everyone. The home page has a playable time-bank demo (all in the browser) and a live "players online" strip from `GET /api/stats`. Messages from the contact form are listed for admins at `/admin/messages`. Set `VITE_CONTACT_EMAIL` to also show an email address on the contact page. The copy on the home and about pages is plain placeholder text, so edit it to say what you want.
