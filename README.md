# Viva Boss

You built it with AI. Now explain it to **The Examiner** across **15 questions and 5 rounds**.

## Five rounds (fixed order, 15 questions)
1. **Code (5 questions)** — Real functions, conditions, and helpers from your project. Badge: **Code Reader**.
2. **Problem (4 questions)** — Who faces this problem and why it matters (grounded in your README/summary). Badge: **Problem Finder**.
3. **Flow (3 questions)** — Step-by-step from click/input to server or AI reply. Badge: **Flow Master**.
4. **Sabotage (2 broken lines)** — Tap the broken line on screen, then explain why it breaks. Real files are never modified. Badge: **Bug Hunter**.
5. **What-if (1 question)** — API failure, `429` rate limit, bad input, or a leaked key. Badge: **Calm Under Pressure**.

Questions are generated one round at a time so there are no repeats. Each round opens with a skippable banner and progress label (e.g. `Code 2/5`).

## Scoring (150 HP each)
Both you and **The Examiner** start at **150 HP**. Higher HP after question 15 wins.
- **Score `0` (wrong/blank):** Boss `-0`, You **`-10 HP`**
- **Score `1` (partial):** Boss `-3`, You **`-7 HP`** (shows one hint on what was missing)
- **Score `2` (correct):** Boss **`-7 HP`**, You `-3 HP`
- **Score `3` (correct):** Boss **`-10 HP`**, You `-0 HP`
- **Sabotage:** wrong line = `0`. Right line = **`1`**, plus up to **`2`** for your explanation.

## Cosmetic rewards (from real scores only)
- Every correct answer (`2` or `3`): **`+10` coins** and **`+1` star**.
- **3 correct in a row:** streak flame + **`+15` bonus coins**.
- **Perfect round:** earns that round's badge (`Code Reader`, `Problem Finder`, `Flow Master`, `Bug Hunter`, `Calm Under Pressure`).

## Files & limits
- Accepts uploads up to **20 MB**, read locally in the browser.
- Automatically skips `.env*`, `node_modules/`, `.git/`, lock files, and binaries.
- Uses at most **20,000 characters** of code per fight, split at function boundaries, sending at most **10,000 chars** per AI call.
- Judges answers using **only the relevant lines**.
- Verifies file names, line numbers, and quotes in server code.
- On `429` rate limits, shows a wait message and a **Retry** button—never fakes results.

## Tech & AI
- **Frontend:** `public/index.html` — Plain HTML, CSS, inline SVG cartoon avatars (`idle`, `thinking`, `happy`, `oops`, `win`, `lose`), CSS/SVG animations (`400–900 ms`, skippable, reduced-motion safe), Web Audio sound off by default.
- **API:** `api/game.js` — Groq `openai/gpt-oss-20b` (`reasoning_effort: "low"`, JSON output), `GROQ_API_KEY` server-side only (`batch`, `sabotage`, and `judge` modes).
- **Local server:** `server.js` — Run with `npm start`.
- **Prior work:** AI oral exam tools such as `sanyare/viva` already exist; **Viva Boss** is a game version built for practicing real code reviews.

## Run locally
```bash
cp .env.example .env
# Add GROQ_API_KEY to .env
npm start
# Open http://localhost:3000
```

## Deploy on Vercel
Import `HarishS74/Larpathon`, leave **Build Command** empty, set **Output Directory** to `public`, add `GROQ_API_KEY` in **Settings → Environment Variables**, and deploy.

## Known limits
- No database or accounts; results live only for the current session.
- Free-tier Groq requests can hit rate limits (`429`), in which case a Retry button lets you continue.
- Folder upload (`webkitdirectory`) works best on desktop browsers; on some mobile browsers use **Pick code file(s)** or paste code.
