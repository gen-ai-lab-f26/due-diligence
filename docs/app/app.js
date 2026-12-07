// Due Diligence: the app. Three screens (home, calendar, settings) on one page.
// Reads syllabi, asks the Worker for dates, checks them, draws the calendar,
// answers questions about upcoming dates, and builds the calendar file.
import * as pdfjsLib from "./lib/pdf.min.js";
import { checkEvents, mergeReads, exportBlockers, buildICS, isRealDate, upcoming, addDays, FLAG_TEXT } from "./checks.js";

// The Worker's address is not secret. The OpenRouter key lives only in Cloudflare.
const WORKER_URL = "https://due-diligence.venuk7349.workers.dev/";
const MAX_CHARS = 60000; // same limit as the Worker
const STORE_KEY = "due-diligence-v1";
const COLORS = ["#2f5bea", "#d9480f", "#2b8a3e", "#ae3ec9", "#c2255c", "#0b7285", "#e67700", "#5f3dc4"];
const DEFAULT_SETTINGS = { theme: "system", weekStart: 0, clock: "12", reminder: 0 };

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL("./lib/pdf.worker.min.js", import.meta.url).href;

const state = { settings: { ...DEFAULT_SETTINGS }, courses: [], events: [], month: null, nextId: 1, cost: 0 };
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ---------- Saving in this browser ----------
// Saved: settings, class names and colors, events. Not saved: syllabus text or files.

function save() {
  const courses = state.courses
    .filter((c) => !c.error || state.events.some((e) => e.courseId === c.id))
    .filter((c) => c.status?.startsWith("Done") || c.restored)
    .map(({ id, name, color, fileName }) => ({ id, name, color, fileName }));
  const ids = new Set(courses.map((c) => c.id));
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({
      settings: state.settings,
      courses,
      events: state.events.filter((e) => ids.has(e.courseId)),
      nextId: state.nextId,
    }));
  } catch {
    // Private browsing or full storage: the app still works, it just won't remember.
  }
}

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY));
    if (!saved) return;
    state.settings = { ...DEFAULT_SETTINGS, ...saved.settings };
    state.courses = (saved.courses || []).map((c) => ({ ...c, restored: true, status: "Saved from your last visit.", error: null, text: null }));
    state.events = saved.events || [];
    state.nextId = saved.nextId || 1;
  } catch {
    localStorage.removeItem(STORE_KEY);
  }
}

// ---------- Small helpers ----------

function todayStr() {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}

function fmtTime(t, short = false) {
  if (!t) return "";
  if (state.settings.clock === "24") return t;
  const [h, m] = t.split(":").map(Number);
  const suffix = h < 12 ? (short ? "a" : " AM") : short ? "p" : " PM";
  return `${h % 12 || 12}${m || !short ? ":" + String(m).padStart(2, "0") : ""}${suffix}`;
}

function fmtDate(d) {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}

