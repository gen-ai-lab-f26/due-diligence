# AGENTS.md: rules for your coding agent

Your agent reads this file first. Keep it short and current.

## Project

- **What this builds:** Due Diligence, a web page where a student uploads syllabi (PDF or Word) and gets every deadline on one color-coded calendar, with vague dates flagged, then downloads a calendar file.
- **Who it's for:** see `INTENT.md`
- **Stack:** One static page in `docs/app/` (plain HTML and JavaScript, pdf.js and mammoth in `docs/app/lib/`), served by GitHub Pages. A Cloudflare Worker (`worker/worker.js`) holds the OpenRouter key and calls the model. Setup: `worker/SETUP.md`.
- **Product Page:** `docs/index.md`, plain Markdown that GitHub Pages turns into the team's public page. Fill it only with facts from `INTENT.md` and `TEST_LOG.md`, and leave a [bracket] where the team has no answer yet.

## Commands

- **Install:** nothing for the page. Node 18 or later for the checks.
- **Run:** `cd docs && python3 -m http.server 8000`, then open http://localhost:8000/app/ (the Worker allows this address).
- **Check:** `node tests/check.mjs`

## Rules

1. **Plan first.** Before changing more than one file, propose a short plan and wait for a yes.
2. **Small changes.** One change at a time, small enough to explain in a sentence.
3. **Explain it.** Say what changed, why, what could break, and how you checked it.
4. **Check your work.** Run the checks and record the results in `TEST_LOG.md`. Never invent a result.
5. **No secrets in code.** Read keys from `.env`. Add new variable names to `.env.example`, never their values.
6. **Ask before acting on the world.** Don't send messages, spend money or publish anything without a person's OK.
7. **Stop when stuck.** If a fix fails twice, stop, say what failed, and ask before trying a third way.
