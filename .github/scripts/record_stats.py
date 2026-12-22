"""Sample the public counter and produce a static cloud report."""
import datetime as dt
import html
import json
import os
from pathlib import Path
import sys
import urllib.request
import urllib.error

KEY = "diamond_en_analytics_20261222_a810"
URL = "https://countapi.mileshilliard.com/api/v1/get/" + KEY
ZONE = dt.timezone(dt.timedelta(hours=8))

def main():
    folder, report = map(Path, sys.argv[1:3])
    folder.mkdir(parents=True, exist_ok=True)
    report.mkdir(parents=True, exist_ok=True)
    path = folder / "history.json"
    history = json.loads(path.read_text(encoding="utf-8")) if path.exists() else []
    request = urllib.request.Request(URL, headers={"User-Agent": "DIAMOND UNIT CELL-Cloud-Analytics/1.0", "Cache-Control": "no-cache"})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            value = int(json.load(response)["value"])
    except urllib.error.HTTPError as error:
        if error.code != 404:
            raise
        value = 0  # Counter is created on the first page view.
    if value < 0:
        raise ValueError("Invalid counter value")
    now = dt.datetime.now(ZONE).isoformat(timespec="seconds")
    history.append({"time": now, "views": value})
    path.write_text(json.dumps(history, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    daily = {}
    previous = None
    for item in history:
        day = item["time"][:10]
        daily.setdefault(day, item["views"] if previous is None and day == "2026-12-22" else 0)
        if previous is not None and item["views"] >= previous:
            daily[day] += item["views"] - previous
        previous = item["views"]
    days = list(daily.items())
    today = daily[now[:10]]
    recent = days[-30:]
    maximum = max(1, *(v for _, v in recent))
    bars = []
    width = 680 / max(1, len(recent))
    for i, (day, count) in enumerate(recent):
        height = max(2, count / maximum * 150)
        x = 20 + i * width
        bars.append(f'<rect x="{x:.1f}" y="{170-height:.1f}" width="{width*.7:.1f}" height="{height:.1f}" rx="4" fill="#2275ca"><title>{day}: {count}</title></rect>')
    rows = "".join(f"<tr><td>{day}</td><td>{count:,}</td></tr>" for day, count in reversed(days[-30:]))
    svg = '<svg viewBox="0 0 720 190" role="img" aria-label="每日采样增量">' + "".join(bars) + "</svg>"
    page = f"""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Chemistry Visible · 晶胞云端统计</title><style>
*{{box-sizing:border-box}}body{{margin:0;background:#f1f5ef;color:#203b2e;font:16px/1.6 'Segoe UI','Microsoft YaHei',sans-serif}}main{{max-width:960px;margin:auto;padding:32px 20px}}header{{border-bottom:1px solid #cad8cc;padding-bottom:18px}}small,p{{color:#506758}}h1{{font-size:32px;margin:5px 0}}h2{{font-size:21px;margin:0 0 12px}}.metrics{{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin:24px 0}}article,section{{background:white;border:1px solid #d7e2d6;border-radius:14px;padding:20px}}strong{{display:block;font-size:30px;color:#245c42}}section{{margin-bottom:16px}}svg{{width:100%;display:block}}table{{border-collapse:collapse;width:100%}}td,th{{padding:9px;text-align:left;border-bottom:1px solid #e2e9df}}td:last-child,th:last-child{{text-align:right}}@media(max-width:600px){{.metrics{{grid-template-columns:1fr}}}}
</style><main><header><small>Chemistry Visible · CLOUD ANALYTICS</small><h1>网站访问统计</h1><p>英文晶胞站 · 更新于 {now}（UTC+8）</p></header>
<div class="metrics"><article>累计页面浏览<strong>{value:,}</strong></article><article>今日记录增量<strong>{today:,}</strong></article><article>云端记录开始<strong style="font-size:22px">{history[0]['time'][:10]}</strong></article></div>
<section><h2>最近 30 个记录日</h2>{svg}<p>柱形表示采样观察到的增量，跨日增量计入采样当日。</p></section>
<section><h2>每日记录</h2><table><thead><tr><th>日期</th><th>记录增量</th></tr></thead><tbody>{rows}</tbody></table></section>
<p>每小时计划采样一次。统计为页面加载次数，可能包含重复访问。未进行访客去重。计数来源为第三方公开接口。</p></main></html>"""
    (report / "index.html").write_text(page, encoding="utf-8")
    (report / "history.json").write_text(json.dumps(history, ensure_ascii=False, indent=2), encoding="utf-8")
    summary = f"## DIAMOND UNIT CELL 网站统计\n\n| 指标 | 数值 |\n|---|---:|\n| 累计页面浏览 | {value:,} |\n| 今日记录增量 | {today:,} |\n| 云端记录开始 | {history[0]['time'][:10]} |\n\n更新于 {now}（UTC+8）。每日增量按采样归属，可能跨日。\n\n### 每日记录\n\n| 日期 | 增量 |\n|---|---:|\n"
    summary += "".join(f"| {day} | {count} |\n" for day, count in reversed(days[-14:]))
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write(summary)

if __name__ == "__main__":
    main()
