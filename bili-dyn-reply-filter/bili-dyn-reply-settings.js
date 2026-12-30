// bili-dyn-reply-settings.js — Egern 请求脚本
// 1. 拦截 app.bilibili.com/biliDynReplyFilter/ 返回设置页，保存到 ctx.storage
// 2. 评论默认排序：改写 MainList/DetailList 请求第一页的 cursor.mode（3=最热 2=最新）

const SETTINGS_KEY = "BiliDynReplyFilter.Settings";
const DEFAULTS = {
  enabled: true,
  hideGoodsDynamic: true,
  dynamicKeywords: "",
  mainSort: 3,
  subSort: 2,
  blockGoodsReply: true,
  blockOnlyAt: true,
  blockFish: true,
  fishStrength: "standard",
  blockByLevel: true,
  blockLevel: 3,
  replyKeywords: "爆率|0+1|1+1|2+1|3+1|双黄|出金|太高|一辈子|不歪|欧皇|毕业|满命|提前金|连金|双金|小保底|歪|非酋|黑|欧|氪金|氪佬",
  usernameKeywords: "",
  showGarb: true,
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
  const text = (key, label, hint) => `
    <div class="row col"><label>${label}</label>
      <textarea id="${key}" rows="2">${esc(s[key])}</textarea></div>
    ${hint ? `<div class="hint">${hint}</div>` : ""}`;
  const sortSelect = (key, label) => `
    <div class="row"><label>${label}</label><select id="${key}">
      <option value="3" ${Number(s[key]) === 3 ? "selected" : ""}>最热</option>
      <option value="2" ${Number(s[key]) === 2 ? "selected" : ""}>最新</option>
    </select></div>`;
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="color-scheme" content="light dark"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>动态与评论</title><style>
  *{box-sizing:border-box} body{margin:0;padding:20px 16px 110px;background:#0f0f10;color:#f2f2f2;
    font-family:-apple-system,"PingFang SC",sans-serif;font-size:16px}
  h1{font-size:22px;margin:4px 0 18px} h2{font-size:14px;color:#8e8e93;margin:22px 4px 8px;font-weight:600}
  .card{background:#1c1c1e;border-radius:16px;padding:4px 16px}
  .row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 0;border-bottom:.5px solid #2c2c2e}
  .row:last-child{border-bottom:none} .row.col{flex-direction:column;align-items:stretch;gap:8px}
  label{flex:1} select{background:#2c2c2e;border:none;border-radius:8px;color:#fff;padding:8px 10px;font-size:16px}
  textarea{background:#2c2c2e;border:none;border-radius:8px;color:#fff;padding:10px;font-size:15px;width:100%;resize:vertical}
  .hint{color:#8e8e93;font-size:13px;padding:0 0 12px;line-height:1.5}
  .switch{appearance:none;width:52px;height:32px;border-radius:16px;background:#39393d;position:relative;flex:none;transition:.2s}
  .switch:checked{background:#0a84ff}
  .switch::after{content:"";position:absolute;top:2px;left:2px;width:28px;height:28px;border-radius:50%;background:#fff;transition:.2s}
  .switch:checked::after{left:22px}
  #save{position:fixed;left:16px;right:16px;bottom:calc(20px + env(safe-area-inset-bottom));height:52px;border:none;
    border-radius:14px;background:#fb7299;color:#fff;font-size:17px;font-weight:600}
@media (prefers-color-scheme: light){body{background:#f2f2f7;color:#1c1c1e}.card{background:#fff}input[type=number],input[type=text],textarea,select{background:#f2f2f7;color:#1c1c1e}.hint{color:#8e8e93}.switch{background:#e9e9ea}.switch:checked{background:#34c759}h2{color:#8e8e93}}</style></head><body>
<h1>动态与评论</h1>
<div class="card">${toggle("enabled", "启用动态与评论过滤")}</div>

<h2>动态设置</h2>
<div class="card">
  ${toggle("hideGoodsDynamic", "隐藏带货动态")}
  ${text("dynamicKeywords", "屏蔽动态关键词（正则）", "例如 抽奖|转发，匹配到的动态不显示")}
</div>

<h2>评论默认排序</h2>
<div class="card">
  ${sortSelect("mainSort", "主评论")}
  ${sortSelect("subSort", "楼中楼")}
</div>

<h2>评论过滤</h2>
<div class="card">
  ${toggle("blockGoodsReply", "屏蔽带货评论")}
  ${toggle("blockOnlyAt", "屏蔽只包含 @ 的评论")}
  ${toggle("blockFish", "屏蔽大肥鱼")}
  <div class="row"><label>屏蔽强度</label><select id="fishStrength">
    <option value="standard" ${s.fishStrength === "standard" ? "selected" : ""}>标准</option>
    <option value="strong" ${s.fishStrength === "strong" ? "selected" : ""}>强</option>
  </select></div>
  <div class="hint">标准：昵称含鱼/鲸且 3 级及以下，或一次 @ 3 人以上。强：昵称含鱼/鲸不限等级，或 @ 别人且 3 级及以下。正常楼中楼回复不受影响，置顶除外。</div>
  ${toggle("blockByLevel", "按等级屏蔽")}
  <div class="row"><label>屏蔽等级</label><select id="blockLevel">
    ${[1, 2, 3, 4, 5].map(n => `<option value="${n}" ${Number(s.blockLevel) === n ? "selected" : ""}>${n} 级及以下</option>`).join("")}
  </select></div>
  <div class="hint">隐藏该等级及以下账号的评论，UP 主、置顶除外。</div>
  ${text("replyKeywords", "关键词屏蔽", "支持正则，多个用 | 分隔")}
  ${text("usernameKeywords", "用户名屏蔽", "屏蔽用户名或正则，如 ^用户\\d+$|代购")}
  ${toggle("showGarb", "显示头像挂件和装扮卡")}
</div>

<button id="save">保存</button>
<script>
document.getElementById("save").onclick = async () => {
  const btn = document.getElementById("save");
  const val = id => document.getElementById(id).value;
  const on = id => document.getElementById(id).checked;
  const data = {
    enabled: on("enabled"),
    hideGoodsDynamic: on("hideGoodsDynamic"),
    dynamicKeywords: val("dynamicKeywords").trim(),
    mainSort: parseInt(val("mainSort")) || 3,
    subSort: parseInt(val("subSort")) || 2,
    blockGoodsReply: on("blockGoodsReply"),
    blockOnlyAt: on("blockOnlyAt"),
    blockFish: on("blockFish"),
    fishStrength: val("fishStrength"),
    blockByLevel: on("blockByLevel"),
    blockLevel: parseInt(val("blockLevel")) || 3,
    replyKeywords: val("replyKeywords").trim(),
    usernameKeywords: val("usernameKeywords").trim(),
    showGarb: on("showGarb"),
  };
  btn.textContent = "保存中…";
  try {
    const r = await fetch("/biliDynReplyFilter/save", { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
    btn.textContent = r.ok ? "已保存，刷新动态/评论生效" : "保存失败";
  } catch { btn.textContent = "保存失败"; }
  setTimeout(() => btn.textContent = "保存", 2000);
};
</script></body></html>`;
}

// ---------- 评论排序请求改写（gRPC 帧内 cursor.mode） ----------
function parseFields(bytes) {
  const fields = [];
  let pos = 0;
  const readVarint = () => {
    let value = 0n, shift = 0n;
    for (;;) {
      if (pos >= bytes.length) throw new Error("truncated");
      const byte = bytes[pos++];
      value |= BigInt(byte & 0x7f) << shift;
      if (!(byte & 0x80)) return value;
      shift += 7n;
    }
  };
  while (pos < bytes.length) {
    const start = pos;
    const tag = readVarint();
    const no = Number(tag >> 3n), wt = Number(tag & 7n);
    if (wt === 0) {
      const value = readVarint();
      fields.push({ no, wt, value, raw: bytes.subarray(start, pos) });
    } else if (wt === 2) {
      const len = Number(readVarint());
      if (pos + len > bytes.length) throw new Error("truncated");
      fields.push({ no, wt, value: bytes.subarray(pos, pos + len), raw: bytes.subarray(start, pos + len) });
      pos += len;
    } else if (wt === 1 || wt === 5) {
      const n = wt === 1 ? 8 : 4;
      fields.push({ no, wt, value: bytes.subarray(pos, pos + n), raw: bytes.subarray(start, pos + n) });
      pos += n;
    } else throw new Error("bad wire type");
  }
  return fields;
}
function encodeVarint(v) {
  let value = BigInt(v);
  const out = [];
  do {
    let byte = Number(value & 0x7fn);
    value >>= 7n;
    if (value) byte |= 0x80;
    out.push(byte);
  } while (value);
  return new Uint8Array(out);
}
function concat(parts) {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) { out.set(p, pos); pos += p.length; }
  return out;
}
function serializeFields(fields) {
  return concat(fields.map(f => {
    if (f.raw) return f.raw;
    const tag = encodeVarint((BigInt(f.no) << 3n) | BigInt(f.wt));
    if (f.wt === 0) return concat([tag, encodeVarint(f.value)]);
    if (f.wt === 2) return concat([tag, encodeVarint(f.value.length), f.value]);
    return concat([tag, f.value]);
  }));
}

async function rewriteSort(ctx, s, method) {
  const raw = new Uint8Array(await ctx.request.arrayBuffer());
  if (raw.length < 5 || raw[0] !== 0) return; // 压缩请求不处理
  const len = (raw[1] << 24) | (raw[2] << 16) | (raw[3] << 8) | raw[4];
  const payload = raw.subarray(5, 5 + len);
  const fields = parseFields(payload);
  // 对齐 LiLite 的请求结构：mode 是请求顶层字段（MainListReq.mode=9, DetailListReq.mode=7），
  // pagination 字段（10 / 8）存在说明是翻页，不动以免游标错乱
  const modeNo = method === "MainList" ? 9 : 7;
  const pageNo = method === "MainList" ? 10 : 8;
  if (fields.some(f => f.no === pageNo && f.wt === 2)) return;
  const mode = method === "MainList" ? s.mainSort : s.subSort;
  const out = fields.filter(f => f.no !== modeNo);
  out.push({ no: modeNo, wt: 0, value: BigInt(mode) });
  const body = serializeFields(out);
  const frame = new Uint8Array(5 + body.length);
  frame[1] = (body.length >>> 24) & 0xff;
  frame[2] = (body.length >>> 16) & 0xff;
  frame[3] = (body.length >>> 8) & 0xff;
  frame[4] = body.length & 0xff;
  frame.set(body, 5);
  return { body: frame };
}

export default async function (ctx) {
  try {
    const url = new URL(ctx.request.url);
    if (url.pathname.includes("/bilibili.main.community.reply.v1.Reply/")) {
      const s = loadSettings(ctx);
      if (!s.enabled) return;
      return await rewriteSort(ctx, s, url.pathname.split("/").pop());
    }
    if (ctx.request.method === "POST" && url.pathname.startsWith("/biliDynReplyFilter/save")) {
      const data = await ctx.request.json();
      const s = { ...DEFAULTS };
      for (const key of Object.keys(DEFAULTS)) {
        if (key in data && typeof data[key] === typeof DEFAULTS[key]) s[key] = data[key];
      }
      ctx.storage.setJSON(SETTINGS_KEY, s);
      return ctx.respond({ status: 200, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body: '{"ok":true}' });
    }
    return ctx.respond({
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
      body: page(loadSettings(ctx)),
    });
  } catch {
    return; // fail-open
  }
}
