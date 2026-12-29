"use strict";
// Lowpoint Cash Flow: a 13 week cash flow forecast from a ```lowpoint code block in any note.
// The forecast math is the same as the Lowpoint web app (machinebout.github.io/lowpoint/).
const obsidian = require("obsidian");

const W = 13;
const DAY = 86400000;
const SVGNS = "http://www.w3.org/2000/svg";

function iso(d) { return d.toISOString().slice(0, 10); }
function parse(s) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null; }
function thisMonday() {
  const n = new Date(), t = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()), dow = new Date(t).getUTCDay();
  return iso(new Date(t - ((dow + 6) % 7) * DAY));
}
function num(v) { if (typeof v === "number") return isFinite(v) ? v : 0; const x = parseFloat(String(v == null ? "" : v).replace(/[,\s%]/g, "")); return isFinite(x) ? x : 0; }

function forecast(s) {
  const start = parse(s.start), r = { cashIn: [], cashOut: [], open: [], close: [], status: [], laterIn: 0, laterOut: 0, dates: [] };
  let w;
  for (w = 0; w < W; w++) { r.cashIn.push(0); r.cashOut.push(0); r.dates.push(start === null ? "" : iso(new Date(start + w * 7 * DAY))); }
  function week(dateStr) { const t = parse(dateStr); if (t === null || start === null) return null; return Math.max(1, Math.floor((t - start) / (7 * DAY)) + 1); }
  (s.ins || []).forEach((x) => {
    const a = num(x.amount), wk = week(x.date); if (!a || wk === null) return;
    const c = x.chance === "" || x.chance == null ? 1 : Math.min(100, Math.max(0, num(x.chance))) / 100;
    if (wk <= W) r.cashIn[wk - 1] += a * c; else r.laterIn += a * c;
  });
  (s.outs || []).forEach((x) => {
    const a = num(x.amount), wk = week(x.date); if (!a || wk === null) return;
    if (wk <= W) r.cashOut[wk - 1] += a; else r.laterOut += a;
  });
  (s.regs || []).forEach((x) => {
    const a = num(x.amount), first = Math.min(W, Math.max(1, Math.round(num(x.first)) || 1)), every = Math.round(num(x.every)); if (!a) return;
    for (w = first; w <= W; w += (every > 0 ? every : W + 1)) (x.dir === "in" ? r.cashIn : r.cashOut)[w - 1] += a;
  });
  let cash = num(s.open);
  const buf = num(s.buffer);
  for (w = 0; w < W; w++) {
    r.open.push(cash); cash = cash + r.cashIn[w] - r.cashOut[w]; r.close.push(cash);
    r.status.push(cash < 0 ? "OVERDRAWN" : cash < buf ? "BELOW BUFFER" : "OK");
  }
  r.low = Math.min.apply(null, r.close); r.lowWeek = r.close.indexOf(r.low) + 1;
  r.flagged = r.status.filter((x) => x !== "OK").length;
  r.need = Math.max(0, buf - r.low); r.buffer = buf;
  return r;
}

// Block syntax, one item per line, fields separated by "|":
//   start: 2027-01-04        opening: 95000        buffer: 40000        currency: USD
//   in | 2027-01-06 | 48000 | Customer invoice | 90%
//   out | 2027-01-08 | 26500 | Supplier bill
//   weekly in | 9000 | Card sales
//   every 4 weeks out | 48000 | Payroll | from week 4
//   once out | 45000 | Rent | week 2
function parseBlock(src) {
  const s = { start: "", open: "0", buffer: "0", cur: "", ins: [], outs: [], regs: [] }, errors = [];
  String(src).split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.charAt(0) === "#" || line.indexOf("//") === 0) return;
    let m = /^(start|opening|open|buffer|currency|cur)\s*:\s*(.+)$/i.exec(line);
    if (m) {
      const k = m[1].toLowerCase(), v = m[2].trim();
      if (k === "start") { if (parse(v) === null) errors.push((i + 1) + ": start must be a date like 2027-01-04"); else s.start = v; }
      else if (k === "opening" || k === "open") s.open = v;
      else if (k === "buffer") s.buffer = v;
      else s.cur = v;
      return;
    }
    const parts = line.split("|").map((x) => x.trim());
    const head = parts[0].toLowerCase();
    m = /^(in|out)$/.exec(head);
    if (m) {
      if (parse(parts[1]) === null || !num(parts[2])) { errors.push((i + 1) + ": expected " + m[1] + " | date | amount | name"); return; }
      const item = { date: parts[1], amount: parts[2], who: parts[3] || "" };
      if (m[1] === "in") { item.chance = parts[4] || ""; s.ins.push(item); } else s.outs.push(item);
      return;
    }
    m = /^(weekly|every\s+(\d+)\s+weeks?|once)\s+(in|out)$/.exec(head);
    if (m) {
      if (!num(parts[1])) { errors.push((i + 1) + ": expected an amount after " + parts[0]); return; }
      const every = m[1] === "weekly" ? 1 : m[1] === "once" ? 0 : parseInt(m[2], 10);
      const wk = /(?:from\s+)?week\s+(\d+)/i.exec(parts.slice(2).join(" "));
      s.regs.push({ what: parts[2] || "", dir: m[3], amount: parts[1], every: String(every), first: wk ? wk[1] : "1" });
      return;
    }
    errors.push((i + 1) + ": not understood: " + line.slice(0, 60));
  });
  if (!s.start) s.start = thisMonday();
  return { state: s, errors: errors };
}

