# INTENT.md: one-page product brief

Keep it to one page. Write it first, then update it when testing changes your mind.

**Product:** Due Diligence · **Team:** Nevan Samaraweera (solo) · **Product Page:** https://gen-ai-lab-f26.github.io/due-diligence/

## 1. Who is it for?

*A real person or group you can put the prototype in front of before December 8. Not "students" or "busy professionals."*

- **The person:** A college student taking five classes who loses track of deadlines scattered across different syllabi and course sites. [Name the specific classmate or roommate]
- **How you'll reach them to test:** [How you'll reach them]

## 2. Their workflow today, and with your product

- **Today (before):** Reads each syllabus PDF and types every assignment and exam into a calendar by hand, or doesn't.
- **With your product (after):** Uploads one or more syllabi (PDF or Word). The AI reads each syllabus and pulls out homework, project and exam dates, and the student sees them all on one calendar view, color-coded by class with a legend (colors they can change). They fix the flagged vague dates, then download one calendar file to import.

## 3. Your core claim

*One sentence a tester could prove wrong.*

Due Diligence gets every dated deadline in a syllabus into a calendar faster than typing them by hand, and never silently drops or guesses a vague one.

## 4. Why not just use a plain AI chat?

*What your product does that pasting the problem into ChatGPT, Claude or Gemini does not.*

It handles several syllabi at once, checks every date in code instead of trusting the model, flags vague dates instead of inventing them, shows everything on one calendar color-coded by class, and outputs a real calendar file instead of a chat reply.

## 5. Where a person checks the AI

*The step where a person reviews or approves before anything is sent, spent, saved or published.*

The student reviews the events on the calendar view, where vague or uncertain dates are flagged, and fixes or deletes each flagged one. Export stays blocked until they do.

## 6. What one run costs

*Run it ten times and divide. In your cube, compare the "On me" credit before and after.*

- **Cost per run:** `$0.0035 to $0.0037` per syllabus (two AI reads); `$0.00006 to $0.0003` per chat question.
- **How you measured it:** The cost OpenRouter reports for each call, over three live runs of a real syllabus through the app and several chat questions (see `TEST_LOG.md`). Three runs, not ten.
- **At 50 users, per month:** Assuming each student uploads 5 syllabi once a semester and asks 10 chat questions a week:
  - AI, in the month students upload: about $1.00 to $1.57 (250 syllabi, $0.88 to $0.93, plus about 2,150 chat questions, $0.13 to $0.65).
  - AI, other months: about $0.13 to $0.65 (chat only).
  - Hosting: $0. GitHub Pages and Cloudflare Workers' free plan. The Worker would get roughly 300 requests a day in the busiest week, against a free limit of 100,000 a day; the app is about 2.2 MB per visit, against GitHub Pages' soft limit of 100 GB a month.
  - Caveat: chat costs were measured on small calendars (1 to 4 events). A full five-class calendar sends more events with each question, so real chat costs are likely higher.

## 7. Your first 50 users

*Where they are, and how you'd reach them.*

## 8. Not building (yet)

- A connection to course sites
- Connecting to Google Calendar and exporting events there (step 2; for now it downloads a calendar file instead)
-

## 9. Riskiest assumption

*The one thing that sinks the product if it's wrong. Test it first.*

That a student's deadlines actually live in their syllabi, and that the vague ones are few enough that fixing them by hand still saves time. Test: run one real syllabus, check every extracted date against the syllabus itself, then ask the student whether the calendar is missing anything they know is due.
