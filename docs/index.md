# Due Diligence

<!-- This file is your Product Page. Replace everything in [brackets] with your own words.
     Your page updates about a minute after you commit. Never put an API key here: this page is public. -->

For a college student taking five classes: Due Diligence turns their syllabi (PDF or Word) into one calendar, color-coded by class, and flags vague dates instead of guessing them.

[See it work](#see-it-work) · [Try it](https://gen-ai-lab-f26.github.io/due-diligence/app/) · [Code](https://github.com/gen-ai-lab-f26/due-diligence)

## Who it's for

**The person:** My roommate, JP, a college student juggling several classes whose deadlines are scattered across different syllabi.

**Today:** They read each syllabus PDF and type every assignment and exam into a calendar by hand, or don't.

**With Due Diligence:** They upload one or more syllabi (PDF or Word) and see every homework, project and exam on one calendar view, color-coded by class with a legend (colors they can change). They fix the flagged vague dates, then download one calendar file to import.

## See it work

<video src="demo.mp4" poster="demo.png" controls preload="metadata" style="width:100%;max-width:960px"></video>

[Watch the demo video](demo.mp4) (about 2 minutes) if it doesn't play above.

## How it works

1. The student uploads one or more syllabi, as PDF or Word files.
2. The AI reads each syllabus twice and pulls out homework, project and exam dates.
3. Code checks every date instead of trusting the model: it flags vague dates instead of inventing them, and flags anything only one of the two reads found.
4. The student reviews the events on the calendar view, where vague or uncertain dates are flagged, and fixes or deletes each flagged one. Export stays blocked until they do.
5. One calendar file the student downloads and imports into their calendar.

## Evidence

Baseline: a plain AI chat (ChatGPT), asked to "list every deadline in this syllabus with its date and time." The full log is in [TEST_LOG.md](https://github.com/gen-ai-lab-f26/due-diligence/blob/main/TEST_LOG.md).

| Check | Baseline | Due Diligence |
| --- | --- | --- |
| Finds every dated deadline (real syllabus) | Pass | Pass |
| Flags a vague item instead of guessing (real syllabus) | Partial: spread "in-class writing" across every class date | Pass: one flagged item with a question |
| Adds nothing that isn't in the syllabus (real syllabus) | Partial: added a time zone ("EST") the syllabus doesn't give | Pass: every quoted line found in the syllabus |
| Ends up in a calendar | Fail: text only, typed in by hand | Pass: calendar file download |
| Meant to break it: made-up syllabus with a wrong weekday, a wrong year, vague dates and a hidden deadline | Pass: found all 7 and listed every problem | Pass: found all 7, flagged every problem, blocked export |

On the break-it syllabus, the plain chat spotted the traps as well as we did, and handled the wrong year more cleanly: our two AI reads disagreed on the year, so the student saw two flagged "Final exam" entries. Where Due Diligence wins is what happens next: a calendar instead of text, and export blocked until every flag is answered.

### Outside testers

Two roommates, Rayaan and JP, both college seniors, tried it on their own syllabi on December 6 and 7. I handed it over without coaching and stayed quiet. Both uploaded PDFs of their syllabi, answered the flagged dates, and asked follow-up questions in the chat box. Along the way, one switched to dark mode and cleared his data with the clear-data button; the other changed the class colors and downloaded the calendar file to his laptop. The second also uploaded some syllabi from past semesters, and the app placed those dates correctly in their own months and years. Neither got stuck anywhere, both finished every step without help, and both said they would use it in real life. Nothing changed from these sessions: their feedback matched improvements already planned or listed under "Not building (yet)."

### What broke, and what we changed

The AI didn't list the same items every time it read a syllabus. In one run on a real syllabus, it silently left out a real deadline (presentation choices due Sep 3). We found it when the Word and PDF versions of the same syllabus gave different lists, then confirmed it by sending the same text three more times. The fix: the app now reads each syllabus twice at once and combines the lists, and anything only one read found is kept and flagged for the student. In three live runs after the fix, the Sep 3 deadline was on the calendar every time; in one, a read missed it again and it showed up flagged instead of disappearing.

## What it costs

**Per run:** $0.0035 to $0.0037 per syllabus (two AI reads), measured from the cost OpenRouter reports for each call, over three live runs on a real syllabus. A chat question costs $0.00006 to $0.0003.

**At 50 users:** Assuming each student uploads 5 syllabi once a semester and asks 10 chat questions a week: about $0.91 to $1.08 of AI in the week everyone uploads, then $0.03 to $0.15 a week for chat. Hosting is $0 on the free plans of GitHub Pages and Cloudflare Workers, far under their limits. Chat costs were measured on small calendars, so real ones are likely higher.

## Our call

**Almost ready for real users: a few small fixes first.**

Due Diligence already does the core job. It found every dated deadline in a real syllabus, flagged vague items instead of guessing, added nothing that wasn't in the syllabus, and blocked the download until every flag was answered. When the AI silently dropped a real deadline in testing, reading each syllabus twice fixed it: in three live runs since, that deadline was on the calendar every time. Both outside testers finished every step without help and said they would use it for real.

Before handing it to real students, a few fixes come first:

- **Test more syllabi.** Every live result so far comes from one real course syllabus. Long schedule tables and multi-section courses still need to be tried.
- **Handle recurring deadlines.** "Every Friday" items come back as one flagged item with no date, so the student has to add each date by hand.
- **Small polish.** Warn when a syllabus looks like it's from a past semester, and make the chat follow the 12-hour time setting.

None of these change how the product works. They make it dependable across more real syllabi, which is the last step before students rely on it for deadlines that count.

## Build log

### Ideation & build studio · November 24

Picked the idea: one calendar of every deadline from a student's syllabi, built around flagging vague dates ("Week 7," "TBD") instead of guessing them. Checked what already exists (apps like Sylly already turn syllabi into calendars) and decided to focus on catching what they get wrong. In class, learned the Git workflow this project uses: commits as save points, pull before push, reverting a bad commit without rewriting history, and keeping API keys in `.env` and off GitHub.

### Build studio · December 1

Locked the scope: syllabi in, one reviewable calendar out, with no Brightspace connection and no direct Google Calendar sync yet. Planned the safeguards: export stays blocked until every flagged date is answered, and the riskiest assumption to test is that a student's deadlines actually live in their syllabi. Planned how to run uncoached tests: give the tester a goal, stay quiet, and write down what they do. The repo and first working version followed on December 5 and 6: the Cloudflare Worker, date checks in code, the app page and the read-twice fix for dropped deadlines.

### Final demo · December 8

What shipped: a web app where a student uploads one or more syllabi (PDF or Word), the AI reads each one twice through a Cloudflare Worker that keeps the API key secret, and code checks every date before it lands on a color-coded calendar. Flagged dates must be answered before the calendar file can be downloaded. It also has a chat box for upcoming dates, dark mode and other settings, and saves the calendar in the browser. Two roommates tested it on their own syllabi with no coaching, and both finished every step without help. Next: test it on more real syllabi, turn recurring deadlines like "every Friday" into repeating events, warn when a syllabus looks like it's from a past semester, then connect directly to Google Calendar.

## Who did what

Models and tools used: Claude Haiku 5.5 (`anthropic/claude-haiku-5.5`) through OpenRouter for reading syllabi and the chat; Cloudflare Workers to hold the API key; GitHub Pages for hosting; pdf.js and mammoth to read PDF and Word files in the browser; Claude Code as the coding agent; ChatGPT for the baseline comparison.
