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

function statusOf(v, buf) { return v < 0 ? "OVERDRAWN" : v < buf ? "BELOW BUFFER" : "OK"; }

// Late payment test: for every expected payment ("in" line), the lowest cash if only that one arrives `weeks` late,
// plus the case where every expected payment is late. Rows are sorted worst first.
function lateTest(s, weeks) {
  const k = Math.max(1, Math.min(12, Math.round(num(weeks)) || 2));
  const shift = (d) => { const t = parse(d); return t === null ? d : iso(new Date(t + k * 7 * DAY)); };
  const base = forecast(s), buf = base.buffer;
  const rows = [];
  (s.ins || []).forEach((x, i) => {
    if (!num(x.amount) || parse(x.date) === null) return;
    const ins = s.ins.map((y, j) => (j === i ? Object.assign({}, y, { date: shift(y.date) }) : y));
    const r = forecast(Object.assign({}, s, { ins: ins }));
    rows.push({ who: x.who || "Payment " + (i + 1), date: x.date, amount: num(x.amount), low: r.low, lowWeek: r.lowWeek, drop: base.low - r.low, status: statusOf(r.low, buf) });
  });
  rows.sort((a, b) => a.low - b.low || b.amount - a.amount);
  const allR = forecast(Object.assign({}, s, { ins: (s.ins || []).map((y) => Object.assign({}, y, { date: shift(y.date) })) }));
  return {
    weeks: k, base: base.low, buffer: buf, rows: rows,
    risky: rows.filter((x) => x.status !== "OK" && x.drop > 0).length,
    worst: rows.length ? rows[0] : null,
    all: { low: allR.low, lowWeek: allR.lowWeek, status: statusOf(allR.low, buf) }
  };
}

