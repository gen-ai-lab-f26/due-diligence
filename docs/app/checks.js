// Due Diligence: checks the AI's dates in code, and builds the calendar file.
// No browser needed, so tests/check.mjs can run these directly with Node.

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const WEEKDAY_PATTERNS = [/\bsun(day)?\b/, /\bmon(day)?\b/, /\btue(s|sday)?\b/, /\bwed(nesday)?\b/, /\bthu(r|rs|rsday)?\b/, /\bfri(day)?\b/, /\bsat(urday)?\b/];
const MAX_DAYS_FROM_MIDDLE = 120; // a term is about four months
const TYPES = ["homework", "project", "exam", "quiz", "other"];

// Messages shown to the student next to a flagged event.
export const FLAG_TEXT = {
  no_date: "The syllabus gives no specific date for this.",
  bad_date: "The AI returned a date that doesn't exist.",
  ai_unsure: "The AI wasn't sure about this date.",
  quote_not_found: "We couldn't find this item's wording in the syllabus. It may be made up.",
  weekday_mismatch: "The syllabus names a weekday that doesn't match this date.",
  out_of_range: "This date is far from the rest of this class's dates.",
  one_read: "The AI found this in only one of two reads of the syllabus. Check that it's real.",
};

// Collapse spacing, case and curly quotes so a quote still matches text pulled from a PDF.
function squash(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[\u2018\u2019\u201A\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/\s+/g, "");
}

export function isRealDate(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function weekdayOf(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function dayNumber(s) {
  const [y, m, d] = s.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
}

// The single weekday a quote names, or null if it names none or several.
function weekdayInQuote(quote) {
  const q = String(quote || "").toLowerCase();
  const found = WEEKDAY_PATTERNS.map((re, i) => (re.test(q) ? i : -1)).filter((i) => i >= 0);
  return found.length === 1 ? found[0] : null;
}

// Takes the AI's events for one syllabus and that syllabus's text.
// Returns cleaned events, each with a list of flags (empty means nothing to check).
export function checkEvents(rawEvents, sourceText) {
  const source = squash(sourceText);
  const events = [];
  const seen = new Map();

  for (const raw of Array.isArray(rawEvents) ? rawEvents : []) {
    const e = {
      title: String(raw?.title || "Untitled").trim(),
      type: TYPES.includes(raw?.type) ? raw.type : "other",
      date: raw?.date ?? null,
      time: typeof raw?.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.time) ? raw.time : null,
      source_quote: String(raw?.source_quote || ""),
      question: raw?.question || null,
      flags: [],
    };

    if (e.date === null || e.date === "") {
      e.date = null;
      e.flags.push("no_date");
    } else if (!isRealDate(e.date)) {
      e.date = null;
      e.flags.push("bad_date");
    }
    if (raw?.uncertain === true && !e.flags.includes("no_date")) e.flags.push("ai_unsure");
    if (raw?.one_read === true) e.flags.push("one_read");
    if (!e.source_quote || !source.includes(squash(e.source_quote))) e.flags.push("quote_not_found");
    if (e.date) {
      const named = weekdayInQuote(e.source_quote);
      if (named !== null && named !== weekdayOf(e.date)) e.flags.push("weekday_mismatch");
    }

    // Same title on the same date: keep one.
    const key = squash(e.title) + "|" + (e.date || "");
    if (seen.has(key)) continue;
    seen.set(key, true);
    events.push(e);
  }

  // A date far from the middle of this syllabus's dates (wrong year, for example).
  const days = events.filter((e) => e.date).map((e) => dayNumber(e.date)).sort((a, b) => a - b);
  if (days.length >= 3) {
    const middle = days[Math.floor(days.length / 2)];
    for (const e of events) {
      if (e.date && Math.abs(dayNumber(e.date) - middle) > MAX_DAYS_FROM_MIDDLE) e.flags.push("out_of_range");
    }
  }
  return events;
}

// ---- Combining two AI reads of the same syllabus ----
// The AI doesn't list the same small items every time, so each syllabus is read twice.
// Items found in both reads are kept once; items found in only one are kept and marked one_read.

function words(e) {
  const stop = new Set(["the", "a", "an", "of", "and", "to", "for", "in", "on", "by", "due", "is", "be", "your", "with", "at"]);
  return new Set(
    `${e?.title || ""} ${e?.source_quote || ""}`
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 1 && !stop.has(w)),
  );
}