function courseOf(e) {
  return state.courses.find((c) => c.id === e.courseId) || { name: "Other", color: "#5d6576" };
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

// ---------- Reading files and asking the AI ----------

async function readText(file) {
  const name = file.name.toLowerCase();
  const data = await file.arrayBuffer();
  if (name.endsWith(".pdf")) {
    const pdf = await pdfjsLib.getDocument({ data }).promise;
    let text = "";
    for (let p = 1; p <= pdf.numPages; p++) {
      const content = await (await pdf.getPage(p)).getTextContent();
      for (const item of content.items) text += item.str + (item.hasEOL ? "\n" : " ");
      text += "\n";
    }
    return text;
  }
  if (name.endsWith(".docx")) {
    return (await window.mammoth.extractRawText({ arrayBuffer: data })).value;
  }
  throw new Error("Only PDF and Word (.docx) files work. For an older .doc file, save it as .docx or PDF first.");
}

async function askWorker(body) {
  const res = await fetch(WORKER_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ? `${data.error}${data.detail ? ` (${data.detail})` : ""}` : `The AI service answered ${res.status}.`);
  if (typeof data.cost_usd === "number") state.cost += data.cost_usd;
  return data;
}

async function processCourse(course) {
  course.status = "Reading the file...";
  course.error = null;
  renderFiles();
  try {
    if (!course.text) {
      const text = await readText(course.file);
      if (text.replace(/\s/g, "").length < 50) throw new Error("No readable text found. If this is a scanned PDF, it can't be read yet.");
      if (text.length > MAX_CHARS) throw new Error(`This file is too long (${text.length.toLocaleString()} characters; the limit is ${MAX_CHARS.toLocaleString()}).`);
      course.text = text;
    }
    course.status = "Finding dates (about 15 seconds)...";
    renderFiles();
    // Two reads at once: the AI doesn't list the same small items every time.
    const reads = await Promise.allSettled([askWorker({ text: course.text }), askWorker({ text: course.text })]);
    const ok = reads.filter((r) => r.status === "fulfilled").map((r) => r.value);
    if (!ok.length) throw reads[0].reason;
    if (ok[0].course) course.name = ok[0].course;
    // With only one good read, every item is marked as found once, so the student checks it.
    const combined = mergeReads(ok[0].events, ok.length > 1 ? ok[1].events : []);
    state.events = state.events.filter((e) => e.courseId !== course.id); // a retry replaces old results
    for (const e of checkEvents(combined, course.text)) {
      state.events.push({ ...e, id: state.nextId++, courseId: course.id });
    }
    course.status = `Done: ${plural(state.events.filter((e) => e.courseId === course.id).length, "item")} found.`;
  } catch (err) {
    course.status = null;
    course.error = err.message || String(err);
  }
  pickMonth();
  render();
}

function addFiles(fileList) {
  const added = [];
  for (const file of fileList) {
    const used = new Set(state.courses.map((c) => c.color));
    const course = {
      id: state.nextId++,
      file,
      fileName: file.name,
      name: file.name.replace(/\.(pdf|docx)$/i, ""),
      color: COLORS.find((c) => !used.has(c)) || COLORS[state.courses.length % COLORS.length],
      text: null,
      status: null,
      error: null,
    };
    state.courses.push(course);
    added.push(course);
  }
  renderFiles();
  // All syllabi at once; one failing doesn't stop the others.
  return Promise.all(added.map(processCourse));
}

// ---------- Screens and menu ----------

const VIEWS = ["home", "calendar", "settings"];

function showView() {
  const name = location.hash.replace("#", "");
  const view = VIEWS.includes(name) ? name : "home";
  for (const v of VIEWS) $(`view-${v}`).hidden = v !== view;
  for (const a of document.querySelectorAll("#menu-list a")) {
    if (a.dataset.view === view) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  closeMenu();
  if (view === "settings") renderSettings();
  if (view === "calendar") render();
  window.scrollTo(0, 0);
}

function openMenu() {
  $("menu-list").hidden = false;
  $("menu-button").setAttribute("aria-expanded", "true");
  $("menu-list").querySelector("a")?.focus();
}

function closeMenu() {
  $("menu-list").hidden = true;
  $("menu-button").setAttribute("aria-expanded", "false");
}

$("menu-button").addEventListener("click", (ev) => {
  ev.stopPropagation();
  $("menu-list").hidden ? openMenu() : closeMenu();
});
document.addEventListener("click", (ev) => {
  if (!ev.target.closest(".menu")) closeMenu();
});
document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && !$("menu-list").hidden) {
    closeMenu();
    $("menu-button").focus();
  }
});
window.addEventListener("hashchange", showView);

// ---------- Drawing the calendar screen ----------

function renderFiles() {
  $("filelist").innerHTML = state.courses
    .map((c) => `<li>
        <span class="dot" style="--c:${c.color}"></span>
        <span>${esc(c.fileName || c.name)}</span>
        ${c.status ? `<span class="status">${esc(c.status)}</span>` : ""}
        ${c.error ? `<span class="error">${esc(c.error)}</span> <button class="small secondary" data-retry="${c.id}">Try again</button>` : ""}
      </li>`)
    .join("");
}

function renderLegend() {
  $("legend").innerHTML = state.courses
    .filter((c) => !c.error || state.events.some((e) => e.courseId === c.id))
    .map((c) => {
      const n = state.events.filter((e) => e.courseId === c.id).length;
      return `<li><input type="color" value="${c.color}" data-color="${c.id}" aria-label="Color for ${esc(c.name)}">
        <span>${esc(c.name)}</span><span class="n">${n}</span></li>`;
    })
    .join("");
}

