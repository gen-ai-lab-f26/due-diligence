# INTENT.md: one-page product brief

Keep it to one page. Write it first, then update it when testing changes your mind.

**Product:** Due Diligence · **Team:** Nevan Samaraweera (solo) · **Product Page:** https://gen-ai-lab-f26.github.io/due-diligence/

## 1. Who is it for?

*A real person or group you can put the prototype in front of before December 8. Not "students" or "busy professionals."*

- **The person:** A college student taking five classes who loses track of deadlines scattered across different syllabi and course sites. [Name the specific classmate or roommate]
- **How you'll reach them to test:** [How you'll reach them]

## 2. Their workflow today, and with your product

- **Today (before):** Reads each syllabus PDF and types every assignment and exam into a calendar by hand, or doesn't, and checks Brightspace to see what's due.
- **With your product (after):** Uploads the syllabus PDFs, reviews one list of extracted deadlines, fixes the flagged vague dates, and imports one calendar file.

## 3. Your core claim

*One sentence a tester could prove wrong.*

Due Diligence gets every dated deadline in a syllabus into a calendar faster than typing them by hand, and never silently drops or guesses a vague one.

## 4. Why not just use a plain AI chat?

*What your product does that pasting the problem into ChatGPT, Claude or Gemini does not.*

It handles several syllabi at once, checks every date in code instead of trusting the model, flags vague dates instead of inventing them, and outputs a real calendar file instead of a chat reply. Apps like Sylly already turn syllabi into calendars; this one is built around catching what they get wrong.

## 5. Where a person checks the AI

*The step where a person reviews or approves before anything is sent, spent, saved or published.*

The student reviews the full list and resolves every flagged date before export. Export stays blocked until they do.

## 6. What one run costs

*Run it ten times and divide. In your cube, compare the "On me" credit before and after.*

- **Cost per run:** `$`
- **How you measured it:**

## 7. Your first 50 users

*Where they are, and how you'd reach them.*

## 8. Not building (yet)

- A connection to Brightspace or other course sites
- Direct syncing to Google Calendar (it exports a file instead)
- Class colors and layout polish

## 9. Riskiest assumption

*The one thing that sinks the product if it's wrong. Test it first.*

That a student's deadlines actually live in their syllabus PDFs, and that the vague ones are few enough that fixing them by hand still saves time. Test: run one real syllabus, then compare the output against that course's Brightspace.
