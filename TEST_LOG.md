# TEST_LOG.md: baseline, checks, testers, fixes

Log as you go. A check you ran beats a check you planned. Never invent a result, a tester or a quote, and label anything simulated or synthetic.

## 1. Baseline

*The easy option your product has to beat: doing it by hand, or pasting it into a plain AI chat.*

- **Baseline we used:**
- **Model or tool:**

## 2. Checks (at least five, one meant to break it)

| # | Check | Input | Baseline result | Our result | Notes |
| --- | --- | --- | --- | --- | --- |
| 1 | | | | | |
| 2 | | | | | |
| 3 | | | | | |
| 4 | | | | | |
| 5 | Meant to break it: | | | | |

## 3. Outside testers (2–3, no coaching)

*People outside your team. Hand it over, stay quiet, and write down what happens.*

| Tester (role, not name) | Date | What they tried | Where they got stuck | What we changed |
| --- | --- | --- | --- | --- |
| | | | | |
| | | | | |
| | | | | |

## 4. One real failure, and the fix

- **What broke:**
- **How we found it:**
- **What we changed:**
- **How we checked the fix:**

## 5. Known limits

*What it still can't do, or does badly. Say it before someone else finds it.*

## Build checks

*Checks on individual parts while building. Not the product checks in section 2.*

| Date | Part | Check | Result |
| --- | --- | --- | --- |
| 2026-12-06 | `worker/worker.js` | Ran the Worker in Node with a **simulated** OpenRouter reply (no real key or model call): health check, allowed and blocked sites, empty, non-JSON and over-length input, OpenRouter error, model reply that isn't JSON | All 12 cases returned the expected status and message. First run found the Worker echoed a blocked site's address back in its CORS header; fixed so only allowed sites get CORS headers, and reran. |
| 2026-12-06 | Live Worker | Health check on the deployed Worker, then one real call with a short made-up four-line test syllabus (two dated items, one "Week 7" item, one "TBD" final) | Key is set. Model `anthropic/claude-haiku-5.5` returned all four items: both dated items with the right date (and 23:59 for the 11:59pm one); the "Week 7" and "TBD" items with no date, marked uncertain, each with a question for the student. Cost reported by OpenRouter: $0.0004588. A real syllabus is longer, so this is not the cost per run. |