function renderFlagged() {
  const flagged = exportBlockers(state.events);
  $("flag-count").textContent = flagged.length || "";
  $("flagged-card").classList.toggle("done", flagged.length === 0);
  $("flag-help").textContent = flagged.length
    ? "These items have a vague or doubtful date. Fix the date, confirm it, or delete the item."
    : "Nothing left to check.";
  $("flagged").innerHTML = flagged
    .map((e) => {
      const c = courseOf(e);
      const why = e.flags.map((f) => FLAG_TEXT[f]).filter(Boolean);
      return `<li style="--c:${c.color}" data-id="${e.id}">
        <div><strong>${esc(e.title)}</strong> · ${esc(c.name)}</div>
        ${e.question ? `<p class="q">${esc(e.question)}</p>` : ""}
        ${why.map((w) => `<p class="why">${esc(w)}</p>`).join("")}
        ${e.source_quote ? `<p class="src">Syllabus: "${esc(e.source_quote)}"</p>` : ""}
        <div class="fix">
          <input type="date" value="${e.date || ""}" aria-label="Date for ${esc(e.title)}">
          <input type="time" value="${e.time || ""}" aria-label="Time for ${esc(e.title)} (optional)">
          <button class="small" data-confirm="${e.id}">${e.date ? "Confirm date" : "Save date"}</button>
          <button class="small danger" data-delete="${e.id}">Delete</button>
        </div>
      </li>`;
    })
    .join("");
}

function pickMonth() {
  if (state.month) return;
  const dates = state.events.filter((e) => isRealDate(e.date)).map((e) => e.date).sort();
  if (!dates.length) return;
  const first = dates.find((d) => d >= todayStr()) || dates[0];
  state.month = first.slice(0, 7);
}

function renderCalendar() {
  if (!state.month) state.month = todayStr().slice(0, 7);
  const ws = Number(state.settings.weekStart) || 0;
  const [y, m] = state.month.split("-").map(Number);
  $("month-label").textContent = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  $("weekdays").innerHTML = names.map((_, i) => `<div>${names[(i + ws) % 7]}</div>`).join("");

  const start = new Date(Date.UTC(y, m - 1, 1));
  start.setUTCDate(1 - ((start.getUTCDay() - ws + 7) % 7));
  const today = todayStr();
  let html = "";
  for (let i = 0; i < 42; i++) {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + i);
    const ds = d.toISOString().slice(0, 10);
    if (i === 35 && d.getUTCMonth() !== m - 1) break; // skip an empty sixth week
    const items = state.events
      .filter((e) => e.date === ds)
      .sort((a, b) => (a.time || "").localeCompare(b.time || ""))
      .map((e) => {
        const c = courseOf(e);
        return `<button class="chip${e.flags.length ? " flag" : ""}" style="--c:${c.color}" data-edit="${e.id}" title="${esc(c.name)}: ${esc(e.title)}">${e.flags.length ? "! " : ""}${e.time ? `<span class="t">${fmtTime(e.time, true)}</span>` : ""}${esc(e.title)}</button>`;
      })
      .join("");
    html += `<div class="day${d.getUTCMonth() !== m - 1 ? " other" : ""}${ds === today ? " today" : ""}"><div class="num">${d.getUTCDate()}</div>${items}</div>`;
  }
  $("calendar").innerHTML = html;
}

function renderExport() {
  const blockers = exportBlockers(state.events);
  const busy = state.courses.some((c) => c.status && !c.status.startsWith("Done") && !c.restored);
  $("export").disabled = blockers.length > 0 || state.events.length === 0 || busy;
  $("export-note").classList.toggle("ready", !busy && !blockers.length);
  $("export-note").textContent = busy
    ? "Still reading syllabi..."
    : blockers.length
      ? `Answer the ${plural(blockers.length, "flagged item")} first.`
      : state.events.length
        ? `${plural(state.events.length, "event")} ready.`
        : "";
}

function render() {
  $("results").hidden = !(state.events.length > 0 || state.courses.some((c) => c.status?.startsWith("Done")));
  renderFiles();
  renderLegend();
  renderFlagged();
  renderCalendar();
  renderExport();
  $("cost").textContent = state.cost ? `· AI cost this visit: $${state.cost.toFixed(4)}` : "";
  save();
}

// ---------- Chat ----------

function addChat(kind, html, extraClass = "") {
  const li = document.createElement("li");
  li.className = `${kind} ${extraClass}`.trim();
  li.innerHTML = html;
  $("chat-log").appendChild(li);
  $("chat-log").scrollTop = $("chat-log").scrollHeight;
  return li;
}

