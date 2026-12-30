// bili-rec-settings.js — Egern 请求脚本，拦截 app.bilibili.com/biliRecFilter/
// 在 B 站 App 内置浏览器里打开「推荐过滤」设置页，保存到 ctx.storage。

const SETTINGS_KEY = "BiliRecFilter.Settings";
const DEFAULTS = {
  enabled: true,
  minDuration: 30,
  pubRangeDays: 30,
  minPlay: 10000,
  minLikeRate: 2,
  keywords: "原神|明日方舟|崩坏|绝区零|崩铁|星穹铁道",
  partitionKeywords: "原神|明日方舟|崩坏|绝区零|崩铁|星穹铁道",
  hideVertical: true,
  exemptFollowed: false,
  lookup: false,
  blockedUids: "",
};

function loadSettings(ctx) {
  const s = { ...DEFAULTS };
  try {
    const stored = ctx.storage.getJSON(SETTINGS_KEY);
    if (stored && typeof stored === "object") Object.assign(s, stored);
  } catch {}
  return s;
}

function esc(t) {
  return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function page(s) {
  const num = (key, label, hint) => `
    <div class="row"><label>${label}</label>
      <input type="number" inputmode="numeric" id="${key}" value="${esc(s[key])}"></div>
    ${hint ? `<div class="hint">${hint}</div>` : ""}`;
  const text = (key, label, hint) => `
    <div class="row col"><label>${label}</label>
      <textarea id="${key}" rows="2">${esc(s[key])}</textarea></div>
    ${hint ? `<div class="hint">${hint}</div>` : ""}`;
  const toggle = (key, label) => `
    <div class="row"><label>${label}</label>
      <input type="checkbox" class="switch" id="${key}" ${s[key] ? "checked" : ""}></div>`;
  const pubOptions = [[0, "不限"], [1, "近 1 天"], [3, "近 3 天"], [7, "近 1 周"], [30, "近 1 个月"], [90, "近 3 个月"], [365, "近 1 年"]]
    .map(([v, label]) => `<option value="${v}" ${Number(s.pubRangeDays) === v ? "selected" : ""}>${label}</option>`).join("");

  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="color-scheme" content="light dark"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>推荐过滤</title><style>
  *{box-sizing:border-box} body{margin:0;padding:20px 16px 110px;background:#0f0f10;color:#f2f2f2;
    font-family:-apple-system,"PingFang SC",sans-serif;font-size:16px}
  h1{font-size:22px;margin:4px 0 18px} h2{font-size:14px;color:#8e8e93;margin:22px 4px 8px;font-weight:600}
  .card{background:#1c1c1e;border-radius:16px;padding:4px 16px}
  .row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 0;border-bottom:.5px solid #2c2c2e}
  .row:last-child{border-bottom:none} .row.col{flex-direction:column;align-items:stretch;gap:8px}
  label{flex:1} input[type=number]{width:110px;background:#2c2c2e;border:none;border-radius:8px;color:#fff;
    padding:8px 10px;font-size:16px;text-align:right}
  select{background:#2c2c2e;border:none;border-radius:8px;color:#fff;padding:8px 10px;font-size:16px}
  textarea{background:#2c2c2e;border:none;border-radius:8px;color:#fff;padding:10px;font-size:15px;width:100%;resize:vertical}
  .hint{color:#8e8e93;font-size:13px;padding:0 0 12px;line-height:1.5}
  .switch{appearance:none;width:52px;height:32px;border-radius:16px;background:#39393d;position:relative;flex:none;transition:.2s}
  .switch:checked{background:#0a84ff}
  .switch::after{content:"";position:absolute;top:2px;left:2px;width:28px;height:28px;border-radius:50%;background:#fff;transition:.2s}
  .switch:checked::after{left:22px}
  #save{position:fixed;left:16px;right:16px;bottom:calc(20px + env(safe-area-inset-bottom));height:52px;border:none;
    border-radius:14px;background:#fb7299;color:#fff;font-size:17px;font-weight:600}
@media (prefers-color-scheme: light){body{background:#f2f2f7;color:#1c1c1e}.card{background:#fff}input[type=number],input[type=text],textarea,select{background:#f2f2f7;color:#1c1c1e}.hint{color:#8e8e93}.switch{background:#e9e9ea}.switch:checked{background:#34c759}h2{color:#8e8e93}}</style></head><body>
<h1>推荐过滤</h1>
<div class="card">${toggle("enabled", "启用推荐过滤")}</div>

<h2>推荐内容</h2>
<div class="card">
  ${num("minDuration", "最短时长（秒）", "0 = 不限")}
  <div class="row"><label>发布时间</label><select id="pubRangeDays">${pubOptions}</select></div>
  <div class="hint">App 推荐流不带发布时间，需开启下方「补查」才会生效。</div>
  ${num("minPlay", "最低播放量", "0 = 不限")}
  ${num("minLikeRate", "最低点赞率（%）", "需开启「补查」才会生效，0 = 不限")}
  ${text("keywords", "屏蔽关键词", "多个用 | 分隔，匹配标题和 UP 名")}
  ${toggle("hideVertical", "首页推荐不显示竖屏视频")}
  ${toggle("exemptFollowed", "推荐中豁免已关注的 UP 主")}
  <div class="hint">豁免开启后，已关注 UP 主的视频不受以上过滤，发布时间除外。</div>
  ${toggle("lookup", "补查发布时间与点赞率")}
  <div class="hint">逐条查视频接口补齐数据，首页刷新会变慢一些；查不到的视频放行。</div>
</div>

<h2>分区过滤</h2>
<div class="card">
  ${text("partitionKeywords", "屏蔽分区关键词", "多个用 | 分隔，匹配分区名")}
</div>

<h2>本机屏蔽的 UP 主</h2>
<div class="card">
  ${text("blockedUids", "屏蔽 UID", "多个用 | 分隔")}
</div>

<button id="save">保存</button>
<script>
document.getElementById("save").onclick = async () => {
  const btn = document.getElementById("save");
  const val = id => document.getElementById(id).value;
  const on = id => document.getElementById(id).checked;
  const data = {
    enabled: on("enabled"),
    minDuration: Math.max(0, parseInt(val("minDuration")) || 0),
    pubRangeDays: parseInt(val("pubRangeDays")) || 0,
    minPlay: Math.max(0, parseInt(val("minPlay")) || 0),
    minLikeRate: Math.max(0, parseFloat(val("minLikeRate")) || 0),
    keywords: val("keywords").trim(),
    partitionKeywords: val("partitionKeywords").trim(),
    hideVertical: on("hideVertical"),
    exemptFollowed: on("exemptFollowed"),
    lookup: on("lookup"),
    blockedUids: val("blockedUids").trim(),
  };
  btn.textContent = "保存中…";
  try {
    const r = await fetch("/biliRecFilter/save", { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
    btn.textContent = r.ok ? "已保存，刷新首页生效" : "保存失败";
  } catch { btn.textContent = "保存失败"; }
  setTimeout(() => btn.textContent = "保存", 2000);
};
</script></body></html>`;
}

export default async function (ctx) {
  const url = new URL(ctx.request.url);
  if (ctx.request.method === "POST" && url.pathname.startsWith("/biliRecFilter/save")) {
    try {
      const data = await ctx.request.json();
      const s = { ...DEFAULTS };
      for (const key of Object.keys(DEFAULTS)) {
        if (key in data && typeof data[key] === typeof DEFAULTS[key]) s[key] = data[key];
      }
      ctx.storage.setJSON(SETTINGS_KEY, s);
      return ctx.respond({ status: 200, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body: '{"ok":true}' });
    } catch {
      return ctx.respond({ status: 400, headers: { "Content-Type": "application/json" }, body: '{"ok":false}' });
    }
  }
  return ctx.respond({
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    body: page(loadSettings(ctx)),
  });
}
