// bili-privacy-settings.js — 设置页（app.bilibili.com/biliPrivacy/）
const SETTINGS_KEY = "BiliPrivacy.Settings";
const DEFAULTS = { enabled: true, noHistory: true, guestFeed: false, hideVipBanner: true, fakeVipStatus: false };
const ITEMS = [
  ["enabled", "启用隐私模块"],
  ["noHistory", "不记录观看（拦截心跳/历史上报）"],
  ["guestFeed", "首页推荐游客模式（去掉登录信息）"],
  ["hideVipBanner", "隐藏我的页开通大会员横幅"],
  ["fakeVipStatus", "伪装大会员状态（旧版去横幅，实验）"],
];
function loadSettings(ctx) {
  const s = { ...DEFAULTS };
  try {
    const stored = ctx.storage.getJSON(SETTINGS_KEY);
    if (stored && typeof stored === "object") Object.assign(s, stored);
  } catch {}
  return s;
}
function page(s) {
  const rows = ITEMS.map(([k, label]) =>
    `<div class="row"><label>${label}</label><input type="checkbox" class="switch" id="${k}" ${s[k] ? "checked" : ""}></div>`).join("");
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="color-scheme" content="light dark"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>隐私</title><style>
*{box-sizing:border-box}body{margin:0;padding:20px 16px 110px;background:#0f0f10;color:#f2f2f2;font-family:-apple-system,"PingFang SC",sans-serif;font-size:16px}
h1{font-size:22px;margin:4px 0 18px}.card{background:#1c1c1e;border-radius:16px;padding:4px 16px}
.row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 0;border-bottom:.5px solid #2c2c2e}
.row:last-child{border-bottom:none}label{flex:1}
.switch{appearance:none;width:52px;height:32px;border-radius:16px;background:#39393d;position:relative;transition:.2s;flex:none}
.switch:checked{background:#0a84ff}.switch::after{content:"";position:absolute;top:2px;left:2px;width:28px;height:28px;border-radius:50%;background:#fff;transition:.2s}
.switch:checked::after{left:22px}
.hint{color:#8e8e93;font-size:13px;line-height:1.5;margin:14px 4px}
#save{position:fixed;left:16px;right:16px;bottom:calc(20px + env(safe-area-inset-bottom));height:52px;border:none;border-radius:14px;background:#0a84ff;color:#fff;font-size:17px;font-weight:600}
@media (prefers-color-scheme: light){body{background:#f2f2f7;color:#1c1c1e}.card{background:#fff}input[type=number],input[type=text],textarea,select{background:#f2f2f7;color:#1c1c1e}.hint{color:#8e8e93}.switch{background:#e9e9ea}.switch:checked{background:#34c759}h2{color:#8e8e93}}</style></head><body><h1>隐私</h1><div class="card">${rows}</div>
<div class="hint">不记录观看：看过的视频不进服务器历史记录、不污染推荐画像；代价是跨设备续播进度不再同步。首页游客模式：推荐流不带账号信息，失去个性化推荐。保存后重启 App 生效更彻底。</div>
<button id="save">保存</button><script>
document.getElementById("save").onclick = async () => {
  const data = {};
  ${JSON.stringify(ITEMS.map(i => i[0]))}.forEach(k => data[k] = document.getElementById(k).checked);
  const r = await fetch("/biliPrivacy/save", { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify(data) });
  document.getElementById("save").textContent = r.ok ? "已保存" : "保存失败";
};
</script></body></html>`;
}
export default async function (ctx) {
  const url = new URL(ctx.request.url);
  if (url.pathname.endsWith("/save")) {
    try {
      const data = await ctx.request.json();
      ctx.storage.setJSON(SETTINGS_KEY, { ...loadSettings(ctx), ...data });
      return ctx.respond({ status: 200, headers: { "Content-Type": "application/json" }, body: "{\"ok\":true}" });
    } catch {
      return ctx.respond({ status: 500, body: "error" });
    }
  }
  return ctx.respond({ status: 200, headers: { "Content-Type": "text/html; charset=utf-8" }, body: page(loadSettings(ctx)) });
}
