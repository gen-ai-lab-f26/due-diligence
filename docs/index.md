# Due Diligence

<!-- This file is your Product Page. Replace everything in [brackets] with your own words.
     Your page updates about a minute after you commit. Never put an API key here: this page is public. -->

For a college student taking five classes: Due Diligence turns their syllabi (PDF or Word) into one calendar, color-coded by class, and flags vague dates instead of guessing them.

[See it work](#see-it-work) · [Try it](https://gen-ai-lab-f26.github.io/due-diligence/app/) · [Code](https://github.com/gen-ai-lab-f26/due-diligence)

## Who it's for

**The person:** A college student taking five classes who loses track of deadlines scattered across different syllabi and course sites. [Name the specific classmate or roommate you will test with before December 8.]

**Today:** They read each syllabus PDF and type every assignment and exam into a calendar by hand, or don't.

**With Due Diligence:** They upload one or more syllabi (PDF or Word) and see every homework, project and exam on one calendar view, color-coded by class with a legend (colors they can change). They fix the flagged vague dates, then download one calendar file to import.

## See it work

![Replace demo.png with a screenshot or GIF of your product running on a real case](demo.png)

[Watch our 90-second demo video](https://example.com) (add the link before December 8)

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

[What two or three people outside your team did when you handed it over without coaching, and where they got stuck.]

### What broke, and what we changed

The AI didn't list the same items every time it read a syllabus. In one run on a real syllabus, it silently left out a real deadline (presentation choices due Sep 3). We found it when the Word and PDF versions of the same syllabus gave different lists, then confirmed it by sending the same text three more times. The fix: the app now reads each syllabus twice at once and combines the lists, and anything only one read found is kept and flagged for the student. In three live runs after the fix, the Sep 3 deadline was on the calendar every time; in one, a read missed it again and it showed up flagged instead of disappearing.

## What it costs

**Per run:** $0.0035 to $0.0037 per syllabus (two AI reads), measured from the cost OpenRouter reports for each call, over three live runs on a real syllabus. A chat question costs $0.00006 to $0.0003.

**At 50 users:** Assuming each student uploads 5 syllabi once a semester and asks 10 chat questions a week: about $0.91 to $1.08 of AI in the week everyone uploads, then $0.03 to $0.15 a week for chat. Hosting is $0 on the free plans of GitHub Pages and Cloudflare Workers, far under their limits. Chat costs were measured on small calendars, so real ones are likely higher.

## Our call

**[Ready for real users / Needs another round / Stop here]**

[Two or three sentences on why, pointing to your evidence.]

## Build log

### Ideation & build studio · November 24

[Your initial idea, repo setup, what you started building, and what you learned in class.]

### Build studio · December 1

[What changed, and what your outside testers found.]

### Final demo · December 8

What shipped: a web app where a student uploads one or more syllabi (PDF or Word), the AI reads each one twice through a Cloudflare Worker that keeps the API key secret, and code checks every date before it lands on a color-coded calendar. Flagged dates must be answered before the calendar file can be downloaded. It also has a chat box for upcoming dates, dark mode and other settings, and saves the calendar in the browser. [What you would do next.]

## Who did what

Nevan Samaraweera (solo): [what you owned].

Models and tools used: Claude Haiku 5.5 (`anthropic/claude-haiku-5.5`) through OpenRouter for reading syllabi and the chat; Cloudflare Workers to hold the API key; GitHub Pages for hosting; pdf.js and mammoth to read PDF and Word files in the browser; Claude Code as the coding agent; ChatGPT for the baseline comparison.
