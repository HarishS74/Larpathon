# Viva Boss

You built it with AI. Now defend your code against **The Examiner**.

## The problem
It is easy to build fast with AI and then freeze during a project review when someone asks *"why does this matter?"*, *"what happens after I click?"*, or *"what breaks if the API goes down?"*. **Viva Boss** turns that moment into a 5-round boss fight where your weapon is understanding your own project.

## Five rounds (always in this order)
1. **Code** — A question about a real function or line in your code (naming the real file).
2. **Problem** — Why this problem matters and who faces it (grounded in your README and project summary).
3. **Flow** — What happens step by step from user click/input to the AI or server reply.
4. **Sabotage** — One line is broken on screen; tap the broken line and explain why it breaks. Your real files are never changed.
5. **What-if** — API down, rate limit (`429`), bad input, or a leaked API key.

A vague answer can trigger **one `"why?"` follow-up per fight**. Each round name flashes as a banner before the round begins.

## Project folder & large file support
- Pick an entire **project folder**, pick **one file** (up to **1 MB**), or **paste code**.
- Automatically skips `.env*`, `node_modules/`, `.git/`, lock files (`package-lock.json`, `yarn.lock`, `pnpm-lock.yaml`, `*.lock`), and binary files.
- Splits large files at **function boundaries** into sections of at most **10,000 characters** and displays the active file and line range (`file.js · lines 1–180`).
- Sends a compact **project summary (≤ 3,000 chars)** plus one active section when creating a question, and **only the relevant lines** when judging an answer.
- Verifies file names, line numbers, quotes, and original lines in server code.
- On a `429` rate limit, shows a clear wait message and a **Retry** button—never fakes a result.

## Combat rules
Both you and **The Examiner** start at **100 HP**. The fight ends immediately if either hits **0 HP** or after **Round 5** (higher HP wins).
- **Answer score (`0` to `3`):**
  - `0` → Boss `-0 HP`, You **`-30 HP`**
  - `1` → Boss `-10 HP`, You **`-20 HP`**
  - `2` → Boss **`-20 HP`**, You `-10 HP`
  - `3` → Boss **`-30 HP`**, You `-0 HP`
- **Sabotage pick:** right line hits Boss for **`-15 HP`**, wrong line hits You for **`-15 HP`**.
- **Combo:** **3 good answers (`score >= 2`) in a row** arms **1.5× damage** on your next hit.

No timer, no fake results, no external libraries.

## AI mode (`api/game.js`)
- Model: **Groq `openai/gpt-oss-20b`** (`reasoning_effort: "low"`, JSON output).
- API key stored only in `GROQ_API_KEY` (`.env` locally, Environment Variables on Vercel). Never exposed to the browser.
- Prior work: AI oral exam tools such as `sanyare/viva` already exist; **Viva Boss** is a game version built today specifically for defending your own code in a 5-round fight.

## Run locally
```bash
cp .env.example .env
# Add your GROQ_API_KEY to .env
npm start
# Open http://localhost:3000
```

## Deploy on Vercel
Import `HarishS74/Larpathon`, leave **Build Command** empty, set **Output Directory** to `public`, add `GROQ_API_KEY` in **Settings → Environment Variables**, and deploy.

## Known limits
- No database or accounts; results live only for the current session.
- Free-tier Groq requests can hit rate limits (`429`), in which case a clear wait message and Retry button appear.
- Project folder picking (`webkitdirectory`) works best on desktop browsers; on some mobile browsers use **Pick one file** or paste code.