// Quick answers come straight from the calendar, in code: no AI, nothing invented.
function quickAnswer(days) {
  const today = todayStr();
  const items = upcoming(state.events, today, days);
  const label = days === 7 ? "the next 7 days" : days === 14 ? "the next 2 weeks" : `the next ${days} days`;
  const range = `${fmtDate(today)} to ${fmtDate(addDays(today, days - 1))}`;
  const open = exportBlockers(state.events).length;
  let html = items.length
    ? `<strong>${plural(items.length, "item")} in ${label}</strong> (${range}):<ul>${items
        .map((e) => {
          const c = courseOf(e);
          return `<li><span class="dot" style="--c:${c.color}"></span>${fmtDate(e.date)}${e.time ? `, ${fmtTime(e.time)}` : ""}: ${esc(e.title)} (${esc(c.name)})${e.flags.length ? " <em>needs a date check</em>" : ""}</li>`;
        })
        .join("")}</ul>`
    : `Nothing due in ${label} (${range}).`;
  if (open) html += `\n${plural(open, "item")} still need${open === 1 ? "s" : ""} a date check in "Needs your answer", so ${open === 1 ? "it isn't" : "they aren't"} counted here.`;
  html += `<span class="src-tag">From your calendar</span>`;
  return html;
}

async function askChat(question) {
  addChat("you", esc(question));
  if (!state.events.length) {
    addChat("bot", "Your calendar is empty. Upload a syllabus first.");
    return;
  }
  const wait = addChat("bot", "Checking your calendar...", "wait");
  const events = state.events.map((e) => ({
    course: courseOf(e).name,
    title: e.title,
    type: e.type,
    date: e.date,
    time: e.time,
    flagged: exportBlockers([e]).length > 0,
  }));
  try {
    const reply = await askWorker({ mode: "chat", question, today: todayStr(), events });
    wait.className = "bot";
    wait.innerHTML = `${esc((reply.answer || "No answer came back.").replace(/\*\*|__/g, ""))}<span class="src-tag">AI answer, from your event list only. Check it against the calendar.</span>`;
  } catch (err) {
    wait.className = "bot error";
    wait.textContent = `Couldn't get an answer: ${err.message || err}`;
  }
  $("cost").textContent = state.cost ? `· AI cost this visit: $${state.cost.toFixed(4)}` : "";
}

document.querySelector(".quick").addEventListener("click", (ev) => {
  const b = ev.target.closest("button[data-quick]");
  if (!b) return;
  addChat("you", esc(b.textContent));
  addChat("bot", state.events.length ? quickAnswer(Number(b.dataset.quick)) : "Your calendar is empty. Upload a syllabus first.");
});

$("chat-form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const q = $("chat-input").value.trim();
  if (!q) return;
  $("chat-input").value = "";
  askChat(q);
});

// ---------- Settings ----------

function applyTheme() {
  document.documentElement.dataset.theme = state.settings.theme;
}

function renderSettings() {
  const f = $("settings-form");
  for (const name of ["theme", "weekStart", "clock"]) {
    for (const input of f.querySelectorAll(`input[name="${name}"]`)) input.checked = input.value === String(state.settings[name]);
  }
  f.reminder.value = String(state.settings.reminder);
  const courses = state.courses.filter((c) => !c.error || state.events.some((e) => e.courseId === c.id));
  $("classes-empty").hidden = courses.length > 0;
  $("class-settings").innerHTML = courses
    .map((c) => `<li>
        <input type="color" value="${c.color}" data-setcolor="${c.id}" aria-label="Color for ${esc(c.name)}">
        <input type="text" value="${esc(c.name)}" data-rename="${c.id}" aria-label="Name for ${esc(c.fileName || c.name)}" maxlength="80">
        <span class="n">${plural(state.events.filter((e) => e.courseId === c.id).length, "event")}</span>
        <button class="small danger" data-remove="${c.id}">Remove class</button>
      </li>`)
    .join("");
}

$("settings-form").addEventListener("change", (ev) => {
  const { name, value } = ev.target;
  if (!(name in DEFAULT_SETTINGS)) return;
  state.settings[name] = name === "weekStart" || name === "reminder" ? Number(value) : value;
  if (name === "theme") applyTheme();
  save();
});

$("class-settings").addEventListener("input", (ev) => {
  const t = ev.target;
  const c = state.courses.find((x) => x.id === Number(t.dataset.rename || t.dataset.setcolor));
  if (!c) return;
  if (t.dataset.rename) c.name = t.value.trim() || c.fileName || "Untitled class";
  if (t.dataset.setcolor) c.color = t.value;
  save();
});

$("clear-data").addEventListener("click", () => {
  if (!confirm("Clear every class, event and setting saved in this browser?")) return;
  localStorage.removeItem(STORE_KEY);
  Object.assign(state, { settings: { ...DEFAULT_SETTINGS }, courses: [], events: [], month: null, nextId: 1 });
  $("chat-log").innerHTML = "";
  applyTheme();
  renderSettings();
  render();
});

// ---------- Editing events ----------

let editing = null;

