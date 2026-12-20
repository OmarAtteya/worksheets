{
const $ = (i) => document.getElementById(i);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const KEY = "nmg-worksheets-v1";
const PEN = "#1f3a93";

// ---------- field definitions ----------
const OT_COLS = [
  { k: "date", t: "Date", type: "date" },
  { k: "day", t: "Day (fills in from the date)" },
  { k: "place", t: "Place", w: 1 },
  { k: "from", t: "From", type: "time" },
  { k: "to", t: "To", type: "time" },
  { k: "hours", t: "Hours", mode: "decimal" },
];
const TR_COLS = [
  { k: "date", t: "Date", type: "date" },
  { k: "gov", t: "Governorate" },
  { k: "place", t: "Place", w: 1 },
  { k: "note", t: "Note" },
];
const blankOT = () => ({ name: "", rows: [{}] });
const blankTR = () => ({ name: "", dept: "", showTotal: false, rows: [newTrRow()] });
// travel expenses: each line holds several expenses (type + amount + receipt photos)
const EXP_TYPES = ["Tickets", "Uber", "Taxi", "Bus", "Train", "Fuel", "Food", "Hotel", "Other"];
function newTrRow() { return { exp: [{ t: "Tickets", a: "", pics: [] }] }; }
function normTr(r) {
  if (!r.exp) { r.exp = [{ t: "Tickets", a: r.cost || "", pics: r.pics || [] }]; delete r.cost; delete r.pics; }
  return r;
}
const rowPics = (r) => (r.exp || []).flatMap((e) => e.pics || []).concat(r.pics || []);
const costStr = (r) => (r.exp || []).map((e) => String(e.a || "").trim()).filter(Boolean).join(" + ");

let S = { tab: "ot", ot: blankOT(), tr: blankTR(), cur: { ot: null, tr: null } };

// ---------- saved sheets (this device only) ----------
const SKEY = "nmg-saved-v1";
let SAVED = [];
try { SAVED = JSON.parse(localStorage.getItem(SKEY) || "[]"); } catch (e) {}
const storeSaved = () => { try { localStorage.setItem(SKEY, JSON.stringify(SAVED)); return true; } catch (e) { say("Your phone storage is full. Delete some old sheets."); return false; } };
const clone = (o) => JSON.parse(JSON.stringify(o));
const curSaved = () => SAVED.find((x) => x.id === S.cur[S.tab]);
// month of the sheet: the company month runs from the 21st to the 20th,
// so a date on/after the 21st belongs to the next month (21 Nov – 20 Dec = December).
// Uses the sheet's latest date, or today if no dates yet.
const sheetMonth = () => {
  const d = S[S.tab].rows.map((r) => r.date).filter(Boolean).sort().pop();
  const m = d ? new Date(d + "T12:00") : new Date();
  if (m.getDate() >= 21) m.setDate(1), m.setMonth(m.getMonth() + 1);
  return `${["January","February","March","April","May","June","July","August","September","October","November","December"][m.getMonth()]} ${m.getFullYear()}`;
};
const defTitle = () => `${S.tab === "ot" ? "Overtime" : "Travel"} ${sheetMonth()}`;
function autosave() {
  const x = curSaved(); if (!x) return;
  x.data = clone(S[S.tab]); x.updated = Date.now(); storeSaved();
}
function saveAs(title) {
  const x = { id: "s" + Date.now().toString(36), kind: S.tab, title: title.trim() || defTitle(), data: clone(S[S.tab]), updated: Date.now() };
  SAVED.unshift(x); S.cur[S.tab] = x.id;
  if (!storeSaved()) { SAVED.shift(); S.cur[S.tab] = null; return; }
  save(); renderForm(); say(`Saved as "${x.title}". From now on, every change saves automatically.`);
}
function openSaved(id) {
  const x = SAVED.find((y) => y.id === id); if (!x) return;
  S.tab = x.kind; S[x.kind] = clone(x.data); if (x.kind === "tr") S.tr.rows.forEach(normTr); S.cur[x.kind] = x.id;
  showList = false; renderForm(); changed(); loadPics(); window.scrollTo(0, 0);
}
function deleteSaved(id) {
  const i = SAVED.findIndex((y) => y.id === id); if (i < 0) return;
  const [x] = SAVED.splice(i, 1); storeSaved();
  if (S.cur[x.kind] === id) S.cur[x.kind] = null;
  gcPics((x.data.rows || []).flatMap(rowPics));
  save(); renderForm();
}
// remove photos nobody uses any more
function gcPics(ids) {
  const used = new Set([...S.tr.rows, ...SAVED.flatMap((x) => x.data.rows || [])].flatMap(rowPics));
  ids.forEach((id) => { if (!used.has(id)) { dbDel(id); delete IMG[id]; } });
}
let showList = false, naming = false, delArm = null;
const fmtWhen = (t) => { const d = new Date(t); return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`; };
function savedHTML() {
  const x = curSaved(), mine = SAVED;
  let h = `<div class="sv"><div class="svh"><div><small>Current sheet</small><b>${x ? esc(x.title) : "New sheet (not saved)"}</b></div>`;
  h += `<div class="svb">${x ? "" : `<button id="sv-save" class="pri">Save</button>`}<button id="sv-list">My sheets (${mine.length})</button></div></div>`;
  if (naming) h += `<form id="sv-form" class="svn"><label for="sv-name">Sheet name</label><div><input dir="auto" id="sv-name" value="${esc(defTitle())}"><button class="pri">Save</button><button type="button" id="sv-cancel">Cancel</button></div></form>`;
  if (showList) h += mine.length ? `<ul class="svl">${mine.map((y) => `<li><button data-open="${y.id}" class="op"><b>${esc(y.title)}</b><small>${y.kind === "ot" ? "Overtime" : "Travel"} · last edited ${fmtWhen(y.updated)}</small></button><button data-rm="${y.id}" class="rm">${delArm === y.id ? "Sure?" : "Delete"}</button></li>`).join("")}</ul>` : `<p class="svl">No saved sheets yet.</p>`;
  return h + `</div>`;
}

// ---------- helpers ----------
const fmtDate = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ""); return m ? `${m[3]}/${m[2]}/${m[1]}` : (v || ""); };
const dayOf = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ""); return m ? DAYS[new Date(+m[1], m[2] - 1, +m[3]).getDay()] : ""; };
const fmtTime = (v) => (v || "").replace(/^0(\d)/, "$1");
const mins = (v) => { const m = /^(\d{1,2}):(\d{2})/.exec(v || ""); return m ? m[1] * 60 + +m[2] : null; };
function hoursBetween(a, b) {
  const x = mins(a), y = mins(b);
  if (x == null || y == null) return "";
  let d = y - x; if (d <= 0) d += 1440;
  return String(Math.round((d / 60) * 100) / 100);
}
const toLatin = (s) => String(s || "").replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/٫/g, ".");
const sumNums = (s) => (toLatin(s).match(/\d+(?:\.\d+)?/g) || []).reduce((a, n) => a + parseFloat(n), 0);
const nice = (n) => (n ? String(Math.round(n * 100) / 100) : "");
const otTotal = () => nice(S.ot.rows.reduce((a, r) => a + (parseFloat(toLatin(r.hours)) || 0), 0));
const trPrintTotal = () => (S.tr.showTotal ? trTotal() : "");
const trTotal = () => nice(S.tr.rows.reduce((a, r) => a + (r.exp || []).reduce((b, e) => b + sumNums(e.a), 0), 0));

// rows as they appear on paper
const filled = (r) => Object.entries(r).some(([k, v]) => k !== "pics" && k !== "exp" && v) || !!costStr(r);
const otPaper = () => S.ot.rows.filter(filled).map((r) => [fmtDate(r.date), r.day || "", r.place || "", fmtTime(r.from), fmtTime(r.to), r.hours || ""]);
const trPaper = () => S.tr.rows.filter(filled).map((r) => [fmtDate(r.date), r.place || "", r.gov || "", costStr(r), r.note || ""]);

// ---------- persistence ----------
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  autosave();
}
function load(d) {
  let src = d && d.ot ? d : null;
  if (!src) try { src = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) {}
  if (src && src.ot && src.tr) S = { tab: src.tab === "tr" ? "tr" : "ot", ot: src.ot, tr: src.tr, cur: src.cur || { ot: null, tr: null }, company: src.company };
  for (const k of ["ot", "tr"]) if (S.cur[k] && !SAVED.some((x) => x.id === S.cur[k])) S.cur[k] = null;
  if (!S.ot.rows.length) S.ot.rows = [{}];
  if (!S.tr.rows.length) S.tr.rows = [newTrRow()];
  S.tr.rows.forEach(normTr);
  SAVED.forEach((x) => x.kind === "tr" && (x.data.rows || []).forEach(normTr));
}

// ---------- ticket photos (kept in IndexedDB on this device) ----------
const IMG = {};
let dbp = null;
const db = () => dbp || (dbp = new Promise((ok, no) => { const r = indexedDB.open("nmg-tickets", 1); r.onupgradeneeded = () => r.result.createObjectStore("pics"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
const dbPut = (id, v) => db().then((d) => d.transaction("pics", "readwrite").objectStore("pics").put(v, id)).catch(() => {});
const dbDel = (id) => db().then((d) => d.transaction("pics", "readwrite").objectStore("pics").delete(id)).catch(() => {});
const dbGet = (id) => db().then((d) => new Promise((ok) => { const r = d.transaction("pics").objectStore("pics").get(id); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); })).catch(() => null);
const imgEl = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
function dataBytes(src) { const b = atob(src.split(",")[1]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const i = await imgEl(url), k = Math.min(1, 2400 / Math.max(i.naturalWidth, i.naturalHeight));
    const c = document.createElement("canvas"); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k);
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height);
    return { src: c.toDataURL("image/jpeg", 0.9), w: c.width, h: c.height };
  } finally { URL.revokeObjectURL(url); }
}
async function addPics(i, k, files) {
  const r = S.tr.rows[i]?.exp?.[k]; if (!r || !files?.length) return;
  say("Adding photos…");
  for (const f of files) {
    try {
      const v = await shrink(f), id = "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      v.el = await imgEl(v.src); IMG[id] = v; (r.pics ||= []).push(id);
      dbPut(id, { src: v.src, w: v.w, h: v.h });
    } catch (e) { say("One photo could not be opened."); }
  }
  say(""); renderForm(); changed();
}
async function loadPics() {
  const ids = S.tr.rows.flatMap(rowPics).filter((id) => !IMG[id]);
  for (const id of ids) { const v = await dbGet(id); if (v) { v.el = await imgEl(v.src).catch(() => null); IMG[id] = v; } }
  S.tr.rows.forEach((r) => (r.exp || []).forEach((e) => { if (e.pics) e.pics = e.pics.filter((id) => IMG[id]); }));
  renderForm(); draw();
}
const expHTML = (r, i) => `<div class="w exps"><div class="exh">Expenses</div>${(r.exp || []).map((e, k) => `<div class="ex">
<div class="exr"><select aria-label="Expense type" data-ex="${i}:${k}" data-ek="t">${EXP_TYPES.map((t) => `<option${t === e.t ? " selected" : ""}>${t}</option>`).join("")}</select>
${e.t === "Other" ? `<input dir="auto" aria-label="What was it?" placeholder="What was it?" data-ex="${i}:${k}" data-ek="o" value="${esc(e.o)}">` : ""}
<input id="r${i}-a${k}" aria-label="Amount" placeholder="Amount" inputmode="decimal" data-ex="${i}:${k}" data-ek="a" value="${esc(e.a)}">
<button class="x" data-rmex="${i}:${k}" aria-label="Remove expense">×</button></div>
<div class="pics">${(e.pics || []).filter((id) => IMG[id]).map((id, j) => `<span class="th"><img src="${IMG[id].src}" alt="Receipt ${j + 1}"><button data-rmpic="${i}:${k}:${j}" aria-label="Remove photo">×</button></span>`).join("")}<label class="up">+ Photo<input type="file" accept="image/*" multiple data-pics="${i}:${k}" hidden></label></div></div>`).join("")}<button class="addex" data-addex="${i}">+ Add expense</button></div>`;

// ---------- form ----------
function renderForm() {
  const ot = S.tab === "ot", D = ot ? S.ot : S.tr, cols = ot ? OT_COLS : TR_COLS;
  $("t-ot").setAttribute("aria-selected", ot);
  $("t-tr").setAttribute("aria-selected", !ot);
  let h = savedHTML() + `<div class="top"><div><label for="f-name">Name</label><input dir="auto" id="f-name" data-top="name" value="${esc(D.name)}" autocomplete="name"></div>`;
  if (!ot) h += `<div><label for="f-dept">Department</label><input dir="auto" id="f-dept" data-top="dept" value="${esc(D.dept)}"></div>`;
  h += `</div>`;
  h += D.rows.map((r, i) => `<div class="row"><div class="rh"><span data-n="${i + 1}">Line</span><button data-del="${i}" aria-label="Delete line ${i + 1}">Delete</button></div>` +
    cols.map((c) => `<div${c.w ? ' class="w"' : ""}><label for="r${i}-${c.k}">${c.t}</label><input dir="auto" id="r${i}-${c.k}" data-i="${i}" data-k="${c.k}" type="${c.type || "text"}"${c.mode ? ` inputmode="${c.mode}"` : ""}${c.ph ? ` placeholder="${esc(c.ph)}"` : ""} value="${esc(r[c.k])}"></div>`).join("") +
    (ot ? "" : expHTML(r, i)) + `</div>`).join("");
  h += `<button class="add" id="add">+ Add line</button>`;
  h += `<div class="sum"><span>${ot ? "Total hours" : "Total expenses"}</span><b id="total"></b></div>`;
  if (!ot) h += `<label class="chk"><input type="checkbox" id="f-showtotal"${D.showTotal ? " checked" : ""}> Print the expenses total in the Total box (leave it off if you will finish it by hand)</label>`;
  $("form").innerHTML = h;
  updateTotal();
}
const updateTotal = () => { $("total").textContent = (S.tab === "ot" ? otTotal() : trTotal()) || "0"; };

$("form").addEventListener("input", (e) => {
  const el = e.target, D = S.tab === "ot" ? S.ot : S.tr;
  if (el.id === "f-showtotal") D.showTotal = el.checked;
  else if (el.dataset.pics != null) return;
  else if (el.dataset.ex) {
    const [i, k] = el.dataset.ex.split(":").map(Number), x = D.rows[i].exp[k];
    x[el.dataset.ek] = el.value;
    if (el.dataset.ek === "t") { renderForm(); }
  }
  else if (el.dataset.top) D[el.dataset.top] = el.value;
  else if (el.dataset.k) {
    const i = +el.dataset.i, r = D.rows[i], k = el.dataset.k;
    r[k] = el.value;
    if (S.tab === "ot") {
      if (k === "date") { r.day = dayOf(r.date) || r.day; const d = $(`r${i}-day`); if (d) d.value = r.day || ""; }
      if (k === "from" || k === "to") { const hrs = hoursBetween(r.from, r.to); if (hrs) { r.hours = hrs; $(`r${i}-hours`).value = hrs; } }
    }
  }
  updateTotal(); changed();
});
$("form").addEventListener("change", (e) => {
  const el = e.target;
  if (el.dataset.pics != null) { const f = [...el.files]; el.value = ""; const [i, k] = el.dataset.pics.split(":").map(Number); addPics(i, k, f); }
});
$("form").addEventListener("submit", (e) => {
  e.preventDefault();
  if (e.target.id === "sv-form") { naming = false; saveAs($("sv-name").value); }
});
$("form").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (b?.id === "sv-save") { naming = true; showList = false; renderForm(); $("sv-name").focus(); $("sv-name").select(); return; }
  if (b?.id === "sv-cancel") { naming = false; renderForm(); return; }
  if (b?.id === "sv-list") { showList = !showList; naming = false; delArm = null; renderForm(); return; }
  if (b?.dataset.open) { openSaved(b.dataset.open); return; }
  if (b?.dataset.rm) {
    if (delArm !== b.dataset.rm) { delArm = b.dataset.rm; renderForm(); return; }
    delArm = null; deleteSaved(b.dataset.rm); return;
  }
  const D = S.tab === "ot" ? S.ot : S.tr;
  if (e.target.id === "add") {
    D.rows.push(S.tab === "tr" ? newTrRow() : {}); renderForm(); changed();
    const n = D.rows.length - 1; $(`r${n}-date`)?.focus();
  } else if (e.target.dataset.rmpic) {
    const [i, k, j] = e.target.dataset.rmpic.split(":").map(Number), x = D.rows[i].exp[k];
    const [id] = x.pics.splice(j, 1); gcPics([id]);
    renderForm(); changed();
  } else if (e.target.dataset.addex != null) {
    const r = D.rows[+e.target.dataset.addex]; r.exp.push({ t: "Uber", a: "", pics: [] });
    renderForm(); changed(); $(`r${e.target.dataset.addex}-a${r.exp.length - 1}`)?.focus();
  } else if (e.target.dataset.rmex) {
    const [i, k] = e.target.dataset.rmex.split(":").map(Number), r = D.rows[i];
    const [gone] = r.exp.splice(k, 1); gcPics(gone.pics || []);
    if (!r.exp.length) r.exp.push({ t: "Tickets", a: "", pics: [] });
    renderForm(); changed();
  } else if (e.target.dataset.del != null) {
    const [gone] = D.rows.splice(+e.target.dataset.del, 1);
    gcPics(rowPics(gone));
    if (!D.rows.length) D.rows.push(S.tab === "tr" ? newTrRow() : {});
    renderForm(); changed();
  }
});
if (window.claude) $("install").hidden = true;
$("help-btn").onclick = () => { const p = $("help"), o = p.hidden; p.hidden = !o; $("help-btn").setAttribute("aria-expanded", o); };
$("t-ot").onclick = () => { S.tab = "ot"; naming = false; renderForm(); changed(); };
$("t-tr").onclick = () => { S.tab = "tr"; naming = false; renderForm(); changed(); };

let armed = 0;
$("clear").onclick = () => {
  if (!armed) { armed = 1; $("clear").textContent = "Sure? Clear"; setTimeout(() => { armed = 0; $("clear").textContent = "New sheet"; }, 4000); return; }
  armed = 0; $("clear").textContent = "New sheet";
  const keepName = S.tab === "ot" ? S.ot.name : S.tr.name;
  if (S.tab === "ot") S.ot = { ...blankOT(), name: keepName };
  else { const old = S.tr.rows.flatMap(rowPics); S.tr = { ...blankTR(), name: keepName, dept: S.tr.dept }; gcPics(old); }
  S.cur[S.tab] = null;
  renderForm(); changed(); say("Started a new sheet. Your saved sheets are in \"My sheets\".");
};

// ---------- paper drawing (canvas = preview = PDF) ----------
const PW = 794, PH = 1123, M = 48, CW = PW - 2 * M;
const FONT = 'Arimo, Arial, "Noto Sans Arabic", sans-serif';
const CO = { nmg: { name: "NMG", src: "logo-nmg.png" }, stream: { name: "STREAM", src: "logo-stream.png" } };
const LOGOS = {};
for (const k in CO) { const i = new Image(); i.onload = () => draw(); i.src = CO[k].src; LOGOS[k] = i; }
const co = () => (CO[S.company] ? S.company : "nmg");
function renderCompany() {
  $("brand-logo").src = CO[co()].src; $("brand-logo").alt = CO[co()].name;
  document.querySelectorAll("[data-co]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.co === co()));
}
document.querySelectorAll("[data-co]").forEach((b) => b.onclick = () => { S.company = b.dataset.co; renderCompany(); changed(); });
const isAr = (t) => /[\u0600-\u06FF]/.test(t);

function txt(ctx, t, x, y, o = {}) {
  t = String(t ?? ""); if (!t) return;
  let size = o.size || 15;
  const font = (s) => `${o.bold ? "700 " : ""}${s}px ${FONT}`;
  ctx.font = font(size);
  if (o.max) while (size > 9 && ctx.measureText(t).width > o.max) ctx.font = font(--size);
  ctx.fillStyle = o.color || "#000";
  ctx.textAlign = o.align || "center";
  ctx.textBaseline = "middle";
  ctx.direction = isAr(t) ? "rtl" : "ltr";
  ctx.fillText(t, x, y);
  return ctx.measureText(t).width;
}
function dots(ctx, x1, x2, y) {
  ctx.fillStyle = "#000";
  for (let x = Math.min(x1, x2); x < Math.max(x1, x2); x += 4) ctx.fillRect(x, y, 1.3, 1.3);
}
function field(ctx, label, value, y) {
  const R = PW - M;
  ctx.font = `700 17px ${FONT}`;
  const lw = ctx.measureText(label + ":").width;
  txt(ctx, label + ":", R, y, { size: 17, bold: true, align: "right" });
  const end = R - lw - 6, start = R - 420;
  dots(ctx, start, end, y + 8);
  if (value) txt(ctx, value, end - 4, y - 6, { size: 18, align: "right", color: PEN, max: end - start - 8 });
}
// columns given in reading (right-to-left) order; returns x of each column's right edge
function colX(widths) {
  const tot = widths.reduce((a, b) => a + b, 0), out = [];
  let x = PW - M;
  for (const w of widths) { const px = (w / tot) * CW; out.push([x - px, px]); x -= px; }
  return out;
}
function box(ctx, x, y, w, h, fill) {
  if (fill) { ctx.fillStyle = "#f2f2f2"; ctx.fillRect(x, y, w, h); }
  ctx.strokeStyle = "#000"; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w, h);
}
function head(ctx, title) {
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, PW, PH);
  const lg = LOGOS[co()];
  if (lg?.complete && lg.naturalWidth) { const sc = Math.min(300 / lg.naturalWidth, 84 / lg.naturalHeight); ctx.drawImage(lg, M, 32 + (84 - lg.naturalHeight * sc) / 2, lg.naturalWidth * sc, lg.naturalHeight * sc); }
  const w = txt(ctx, title, PW / 2, 160, { size: 24, bold: true });
  ctx.fillStyle = "#000"; ctx.fillRect(PW / 2 - w / 2, 175, w, 1.6);
}
function signature(ctx, y) {
  txt(ctx, "توقيع المدير", M, y, { size: 17, bold: true, align: "left" });
  dots(ctx, M, M + 150, y + 40);
}

function drawOT(ctx) {
  head(ctx, "Overtime Worksheet");
  field(ctx, "الاسم", S.ot.name, 228);
  const cols = colX([1900, 1400, 2966, 1300, 1300, 1600]);
  const rows = otPaper(), n = Math.max(15, rows.length);
  const rh = Math.min(27, (PH - 300 - 160 - 52) / (n + 1));
  let y = 272; const hh = 26;
  const span = (a, b) => [cols[b][0], cols[a][0] + cols[a][1] - cols[b][0]];
  [[0, "التاريخ"], [1, "اليوم"], [2, "المكان"]].forEach(([i, t]) => { box(ctx, cols[i][0], y, cols[i][1], hh * 2, 1); txt(ctx, t, cols[i][0] + cols[i][1] / 2, y + hh, { bold: true }); });
  const [tx, tw] = span(3, 4); box(ctx, tx, y, tw, hh, 1); txt(ctx, "الوقت", tx + tw / 2, y + hh / 2, { bold: true });
  box(ctx, cols[3][0], y + hh, cols[3][1], hh, 1); txt(ctx, "من", cols[3][0] + cols[3][1] / 2, y + hh * 1.5, { bold: true });
  box(ctx, cols[4][0], y + hh, cols[4][1], hh, 1); txt(ctx, "إلى", cols[4][0] + cols[4][1] / 2, y + hh * 1.5, { bold: true });
  box(ctx, cols[5][0], y, cols[5][1], hh * 2, 1);
  txt(ctx, "المدة", cols[5][0] + cols[5][1] / 2, y + hh * 0.6, { bold: true });
  txt(ctx, "عدد الساعات", cols[5][0] + cols[5][1] / 2, y + hh * 1.4, { bold: true, max: cols[5][1] - 6 });
  y += hh * 2;
  for (let r = 0; r < n; r++, y += rh) cols.forEach(([x, w], j) => { box(ctx, x, y, w, rh); txt(ctx, rows[r]?.[j], x + w / 2, y + rh / 2, { color: PEN, max: w - 8 }); });
  const [sx, sw] = span(0, 4);
  box(ctx, sx, y, sw, rh, 1); txt(ctx, "إجمالي الساعات", sx + sw / 2, y + rh / 2, { bold: true });
  box(ctx, cols[5][0], y, cols[5][1], rh); txt(ctx, otTotal(), cols[5][0] + cols[5][1] / 2, y + rh / 2, { color: PEN, bold: true });
  signature(ctx, y + rh + 52);
}

// Costs: printed only in the right ~55% of the cell so the left part stays empty for a handwritten amount.
// Long lists wrap onto two lines instead of getting tiny.
function costCell(ctx, t, x, y, w, rh) {
  if (!t) return;
  const max = w * 0.55, R = x + w - 8;
  ctx.font = `13px ${FONT}`;
  if (ctx.measureText(t).width <= max) return txt(ctx, t, R, y + rh / 2, { color: PEN, max, align: "right" });
  const parts = t.split(" + "), half = Math.ceil(parts.length / 2);
  const l1 = parts.slice(0, half).join(" + ") + " +", l2 = parts.slice(half).join(" + ");
  txt(ctx, l1, R, y + rh * 0.3, { color: PEN, max, size: 12, align: "right" });
  txt(ctx, l2, R, y + rh * 0.72, { color: PEN, max, size: 12, align: "right" });
}
function drawTR(ctx) {
  head(ctx, "Travel Worksheet");
  field(ctx, "الاسم", S.tr.name, 222);
  field(ctx, "الإدارة", S.tr.dept, 260);
  const cols = colX([1800, 2600, 1866, 2600, 1600]); // wide Costs column: right part printed, left part kept empty for handwriting
  const rows = trPaper(), n = Math.max(18, rows.length);
  const rh = Math.min(27, (PH - 345 - 120 - 48) / (n + 1));
  let y = 300; const hh = 46;
  [["Date", "التاريخ"], ["The Place", "المكان"], ["Governorate", "المحافظة"], ["Costs", "التكاليف"], ["Note", "ملحوظة"]].forEach(([en, ar], i) => {
    const [x, w] = cols[i]; box(ctx, x, y, w, hh, 1);
    txt(ctx, en, x + w / 2, y + 14, { bold: true }); txt(ctx, ar, x + w / 2, y + 32, { bold: true, size: 14 });
  });
  y += hh;
  for (let r = 0; r < n; r++, y += rh) cols.forEach(([x, w], j) => { box(ctx, x, y, w, rh); if (j === 3) costCell(ctx, rows[r]?.[j], x, y, w, rh); else txt(ctx, rows[r]?.[j], x + w / 2, y + rh / 2, { color: PEN, max: w - 12 }); });
  const sx = cols[2][0], sw = cols[0][0] + cols[0][1] - sx;
  box(ctx, sx, y, sw, rh, 1); txt(ctx, "Total  الإجمالي", sx + sw / 2, y + rh / 2, { bold: true });
  box(ctx, cols[3][0], y, cols[3][1], rh); txt(ctx, trPrintTotal(), cols[3][0] + cols[3][1] - 8, y + rh / 2, { color: PEN, bold: true, align: "right", max: cols[3][1] * 0.55 });
  box(ctx, cols[4][0], y, cols[4][1], rh);
  signature(ctx, y + rh + 52);
}

// ---------- ticket photo pages ----------
function tickets() {
  const out = [];
  S.tr.rows.forEach((r) => (r.exp || []).forEach((e) => (e.pics || []).forEach((id) => IMG[id] && out.push({ img: IMG[id], date: fmtDate(r.date), place: [r.place, r.gov].filter(Boolean).join(" - "), amount: [e.a, e.t === "Other" ? e.o : e.t].filter(Boolean).join(" ") }))));
  return out;
}
const PER = 1;
const pageCount = () => (S.tab === "tr" ? 1 + Math.ceil(tickets().length / PER) : 1);
function drawTickets(ctx, page) {
  // photo filling the page, with a one-line caption under it: which trip and the date
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, PW, PH);
  const t = tickets()[page - 1]; if (!t?.img.el) return;
  const capH = 40, sc = Math.min(CW / t.img.w, (PH - 2 * M - capH) / t.img.h), dw = t.img.w * sc, dh = t.img.h * sc;
  const top = M + (PH - 2 * M - capH - dh) / 2;
  ctx.drawImage(t.img.el, (PW - dw) / 2, top, dw, dh);
  const cap = [t.place, t.date].filter(Boolean).join("  ·  ");
  if (cap) txt(ctx, cap, PW / 2, top + dh + 24, { size: 16, color: PEN, max: CW });
}
function paint(canvas, scale, page = 0) {
  canvas.width = PW * scale; canvas.height = PH * scale;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  if (page > 0) drawTickets(ctx, page);
  else (S.tab === "ot" ? drawOT : drawTR)(ctx);
}
let raf = 0;
function draw() {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => {
    const n = pageCount(), box = $("pages");
    while (box.children.length < n) box.appendChild(document.createElement("canvas"));
    while (box.children.length > n) box.lastChild.remove();
    [...box.children].forEach((c, i) => paint(c, 2, i));
  });
}
function changed() { draw(); save(); }

// ---------- export ----------
let dl = null;
const say = (t) => { $("msg").textContent = t; };
const fileBase = () => {
  const D = S.tab === "ot" ? S.ot : S.tr;
  return [S.tab === "ot" ? "OT" : "TW", D.name.trim(), sheetMonth()].filter(Boolean).join(" - "); // e.g. "TW - عمر عطية - December 2026"
};
async function offer(filename, data) {
  if (!dl) {
    if (!window.claude) { // standalone website: normal browser download
      const a = document.createElement("a"), u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
      a.href = u; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 60000); say(`Saved: ${filename}`); return;
    }
    say("Saving files is not available on this link. Ask for the website link of the app."); return;
  }
  try {
    await dl.save({ filename, data });
    say(`Saved: ${filename}`);
  } catch (e) {
    const c = e && e.code;
    if (c === "declined") say("Save cancelled.");
    else if (c === "host_unavailable") say("The Claude mobile app cannot save files. Open the same link in Chrome.");
    else if (c === "rate_limited") say("Wait a second and try again.");
    else say("Could not save the file. Try again or open the page in your browser.");
  }
}
async function busy(btn, fn) {
  btn.disabled = true; say("Preparing the file…");
  try { await fn(); } catch (e) { console.error(e); say("Something went wrong while preparing the file."); }
  btn.disabled = false;
}

$("pdf").onclick = () => busy($("pdf"), async () => {
  const pdf = new window.jspdf.jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const c = document.createElement("canvas");
  for (let i = 0, n = pageCount(); i < n; i++) {
    if (i) pdf.addPage();
    paint(c, 3, i);
    pdf.addImage(c.toDataURL("image/jpeg", 0.9), "JPEG", 0, 0, 210, 297);
  }
  await offer(fileBase() + ".pdf", pdf.output("blob"));
});

// ---------- boot ----------
function start(d) {
  load(d);
  renderCompany(); renderForm(); draw(); loadPics();
  document.fonts?.load(`700 16px Arimo`).then(() => document.fonts.load(`16px "Noto Sans Arabic"`, "عربي")).then(draw, draw);
  document.fonts?.ready.then(draw);
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => JSON.parse(JSON.stringify(S)));
hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
if (!window.claude && "serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
window.claude?.use?.("downloads").then((x) => { dl = x; }, () => {});
}
