// Due Diligence: Cloudflare Worker that keeps the OpenRouter key off the web page.
// The page sends one syllabus's text here; this Worker asks the model for every
// dated item and sends back structured data. The key lives only in Cloudflare,
// as the secret OPENROUTER_API_KEY. Never paste the key into this file.

const ALLOWED_ORIGINS = [
  "https://gen-ai-lab-f26.github.io",
  "https://venuk7349-cloud.github.io",
  "http://localhost:8000", // for testing the page on your own machine
];
const DEFAULT_MODEL = "anthropic/claude-haiku-5.5"; // override with the MODEL variable
const MAX_CHARS = 60000; // about 20 pages of syllabus text

const SYSTEM_PROMPT = `You read a college course syllabus and list every item a student must do or attend on a date: homework, projects, papers, quizzes, exams, presentations.
Reply with JSON only, no other text, in exactly this shape:
{"course": "short course name or code",
 "events": [{"title": "short name, for example HW 3 or Midterm exam",
             "type": "homework" | "project" | "exam" | "quiz" | "other",
             "date": "YYYY-MM-DD" or null,
             "time": "HH:MM" (24-hour) or null,
             "source_quote": "the exact words from the syllabus this item came from, copied character for character",
             "uncertain": true or false,
             "question": "one short question for the student if uncertain, else null"}]}
Rules:
- Read the whole syllabus, not only the schedule table: deadlines also hide in policy, grading, assignment, presentation and extra-credit sections. Include optional and extra-credit items that have a date.
- Never invent a date. If the syllabus gives no specific calendar date (for example "Week 7", "TBD", "end of term"), set "date" to null, "uncertain" to true, and ask the student for the date in "question".
- If the syllabus gives no year, use the term and year it states; if you cannot tell the year, set "uncertain" to true.
- Copy "source_quote" exactly from the syllabus text, so it can be found again.
- Do not list regular class meetings, lectures or office hours. List a class day only if something is due, given or presented that day (for example an in-class exam or a presentation).
- List each item once.`;

function cors(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

function reply(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...(origin ? cors(origin) : {}) },
  });
}

export default {
  async fetch(request, env) {
    const allowed = ALLOWED_ORIGINS.includes(request.headers.get("Origin"));
    const origin = allowed ? request.headers.get("Origin") : ""; // only allowed sites get CORS headers

    if (request.method === "OPTIONS") {
      return new Response(null, { status: allowed ? 204 : 403, headers: allowed ? cors(origin) : {} });
    }
    // Health check: open the Worker's URL in a browser to see this.
    if (request.method === "GET") {
      return reply({ ok: true, key_is_set: Boolean(env.OPENROUTER_API_KEY), model: env.MODEL || DEFAULT_MODEL }, 200, "*");
    }
    if (request.method !== "POST") return reply({ error: "Use POST." }, 405, origin);
    if (!allowed) return reply({ error: "This site is not allowed to use this Worker." }, 403, origin);
    if (!env.OPENROUTER_API_KEY) return reply({ error: "The Worker has no OPENROUTER_API_KEY secret yet." }, 500, origin);

    let body;
    try {
      body = await request.json();
    } catch {
      return reply({ error: "Send JSON like {\"text\": \"...\"}." }, 400, origin);
    }
    if (body?.mode === "chat") return chat(body, env, origin);

    const text = body?.text;
    if (typeof text !== "string" || !text.trim()) return reply({ error: "No syllabus text was sent." }, 400, origin);
    if (text.length > MAX_CHARS) return reply({ error: `Syllabus text is over ${MAX_CHARS} characters.` }, 413, origin);

    const { data, error } = await callModel(env, [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: `Today is ${new Date().toISOString().slice(0, 10)}.\n\nSYLLABUS:\n${text}` },
    ]);
    if (error) return reply(error, 502, origin);

    const content = data.choices[0].message.content || "";
    const json = content.slice(content.indexOf("{"), content.lastIndexOf("}") + 1);
    let parsed;
    try {
      parsed = JSON.parse(json);
    } catch {
      return reply({ error: "The AI reply was not valid JSON.", raw: content.slice(0, 2000) }, 502, origin);
    }
    return reply({ ...parsed, model: data.model, cost_usd: data.usage?.cost ?? null }, 200, origin);
  },
};

async function callModel(env, messages) {
  const ai = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { "Authorization": `Bearer ${env.OPENROUTER_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: env.MODEL || DEFAULT_MODEL,
      temperature: 0,
      usage: { include: true }, // asks OpenRouter to report the cost of this call
      messages,
    }),
  });
  const data = await ai.json().catch(() => null);
  if (!ai.ok || !data?.choices?.[0]) {
    return { error: { error: "The AI request failed.", detail: data?.error?.message || `HTTP ${ai.status}` } };
  }
  return { data };
}

// ---- Chat: questions about the student's own calendar ----
// The page sends only the event list (never the syllabi). The model answers from that list alone.

const MAX_QUESTION = 500;
const MAX_EVENTS = 400;

const CHAT_PROMPT = `You answer a college student's questions about their own deadlines.
You get today's date and their calendar as a JSON list of events (course, title, type, date as YYYY-MM-DD, time as HH:MM or null, flagged: true if the date still needs the student's check).
Rules:
- Answer only from the events list. Never invent an event, date, time or course. If the list doesn't answer the question, say so.
- Write dates with the weekday, for example "Mon, Dec 14", and include the course.
- If a relevant event is flagged or has no date, say it still needs a date check.
- Keep it short: a sentence or a short list. Plain text, no markdown tables.`;

async function chat(body, env, origin) {
  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (!question) return reply({ error: "No question was sent." }, 400, origin);
  if (question.length > MAX_QUESTION) return reply({ error: `Questions are limited to ${MAX_QUESTION} characters.` }, 413, origin);
  const events = Array.isArray(body.events) ? body.events.slice(0, MAX_EVENTS) : [];
  const today = /^\d{4}-\d{2}-\d{2}$/.test(body.today || "") ? body.today : new Date().toISOString().slice(0, 10);

  const { data, error } = await callModel(env, [
    { role: "system", content: CHAT_PROMPT },
    { role: "user", content: `Today is ${today}.\n\nEVENTS:\n${JSON.stringify(events)}\n\nQUESTION:\n${question}` },
  ]);
  if (error) return reply(error, 502, origin);
  const answer = (data.choices[0].message.content || "").trim();
  return reply({ answer, model: data.model, cost_usd: data.usage?.cost ?? null }, 200, origin);
}