function fmt(n) { const v = Math.round(n); return (v < 0 ? "-" : "") + Math.abs(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
function shortDate(d) { const t = parse(d); return t === null ? "" : new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" }); }

function svg(tag, attrs, parent) {
  const e = document.createElementNS(SVGNS, tag);
  Object.keys(attrs).forEach((k) => e.setAttribute(k, String(attrs[k])));
  if (parent) parent.appendChild(e);
  return e;
}

function drawChart(el, r) {
  const w = 640, h = 180, pad = 8, vals = r.close.concat([r.buffer, 0]);
  const max = Math.max.apply(null, vals), min = Math.min.apply(null, vals), span = (max - min) || 1;
  const y = (v) => pad + (h - 2 * pad) * (1 - (v - min) / span);
  const bw = w / W;
  const s = svg("svg", { viewBox: "0 0 " + w + " " + h, class: "lp-chart", role: "img", "aria-label": "Closing cash by week" }, el);
  r.close.forEach((v, i) => {
    const top = Math.min(y(v), y(0)), hh = Math.max(1, Math.abs(y(v) - y(0)));
    svg("rect", { x: i * bw + 4, y: top, width: bw - 8, height: hh, rx: 3, class: "lp-bar lp-" + r.status[i].toLowerCase().replace(" ", "-") }, s);
  });
  svg("line", { x1: 0, x2: w, y1: y(0), y2: y(0), class: "lp-zero" }, s);
  if (r.buffer) svg("line", { x1: 0, x2: w, y1: y(r.buffer), y2: y(r.buffer), class: "lp-buffer" }, s);
}

function renderForecast(src, el) {
  const p = parseBlock(src), s = p.state, r = forecast(s), cur = s.cur ? s.cur + " " : "";
  const box = el.createDiv({ cls: "lp-box" });
  const sum = box.createDiv({ cls: "lp-summary" });
  sum.createEl("strong", { text: "Lowest cash: " + cur + fmt(r.low) + " in week " + r.lowWeek + " (" + shortDate(r.dates[r.lowWeek - 1]) + ")." });
  sum.createSpan({ text: " " + (r.flagged ? r.flagged + (r.flagged === 1 ? " week" : " weeks") + " below your buffer of " + cur + fmt(r.buffer) + ". Top up needed: " + cur + fmt(r.need) + "." : "Every week stays above your buffer of " + cur + fmt(r.buffer) + ".") });
  drawChart(box, r);
  const t = box.createEl("table", { cls: "lp-table" });
  const hr = t.createEl("thead").createEl("tr");
  ["Week", "Starts", "Cash in", "Cash out", "Closing", "Status"].forEach((x) => hr.createEl("th", { text: x }));
  const tb = t.createEl("tbody");
  for (let i = 0; i < W; i++) {
    const tr = tb.createEl("tr", { cls: "lp-row-" + r.status[i].toLowerCase().replace(" ", "-") });
    [String(i + 1), shortDate(r.dates[i]), fmt(r.cashIn[i]), fmt(r.cashOut[i]), fmt(r.close[i]), r.status[i]].forEach((x) => tr.createEl("td", { text: x }));
  }
  if (r.laterIn || r.laterOut) box.createDiv({ cls: "lp-note", text: "After week 13: " + cur + fmt(r.laterIn) + " in, " + cur + fmt(r.laterOut) + " out (not in the table)." });
  box.createDiv({ cls: "lp-note", text: "Money in is weighted by its chance (90% of 1,000 counts as 900). Dates before the start count in week 1." });
  if (p.errors.length) {
    const er = box.createDiv({ cls: "lp-errors" });
    er.createEl("strong", { text: "Lines skipped" });
    p.errors.forEach((x) => er.createDiv({ text: "Line " + x }));
  }
}

const TEMPLATE = [
  "```lowpoint",
  "start: " + "START",
  "opening: 25000",
  "buffer: 10000",
  "currency: USD",
  "# money you expect in: in | date | amount | who | chance",
  "in | D9 | 8000 | Client A invoice | 90%",
  "in | D23 | 12000 | Client B invoice",
  "# bills you will pay: out | date | amount | who",
  "out | D4 | 6500 | Supplier bill",
  "out | D30 | 9000 | Tax payment",
  "# regular items: weekly, every N weeks, or once",
  "weekly in | 2500 | Card sales",
  "every 4 weeks out | 14000 | Payroll | from week 4",
  "once out | 7500 | Rent | week 2",
  "```",
  ""
].join("\n");

function template() {
  const s = thisMonday();
  return TEMPLATE.replace("START", s).replace(/D(\d+)/g, (m, d) => iso(new Date(parse(s) + parseInt(d, 10) * DAY)));
}

class LowpointCashFlow extends obsidian.Plugin {
  async onload() {
    this.registerMarkdownCodeBlockProcessor("lowpoint", (src, el) => renderForecast(src, el));
    this.addCommand({
      id: "insert-forecast",
      name: "Insert a 13 week cash flow forecast",
      editorCallback: (editor) => editor.replaceSelection(template())
    });
  }
}

module.exports = LowpointCashFlow;
module.exports._test = { parseBlock: parseBlock, forecast: forecast, template: template };
