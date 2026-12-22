"use strict";
const source = "https://raw.githubusercontent.com/guohuiyan56-bot/diamond-unit-cell-interactive/analytics-data/history.json";
const $ = id => document.getElementById(id);
const fmt = n => n.toLocaleString("zh-CN");
const beijingDay = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const liveSource = "https://countapi.mileshilliard.com/api/v1/get/diamond_en_analytics_20261222_a810";
let records = [], daily = [], range = 7, liveCount = null;

function summarize(items) {
  const groups = new Map();
  let previous = null;
  for (const item of items) {
    if (!item || typeof item.time !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(item.time) ||
        !Number.isSafeInteger(item.views) || item.views < 0 || !Number.isFinite(Date.parse(item.time))) continue;
    const day = new Date(Date.parse(item.time) + 8 * 3600000).toISOString().slice(0,10);
    if (!groups.has(day)) groups.set(day, {day, growth:0, total:0});
    const group = groups.get(day);
    if (previous !== null && item.views >= previous) group.growth += item.views - previous;
    group.total = item.views;
    previous = item.views;
  }
  return [...groups.values()].sort((a,b) => a.day.localeCompare(b.day));
}
function svgNode(tag, attrs, text) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  if (text !== undefined) el.textContent = text;
  return el;
}
function drawChart() {
  const root = $("chart");
  root.replaceChildren();
  const cutoff = new Date(Date.parse(beijingDay() + "T00:00:00Z") - (range - 1) * 86400000).toISOString().slice(0,10);
  const shown = daily.filter(d => !range || d.day >= cutoff);
  if (!shown.length) { root.textContent = "此范围暂无记录"; return; }
  const svg = svgNode("svg", {viewBox:"0 0 760 260", role:"img", "aria-label":"每日浏览记录增量，数值见下方明细"});
  const max = Math.max(1, ...shown.map(d => d.growth));
  const scale = Math.ceil(max / 4) * 4;
  for (let i=0; i<=4; i++) {
    const y = 215 - i * 49;
    svg.append(svgNode("line", {x1:48,y1:y,x2:746,y2:y,stroke:"#dce6da","stroke-width":1}));
    svg.append(svgNode("text", {x:38,y:y+4,"text-anchor":"end",fill:"#506457","font-size":12}, fmt(scale*i/4)));
  }
  const step = 690 / shown.length;
  shown.forEach((d,i) => {
    const x = 52 + step*i + step*.15, height = d.growth / scale * 196;
    const rect = svgNode("rect", {x,y:215-Math.max(2,height),width:Math.max(1,step*.7),height:Math.max(2,height),rx:Math.min(5,step*.15),fill:"#33805a"});
    rect.append(svgNode("title", {}, d.day + " · " + fmt(d.growth) + " 次"));
    svg.append(rect);
    const interval = Math.max(1, Math.ceil(shown.length / 7));
    if (i % interval === 0 || i === shown.length-1 && shown.length < 8) {
      svg.append(svgNode("text", {x:x+step*.35,y:239,"text-anchor":"middle",fill:"#506457","font-size":12}, d.day.slice(5)));
    }
  });
  root.append(svg);
}
function render() {
  daily = summarize(records);
  const last = records.at(-1);
  $("total").textContent = liveCount !== null ? fmt(liveCount) : last ? fmt(last.views) : "—";
  const today = daily.find(d => d.day === beijingDay());
  const extra = last && liveCount !== null && liveCount >= last.views ? liveCount - last.views : 0;
  $("today").textContent = today ? fmt(today.growth + extra) : last && liveCount !== null ? fmt(extra) : "—";
  $("count").textContent = fmt(daily.length);
  const body = $("rows");
  body.replaceChildren();
  for (const d of [...daily].reverse()) {
    const row = document.createElement("tr");
    for (const value of [d.day, fmt(d.growth), fmt(d.total)]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    }
    body.append(row);
  }
  drawChart();
  $("export").disabled = !daily.length;
}
async function getJson(url) {
  const res = await fetch(url + "?t=" + Date.now(), {cache:"no-store", signal:AbortSignal.timeout(20000)});
  if (!res.ok) throw Error("HTTP " + res.status);
  return res.json();
}
let loading = false;
async function load() {
  if (loading) return;
  loading = true;
  $("refresh").disabled = true;
  $("status").textContent = "正在同步实时浏览量…";
  const [historyResult, liveResult] = await Promise.allSettled([getJson(source), getJson(liveSource)]);
  let historyOk = false, liveOk = false;
  if (historyResult.status === "fulfilled") {
    const data = historyResult.value;
    if (Array.isArray(data) && data.length && data.every(d => d && Number.isSafeInteger(d.views) && d.views >= 0 && Number.isFinite(Date.parse(d.time)))) {
      records = data.filter(d => /^\d{4}-\d{2}-\d{2}T/.test(d.time)).sort((a,b) => Date.parse(a.time)-Date.parse(b.time));
      historyOk = records.length > 0;
    }
  }
  if (liveResult.status === "fulfilled") {
    const n = Number(liveResult.value.value);
    if (liveResult.value.value != null && Number.isSafeInteger(n) && n >= 0) {
      liveCount = n;
      liveOk = true;
    }
  }
  if (records.length) render();
  else if (liveCount !== null) $("total").textContent = fmt(liveCount);
  if (!records.length) $("chart").textContent = "暂无云端历史记录";
  const stamp = records.length ? new Date(Date.parse(records.at(-1).time) + 8*3600000).toISOString().slice(0,16).replace("T"," ") : "暂无";
  $("status").textContent = (liveOk ? "实时浏览量已同步" : "实时同步失败，显示上次记录") + " · 最近历史采样 " + stamp + "（北京时间）";
  $("indicator").classList.toggle("warn", !liveOk || !historyOk);
  $("refresh").disabled = false;
  loading = false;
}
document.querySelectorAll("[data-range]").forEach(button => {
  button.addEventListener("click", () => {
    range = Number(button.dataset.range);
    document.querySelectorAll("[data-range]").forEach(b => b.setAttribute("aria-pressed", String(b === button)));
    drawChart();
  });
});
$("refresh").addEventListener("click", load);
$("export").addEventListener("click", () => {
  const csv = "\uFEFF日期,记录增量,最后采样累计\n" + daily.map(d => [d.day,d.growth,d.total].join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], {type:"text/csv;charset=utf-8"}));
  const a = document.createElement("a");
  a.href = url; a.download = "diamond-analytics.csv"; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
load();
setInterval(load, 30000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
