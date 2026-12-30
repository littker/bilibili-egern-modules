// bili-dm-settings.js — Egern 请求脚本
// 拦截 app.bilibili.com/biliDmFilter/ 返回弹幕过滤设置页，保存到 ctx.storage

const SETTINGS_KEY = "BiliDmFilter.Settings";
const DEFAULTS = {
  enabled: true,
  spam: true, airdrop: true, ads: true, shield: true, dedup: true,
  blockTop: true, blockBottom: true, blockColorful: false,
  maxLen: 55, minWeight: 0,
  keywords: "", regex: "", senders: "",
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
  const toggle = (key, label) => `
    <div class="row"><label>${label}</label>
      <input type="checkbox" class="switch" id="${key}" ${s[key] ? "checked" : ""}></div>`;
  const num = (key, label, hint) => `
    <div class="row"><label>${label}</label>
      <input type="number" id="${key}" value="${esc(s[key])}" min="0"></div>
    ${hint ? `<div class="hint">${hint}</div>` : ""}`;
  const text = (key, label, hint) => `
    <div class="row col"><label>${label}</label>
      <textarea id="${key}" rows="2">${esc(s[key])}</textarea></div>
    ${hint ? `<div class="hint">${hint}</div>` : ""}`;
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="color-scheme" content="light dark"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>弹幕过滤</title><style>
  *{box-sizing:border-box} body{margin:0;padding:20px 16px 110px;background:#0f0f10;color:#f2f2f2;
    font-family:-apple-system,"PingFang SC",sans-serif;font-size:16px}
  h1{font-size:22px;margin:4px 0 18px} h2{font-size:14px;color:#8e8e93;margin:22px 4px 8px;font-weight:600}
  .card{background:#1c1c1e;border-radius:16px;padding:4px 16px}
  .row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 0;border-bottom:.5px solid #2c2c2e}
  .row:last-child{border-bottom:none} .row.col{flex-direction:column;align-items:stretch;gap:8px}
  label{flex:1}
  input[type=number]{background:#2c2c2e;border:none;border-radius:8px;color:#fff;padding:8px 10px;
    font-size:16px;width:90px;text-align:right}
  textarea{background:#2c2c2e;border:none;border-radius:8px;color:#fff;padding:10px;font-size:15px;width:100%;resize:vertical}
  .hint{color:#8e8e93;font-size:13px;padding:0 0 12px;line-height:1.5}
  .switch{appearance:none;-webkit-appearance:none;width:51px;height:31px;border-radius:16px;background:#39393d;
    position:relative;transition:.2s;flex:none;margin:0}
  .switch:checked{background:#34c759}
  .switch::after{content:"";position:absolute;top:2px;left:2px;width:27px;height:27px;border-radius:50%;
    background:#fff;transition:.2s}
  .switch:checked::after{left:22px}
  #save{position:fixed;left:16px;right:16px;bottom:calc(20px + env(safe-area-inset-bottom));
    background:#fb7299;color:#fff;border:none;border-radius:14px;padding:15px;font-size:17px;font-weight:600}
@media (prefers-color-scheme: light){body{background:#f2f2f7;color:#1c1c1e}.card{background:#fff}input[type=number],input[type=text],textarea,select{background:#f2f2f7;color:#1c1c1e}.hint{color:#8e8e93}.switch{background:#e9e9ea}.switch:checked{background:#34c759}h2{color:#8e8e93}}</style></head><body>
<h1>弹幕过滤</h1>
<div class="card">
  ${toggle("enabled", "启用弹幕过滤")}
</div>
<h2>内置规则</h2>
<div class="card">
  ${toggle("spam", "屏蔽纯符号与刷屏")}
  ${toggle("airdrop", "屏蔽空降与打卡")}
  ${toggle("ads", "屏蔽引流广告")}
  ${toggle("shield", "屏蔽弹幕护体与建筑美")}
  ${toggle("dedup", "合并 3 秒内重复弹幕")}
  ${toggle("blockTop", "屏蔽顶部弹幕")}
  ${toggle("blockBottom", "屏蔽底部弹幕")}
  ${toggle("blockColorful", "屏蔽彩色弹幕")}
</div>
<h2>数值</h2>
<div class="card">
  ${num("maxLen", "超长弹幕上限字数", "0 = 不限。超过该字数的弹幕会被屏蔽。")}
  ${num("minWeight", "最低弹幕权重", "0 = 不限，权重 1-10。低于该权重的弹幕会被屏蔽。")}
</div>
<h2>自定义</h2>
<div class="card">
  ${text("keywords", "屏蔽关键词", "多个关键词用 | 分隔，包含任一关键词的弹幕会被屏蔽。")}
  ${text("regex", "屏蔽正则", "每行一条正则表达式，无效的会被自动跳过。")}
  ${text("senders", "屏蔽发送者 hash", "多个 midHash 用 | 分隔。")}
</div>
<div class="hint" style="padding-top:14px">保护弹幕（字幕等）永不屏蔽。直播弹幕是另一条通道，不受此模块影响。</div>
<button id="save">保存</button>
<script>
const TOGGLES = ["enabled","spam","airdrop","ads","shield","dedup","blockTop","blockBottom","blockColorful"];
const NUMS = ["maxLen","minWeight"];
const TEXTS = ["keywords","regex","senders"];
document.getElementById("save").addEventListener("click", async () => {
  const s = {};
  for (const k of TOGGLES) s[k] = document.getElementById(k).checked;
  for (const k of NUMS) s[k] = parseInt(document.getElementById(k).value, 10) || 0;
  for (const k of TEXTS) s[k] = document.getElementById(k).value;
  const btn = document.getElementById("save");
  btn.textContent = "保存中…";
  try {
    const r = await fetch("/biliDmFilter/save", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(s),
    });
    btn.textContent = r.ok ? "已保存" : "保存失败";
  } catch { btn.textContent = "保存失败"; }
  setTimeout(() => btn.textContent = "保存", 1500);
});
</script></body></html>`;
}

export default async function (ctx) {
  const url = new URL(ctx.request.url);
  if (url.pathname === "/biliDmFilter/save") {
    try {
      const s = await ctx.request.json();
      const clean = { ...DEFAULTS };
      for (const k of Object.keys(DEFAULTS)) {
        if (s && k in s) clean[k] = s[k];
      }
      ctx.storage.setJSON(SETTINGS_KEY, clean);
      return ctx.respond({ status: 200, headers: { "Content-Type": "application/json" }, body: '{"ok":true}' });
    } catch {
      return ctx.respond({ status: 400, headers: { "Content-Type": "application/json" }, body: '{"ok":false}' });
    }
  }
  return ctx.respond({
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8" },
    body: page(loadSettings(ctx)),
  });
}
