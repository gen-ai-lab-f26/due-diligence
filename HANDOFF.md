# Handoff: Due Diligence

Paste this whole file into a new Claude Code session on `venuk7349-cloud/due-diligence` (or ask the session to read `HANDOFF.md`). The new session is for **questions about the project**. Code changes and pushes go back to the original build session, unless I say otherwise.

Last updated: 2026-12-07. Hand-in: **Tue Dec 8, 5:00 PM**.

## Ground rules

- Never use em dashes in any writing.
- Follow `AGENTS.md`: plan before changing more than one file, small changes, check your work and log results in `TEST_LOG.md`, never invent a result or a tester, no secrets in code, ask before acting on the world.
- `docs/index.md` (the product page) may only contain facts from `INTENT.md` and `TEST_LOG.md`. Leave a [bracket] where there is no answer yet.
- This is a question-answering session: don't commit or push unless I explicitly ask.

## Repos and workflow

- `venuk7349-cloud/due-diligence` is my personal fork of the class repo `gen-ai-lab-f26/due-diligence`. Claude can push only to the fork.
- Work happens on branch `claude/intelligent-ritchie-cxb2bg`. I merge it into the fork's `main` on github.com, then open a pull request from the fork's `main` into `gen-ai-lab-f26/due-diligence` `main` (fork page, Contribute, Open pull request).
- As of this handoff, the fork's `main` matches the branch (last commit `23f0175`). The class repo PR may still need to be opened or merged.
- Public URLs once merged into the class repo (Pages must be on: Settings, Pages, `main`, `/docs`):
  - Product page: https://gen-ai-lab-f26.github.io/due-diligence/
  - App: https://gen-ai-lab-f26.github.io/due-diligence/app/

## What the product is

A web app for a college student taking five classes. They upload syllabi (PDF or Word, one or several), the AI pulls out every dated deadline, code checks the AI's work, and everything lands on one calendar color-coded by class. Vague or doubtful dates are flagged with a question; the calendar file (.ics) can only be downloaded once every flag is answered. Full brief: `INTENT.md`.

## How it works (diagram: `docs/architecture.svg`)

