# Deadline Juggler

Turn your real evening to-do list into a 90-second playable desk game. It is 4:00 PM, several deadlines land tonight, and your phone keeps interrupting. Plan your order, manage your energy, stay in deep focus, handle the one urgent ping, and review your evening at 10:00 PM.

## The twist
Your own to-do list becomes the level, and **every switch and interruption has a real time cost**:
- Switching from one unfinished task to another costs **5 game minutes** and resets deep focus.
- Working **45 uninterrupted minutes** on one task triggers **Deep focus (+25% speed)** with a visible `● Focus` badge until you switch, reply, or take a break.
- Pushing below **25 energy** drops your speed to **half**—taking a 30-minute break restores **+25 energy** (capped at 100).
- Silencing your phone blocks distractions, but if the **one urgent ping** arrives while muted, you miss it and lose its points.

## AI mode
Powered by **Groq** using `openai/gpt-oss-20b` (`reasoning_effort: "low"`, JSON output), called only from `api/game.js` (`GROQ_API_KEY` stays on the server and is never exposed in the browser):
1. **Level mode (`mode: "level"`)** — Turns up to 500 characters of your evening into 3–6 tasks and 5 related pings from distinct everyday senders (exactly 1 urgent). Player text is treated strictly as data, never as instructions.
2. **Review mode (`mode: "review"`)** — Reads your tasks, final score, and action log to give 3 short observations, a suggested order, and 1 kind tip (each under 25 words).

Only **two AI calls** are made per new game. Replaying an evening reuses the exact same level without a new level call.

## How levels are checked (and repaired in code)
Before an AI-generated level enters the game, `api/game.js` runs `repairLevel()` then `validateLevel()`:
- **Repairs small slips automatically**: ensures unique IDs, trims lengths, clamps durations to 20–120 min, clamps deadlines to 16:50–22:00, ensures at least 1 must-do task, demotes excess must-dos past 240 total minutes, shifts tight must-do deadlines to allow 30 spare minutes, and spaces 5 pings cleanly with exactly 1 urgent.
- **Validates**: strict JSON shape, 3–6 tasks, unique IDs, must-do total ≤ 240 min, 30 spare minutes per must-do sorted by deadline, and 5 pings ≥ 25 minutes apart with exactly 1 urgent.

On failure, `api/game.js` retries once with the validation reason. If it still fails (or if `GROQ_API_KEY` is missing or Groq hits a `429` rate limit), it loads a clearly labelled **Backup level**—backup content is never presented as AI-made.

## Scoring (out of 100)
- **Must-do tasks:** 60 points (or 80 if a level has no optional tasks). On time = full share, late = half share.
- **Optional tasks:** 20 points. On time = full share, late = half share.
- **Energy left:** 10 points (proportional to remaining energy at 10:00 PM).
- **Urgent ping handled:** 10 points (only if you reply before it expires).

## Controls
- Tap/click task slips or press **`1`–`6`** to work on a task.
- **`B`** takes a 30-minute break (`+25` energy).
- **`S`** toggles phone silence.
- Best score is saved locally in your browser (`localStorage`), with a one-click **Copy my result** button and expandable **Run timeline** on the result screen.

## Free model used
- **Groq API** — `openai/gpt-oss-20b` (via `GROQ_API_KEY` environment variable).

## Project structure
- `public/index.html` — All 6 game screens (Start, Building, Planning, Playing, Result, Review).
- `public/css/styles.css` — Warm evening desk styling, darkening sky window, Focus badge, and 360px mobile layout.
- `public/js/game.js` — Game loop, deep focus, energy, pings, timeline, scoring, keyboard shortcuts, and API calls.
- `api/game.js` — Vercel serverless function for Groq `level` and `review` modes with repair, validation, retry, and clear fallbacks.
- `server.js` — Local Node server (`npm start`) serving `public/` and `/api/game`.
- `package.json` — Defines `npm start`.
- `.env.example` / `.gitignore` — Template for `GROQ_API_KEY` and rules keeping `.env` out of Git.

## Run locally
```bash
cp .env.example .env
# Add your GROQ_API_KEY to .env
npm start
# Open http://localhost:3000
```

## Deploy on Vercel
Import `HarishS74/Larpathon` in Vercel, leave **Build Command** empty, set **Output Directory** to `public`, add `GROQ_API_KEY` under Environment Variables, and deploy.

## Known limits
- Plain HTML/CSS/JS with no build step or database; only your personal best score is saved in `localStorage`.
- Free-tier Groq requests can occasionally hit rate limits (`429`), in which case the game says so plainly and loads the clearly labelled Backup level.
- The review screen falls back to a clearly labelled rule-based recap if no API key is configured.
