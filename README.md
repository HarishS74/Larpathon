# Viva Boss

You built it with AI. Now defend your code against **The Examiner**.

## The problem
It is easy to build fast with AI and then freeze during a college project review when someone asks *"why is this line here?"* or *"what breaks if I change this?"*. **Viva Boss** turns that moment into a 5-turn boss fight where your weapon is understanding your own code.

## Flow
1. **Title screen** — Name, one-line premise, **Start fight**, and optional **Sound: Off/On** toggle (Web Audio).
2. **Load code** — Paste code or pick a file (`max 6000 characters`). Clear warning never to paste API keys or passwords. Your real files are never modified.
3. **5-turn fight**:
   - **Turns 1, 3, 5 (Questions):** The Examiner asks about your code (with a verified line quote when available). Explain it in your own words (`Ctrl+Enter` / `Cmd+Enter` submits) or tap **I don't know**.
   - **Turns 2 & 4 (Sabotage):** The Examiner silently introduces a bug into one line of your displayed code. Tap the broken line, then explain why it breaks.
4. **Result screen** — Rank (**S / A / B / C / F**), final HP for both sides, best streak, weak topics and exact lines to revise, plus **Fight again** and **Use new code**.

## Combat rules
Both you and **The Examiner** start at **100 HP**. The fight ends immediately if either hits **0 HP** or after **Turn 5** (higher health wins).
- **Answer score (`0` to `3`):**
  - `0` (wrong/blank/bluff) → Boss `-0 HP`, You **`-30 HP`**
  - `1` (partial) → Boss `-10 HP`, You **`-20 HP`**
  - `2` (solid) → Boss **`-20 HP`**, You `-10 HP`
  - `3` (clear & accurate) → Boss **`-30 HP`**, You `-0 HP`
- **Sabotage pick:**
  - Right line → Boss **`-15 HP`**
  - Wrong line → You **`-15 HP`**
- **Combo:** **3 good answers (`score >= 2`) in a row** arms **1.5× damage** on your next hit.

No timer, no fake results, no external libraries.

## AI mode (`api/game.js`)
Powered by **Groq** (`openai/gpt-oss-20b`, `reasoning_effort: "low"`, JSON output), using `GROQ_API_KEY` from `.env` / Vercel Environment Variables (server-side only):
- **`mode: "question"`** — Asks a question about the pasted code and/or judges an answer (`0–3`) with short feedback, a plain-English `model_answer` (required when `score < 2`), a verified `quote`, and a friendly `boss_line`.
- **`mode: "sabotage"`** — Returns `{ line, original, broken, why }`. Code verifies that `line` exists in your pasted code, `original` matches that line (ignoring whitespace), `broken` differs from `original`, and avoids repeating a previously sabotaged line on retry.
- At most **2 API calls per turn**. Clear errors include a **Retry** button.

## Prior work
AI oral exam and viva tools (such as `sanyare/viva`) already exist. **Viva Boss** is a game version built today specifically for defending your own pasted code in a 5-turn boss fight.

## Project structure
- `public/index.html` — Complete game UI (HTML, CSS, inline SVG Examiner with `calm`/`doubtful`/`angry`/`defeated` expressions, hit animations, Web Audio sound off by default, keyboard support, reduced motion, 360 px mobile layout).
- `api/game.js` — Vercel serverless function for Groq `question` and `sabotage` modes with line/quote verification.
- `server.js` — Local Node server (`npm start`) serving `public/` and `/api/game`.
- `package.json` — Defines `npm start`.
- `.env.example` / `.gitignore` — Keeps `GROQ_API_KEY` out of Git.

## How to run locally
```bash
cp .env.example .env
# Add your GROQ_API_KEY to .env
npm start
# Open http://localhost:3000
```

## Deploy on Vercel
Import `HarishS74/Larpathon`, leave **Build Command** empty, set **Output Directory** to `public`, add `GROQ_API_KEY` in **Settings → Environment Variables**, and deploy.

## Known limits
- Pasted code capped at `6000` characters; answers at `800` characters.
- No database or accounts; results live only for the current session.
- Free-tier Groq requests can occasionally hit rate limits (`429`), in which case a Retry button lets you try again.
- Occasionally a small reasoning model may pick a similar question or line across turns despite being instructed not to repeat.