function similarity(a, b) {
  if ((a?.date || null) !== (b?.date || null)) return 0;
  const qa = squash(a?.source_quote), qb = squash(b?.source_quote);
  if (qa && qb && (qa.includes(qb) || qb.includes(qa))) return 1;
  const wa = words(a), wb = words(b);
  let shared = 0;
  for (const w of wa) if (wb.has(w)) shared++;
  return shared / Math.max(1, Math.min(wa.size, wb.size));
}

export function mergeReads(readA, readB) {
  const a = Array.isArray(readA) ? readA : [];
  const b = Array.isArray(readB) ? [...readB] : [];
  const merged = [];
  for (const ea of a) {
    let best = -1, bestScore = 0.34; // at least about a third of the words in common
    b.forEach((eb, i) => {
      const s = similarity(ea, eb);
      if (s > bestScore) { best = i; bestScore = s; }
    });
    if (best >= 0) {
      const eb = b.splice(best, 1)[0];
      merged.push({ ...ea, time: ea?.time || eb?.time || null, uncertain: Boolean(ea?.uncertain || eb?.uncertain) });
    } else merged.push({ ...ea, one_read: true });
  }
  for (const eb of b) merged.push({ ...eb, one_read: true });
  return merged;
}

// Export is allowed only when every event has a real date and no open flags.
export function exportBlockers(events) {
  return events.filter((e) => e.flags.length > 0 || !isRealDate(e.date));
}

// ---- Calendar file (.ics) ----

function icsText(s) {
  return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

// Lines over 75 bytes must be folded (RFC 5545).
function fold(line) {
  const out = [];
  let cur = "";
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = ch;
    } else cur += ch;
  }
  out.push(cur);
  return out.join("\r\n ");
}

function nextDay(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

// events: [{title, date, time, type, course}]. Times are local (floating), as written in the syllabus.
// reminderMinutes: 0 for none, or how long before each event a phone should remind the student.
export function buildICS(events, now = new Date(), { reminderMinutes = 0 } = {}) {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Due Diligence//Syllabus calendar//EN", "CALSCALE:GREGORIAN"];
  events.forEach((e, i) => {
    if (!isRealDate(e.date)) throw new Error(`Event "${e.title}" has no real date.`);
    const d = e.date.replace(/-/g, "");
    lines.push("BEGIN:VEVENT", `UID:${d}-${i}-${stamp}@due-diligence`, `DTSTAMP:${stamp}`);
    if (e.time) {
      const t = e.time.replace(":", "") + "00";
      lines.push(`DTSTART:${d}T${t}`, `DTEND:${d}T${t}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${nextDay(e.date).replace(/-/g, "")}`);
    }
    const summary = e.course ? `${e.course}: ${e.title}` : e.title;
    lines.push(fold(`SUMMARY:${icsText(summary)}`));
    if (e.type) lines.push(`CATEGORIES:${icsText(e.type)}`);
    if (reminderMinutes > 0) {
      lines.push("BEGIN:VALARM", "ACTION:DISPLAY", fold(`DESCRIPTION:${icsText(summary)}`), `TRIGGER:-PT${Math.round(reminderMinutes)}M`, "END:VALARM");
    }
    lines.push("END:VEVENT");
  });
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

// ---- Upcoming dates, for the chat's quick answers ----

export function addDays(s, n) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

// Events dated from `today` through the next `days` days (today counts as day 1), in order.
export function upcoming(events, today, days) {
  const end = addDays(today, days); // exclusive
  return events
    .filter((e) => isRealDate(e.date) && e.date >= today && e.date < end)
    .sort((a, b) => (a.date + (a.time || "99:99")).localeCompare(b.date + (b.time || "99:99")));
}

export { WEEKDAYS };
