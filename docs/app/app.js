// Due Diligence: the page. Reads syllabi, asks the Worker for dates, checks them,
// draws the calendar, and builds the calendar file once every flag is resolved.
import * as pdfjsLib from "./vendor/pdf.min.js";
import { checkEvents, mergeReads, exportBlockers, buildICS, isRealDate, FLAG_TEXT } from "./checks.js";

// The Worker's address is not secret. The OpenRouter key lives only in Cloudflare.
const WORKER_URL = "https://due-diligence.venuk7349.workers.dev/";
const MAX_CHARS = 60000; // same limit as the Worker
const COLORS = ["#2f5bea", "#d9480f", "#2b8a3e", "#ae3ec9", "#c2255c", "#0b7285", "#e67700", "#5f3dc4"];

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL("./vendor/pdf.worker.min.js", import.meta.url).href;

const state = { courses: [], events: [], month: null, nextId: 1, cost: 0 };
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ---------- Reading files ----------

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

async function askWorker(text) {
  const res = await fetch(WORKER_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ? `${data.error}${data.detail ? ` (${data.detail})` : ""}` : `The AI service answered ${res.status}.`);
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
    const reads = await Promise.allSettled([askWorker(course.text), askWorker(course.text)]);
    const ok = reads.filter((r) => r.status === "fulfilled").map((r) => r.value);
    if (!ok.length) throw reads[0].reason;
    for (const r of ok) if (typeof r.cost_usd === "number") state.cost += r.cost_usd;
    if (ok[0].course) course.name = ok[0].course;
    // With only one good read, every item is marked as found once, so the student checks it.
    const combined = mergeReads(ok[0].events, ok.length > 1 ? ok[1].events : []);
    state.events = state.events.filter((e) => e.courseId !== course.id); // a retry replaces old results
    for (const e of checkEvents(combined, course.text)) {
      state.events.push({ ...e, id: state.nextId++, courseId: course.id });
    }
    const n = state.events.filter((e) => e.courseId === course.id).length;
    course.status = `Done: ${n} item${n === 1 ? "" : "s"} found.`;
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
    const course = {
      id: state.nextId++,
      file,
      name: file.name.replace(/\.(pdf|docx)$/i, ""),
      color: COLORS[state.courses.length % COLORS.length],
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

// ---------- Drawing ----------

function courseOf(e) {
  return state.courses.find((c) => c.id === e.courseId) || { name: "Other", color: "#5d6576" };
}

function renderFiles() {
  $("filelist").innerHTML = state.courses
    .map((c) => `<li style="--c:${c.color}">
        <span>${esc(c.file.name)}</span>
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
  const flagged = state.events.filter((e) => e.flags.length || !isRealDate(e.date));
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
  const today = new Date().toISOString().slice(0, 10);
  const first = dates.find((d) => d >= today) || dates[0];
  state.month = first.slice(0, 7);
}

function renderCalendar() {
  if (!state.month) state.month = new Date().toISOString().slice(0, 7);
  const [y, m] = state.month.split("-").map(Number);
  $("month-label").textContent = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
  $("weekdays").innerHTML = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => `<div>${d}</div>`).join("");

  const start = new Date(Date.UTC(y, m - 1, 1));
  start.setUTCDate(1 - start.getUTCDay());
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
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
        return `<button class="chip${e.flags.length ? " flag" : ""}" style="--c:${c.color}" data-edit="${e.id}" title="${esc(c.name)}: ${esc(e.title)}">${e.flags.length ? "! " : ""}${e.time ? `<span class="t">${e.time}</span>` : ""}${esc(e.title)}</button>`;
      })
      .join("");
    html += `<div class="day${d.getUTCMonth() !== m - 1 ? " other" : ""}${ds === todayStr ? " today" : ""}"><div class="num">${d.getUTCDate()}</div>${items}</div>`;
  }
  $("calendar").innerHTML = html;
}

function renderExport() {
  const blockers = exportBlockers(state.events);
  const busy = state.courses.some((c) => c.status && !c.status.startsWith("Done"));
  const btn = $("export");
  btn.disabled = blockers.length > 0 || state.events.length === 0 || busy;
  $("export-note").textContent = busy
    ? "Still reading syllabi..."
    : blockers.length
      ? `Answer the ${blockers.length} flagged item${blockers.length === 1 ? "" : "s"} first.`
      : state.events.length
        ? `${state.events.length} events ready.`
        : "";
}

function render() {
  const any = state.courses.some((c) => c.status?.startsWith("Done")) || state.events.length > 0;
  $("results").hidden = !any;
  renderFiles();
  renderLegend();
  renderFlagged();
  renderCalendar();
  renderExport();
  $("cost").textContent = state.cost ? `AI cost this visit: $${state.cost.toFixed(4)}` : "";
}

// ---------- Editing ----------

let editing = null;

function openEditor(e) {
  editing = e;
  $("editor").returnValue = ""; // Escape keeps the old value otherwise
  const f = $("editor-form");
  $("editor-title").textContent = e ? "Edit event" : "Add event";
  $("editor-quote").textContent = e?.source_quote ? `Syllabus: "${e.source_quote}"` : "";
  $("editor-flags").textContent = e ? e.flags.map((x) => FLAG_TEXT[x]).join(" ") : "";
  $("editor-delete").hidden = !e;
  f.course.innerHTML = state.courses.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join("");
  f.title.value = e?.title || "";
  f.course.value = e?.courseId || state.courses[0]?.id || "";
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

// ---------- Wiring ----------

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
  }
});

function shiftMonth(n) {
  const [y, m] = state.month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  state.month = d.toISOString().slice(0, 7);
  renderCalendar();
}
$("prev").addEventListener("click", () => shiftMonth(-1));
$("next").addEventListener("click", () => shiftMonth(1));
$("add").addEventListener("click", () => openEditor(null));

$("export").addEventListener("click", () => {
  if (exportBlockers(state.events).length) return;
  const events = [...state.events]
    .sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")))
    .map((e) => ({ ...e, course: courseOf(e).name }));
  const blob = new Blob([buildICS(events)], { type: "text/calendar" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "due-diligence-calendar.ics";
  a.click();
  URL.revokeObjectURL(a.href);
});

render();
