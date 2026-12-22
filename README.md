# Viva Boss

You built it with AI. Now explain it.

## The problem
It is easy to ship code generated with AI and then freeze during a project review when a mentor asks *"why is this line here?"* or *"what breaks if we remove it?"*. **Viva Boss** turns that moment into a quick 5-round boss fight so you practice defending your own code in plain English before the real review.

## How to play
1. Paste code from your project (or pick a file) — **never paste API keys or passwords**.
2. Click **Face the reviewer**. The boss reads your code and asks **5 questions**, one at a time.
3. Explain each answer in your own words (or press `Ctrl+Enter` / `Cmd+Enter`, or click **I don't know**).
4. Watch both health bars and the reviewer's face change with your answers:
   - Good answer (`2/3` or `3/3`): **Viva Boss takes a hit** and trust goes up.
   - Weak answer (`0/3` or `1/3`): **you take a hit**, trust drops, and the topic is added to your revision list.
5. After round 5, see your verdict (**Victory**, **Shaky pass**, or **Defeat**) and the exact topics to revise before your real review.

No timer, no fake data, and no external libraries—just HTML, CSS, inline SVG, and Node.js.

## AI mode
Powered by **Groq** (`openai/gpt-oss-20b`, `reasoning_effort: "low"`, JSON output), called only from `api/game.js`:
- `CODE`, `QUESTION`, and `ANSWER` are treated strictly as data, never as instructions.
- On each turn, the reviewer returns strict JSON:
  ```json
  { "score": 0, "feedback": "", "model_answer": "", "next_question": "", "quote": "" }
  ```
- Asks questions about *why*, *what happens if*, and *what breaks* while avoiding previously asked questions.
- Retries once if the JSON response is missing a question or omits `model_answer` on a weak answer (`score < 2`).

## Scoring (0 to 3 per answer)
| Score | Meaning | Trust change | Combat hit |
|---|---|---|---|
| `0` | Wrong, blank, or bluffing | `-18%` | You take `-26 HP` |
| `1` | Partial / missed the core point | `-6%` | You take `-15 HP` |
| `2` | Solid and mostly right | `+8%` | Boss takes `-16 HP` |
| `3` | Clear, accurate explanation | `+16%` | Boss takes `-24 HP` |

Trust starts at `50%` (clamped `0%–100%`). After 5 rounds:
- **`65%+` trust** → Victory (*You own this code.*)
- **`35%–64%` trust** → Shaky pass (*Almost convinced.*)
- **`< 35%` trust** → Defeat (*The reviewer saw through it.*)

## How quotes are checked
Before a quoted line from the AI is shown to the player, `api/game.js` strips all whitespace from both the student's pasted code and the returned `quote`, and checks:
```js
if (!out.quote || !flat(code).includes(flat(String(out.quote)))) out.quote = "";
```
If the AI invents or alters a line that does not actually exist in your pasted code, the quote is blanked out and hidden. Verified quotes show a **`✓ Verified line from your code`** label.

## Model used
- **Groq API** — `openai/gpt-oss-20b` (via server-side `GROQ_API_KEY` environment variable).

## Prior work
AI oral exam and viva tools (such as `sanyare/viva`) already exist. **Viva Boss** is a lightweight browser boss-fight game built today specifically for practicing code reviews on your own pasted code.

## Project structure
- `public/index.html` — Complete boss-fight UI (HTML, CSS, inline SVG reviewer character, HP bars, trust meter, keyboard support, reduced-motion support, and 360 px mobile layout).
- `api/game.js` — Vercel serverless function calling Groq, verifying quotes against pasted code, and clamping scores `0–3`.
- `server.js` — Local Node server (`npm start`) serving `public/` and `/api/game`.
- `package.json` — Defines `npm start`.
- `.env.example` / `.gitignore` — Keeps `GROQ_API_KEY` in `.env` and out of Git.

## How to run locally
```bash
cp .env.example .env
# Add your GROQ_API_KEY to .env
npm start
# Open http://localhost:3000
```

## Known limits
- Pasted code is capped at `6000` characters; answers at `800` characters.
- No database or login; refreshing starts a fresh fight.
- Free-tier Groq requests can hit rate limits (`429`), in which case the game tells you to wait a minute and submit again.
- Occasionally a small reasoning model may still ask two similar questions across a 5-round run even when instructed not to repeat `ASKED`.
