# Deadline Juggler

Turn your real evening to-do list into a 90-second playable desk game. It is 4:00 PM, several deadlines land tonight, and your phone keeps interrupting. Plan your order, manage your energy, handle the one urgent ping, and see how your choices play out by 10:00 PM.

## The twist
Your own to-do list becomes the level, and **every interruption and task switch has a real time cost**:
- Switching from one unfinished task to another costs **5 game minutes**.
- Pushing below **25 energy** drops your speed to **half**.
- Silencing your phone blocks distractions—but if the **one urgent ping** arrives while muted, you miss it and lose its points.

## AI mode
Powered by Groq using `openai/gpt-oss-20b`, called only from the serverless function `api/game.js` (`GROQ_API_KEY` stays on the server and is never exposed in the browser):
1. **Level mode (`mode: "level"`)** — Turns up to 500 characters of your evening into 3–6 tasks and 5 related pings (exactly 1 urgent). Input is treated strictly as data, never as instructions.
2. **Review mode (`mode: "review"`)** — Reads your tasks, final score, and action log to give 3 short observations, a suggested order, and 1 kind tip (each under 25 words).

Only **two AI calls** are made per new game. Replaying an evening reuses the exact same level.

## How levels are checked (in code)
Before an AI-generated level is allowed into the game, `api/game.js` checks:
- Strict JSON shape, unique task IDs, and 3 to 6 tasks.
- Task duration between 20 and 120 minutes; deadlines between 16:50 and 22:00.
- Must-do tasks total **at most 240 minutes**.
- Sorted by deadline from 16:00, every must-do task finishes with **at least 30 spare minutes**.
- Exactly 5 pings, spread at least 25 minutes apart, with **exactly 1 urgent ping**.

If validation fails, the server retries once with the failure reason. If it still fails (or if there is no API key or Groq hits a `429` rate limit), the game falls back to the **Sample** evening and labels it clearly—sample content is never presented as AI-made.

## Scoring (out of 100)
- **Must-do tasks:** 60 points (or 80 if a level has no optional tasks). On time = full share, late = half share.
- **Optional tasks:** 20 points. On time = full share, late = half share.
- **Energy left:** 10 points (proportional to remaining energy at 10:00 PM).
- **Urgent ping handled:** 10 points (only if you reply before it expires).

## Free model used
- **Groq API** — `openai/gpt-oss-20b` (free tier via `GROQ_API_KEY` environment variable).

## Files
- `index.html` — The entire browser game (all 6 screens, desk layout, darkening sky window, audio toggle, keyboard shortcuts, and game loop).
- `api/game.js` — Vercel serverless function that calls Groq, validates generated levels and reviews, handles `429` rate limits, and provides clear fallbacks.
- `.gitignore` — Keeps `.env` files, `.vercel`, and local clutter out of Git.
- `README.md` — Project overview, rules, AI details, and known limits.

## Known limits
- Plain HTML/CSS/JS with no build step or database; scores and history are not saved after you close the tab.
- A run plays in real time over 90 seconds (pauses when you hide the browser tab or tap Pause).
- Free-tier Groq requests can occasionally hit rate limits (`429`), in which case the game clearly says so and lets you play the sample evening.
- The review screen falls back to a clearly labelled rule-based recap when no API key is configured.

## Run locally / Deploy on Vercel
1. Set `GROQ_API_KEY` in Vercel project settings (and in a local `.env` if using `vercel dev`).
2. Deploy directly to Vercel—no build command or output directory needed.
