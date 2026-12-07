// Run: node tests/check.mjs
// Tests the date checks and calendar file in docs/app/checks.js.
// The syllabus below is made up. It copies tricky patterns seen in a real syllabus:
// a table schedule with no year, curly quotes, a vague item, and a deadline with a weekday.

import assert from "node:assert/strict";
import { checkEvents, mergeReads, exportBlockers, buildICS, isRealDate, upcoming, addDays } from "../docs/app/checks.js";

const SYLLABUS = `ECON 101: Intro to Economics, Fall 2026
Class Meets: Thursday, 3:30 to 4:45 PM
| Sept. 3  | Reading: “The Price of Everything” |
| Oct. 15  | Midterm exam in class |
Problem Set 2 due   Monday, October 12 by 11:59 PM.
Group project proposal due Week 7.
Final Paper due Monday, December 14, by 9:30 AM`;

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`ok  ${name}`);
}

const ok = (over) => ({ title: "X", type: "homework", date: "2026-10-12", time: null, source_quote: "Problem Set 2 due Monday, October 12", uncertain: false, question: null, ...over });

check("a correct dated item gets no flags", () => {
  const [e] = checkEvents([ok({ time: "23:59" })], SYLLABUS);
  assert.deepEqual(e.flags, []);
  assert.equal(e.time, "23:59");
});

check("an item with no date is flagged, keeping the AI's question", () => {
  const [e] = checkEvents([ok({ date: null, source_quote: "Group project proposal due Week 7", uncertain: true, question: "Which date is Week 7?" })], SYLLABUS);
  assert.deepEqual(e.flags, ["no_date"]);
  assert.equal(e.question, "Which date is Week 7?");
});

check("a date that doesn't exist is flagged and removed", () => {
  const [e] = checkEvents([ok({ date: "2026-02-30" })], SYLLABUS);
  assert.ok(e.flags.includes("bad_date"));
  assert.equal(e.date, null);
});

check("an item whose quote isn't in the syllabus is flagged", () => {
  const [e] = checkEvents([ok({ source_quote: "Quiz 3 on Friday, October 16" })], SYLLABUS);
  assert.ok(e.flags.includes("quote_not_found"));
});

check("a quote with different spacing and curly quotes still matches", () => {
  const [e] = checkEvents([ok({ date: "2026-09-03", source_quote: 'Reading: "The Price of Everything"' })], SYLLABUS);
  assert.ok(!e.flags.includes("quote_not_found"), e.flags.join());
});

check("a weekday that doesn't match the date is flagged", () => {
  const [e] = checkEvents([ok({ date: "2026-10-13" })], SYLLABUS); // Oct 13, 2026 is a Tuesday
  assert.ok(e.flags.includes("weekday_mismatch"));
});

check("the AI marking itself unsure is flagged", () => {
  const [e] = checkEvents([ok({ uncertain: true })], SYLLABUS);
  assert.deepEqual(e.flags, ["ai_unsure"]);
});

check("the same item listed twice is kept once", () => {
  assert.equal(checkEvents([ok(), ok()], SYLLABUS).length, 1);
});

check("meant to break it: a date in the wrong year is flagged", () => {
  const events = checkEvents(
    [
      ok({ title: "PS2" }),
      ok({ title: "Midterm", date: "2026-10-15", source_quote: "Oct. 15  | Midterm exam in class" }),
      ok({ title: "Final paper", date: "2025-12-14", source_quote: "Final Paper due Monday, December 14, by 9:30 AM" }),
    ],
    SYLLABUS,
  );
  assert.ok(events[2].flags.includes("out_of_range"), events[2].flags.join());
  assert.ok(!events[0].flags.includes("out_of_range"));
});

check("meant to break it: a malformed AI reply doesn't crash and gets flagged", () => {
  assert.deepEqual(checkEvents(null, SYLLABUS), []);
  const [e] = checkEvents([{ date: "Oct 12", time: "25:00", type: "party" }], SYLLABUS);
  assert.equal(e.title, "Untitled");
  assert.equal(e.type, "other");
  assert.equal(e.time, null);
  assert.ok(e.flags.includes("bad_date") && e.flags.includes("quote_not_found"));
});