1. **Browser** (`docs/app/`, static, on GitHub Pages): reads the file text on the device with pdf.js or mammoth (`docs/app/lib/`). Refuses scans (no text) and text over 60,000 characters.
2. Sends each syllabus to the **Cloudflare Worker** twice at once: `POST {text}`.
3. **Worker** (`worker/worker.js`, deployed at `https://due-diligence.venuk7349.workers.dev/`): accepts requests only from `https://gen-ai-lab-f26.github.io`, `https://venuk7349-cloud.github.io` and `http://localhost:8000`; caps input size; adds the OpenRouter key from the Cloudflare secret `OPENROUTER_API_KEY`; calls OpenRouter with model `anthropic/claude-haiku-5.5`, temperature 0; returns JSON events (title, type, date, time, source_quote, uncertain, question) plus `cost_usd`. A GET on the Worker URL is a health check (`key_is_set`, model).
4. **Code checks** (`docs/app/checks.js`): `mergeReads` combines the two reads and flags items only one read found (`one_read`); `checkEvents` flags `no_date`, `bad_date`, `ai_unsure`, `quote_not_found` (quote not in the syllabus text), `weekday_mismatch`, `out_of_range` (over 120 days from the class's median date), and drops duplicates.
5. Student fixes, confirms or deletes each flag; export unlocks; `buildICS` makes the .ics (all-day or timed, optional reminder alarm).
6. **Chat** on the calendar screen: quick buttons (next 7 / 14 / 30 days) are answered in code from the calendar (`upcoming`); typed questions go to the Worker as `POST {mode: "chat", question, today, events}` with the event list only, never the syllabus. The prompt says answer only from the list.
7. **App structure**: one page, three screens via hash routes: `#home` (pitch), `#calendar`, `#settings`, with a menu at the top right. Settings: theme (system/light/dark), week start, 12/24-hour time, calendar-file reminder, rename/recolor/remove classes, clear all data. Calendar, classes and settings are saved in `localStorage` (key `due-diligence-v1`); syllabus text and files are never saved.

**Changing the Worker:** editing `worker/worker.js` in the repo does nothing on its own. I have to paste the new file into Cloudflare (Worker, Edit code, Deploy). Steps: `worker/SETUP.md`. The key must never go in the repo, the page, or a chat.

## Commands

- Run locally: `cd docs && python3 -m http.server 8000`, then open http://localhost:8000/app/
- Checks: `node tests/check.mjs` (20 checks, all passing at handoff)
- Synthetic break-it syllabus: `tests/tricky-syllabus.txt`

## Results so far (details in `TEST_LOG.md`)

- Baseline: ChatGPT, plain chat, prompt "List every deadline in this syllabus (homework, projects, papers, quizzes, exams, presentations) with its date and time."
- Five checks (baseline vs Due Diligence): finds every dated deadline (Pass / Pass); vague item flagged not guessed (Partial / Pass); adds nothing not in the syllabus (Partial, added "EST" / Pass); ends up in a calendar (Fail / Pass); break-it synthetic syllabus (Pass / Pass). On the break-it test ChatGPT spotted the traps as well as we did and handled the wrong year more cleanly; our two reads disagreed on the year and showed two flagged "Final exam" entries.
- Real failure and fix: the AI silently dropped a real deadline (presentation choices Sep 3) in one run; fixed by reading twice and flagging one-read items. Three live runs after the fix kept it every time.
- Only one real syllabus has been tested (an NYU Stern Fall 2026 course syllabus, Word file). It was uploaded into the build chat and is deliberately **not** in the repo (it names the professor). A new session needs it uploaded again to rerun anything on it.
- Costs (from OpenRouter's reported cost): $0.0035 to $0.0037 per syllabus (two reads, three runs); $0.00006 to $0.0003 per chat question. At 50 users (5 syllabi a semester, 10 chat questions a week each): about $1.00 to $1.57 AI in an upload month, $0.13 to $0.65 other months; hosting $0 on free plans (Cloudflare Workers: 100,000 requests a day; GitHub Pages: 100 GB a month soft bandwidth). Chat cost was measured on small calendars, so real chat costs are likely higher.
- Known limits: see `TEST_LOG.md` section 5 (one real syllabus tested, run-to-run variation, recurring items don't fit one date, no scanned PDFs, no .doc, 60,000-character limit, no time zones, chat answers in 24-hour time, data in one browser only, public Worker address capped by the key's credit limit).

## Decisions already made (don't reopen without asking me)

- Hosting: static page on GitHub Pages plus a Cloudflare Worker proxy for the key (not a local app, not bring-your-own-key).
- Accept PDF and Word (.docx). No connection to Brightspace or other course sites. No Sylly mentions.
- Deadlines only: no weekly class meetings on the calendar.
- Export is a downloaded .ics file; Google Calendar connection is "step 2", not built.
- Review step: flagged items must each be fixed, confirmed or deleted before export.
- Read each syllabus twice and flag items only one read found.
- Chat: quick buttons in code, typed questions to the AI with the event list only. Chat never changes the calendar.
- Save calendar and settings in this browser only, with "Clear all my data".
- The real test syllabus stays out of the repo.

## Still open before the hand-in

- **Outside testers** (`TEST_LOG.md` section 3): 2 to 3 people outside the team, no coaching. None yet. Biggest gap.
- `INTENT.md`: the specific tester's name and how I'll reach them (section 1); first 50 users (section 7); optionally a third "Not building (yet)" item.
- `docs/index.md` brackets: tester name, outside testers, "Our call" (the evidence currently points to "Needs another round" until testers try it), build log for Nov 24 and Dec 1 (repo history starts Dec 5), what I'd do next, who did what, demo screenshot (`docs/demo.png`) and 90-second video link.
- Not yet tested: the core claim "faster than typing them by hand" (no timing test yet), and importing the .ics into a real calendar app by a person.
- Approved-in-principle but not written: a line in `INTENT.md` section 2 and the product page about the chat and reminders.
- Hand-in also needs the 90-second backup video and slides (link open to anyone at NYU, or PDF).

## Environment note

The build session used a personal cloud environment named `due-diligence` whose network allows `due-diligence.venuk7349.workers.dev`, so the session could test the live Worker. A new session on that environment can do the same; on the Default environment, requests to the Worker are blocked.
