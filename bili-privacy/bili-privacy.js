// bili-privacy.js — Egern 请求脚本：不记录观看 + 首页游客模式
const SETTINGS_KEY = "BiliPrivacy.Settings";
const DEFAULTS = { enabled: true, noHistory: true, guestFeed: false };
function loadSettings(ctx) {
  const s = { ...DEFAULTS };
  try {
    const stored = ctx.storage.getJSON(SETTINGS_KEY);
    if (stored && typeof stored === "object") Object.assign(s, stored);
  } catch {}
  return s;
}
const HISTORY_RE = /\/(x\/v2\/history\/report|x\/click-interface\/web\/heartbeat|x\/v2\/history\/add|bilibili\.app\.viewunite\.v1\.View\/ViewProgress|bilibili\.app\.view\.v1\.View\/ViewProgress)/;
export default async function (ctx) {
  try {
    const s = loadSettings(ctx);
    if (!s.enabled) return;
    const url = ctx.request.url;
    if (s.noHistory && HISTORY_RE.test(url)) {
      // 本地伪造成功响应，上报不发往服务器
      if (url.includes("/bilibili.app.")) {
        return ctx.respond({ status: 200, headers: { "Content-Type": "application/grpc" }, body: new Uint8Array([0, 0, 0, 0, 0]) });
      }
      return ctx.respond({ status: 200, headers: { "Content-Type": "application/json" }, body: '{"code":0,"message":"0","ttl":1,"data":{}}' });
    }
    if (s.guestFeed && url.includes("/x/v2/feed/index")) {
      const u = new URL(url);
      u.searchParams.delete("access_key");
      const headers = {};
      try { ctx.request.headers.forEach((v, k) => { headers[k] = v; }); } catch {}
      delete headers["authorization"]; delete headers["Authorization"];
      delete headers["cookie"]; delete headers["Cookie"];
      return { url: u.toString(), headers };
    }
  } catch {}
}