check("export is blocked until every flag is cleared", () => {
  const events = checkEvents([ok(), ok({ title: "Proposal", date: null, source_quote: "Group project proposal due Week 7" })], SYLLABUS);
  assert.equal(exportBlockers(events).length, 1);
  events[1].date = "2026-10-15";
  events[1].flags = [];
  assert.equal(exportBlockers(events).length, 0);
});

check("the calendar file has all-day and timed events, escaped and folded", () => {
  const ics = buildICS(
    [
      { title: "Midterm", date: "2026-10-15", time: null, type: "exam", course: "ECON 101" },
      { title: "Final Paper; Manifesto, " + "long ".repeat(20), date: "2026-12-14", time: "09:30", type: "project", course: "ECON 101" },
    ],
    new Date("2026-12-06T12:00:00Z"),
  );
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n") && ics.endsWith("END:VCALENDAR\r\n"));
  assert.ok(ics.includes("DTSTART;VALUE=DATE:20261015\r\nDTEND;VALUE=DATE:20261016"));
  assert.ok(ics.includes("DTSTART:20261214T093000"));
  assert.ok(ics.includes("SUMMARY:ECON 101: Final Paper\\; Manifesto\\,"));
  for (const line of ics.split("\r\n")) assert.ok(new TextEncoder().encode(line).length <= 75, line);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
});

check("the calendar file refuses an event with no date", () => {
  assert.throws(() => buildICS([{ title: "Proposal", date: null }]));
});

check("real-date check handles leap years", () => {
  assert.ok(isRealDate("2028-02-29"));
  assert.ok(!isRealDate("2026-02-29"));
});

check("two reads: the same item in different words is kept once, with no flag", () => {
  // Wording taken from two real runs on the same syllabus.
  const read1 = [ok({ title: "Presentation choices due", date: "2026-09-03", source_quote: "please let me know your choices by email or at our first class on Thursday September 3." })];
  const read2 = [ok({ title: "Tell professor presentation choices", date: "2026-09-03", time: "15:30", source_quote: "let me know your choices by email or at our first class on Thursday September 3" })];
  const merged = mergeReads(read1, read2);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].time, "15:30");
  assert.ok(!merged[0].one_read);
});

check("two reads: an item found only once is kept and flagged", () => {
  const read1 = [ok({ title: "Final paper", date: "2026-12-14", source_quote: "Final Paper due Monday, December 14, by 9:30 AM" }), ok()];
  const read2 = [ok({ title: "Professional Manifesto (final paper) due", date: "2026-12-14", source_quote: "Final Paper due Monday, December 14" })];
  const merged = mergeReads(read1, read2);
  assert.equal(merged.length, 2);
  const [e] = checkEvents(merged.filter((m) => m.one_read), SYLLABUS);
  assert.ok(e.flags.includes("one_read"));
});

check("two reads: two different items on the same day stay separate", () => {
  const read = [ok({ title: "Problem Set 2" }), ok({ title: "Quiz 4 on elasticity", source_quote: "Quiz 4 on elasticity" })];
  assert.equal(mergeReads(read, read).length, 2);
});

check("two reads: if one read failed, everything is flagged to check", () => {
  const merged = mergeReads([ok()], []);
  assert.ok(merged.every((m) => m.one_read));
});

check("calendar file reminders: added when chosen, absent when not", () => {
  const ev = [{ title: "Midterm", date: "2026-10-15", time: null, type: "exam", course: "ECON 101" }];
  const withAlarm = buildICS(ev, new Date("2026-12-06T12:00:00Z"), { reminderMinutes: 1440 });
  assert.ok(withAlarm.includes("BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:ECON 101: Midterm\r\nTRIGGER:-PT1440M\r\nEND:VALARM"));
  assert.ok(!buildICS(ev, new Date()).includes("VALARM"));
});

check("upcoming: next 7 days includes today, excludes day 8, past and undated items, in order", () => {
  const ev = [
    { title: "day 8", date: "2026-12-14" },
    { title: "today late", date: "2026-12-07", time: "23:00" },
    { title: "today early", date: "2026-12-07", time: "09:00" },
    { title: "day 7 no time", date: "2026-12-13", time: null },
    { title: "yesterday", date: "2026-12-06" },
    { title: "no date", date: null },
  ];
  assert.deepEqual(upcoming(ev, "2026-12-07", 7).map((e) => e.title), ["today early", "today late", "day 7 no time"]);
  assert.equal(addDays("2026-12-28", 7), "2027-01-04");
});

console.log(`\nAll ${passed} checks passed.`);