// Block syntax, one item per line, fields separated by "|":
//   start: 2027-01-04        opening: 95000        buffer: 40000        currency: USD
//   in | 2027-01-06 | 48000 | Customer invoice | 90%
//   out | 2027-01-08 | 26500 | Supplier bill
//   weekly in | 9000 | Card sales
//   every 4 weeks out | 48000 | Payroll | from week 4
//   once out | 45000 | Rent | week 2
function parseBlock(src) {
  const s = { start: "", open: "0", buffer: "0", cur: "", late: "2", ins: [], outs: [], regs: [] }, errors = [];
  String(src).split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.charAt(0) === "#" || line.indexOf("//") === 0) return;
    let m = /^(start|opening|open|buffer|currency|cur|late)\s*:\s*(.+)$/i.exec(line);
    if (m) {
      const k = m[1].toLowerCase(), v = m[2].trim();
      if (k === "start") { if (parse(v) === null) errors.push((i + 1) + ": start must be a date like 2027-01-04"); else s.start = v; }
      else if (k === "opening" || k === "open") s.open = v;
      else if (k === "buffer") s.buffer = v;
      else if (k === "late") { const n = Math.round(num(v.replace(/weeks?/i, ""))); if (n >= 1 && n <= 12) s.late = String(n); else errors.push((i + 1) + ": late must be a number of weeks from 1 to 12"); }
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


// ---- Lowpoint Pro (optional, paid): license check + Copy as Markdown + Export CSV ----
const PRO_PRODUCT_ID = "SwUTTnDUFGDDcmzZxdZ3Jw==";
const PRO_URL = "https://machinebout.gumroad.com/l/lowpoint-pro-obsidian";
const PRO_DEFAULTS = { licenseKey: "", pro: false };

async function verifyLicense(key) {
  const k = String(key || "").trim();
  if (!k) return { ok: false, msg: "Paste the license key from your receipt first." };
  try {
    const r = await obsidian.requestUrl({
      url: "https://api.gumroad.com/v2/licenses/verify",
      method: "POST",
      contentType: "application/x-www-form-urlencoded",
      body: "product_id=" + encodeURIComponent(PRO_PRODUCT_ID) + "&license_key=" + encodeURIComponent(k) + "&increment_uses_count=false",
      throw: false
    });
    let j = null;
    try { j = r.json; } catch (e) { j = null; }
    const p = j && j.purchase;
    if (j && j.success && p && !p.refunded && !p.chargebacked && !p.disputed) return { ok: true, msg: "Pro is on. Thank you!" };
    return { ok: false, msg: "This key was not accepted. Check it against your receipt email." };
  } catch (e) {
    return { ok: false, msg: "Could not reach the license check. Are you online?" };
  }
}

function mdTable(head, rows) {
  const esc = (v) => String(v).replace(/\|/g, "\\|");
  return ["| " + head.map(esc).join(" | ") + " |", "|" + head.map(() => " --- |").join(""), ...rows.map((r) => "| " + r.map(esc).join(" | ") + " |")].join("\n");
}

function csvText(head, rows) {
  const q = (v) => { const s = String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return [head, ...rows].map((r) => r.map(q).join(",")).join("\n") + "\n";
}

class ProModal extends obsidian.Modal {
  constructor(app, plugin) { super(app); this.plugin = plugin; }
  onOpen() {
    const c = this.contentEl;
    c.createEl("h3", { text: "Lowpoint Pro" });
    c.createEl("p", { text: "In Lowpoint Cash Flow, Pro adds the full Late payment test: which expected payments would push you below your buffer if they arrive late, the lowest cash for each one, and the case where every payment is late (set the delay with late: 3)." });
    c.createEl("p", { text: "Pro also adds Copy as Markdown (summary and tables ready to paste into an update, email or review note) and Export CSV (opens in Excel or Google Sheets) under every Lowpoint block, plus 6 ready money notes. One license key, paid once, works in every Lowpoint plugin (Cash Flow, Runway, Break Even, MRR, Rate, Hire)." });
    const a = c.createEl("a", { text: "Get a license key (paid, US$12)", href: PRO_URL });
    a.setAttr("target", "_blank");
    c.createEl("p", { text: "Already have a key? Paste it here. It is checked once with Gumroad's license service; nothing else is sent." });
    const inp = c.createEl("input", { type: "text", placeholder: "License key" });
    inp.style.width = "100%";
    const msg = c.createDiv();
    const b = c.createEl("button", { text: "Verify", cls: "mod-cta" });
    b.onclick = async () => {
      msg.setText("Checking...");
      const r = await this.plugin.setLicense(inp.value);
      msg.setText(r.msg);
      if (r.ok) setTimeout(() => this.close(), 900);
    };
  }
  onClose() { this.contentEl.empty(); }
}

class ProSettingTab extends obsidian.PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  display() {
    const c = this.containerEl;
    c.empty();
    c.createEl("p", { text: "The calculator is free and complete. Lowpoint Pro (optional, paid once) adds the full Late payment test plus Copy as Markdown and Export CSV buttons under each block. Verifying a key sends it once to Gumroad's license service (api.gumroad.com); nothing else leaves your vault." });
    let val = this.plugin.settings.licenseKey;
    const st = new obsidian.Setting(c).setName("License key").setDesc(this.plugin.settings.pro ? "Pro is on." : "Not verified yet.")
      .addText((t) => t.setPlaceholder("License key").setValue(val).onChange((v) => { val = v; }))
      .addButton((b) => b.setButtonText("Verify").setCta().onClick(async () => {
        st.setDesc("Checking...");
        const r = await this.plugin.setLicense(val);
        st.setDesc(r.msg);
      }));
    new obsidian.Setting(c).setName("Get Lowpoint Pro").setDesc("US$12, one time, includes 6 ready money notes.")
      .addButton((b) => b.setButtonText("Open the page").onClick(() => window.open(PRO_URL)));
  }
}

function proBar(plugin, box, ctx, kind, getMd, getCsv) {
  if (!plugin) return;
  const bar = box.createDiv({ cls: "lp-pro-bar" });
  const tag = plugin.settings.pro ? "" : " (Pro)";
  const b1 = bar.createEl("button", { text: "Copy as Markdown" + tag });
  const b2 = bar.createEl("button", { text: "Export CSV" + tag });
  b1.onclick = async () => {
    if (!plugin.settings.pro) return new ProModal(plugin.app, plugin).open();
    await navigator.clipboard.writeText(getMd());
    new obsidian.Notice("Copied as Markdown.");
  };
  b2.onclick = async () => {
    if (!plugin.settings.pro) return new ProModal(plugin.app, plugin).open();
    const src = (ctx && ctx.sourcePath) || "Lowpoint.md";
    const base = src.replace(/\.md$/i, "");
    const d = new Date(), day = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    const path = obsidian.normalizePath(base + " " + kind + " " + day + ".csv");
    const ex = plugin.app.vault.getAbstractFileByPath(path);
    if (ex instanceof obsidian.TFile) await plugin.app.vault.modify(ex, getCsv()); else await plugin.app.vault.create(path, getCsv());
    new obsidian.Notice("Saved " + path);
  };
}
// ---- end Lowpoint Pro ----

// Late payment test section. The headline is free; which payments, the table and the all late case are Pro.
// Returns the Markdown version (used by Copy as Markdown, which is Pro) or "" when there is nothing to test.
function lateHeadline(lt, cur) {
  const w = lt.weeks + (lt.weeks === 1 ? " week" : " weeks");
  if (!lt.worst) return "";
  return "If one expected payment arrives " + w + " late, your lowest cash can fall to " + cur + fmt(lt.worst.low) + " (now " + cur + fmt(lt.base) + "). " +
    (lt.base < lt.buffer ? (lt.risky ? lt.risky + " of " + lt.rows.length + (lt.rows.length === 1 ? " payment" : " payments") + " would make your lowest week worse." : "No single late payment makes your lowest week worse.") : lt.risky ? lt.risky + " of " + lt.rows.length + (lt.rows.length === 1 ? " payment" : " payments") + " would push you below your buffer." : "No single late payment pushes you below your buffer.");
}

function renderLate(box, lt, cur, plugin) {
  if (!lt.rows.length) return "";
  const pro = !!(plugin && plugin.settings.pro);
  const sec = box.createDiv({ cls: "lp-late" });
  sec.createEl("strong", { text: "Late payment test" });
  sec.createSpan({ text: " " + lateHeadline(lt, cur) });
  const head = ["Payment", "Due", "Amount", "Lowest cash if late", "Week", "Status"];
  const rows = lt.rows.map((x) => [x.who, shortDate(x.date), fmt(x.amount), fmt(x.low), String(x.lowWeek), x.status]);
  const allLine = "If every expected payment is " + lt.weeks + (lt.weeks === 1 ? " week" : " weeks") + " late: lowest cash " + cur + fmt(lt.all.low) + " in week " + lt.all.lowWeek + " (" + lt.all.status + ").";
  if (pro) {
    const t = sec.createEl("table", { cls: "lp-table" });
    const hr = t.createEl("thead").createEl("tr");
    head.forEach((x) => hr.createEl("th", { text: x }));
    const tb = t.createEl("tbody");
    rows.forEach((r) => { const tr = tb.createEl("tr", { cls: "lp-row-" + r[5].toLowerCase().replace(" ", "-") }); r.forEach((x) => tr.createEl("td", { text: x })); });
    sec.createDiv({ cls: "lp-note", text: allLine + " Change the delay with a line like late: 4" });
  } else if (plugin) {
    const p = sec.createDiv({ cls: "lp-note" });
    p.appendText("Lowpoint Pro shows which payments they are, the lowest cash for each one, and the case where every payment is late. ");
    const a = p.createEl("a", { text: "See Pro", href: "#" });
    a.onclick = (e) => { e.preventDefault(); new ProModal(plugin.app, plugin).open(); };
  }
  return "**Late payment test.** " + lateHeadline(lt, cur) + "\n\n" + mdTable(head, rows) + "\n\n" + allLine + "\n";
}

function renderForecast(src, el, ctx, plugin) {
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
  const tblHead = ["Week", "Starts", "Cash in", "Cash out", "Closing", "Status"];
  const tblRows = [];
  for (let i = 0; i < W; i++) tblRows.push([String(i + 1), r.dates[i], Math.round(r.cashIn[i]), Math.round(r.cashOut[i]), Math.round(r.close[i]), r.status[i]]);
  const lt = lateTest(s, s.late);
  const lateMd = renderLate(box, lt, cur, plugin);
  proBar(plugin, box, ctx, "cash flow", () => {
    const big = sum.firstChild ? sum.firstChild.textContent : "", rest = sum.childNodes.length > 1 ? sum.childNodes[1].textContent.trim() : "";
    return "**" + big + "**\n\n" + rest + "\n\n" + mdTable(tblHead, tblRows.map((x) => [x[0], shortDate(x[1]), fmt(x[2]), fmt(x[3]), fmt(x[4]), x[5]])) + "\n" + (lateMd ? "\n" + lateMd : "");
  },() => csvText(["Week", "Week start", "Cash in", "Cash out", "Opening", "Closing", "Status"], tblRows.map((x, i) => [x[0], x[1], x[2], x[3], Math.round(r.open[i]), x[4], x[5]])));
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
  "late: 2",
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
    this.settings = Object.assign({}, PRO_DEFAULTS, await this.loadData());
    this.addSettingTab(new ProSettingTab(this.app, this));
    this.registerMarkdownCodeBlockProcessor("lowpoint", (src, el, ctx) => renderForecast(src, el, ctx, this));
    this.addCommand({
      id: "insert-forecast",
      name: "Insert a 13 week cash flow forecast",
      editorCallback: (editor) => editor.replaceSelection(template())
    });
  }
}

LowpointCashFlow.prototype.setLicense = async function (key) {
  const r = await verifyLicense(key);
  this.settings.licenseKey = String(key || "").trim();
  this.settings.pro = r.ok;
  await this.saveData(this.settings);
  return r;
};

module.exports = LowpointCashFlow;
module.exports._test = { renderLate: renderLate, lateTest: lateTest, lateHeadline: lateHeadline, mdTable: mdTable, csvText: csvText, verifyLicense: verifyLicense, parseBlock: parseBlock, forecast: forecast, template: template };