function openEditor(e) {
  editing = e;
  $("editor").returnValue = ""; // Escape keeps the old value otherwise
  const f = $("editor-form");
  $("editor-title").textContent = e ? "Edit event" : "Add event";
  $("editor-quote").textContent = e?.source_quote ? `Syllabus: "${e.source_quote}"` : "";
  $("editor-flags").textContent = e ? e.flags.map((x) => FLAG_TEXT[x]).join(" ") : "";
  $("editor-delete").hidden = !e;
  if (!state.courses.length) state.courses.push({ id: state.nextId++, name: "My events", fileName: "", color: COLORS[0], restored: true, status: null, error: null });
  f.course.innerHTML = state.courses.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join("");
  f.title.value = e?.title || "";
  f.course.value = e?.courseId || state.courses[0].id;
  f.date.value = e?.date || "";
  f.time.value = e?.time || "";
  f.type.value = e?.type || "homework";
  $("editor").showModal();
}

$("editor").addEventListener("close", () => {
  const action = $("editor").returnValue;
  const f = $("editor-form");
  if (action === "delete" && editing) {
    state.events = state.events.filter((x) => x !== editing);
  } else if (action === "save" && isRealDate(f.date.value)) {
    const values = { title: f.title.value.trim() || "Untitled", courseId: Number(f.course.value), date: f.date.value, time: f.time.value || null, type: f.type.value };
    if (editing) Object.assign(editing, values, { flags: [] }); // the student has now checked it
    else state.events.push({ ...values, id: state.nextId++, source_quote: "", question: null, flags: [] });
    state.month = values.date.slice(0, 7);
  }
  editing = null;
  render();
});

// ---------- Wiring the calendar screen ----------

$("files").addEventListener("change", (ev) => {
  addFiles(ev.target.files);
  ev.target.value = "";
});
const drop = $("drop");
drop.addEventListener("dragover", (ev) => { ev.preventDefault(); drop.classList.add("over"); });
drop.addEventListener("dragleave", () => drop.classList.remove("over"));
drop.addEventListener("drop", (ev) => {
  ev.preventDefault();
  drop.classList.remove("over");
  addFiles(ev.dataTransfer.files);
});

document.addEventListener("click", (ev) => {
  const t = ev.target.closest("button");
  if (!t) return;
  if (t.dataset.retry) processCourse(state.courses.find((c) => c.id === Number(t.dataset.retry)));
  if (t.dataset.edit) openEditor(state.events.find((e) => e.id === Number(t.dataset.edit)));
  if (t.dataset.delete) {
    state.events = state.events.filter((e) => e.id !== Number(t.dataset.delete));
    render();
  }
  if (t.dataset.remove) {
    const id = Number(t.dataset.remove);
    const c = state.courses.find((x) => x.id === id);
    if (!c || !confirm(`Remove ${c.name} and all its events?`)) return;
    state.courses = state.courses.filter((x) => x.id !== id);
    state.events = state.events.filter((e) => e.courseId !== id);
    save();
    renderSettings();
  }
  if (t.dataset.confirm) {
    const e = state.events.find((x) => x.id === Number(t.dataset.confirm));
    const [dateIn, timeIn] = t.parentElement.querySelectorAll("input");
    if (!isRealDate(dateIn.value)) {
      dateIn.focus();
      dateIn.reportValidity?.();
      return;
    }
    Object.assign(e, { date: dateIn.value, time: timeIn.value || null, flags: [] });
    state.month = e.date.slice(0, 7);
    render();
  }
});

$("legend").addEventListener("input", (ev) => {
  const c = state.courses.find((x) => x.id === Number(ev.target.dataset.color));
  if (c) {
    c.color = ev.target.value;
    renderCalendar();
    renderFlagged();
    renderFiles();
    save();
  }
});

function shiftMonth(n) {
  const [y, m] = state.month.split("-").map(Number);
  state.month = new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
  renderCalendar();
}
$("prev").addEventListener("click", () => shiftMonth(-1));
$("next").addEventListener("click", () => shiftMonth(1));
$("today").addEventListener("click", () => {
  state.month = todayStr().slice(0, 7);
  renderCalendar();
});
$("add").addEventListener("click", () => openEditor(null));

$("export").addEventListener("click", () => {
  if (exportBlockers(state.events).length) return;
  const events = [...state.events]
    .sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")))
    .map((e) => ({ ...e, course: courseOf(e).name }));
  const blob = new Blob([buildICS(events, new Date(), { reminderMinutes: state.settings.reminder })], { type: "text/calendar" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "due-diligence-calendar.ics";
  a.click();
  URL.revokeObjectURL(a.href);
});

// ---------- Start ----------

load();
applyTheme();
pickMonth();
showView();
