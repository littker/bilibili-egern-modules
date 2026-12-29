// bili-view-clean-settings.js — 设置页（app.bilibili.com/biliViewClean/）
const SETTINGS_KEY = "BiliViewClean.Settings";
const DEFAULTS = {
  enabled: true, hideRelated: false, hideActivity: true, hideActivityEntrance: true,
  hideBanner: true, hidePayBar: true, hideSponsor: true, hideAggCard: true,
  hideLikeComment: true, hideAttentionRecommend: true, hideKingPosition: false, hideHonor: false,
};
const ITEMS = [
  ["enabled", "启用详情页净化"],
  ["hideRelated", "隐藏相关推荐"],
  ["hideActivity", "隐藏活动卡片"],
  ["hideActivityEntrance", "隐藏活动入口"],
  ["hideBanner", "隐藏横幅 Banner"],
  ["hidePayBar", "隐藏付费条"],
  ["hideSponsor", "隐藏赞助卡片"],
  ["hideAggCard", "隐藏聚合卡片"],
  ["hideLikeComment", "隐藏热门评论卡片"],
  ["hideAttentionRecommend", "隐藏关注推荐"],
  ["hideKingPosition", "隐藏王者位（UP 主卡）"],
  ["hideHonor", "隐藏荣誉卡片"],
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
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>详情页净化</title><style>
*{box-sizing:border-box}body{margin:0;padding:20px 16px 110px;background:#0f0f10;color:#f2f2f2;font-family:-apple-system,"PingFang SC",sans-serif;font-size:16px}
h1{font-size:22px;margin:4px 0 18px}.card{background:#1c1c1e;border-radius:16px;padding:4px 16px}
.row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 0;border-bottom:.5px solid #2c2c2e}
.row:last-child{border-bottom:none}label{flex:1}
.switch{appearance:none;width:52px;height:32px;border-radius:16px;background:#39393d;position:relative;transition:.2s;flex:none}
.switch:checked{background:#0a84ff}.switch::after{content:"";position:absolute;top:2px;left:2px;width:28px;height:28px;border-radius:50%;background:#fff;transition:.2s}
.switch:checked::after{left:22px}
.hint{color:#8e8e93;font-size:13px;line-height:1.5;margin:14px 4px}
#save{position:fixed;left:16px;right:16px;bottom:calc(20px + env(safe-area-inset-bottom));height:52px;border:none;border-radius:14px;background:#0a84ff;color:#fff;font-size:17px;font-weight:600}
</style></head><body><h1>详情页净化</h1><div class="card">${rows}</div>
<div class="hint">删除视频详情页里服务器下发的模块卡片。问 AI、视频总结的入口位置暂未定位，暂不能隐藏。保存后重新进入视频生效。</div>
<button id="save">保存</button><script>
document.getElementById("save").onclick = async () => {
  const data = {};
  ${JSON.stringify(ITEMS.map(i => i[0]))}.forEach(k => data[k] = document.getElementById(k).checked);
  const r = await fetch("/biliViewClean/save", { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify(data) });
  document.getElementById("save").textContent = r.ok ? "已保存" : "保存失败";
};
</script></body></html>`;
}
export default async function (ctx) {
  const url = new URL(ctx.request.url);
  if (url.pathname.endsWith("/save")) {
    try {
      const data = await ctx.request.json();
      const s = { ...loadSettings(ctx), ...data };
      ctx.storage.setJSON(SETTINGS_KEY, s);
      return ctx.respond({ status: 200, headers: { "Content-Type": "application/json" }, body: "{\"ok\":true}" });
    } catch {
      return ctx.respond({ status: 500, body: "error" });
    }
  }
  return ctx.respond({ status: 200, headers: { "Content-Type": "text/html; charset=utf-8" }, body: page(loadSettings(ctx)) });
}
